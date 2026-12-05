/**
 * NARX DINAMIKASI MCP TOOLLARI (F6):
 * - `narx_dinamika` (faqat o'qish): obyekt narx dinamikasi KESHDAN (`t2_narx_dinamika_v1`; jonli hisob/yangilash YO'Q). Ixtiyoriy: sezgirlik («resurs +X%»),
 *   noma'lum narxli resurslar, PROGNOZ (≥3 oylik nuqta; `t2_narx_davr_v1`). Raqamlar kodda hisoblanadi (frontend/src/lib/narx-dinamika — Jarvis bilan bir manba).
 * - `narx_kuzatuv_yoz` (yozadi): resurs narxi kuzatuvi (`t2_narx_kuzatuv_yoz_v1`; append-only, operation_id idempotent). dry_run STANDART true; haqiqiy yozish — aniq `dry_run:false`.
 * Pul: QQS siz; asosiy raqam ustamasiz; ustamali — taxminiy; noma'lum = null (0 emas).
 */
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { kutilayotganOsish, nomalumRoyxat, paketTekshir, prognozQur, qamrovDaraja, resursKalitSoz, resursTanla, sezgirlikHisobla } from '../frontend';
import { tool } from '../tool';
import { azoTekshir, dryRunT, opS, quruq, ruxsatTekshir, sanaS } from './ish-oqimi';

const tenant = (mu: { kompaniyaDoira: number[] | null }, kid: number) => {
  if (mu.kompaniyaDoira && !mu.kompaniyaDoira.includes(kid)) throw new Error('RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q.');
};
const sozlar = (s: string) => s.split(/[\s,;]+/).map((x) => resursKalitSoz(x.trim())).filter((x) => x.length >= 2);

type Qator = { r: Record<string, unknown> | null };

export const narxDinamika = tool({
  nom: 'narx_dinamika',
  tavsif: 'Obyekt narx dinamikasi (faqat o\'qish, KESHDAN — `t2_narx_dinamika_v1`; kesh yo\'q/eskirgan bo\'lsa shuni aytadi, jonli hisoblamaydi): smeta va QOLGAN ish baza narxda vs joriy narxda, '
    + '`osish` (kutilayotgan o\'sish: asosiy USTAMASIZ; ustamali — doim TAXMINIY; narxi noma\'lum qism ALOHIDA, baza narxda), qamrov, kategoriya va resurslar (ro\'yxat kesilgan bo\'lishi mumkin: `kesilgan`). '
    + '`resurs` + `foiz` — sezgirlik: qolgan hajm × JORIY narx × foiz/100 (ustamasiz); resurs ro\'yxatda yo\'q yoki narxi noma\'lum bo\'lsa — «ma\'lumot yo\'q» (0 EMAS). '
    + '`nomalum:true` — narxi noma\'lum resurslar. `resurs` + `prognoz_tugash` (YYYY-MM) — PROGNOZ (chiziqli trend, kamida 3 oylik kuzatuv, fakt EMAS). Aktor kerak.',
  kirish: {
    kompaniya_id: z.number().int().positive(),
    obyekt_id: z.number().int().positive(),
    sana: sanaS.optional().describe('hisob sanasi (standart: bugun, Toshkent)'),
    kat: z.string().max(40).optional().describe('resurslar ro\'yxatini kategoriya bo\'yicha filtrlash (jami raqamlar filtrlanmaydi)'),
    resurs_limit: z.number().int().min(1).max(300).optional().describe('standart 50'),
    resurs: z.string().min(2).max(120).optional().describe('resurs nomi so\'zlari (kirill/lotin), masalan «Цемент М400»'),
    foiz: z.number().min(-100).max(1000).refine((v) => v !== 0, 'foiz 0 bo\'lmasin').optional().describe('sezgirlik: narx o\'zgarishi, % (musbat — oshsa)'),
    nomalum: z.boolean().optional(),
    prognoz_tugash: z.string().regex(/^\d{4}-\d{2}(-\d{2})?$/).optional().describe('loyiha tugash oyi (tizim o\'ylab topmaydi)'),
  },
  yozadi: false,
  bajar: async (a, mu) => mu.oqish(async (m) => {
    const aktor = mu.aktorKerak();
    tenant(mu, a.kompaniya_id);
    await azoTekshir(m, a.kompaniya_id, aktor);
    await ruxsatTekshir(m, a.kompaniya_id, aktor, 'smeta.read');
    const j = (await m.query<Qator>('select public.t2_narx_dinamika_v1($1::bigint, $2::bigint, $3::bigint, $4::date, $5::text, $6::integer) as r',
      [a.kompaniya_id, aktor, a.obyekt_id, a.sana ?? null, a.kat ?? null, a.resurs_limit ?? 50])).rows[0]?.r;
    if (!j) throw new Error('t2_narx_dinamika_v1 javob bermadi.');
    if (j.ok !== true) throw new Error(`Narx dinamikasi rad etildi: ${String(j.code ?? 'XATO')}`);
    if (j.obyekt_id !== a.obyekt_id) throw new Error('Narx dinamikasi: javob obyekti mos kelmadi.');
    const baza = { kompaniya_id: a.kompaniya_id, obyekt_id: a.obyekt_id, hisob_sana: j.hisob_sana, kesh: j.kesh, hisoblandi: j.hisoblandi ?? null };
    if (j.kesh === 'yoq' || !j.paket) {
      return { ...baza, paket: null, izoh: 'Narx dinamikasi bu obyekt/sana uchun hali hisoblanmagan (ma\'lumot yo\'q); jonli hisoblanmadi. Saytda «Narx dinamikasi» yangilanadi.', mavjud_sanalar: j.mavjud_sanalar ?? [] };
    }
    const p = paketTekshir(j.paket);
    if (!p) throw new Error('Narx dinamikasi: paket shakli kutilganga mos emas.');
    const chiqish: Record<string, unknown> = {
      ...baza, ...(j.kesh === 'eskirgan' ? { ogoh: 'Kesh eskirgan (smeta/F2/narx keyin o\'zgargan) — yangilash tavsiya etiladi.' } : {}),
      osish: kutilayotganOsish(p), qamrov_daraja: qamrovDaraja(p), paket: p,
    };
    const terms = a.resurs ? sozlar(a.resurs) : [];
    if (a.nomalum) chiqish.nomalum_resurslar = nomalumRoyxat(p);
    if (a.foiz !== undefined) {
      if (!terms.length) throw new Error('sezgirlik uchun `resurs` kerak.');
      chiqish.sezgirlik = { ...sezgirlikHisobla(p, terms, a.foiz), izoh: 'ustamasiz, QQS siz; ustamali resurs darajasida hisoblanmaydi; shartnoma kompensatsiyasi hisobga olinmagan; ro\'yxatda yo\'q/narxi noma\'lum — ma\'lumot yo\'q (0 emas).' };
    }
    if (a.prognoz_tugash) {
      if (!terms.length) throw new Error('prognoz uchun `resurs` kerak.');
      const t = resursTanla(p, terms);
      if (t.tur !== 'bitta') chiqish.prognoz = { ok: false, sabab: t.tur === 'yoq' ? 'RESURS_ROYXATDA_YOQ' : 'KOP_RESURS', ...(t.tur === 'kop' ? { royxat: t.royxat.map((r) => r.nom) } : {}) };
      else {
        const d = (await m.query<Qator>('select public.t2_narx_davr_v1($1::bigint, $2::bigint, $3::text, $4::text, $5::integer) as r',
          [a.kompaniya_id, aktor, t.r.kalit, t.r.birlik, 24])).rows[0]?.r;
        if (!d || d.ok !== true || !Array.isArray(d.oylar)) throw new Error('t2_narx_davr_v1 javob bermadi.');
        chiqish.prognoz = { resurs: t.r.nom, kalit: t.r.kalit, ...prognozQur(d.oylar as Array<{ oy: string; ortacha_narx: number }>, a.prognoz_tugash), eslatma: 'PROGNOZ — fakt emas; faqat chiziqli trend.' };
      }
    }
    return chiqish;
  }),
});

export const narxKuzatuvYoz = tool({
  nom: 'narx_kuzatuv_yoz',
  tavsif: 'Resurs narxi KUZATUVINI yozish (`t2_narx_kuzatuv_yoz_v1`; append-only, tarix saqlanadi; narx QQS SIZ, birlikka, > 0 — noma\'lum narx yozilmaydi). `dry_run` STANDART true: server tekshiruvlari + preview, ROLLBACK; '
    + 'haqiqiy yozish — aniq `dry_run:false` (tasdiq). `operation_id` (uuid) — idempotent: takror chaqiruv o\'sha yozuvni qaytaradi (`takror:true`); berilmasa yangi UUID, javobda qaytadi. '
    + '`nds_holati:"nds_bilan"` bo\'lsa `narx` QQS siz, `narx_xom` — QQS bilan narx. `manba_tur` prixod/faktura/kp uchun `manba_id` majburiy; `tasdiqlangan` ishonch uchun hujjat + QQS holati kerak. Smeta o\'zgarmaydi (snapshot kerak emas). Ruxsat: narx.write.',
  kirish: {
    kompaniya_id: z.number().int().positive(),
    kod: z.string().max(100).optional(), nom: z.string().max(300).optional(), birlik: z.string().min(1).max(50),
    kat: z.string().max(40).optional(), hudud: z.string().max(80).optional(),
    sana: sanaS, narx: z.number().positive().max(1_000_000_000_000).describe('QQS siz, birlikka'),
    nds_holati: z.enum(['nds_siz', 'nds_bilan', 'nomalum']).optional(), narx_xom: z.number().positive().optional(),
    manba_tur: z.enum(['prixod', 'faktura', 'kp', 'katalog_nashr', 'protokol', 'qol']),
    manba_id: z.number().int().positive().optional(), manba_snapshot: z.record(z.string(), z.any()).optional(),
    ishonch: z.enum(['tasdiqlangan', 'kuzatilgan', 'taxminiy']).optional(), amal_tugash: sanaS.optional(),
    operation_id: opS, dry_run: dryRunT,
  },
  yozadi: true,
  bajar: async (a, mu) => {
    const aktor = mu.aktorKerak();
    const dry = quruq(a.dry_run);
    const op = a.operation_id ?? randomUUID();
    if (!a.kod?.trim() && !a.nom?.trim()) throw new Error('`kod` yoki `nom` kerak (resurs kaliti).');
    const r = await mu.yozish({ tool: 'narx_kuzatuv_yoz', args: { ...a, operation_id: op }, dryRun: dry, snapshot: false, izoh: `narx kuzatuvi: ${(a.nom ?? a.kod ?? '').slice(0, 60)}` }, async (m) => {
      tenant(mu, a.kompaniya_id);
      await azoTekshir(m, a.kompaniya_id, aktor);
      await ruxsatTekshir(m, a.kompaniya_id, aktor, 'narx.write');
      const j = (await m.query<Qator>('select public.t2_narx_kuzatuv_yoz_v1($1::bigint, $2::bigint, $3::uuid, $4::text, $5::text, $6::text, $7::text, $8::text, $9::date, $10::numeric, $11::text, $12::numeric, $13::text, $14::bigint, $15::jsonb, $16::text, $17::date) as r',
        [a.kompaniya_id, aktor, op, a.kod ?? null, a.nom ?? null, a.birlik, a.kat ?? null, a.hudud ?? null, a.sana, a.narx, a.nds_holati ?? 'nomalum', a.narx_xom ?? null,
          a.manba_tur, a.manba_id ?? null, a.manba_snapshot ? JSON.stringify(a.manba_snapshot) : null, a.ishonch ?? 'kuzatilgan', a.amal_tugash ?? null])).rows[0]?.r;
      if (!j) throw new Error('t2_narx_kuzatuv_yoz_v1 javob bermadi.');
      if (j.ok !== true) throw new Error(`narx_kuzatuv_yoz rad etildi: ${String(j.code ?? 'XATO')}`);
      return { kompaniya_id: a.kompaniya_id, operation_id: op, kuzatuv_id: j.id ?? null, takror: j.takror === true };
    });
    return {
      dry_run: dry,
      ...(dry ? { izoh: 'dry_run: server tekshiruvlari o\'tdi, ROLLBACK — bazaga yozilmadi. Yozish uchun dry_run:false (shu operation_id bilan).' } : {}),
      snapshot_id: null, ...(r.ogohlantirishlar?.length ? { ogoh: r.ogohlantirishlar } : {}), ...r.natija,
    };
  },
});

export const NARX_DINAMIKA_TOOLLAR = [narxDinamika, narxKuzatuvYoz];
