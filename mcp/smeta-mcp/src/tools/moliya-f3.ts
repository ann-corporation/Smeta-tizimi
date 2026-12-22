/**
 * F-3 (SOTUV) VA TO'LOV TOOLLARI (PTO 2026-12-08 talabi): mavjud RPC lar ustida TIPLI (maydon nomli) yozuvchi toollar.
 * Biznes mantiq (summa, QQS, holat o'tishlari, ruxsat) — SQL da; bu yerda faqat: argumentlarni RPC kutgan shaklga o'tkazish,
 * joriy versiyani o'qib `kutilgan_versiya` ni avtomatik to'ldirish va dry_run preview (oldin → keyin).
 * - `f3_sotuv`: F-3 sotuv yozuvi — yarat | tahrir | holat | import (`t2_sverka_yozuv_v1` f3_sotuv, `t2_sverka_import_v1`).
 * - `zakazchik_tolov`: buyurtmachi to'lov xabari — yoz | bekor | qaror (`t2_zakazchik_tolov_yoz_v1`, `_bekor_v1`, `t2_tomon_tolov_qaror_v1`).
 * - `forma3_boshqar`: F-3 ESF holati va qoida manbai (`t2_forma3_esf_holat_v1`, `t2_forma3_qoida_belgila_v1`).
 * - `tolov_zanjir`: to'lov zanjiri va retention (faqat o'qish).
 * To'lov yozish/tahrir/bekor/taqsimot — mavjud `moliya_yoz`; F-3 ↔ F-2 bog'lash — `forma3_bog`; F-3 yaratish/qayta hisoblash — `forma3`, `forma3_qayta_hisobla`.
 */
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Mijoz } from '../db';
import { obyektBormi } from '../malumot';
import { obyektIdS, tool } from '../tool';
import { azoTekshir, dryRunT, opS, quruq, rpcOk, ruxsatTekshir, sanaS } from './ish-oqimi';

const kompS = z.number().int().positive().describe('t2_kompaniya.id');

function doiraTekshir(mu: { kompaniyaDoira: number[] | null }, kompaniyaId: number): void {
  if (mu.kompaniyaDoira && !mu.kompaniyaDoira.includes(kompaniyaId)) throw new Error('RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q.');
}

type F3Qator = { id: number; versiya: number; manba: string | null; holat: string; shartnoma_id: number | null; raqam: string | null; sotuv_sana: string | null; sotuv_summa: number | null; nds_foiz: number | null; davr_boshi: string | null; davr_oxiri: string | null; izoh: string | null };

async function f3Ol(m: Mijoz, kompaniyaId: number, id: number): Promise<F3Qator> {
  const r = (await m.query<F3Qator>(
    'select id, versiya, manba, holat, shartnoma_id, raqam, sotuv_sana::text as sotuv_sana, sotuv_summa, nds_foiz, davr_boshi::text as davr_boshi, davr_oxiri::text as davr_oxiri, izoh from public.t2_forma3 where id = $1 and kompaniya_id = $2',
    [id, kompaniyaId])).rows[0];
  if (!r) throw new Error(`F-3 #${id} topilmadi (YOZUV_NOT_FOUND): id yoki kompaniya noto'g'ri.`);
  return r;
}

// ───────────────────────────── 1. f3_sotuv ─────────────────────────────

export const f3Sotuv = tool({
  nom: 'f3_sotuv',
  tavsif: 'F-3 (sotuv, «Продажа») yozuvi — maydon nomlari bilan (`dry_run:true` standart + ROLLBACK, `financial.write`): '
    + '`yarat` (shartnoma_id, sotuv_sana, sotuv_summa QQS bilan ≠0; ixtiyoriy raqam/nds_foiz/davr/izoh/f3_holat), '
    + '`tahrir` (forma3_id + o\'zgargan maydonlar; versiya va joriy holat avtomatik saqlanadi), '
    + '`holat` (forma3_id + f3_holat: qoralama | tayyor | imzolangan | bekor), '
    + '`import` (1C partiyasi: `qatorlar` ≤200, `t2_sverka_import_v1`). Faqat sotuv F-3; F-2 asosidagi F-3 — `forma3`/`forma3_qayta_hisobla`. '
    + 'F-2 ga bog\'lash — `forma3_bog`. Natijada `oldin` (tahrir/holat) va server javobi.',
  kirish: {
    amal: z.enum(['yarat', 'tahrir', 'holat', 'import']),
    kompaniya_id: kompS,
    shartnoma_id: z.number().int().positive().optional().describe('yarat uchun majburiy; tahrir/holat da yozuvdan olinadi'),
    forma3_id: z.number().int().positive().optional().describe('tahrir/holat: F-3 yozuv id (forma3 royxat yoki shartnoma_svod dan)'),
    raqam: z.string().max(100).nullable().optional(),
    sotuv_sana: sanaS.optional(),
    sotuv_summa: z.number().optional().describe('QQS bilan jami, ≠ 0'),
    nds_foiz: z.number().min(0).max(100).optional().describe('standart 12'),
    davr_boshi: sanaS.optional(),
    davr_oxiri: sanaS.optional(),
    izoh: z.string().max(1000).nullable().optional(),
    f3_holat: z.enum(['qoralama', 'tayyor', 'imzolangan', 'bekor']).optional(),
    qatorlar: z.array(z.record(z.string(), z.any())).max(200).optional().describe('import: [{tur, shartnoma_id, sana, summa, raqam, f3_holat, nds_foiz, davr_boshi, f2_akt_ids, f2_reestr_ids, operation_id…}]'),
    kutilgan_versiya: z.number().int().min(0).optional().describe('berilmasa joriy versiya o\'qiladi'),
    obyekt_id: obyektIdS.optional().describe('ixtiyoriy: snapshot uchun obyekt'),
    operation_id: opS,
    dry_run: dryRunT,
  },
  yozadi: true,
  bajar: async (a, mu) => {
    const aktor = mu.aktorKerak();
    const dry = quruq(a.dry_run);
    const op = a.operation_id ?? randomUUID();
    return mu.yozish({ tool: 'f3_sotuv', args: a, dryRun: dry, obyektId: a.obyekt_id ?? null, snapshot: a.obyekt_id != null, izoh: a.amal }, async (m) => {
      doiraTekshir(mu, a.kompaniya_id);
      await azoTekshir(m, a.kompaniya_id, aktor);
      await ruxsatTekshir(m, a.kompaniya_id, aktor, 'financial.write');
      if (a.obyekt_id != null) {
        const ob = await obyektBormi(m, a.obyekt_id);
        if (Number(ob.kompaniya_id) !== a.kompaniya_id) throw new Error(`Obyekt #${a.obyekt_id} bu kompaniyaga tegishli emas.`);
      }

      if (a.amal === 'import') {
        if (!a.qatorlar?.length) throw new Error('import: `qatorlar` (1..200) majburiy.');
        const res = await rpcOk(m, 't2_sverka_import_v1', { p_actor_id: aktor, p_kompaniya_id: a.kompaniya_id, p_qatorlar: a.qatorlar, p_operation_id: op }, aktor);
        return { amal: a.amal, soni: a.qatorlar.length, natija: res };
      }

      let oldin: F3Qator | null = null;
      let shartnomaId = a.shartnoma_id;
      const malumot: Record<string, unknown> = {};
      const qos = (k: string, v: unknown) => { if (v !== undefined) malumot[k] = v; };
      qos('raqam', a.raqam); qos('sotuv_sana', a.sotuv_sana); qos('sotuv_summa', a.sotuv_summa); qos('nds_foiz', a.nds_foiz);
      qos('davr_boshi', a.davr_boshi); qos('davr_oxiri', a.davr_oxiri); qos('izoh', a.izoh);

      if (a.amal === 'yarat') {
        if (!a.shartnoma_id || !a.sotuv_sana || a.sotuv_summa == null || a.sotuv_summa === 0) {
          throw new Error('yarat: `shartnoma_id`, `sotuv_sana` va `sotuv_summa` (QQS bilan, ≠0) majburiy.');
        }
        qos('holat', a.f3_holat ?? 'qoralama');
        if (a.f3_holat === 'bekor') throw new Error('yarat: yangi F-3 ni \'bekor\' holatda yaratib bo\'lmaydi (HOLAT_INVALID).');
      } else {
        if (!a.forma3_id) throw new Error(`${a.amal}: \`forma3_id\` majburiy.`);
        oldin = await f3Ol(m, a.kompaniya_id, a.forma3_id);
        if (oldin.manba !== 'sotuv') throw new Error(`F-3 #${a.forma3_id} F-2 asosida (manba=${oldin.manba}) — bu yerda tahrirlanmaydi (F3_F2_DAN). \`forma3_qayta_hisobla\` ishlating.`);
        shartnomaId = oldin.shartnoma_id ?? a.shartnoma_id;
        if (a.amal === 'holat') {
          if (!a.f3_holat) throw new Error('holat: `f3_holat` majburiy.');
        } else if (Object.keys(malumot).length === 0 && !a.f3_holat) {
          throw new Error('tahrir: kamida bitta o\'zgaradigan maydon bering (raqam, sotuv_sana, sotuv_summa, nds_foiz, davr_*, izoh, f3_holat).');
        }
        // RPC holat kalitini bermasa 'qoralama' ga qaytaradi — joriy holatni saqlab qolamiz.
        qos('holat', a.f3_holat ?? oldin.holat);
      }
      if (!shartnomaId) throw new Error(`${a.amal}: shartnoma aniqlanmadi (\`shartnoma_id\`).`);
      const res = await rpcOk(m, 't2_sverka_yozuv_v1', {
        p_actor_id: aktor, p_kompaniya_id: a.kompaniya_id, p_shartnoma_id: shartnomaId, p_tur: 'f3_sotuv',
        p_yozuv_id: a.amal === 'yarat' ? null : a.forma3_id,
        p_kutilgan_versiya: a.amal === 'yarat' ? null : (a.kutilgan_versiya ?? oldin!.versiya),
        p_malumot: malumot, p_operation_id: op,
      }, aktor);
      const keyin = res.id != null ? await f3Ol(m, a.kompaniya_id, Number(res.id)).catch(() => null) : null;
      return { amal: a.amal, shartnoma_id: shartnomaId, ...(oldin ? { oldin } : {}), keyin, natija: res };
    });
  },
});

// ───────────────────────────── 2. zakazchik_tolov ─────────────────────────────

export const zakazchikTolov = tool({
  nom: 'zakazchik_tolov',
  tavsif: 'Buyurtmachi to\'lov xabari (`dry_run:true` standart): `yoz` — buyurtmachi kompaniya (kompaniya_id = to\'lovchi) pudratchi obyekti bo\'yicha to\'lov xabari yozadi '
    + '(obyekt_id, summa >0, sana, ixtiyoriy forma3_id/hujjat_raqam/izoh; `t2_zakazchik_tolov_yoz_v1`); `bekor` — xabarni bekor qilish (`id`); '
    + '`qaror` — oluvchi (pudratchi) kompaniya xabarni `tasdiq` yoki `rad` (rad uchun izoh ≥3 belgi) qiladi; tasdiq to\'lovni daftarga yozadi (`t2_tomon_tolov_qaror_v1`).',
  kirish: {
    amal: z.enum(['yoz', 'bekor', 'qaror']),
    kompaniya_id: kompS.describe('yoz/bekor: to\'lovchi; qaror: oluvchi kompaniya'),
    obyekt_id: obyektIdS.optional(),
    forma3_id: z.number().int().positive().optional(),
    summa: z.number().positive().optional(),
    sana: sanaS.optional(),
    hujjat_raqam: z.string().max(100).optional(),
    izoh: z.string().max(1000).optional(),
    id: z.number().int().positive().optional().describe('bekor/qaror: t2_tomon_tolov.id'),
    qaror: z.enum(['tasdiq', 'rad']).optional(),
    operation_id: opS,
    dry_run: dryRunT,
  },
  yozadi: true,
  bajar: async (a, mu) => {
    const aktor = mu.aktorKerak();
    const dry = quruq(a.dry_run);
    const op = a.operation_id ?? randomUUID();
    return mu.yozish({ tool: 'zakazchik_tolov', args: a, dryRun: dry, obyektId: null, snapshot: false, izoh: a.amal }, async (m) => {
      doiraTekshir(mu, a.kompaniya_id);
      if (a.amal === 'yoz') {
        if (!a.obyekt_id || a.summa == null || !a.sana) throw new Error('yoz: `obyekt_id`, `summa` (>0) va `sana` majburiy.');
        const res = await rpcOk(m, 't2_zakazchik_tolov_yoz_v1', {
          p_actor_id: aktor, p_kompaniya_id: a.kompaniya_id, p_obyekt_id: a.obyekt_id, p_forma3_id: a.forma3_id ?? null, p_summa: a.summa, p_sana: a.sana,
          p_hujjat_raqam: a.hujjat_raqam ?? null, p_izoh: a.izoh ?? null, p_operation_id: op,
        }, aktor);
        return { amal: a.amal, natija: res };
      }
      if (!a.id) throw new Error(`${a.amal}: \`id\` (t2_tomon_tolov.id) majburiy.`);
      if (a.amal === 'bekor') {
        const res = await rpcOk(m, 't2_zakazchik_tolov_bekor_v1', { p_actor_id: aktor, p_kompaniya_id: a.kompaniya_id, p_id: a.id }, aktor);
        return { amal: a.amal, id: a.id, natija: res };
      }
      if (!a.qaror) throw new Error('qaror: `qaror` (tasdiq | rad) majburiy.');
      const res = await rpcOk(m, 't2_tomon_tolov_qaror_v1', { p_actor_id: aktor, p_kompaniya_id: a.kompaniya_id, p_id: a.id, p_qaror: a.qaror, p_izoh: a.izoh ?? null }, aktor);
      return { amal: a.amal, id: a.id, natija: res };
    });
  },
});

// ───────────────────────────── 3. forma3_boshqar ─────────────────────────────

export const forma3Boshqar = tool({
  nom: 'forma3_boshqar',
  tavsif: 'F-3 (t2_forma3) yordamchi holatlari (`dry_run:true` standart): `esf_holat` — elektron schyot-faktura holati (esf_holat: tayyor | yuborildi | qabul | rad | null; ixtiyoriy esf_tashqi_id; '
    + 'rol boss/rahbar/bugalter); `qoida` — qoida manbasini belgilash (qoida_manba matn: shablon + shartnoma paketi havolasi; faqat boss).',
  kirish: {
    amal: z.enum(['esf_holat', 'qoida']),
    kompaniya_id: kompS,
    forma3_id: z.number().int().positive(),
    esf_holat: z.enum(['tayyor', 'yuborildi', 'qabul', 'rad']).nullable().optional(),
    esf_tashqi_id: z.string().max(128).optional(),
    qoida_manba: z.string().max(1000).optional(),
    operation_id: opS,
    dry_run: dryRunT,
  },
  yozadi: true,
  bajar: async (a, mu) => {
    const aktor = mu.aktorKerak();
    const dry = quruq(a.dry_run);
    const op = a.operation_id ?? randomUUID();
    return mu.yozish({ tool: 'forma3_boshqar', args: a, dryRun: dry, obyektId: null, snapshot: false, izoh: `${a.amal} F-3 #${a.forma3_id}` }, async (m) => {
      doiraTekshir(mu, a.kompaniya_id);
      await azoTekshir(m, a.kompaniya_id, aktor);
      const oldin = await f3Ol(m, a.kompaniya_id, a.forma3_id);
      if (a.amal === 'esf_holat') {
        if (a.esf_holat === undefined) throw new Error('esf_holat: `esf_holat` majburiy (null — tozalash).');
        const res = await rpcOk(m, 't2_forma3_esf_holat_v1', { p_actor_id: aktor, p_forma3_id: a.forma3_id, p_holat: a.esf_holat, p_tashqi_id: a.esf_tashqi_id ?? null }, aktor);
        return { amal: a.amal, forma3_id: a.forma3_id, oldin: { holat: oldin.holat, versiya: oldin.versiya }, natija: res };
      }
      if (!a.qoida_manba?.trim()) throw new Error('qoida: `qoida_manba` majburiy (tasdiqlangan shablon + shartnoma paketi havolasi).');
      const res = await rpcOk(m, 't2_forma3_qoida_belgila_v1', { p_forma3_id: a.forma3_id, p_actor_id: aktor, p_qoida_manba: a.qoida_manba, p_operation_id: op }, aktor);
      return { amal: a.amal, forma3_id: a.forma3_id, oldin: { holat: oldin.holat, versiya: oldin.versiya }, natija: res };
    });
  },
});

// ───────────────────────────── 4. tolov_zanjir ─────────────────────────────

/**
 * Q-Z1 (egasi 22.12.2026): F-3 sotuvi yo'q buyurtmachi shartnomasida qarz NOMA'LUM (0 ham, `0 - to'lov` manfiy son ham emas).
 * Yangi server (20270212014000) `qarz_qqs_bilan: null` + `qarz_sabab: 'F3_YOQ'` beradi; eski server `qarz_qqs_bilan = -to'lov` beradi —
 * `f3_soni = 0` (server sanog'i, aynan shu ta'rif) bo'lsa shu yerda NULL + sabab qilinadi. Boshqa maydonlar (to'lov, avans) o'zgarmaydi; qayta hisob yo'q.
 */
export function zanjirQarzNomalum<T>(natija: T): T {
  if (!natija || typeof natija !== 'object' || !Array.isArray((natija as { yuqori?: unknown }).yuqori)) return natija;
  const n = natija as T & { yuqori: unknown[] };
  return {
    ...n,
    yuqori: n.yuqori.map((r) => {
      if (!r || typeof r !== 'object') return r;
      const q = r as Record<string, unknown>;
      const f3Yoq = q.qarz_sabab === 'F3_YOQ' || (q.yonalish === 'debitor' && q.f3_soni != null && Number(q.f3_soni) === 0);
      return f3Yoq ? { ...q, qarz_qqs_bilan: null, qarz_sabab: 'F3_YOQ', qarz_izoh: 'noma\'lum: F-3 sotuvi yo\'q (to\'lov/avans alohida ko\'rinadi)' } : q;
    }),
  };
}

export const tolovZanjir = tool({
  nom: 'tolov_zanjir',
  tavsif: 'To\'lov zanjiri (yuqori buyurtmachi → pudratchi → sub: F-2, F-3, to\'lov, avans zachyoti) `amal:"zanjir"` (`t2_tolov_zanjir_v1`, obyekt_id yoki shartnoma_id bilan toraytiring) '
    + 'va retention holati `amal:"retention"` (`t2_retention_holat_v1`). Faqat o\'qish.',
  kirish: {
    amal: z.enum(['zanjir', 'retention']).optional().describe('standart: zanjir'),
    kompaniya_id: kompS,
    obyekt_id: obyektIdS.optional(),
    shartnoma_id: z.number().int().positive().optional(),
  },
  yozadi: false,
  bajar: async (a, mu) => mu.oqish(async (m) => {
    const aktor = mu.aktorKerak();
    doiraTekshir(mu, a.kompaniya_id);
    await azoTekshir(m, a.kompaniya_id, aktor);
    if ((a.amal ?? 'zanjir') === 'retention') {
      return { amal: 'retention', natija: await rpcOk(m, 't2_retention_holat_v1', { p_kompaniya_id: a.kompaniya_id, p_actor_id: aktor, p_shartnoma_id: a.shartnoma_id ?? null }, aktor) };
    }
    return { amal: 'zanjir', natija: zanjirQarzNomalum(await rpcOk(m, 't2_tolov_zanjir_v1', { p_kompaniya_id: a.kompaniya_id, p_actor_id: aktor, p_obyekt_id: a.obyekt_id ?? null, p_shartnoma_id: a.shartnoma_id ?? null }, aktor)) };
  }, { sqlTimeoutMs: 30_000 }),
});

export const MOLIYA_F3_TOOLLAR = [f3Sotuv, zakazchikTolov, forma3Boshqar, tolovZanjir];
