/**
 * ISH + RESURSLAR — BITTA ATOMAR BIRLIK (MCP 1-bosqich, 2026-11-30).
 *
 * Sinov F-2 da MCP «ish»ni yagona qator deb o'zgartirgan: ishni olib tashlaganda uning resurslari (rs/mat/ob, ota_id = ish)
 * F-2 da qolib summa buzilgan; norma o'zgartirilmagan (resurs hajmi norma × ish hajmi qayta hisoblanmagan); ishni resurslari bilan
 * to'g'ri bo'limga qo'shib bo'lmagan. Bu fayldagi uch tool shuni tuzatadi:
 *   ish_olib_tashla — ish va UNING BARCHA avlodlari (ota_id zanjiri) birga (F-2 qoralamadan yoki smetadan);
 *   norma_ozgartir  — resurs normasi → hajm = norma × ish hajmi (F-2 qoralama qatlamida; qo'shimcha/zamena qatorlari smetada ham);
 *   ish_qosh        — ish + resurslari (normativ/smetadagi mavjud ishdan nusxa) to'g'ri bo'lim (rz) ostiga, bog'liq qatordan keyin.
 * Hammasi: dry_run STANDART true (server RPC bilan, ROLLBACK), javobda summa OLDIN/KEYIN faqat server yadrosidan
 * (t2_akt_summa_paket_v1 — F-2; _t2_summa_paket_v1 — smeta), snapshot (Muhit.yozish) va baza auditi. Tasdiqlangan/yuborilgan F-2 ga tegilmaydi.
 */
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Mijoz } from '../db';
import { son } from '../format';
import { blSumma, stornomi, uuidHosila, xatoIzoh, y2, y6, qoshimchaTaxmin } from '../ish-oqimi';
import { obyektBormi, serverPaket } from '../malumot';
import { avlodlar } from '../pto';
import { obyektIdS, tool } from '../tool';
import { aktOl, dryRunT, KAT, mumkinOl, opS, qisqa, quruq, rpcOk, sanaS } from './ish-oqimi';
import { f2TahrirYadro } from './ish-oqimi';
import { ishOchirYadro } from './pto';

// ───────────────────────────── umumiy ─────────────────────────────

export type SummaJuft = { ustamasiz: number | null; ustamali: number | null; qqs: number | null; qqs_bilan: number | null; narxsiz_soni: number | null };
export type SummaFarq = { oldin: SummaJuft | null; keyin: SummaJuft | null; farq: { ustamasiz: number | null; ustamali: number | null; qqs_bilan: number | null } | null };

const r2 = (x: number | null) => (x == null ? null : y2(x));
const ayir = (a: number | null | undefined, b: number | null | undefined) => (a == null || b == null ? null : y2(b - a));

/** F-2 (akt) jami — FAQAT server yadrosidan: t2_akt_summa_paket_v1 (akt o'z podvali, svod/yaxlit). */
export async function aktSummaServer(m: Mijoz, aktId: number, aktor: number): Promise<SummaJuft> {
  const j = (await m.query<{ j: { ok?: boolean; code?: string; paket?: Record<string, unknown> } | null }>('select public.t2_akt_summa_paket_v1($1, $2) as j', [aktId, aktor])).rows[0]?.j;
  if (!j || j.ok === false || !j.paket) throw new Error(`t2_akt_summa_paket_v1: ${xatoIzoh(j ?? 'javob yo\'q')}`);
  const p = j.paket;
  return { ustamasiz: r2(son(p.ustamasiz)), ustamali: r2(son(p.ustamali)), qqs: r2(son(p.qqs)), qqs_bilan: r2(son(p.qqs_bilan)), narxsiz_soni: son(p.narxsiz_soni) };
}

/** Smeta (joriy versiya) jami — server yadrosi `_t2_summa_paket_v1(..., 'smeta_joriy')`. */
export async function smetaSummaServer(m: Mijoz, obyektId: number): Promise<SummaJuft | null> {
  const p = await serverPaket(m, obyektId, 'smeta_joriy');
  if (!p) return null;
  return { ustamasiz: r2(p.ustamasiz), ustamali: r2(p.ustamali), qqs: p.qqs_bilan != null && p.ustamali != null ? y2(p.qqs_bilan - p.ustamali) : null, qqs_bilan: r2(p.qqs_bilan), narxsiz_soni: null };
}

export const farqQur = (oldin: SummaJuft | null, keyin: SummaJuft | null): SummaFarq => ({
  oldin, keyin,
  farq: oldin && keyin ? { ustamasiz: ayir(oldin.ustamasiz, keyin.ustamasiz), ustamali: ayir(oldin.ustamali, keyin.ustamali), qqs_bilan: ayir(oldin.qqs_bilan, keyin.qqs_bilan) } : null,
});

export type TQ = { id: number; ota_id: number | null; tur: string; kod: string | null; nom: string | null; birlik: string | null; hajm: number | null; narx: number | null; norma: number | null;
  qoshimcha: boolean | null; zamena: boolean | null; replaces_line_id: number | null; obyekt_id: number; kat: string | null; versiya: number; tartib: number | null };
export const TQ_SQL = 'id, ota_id, tur, kod, nom, birlik, hajm, narx, norma, qoshimcha, zamena, replaces_line_id, obyekt_id, kat, versiya, tartib';
export const raqamQ = (r: TQ): TQ => ({ ...r, id: Number(r.id), ota_id: r.ota_id == null ? null : Number(r.ota_id), obyekt_id: Number(r.obyekt_id), hajm: r.hajm == null ? null : Number(r.hajm), narx: r.narx == null ? null : Number(r.narx), norma: r.norma == null ? null : Number(r.norma), versiya: Number(r.versiya), tartib: r.tartib == null ? null : Number(r.tartib) });
/** Asl smeta qatori emas (qo'shimcha / zamena) — faqat shularni smeta qatlamida o'zgartirish mumkin (asl const). */
export const aslMi = (q: Pick<TQ, 'qoshimcha' | 'zamena' | 'replaces_line_id'>) => !q.qoshimcha && !q.zamena && q.replaces_line_id == null;

export async function daraxtOl(m: Mijoz, obyektId: number) {
  return (await m.query<{ id: number; ota_id: number | null; tur: string; nom: string | null }>('select id, ota_id, tur, nom from public.t2_qator where obyekt_id = $1', [obyektId])).rows
    .map((r) => ({ ...r, id: Number(r.id), ota_id: r.ota_id == null ? null : Number(r.ota_id) }));
}

export type AktQ = { qator_id: number; certified_quantity: number | null; hajm: number | null; certified_unit_price: number | null; certified_amount: number | null; raw_snapshot: Record<string, unknown> | null; manba_akt_qator_id: number | null };
export async function aktQatorlari(m: Mijoz, aktId: number): Promise<AktQ[]> {
  return (await m.query<AktQ>('select qator_id, certified_quantity, hajm, certified_unit_price, certified_amount, raw_snapshot, manba_akt_qator_id from public.t2_akt_qator where akt_id = $1 order by id', [aktId])).rows
    .map((r) => ({ ...r, qator_id: Number(r.qator_id), certified_quantity: r.certified_quantity == null ? null : Number(r.certified_quantity), hajm: r.hajm == null ? null : Number(r.hajm), certified_unit_price: r.certified_unit_price == null ? null : Number(r.certified_unit_price), certified_amount: r.certified_amount == null ? null : Number(r.certified_amount) }));
}

export function qoralamaTekshir(akt: Awaited<ReturnType<typeof aktOl>>): void {
  if (akt.tur !== 'f2') throw new Error(`Akt #${akt.id} F2 emas.`);
  if (akt.holat !== 'qoralama' || !['draft', 'rejected'].includes(akt.lifecycle_status ?? 'draft')) {
    throw new Error(`AKT_QORALAMA_EMAS — tasdiqlangan/yuborilgan F-2 ga tegilmaydi (holat ${akt.holat}/${akt.lifecycle_status}). Tuzatish — F-2 ni bekor qilib qayta tuzish yoki tuzatish hujjati.`);
  }
}

// ───────────────────────────── 1. ish_olib_tashla ─────────────────────────────

export const ishOlibTashla = tool({
  nom: 'ish_olib_tashla',
  tavsif: 'ISHNI RESURSLARI BILAN BIRGA olib tashlash (atomar: ish + uning BARCHA avlodlari ota_id zanjiri bo\'yicha). Ikki rejim: '
    + '(1) `akt_id` — F-2 QORALAMADAN: har ish va uning F-2 dagi hamma resurs qatorlari (rs/mat/ob) birga chiqariladi (bitta server chaqiruvi, qisman holat bo\'lmaydi). '
    + 'Tasdiqlangan/yuborilgan F-2 ga tegilmaydi. (2) `obyekt_id`+`sabab` — SMETADAN: faqat qo\'shilgan/zamena ish (asl smeta qatori o\'chirilmaydi — SMETA_QATORI_OZGARMAS; asl ish uchun «bajarilmadi» yoki F-2 rejimi). '
    + 'Javob: F-2/smeta summasi OLDIN → KEYIN va farq (server yadrosidan), olib tashlangan qatorlar ro\'yxati. dry_run standart — preview.',
  kirish: {
    akt_id: z.number().int().positive().optional().describe('F-2 qoralama akt (rejim 1)'),
    obyekt_id: obyektIdS.optional().describe('smeta rejimi (rejim 2) uchun'),
    ish_idlar: z.array(z.number().int().positive()).min(1).max(30).describe('ish (bl) qator idlari — resurslari avtomatik birga'),
    sabab: z.string().min(3).max(1000).optional().describe('smeta rejimida majburiy (audit)'),
    fakt_bilan: z.boolean().optional().describe('faqat smeta rejimi: sof fakt nol bo\'lmasa ham arxivlab o\'chirish (ish_ochir bilan bir xil)'),
    kutilgan_versiya: z.number().int().optional().describe('F-2 akt versiyasi (optimistik qulf)'), operation_id: opS, dry_run: dryRunT,
  },
  yozadi: true,
  bajar: async (a, mu) => {
    const aktor = mu.aktorKerak(); const dry = quruq(a.dry_run); const asos = a.operation_id ?? randomUUID();
    if ((a.akt_id == null) === (a.obyekt_id == null)) throw new Error('Aynan bittasini bering: `akt_id` (F-2 qoralama) YOKI `obyekt_id` (smeta rejimi).');
    const ishlar = [...new Set(a.ish_idlar)];

    if (a.akt_id != null) {
      const aktId = a.akt_id;
      return mu.yozish({ tool: 'ish_olib_tashla', args: a, dryRun: dry, obyektId: async (m) => (await aktOl(m, aktId)).obyekt_id, izoh: `akt #${aktId}: ish ${ishlar.join(',')}` }, async (m, ogoh) => {
        const akt = await aktOl(m, aktId);
        qoralamaTekshir(akt);
        const mavjud = await aktQatorlari(m, aktId);
        const oddiy = new Set(mavjud.filter((q) => !stornomi(q)).map((q) => q.qator_id));
        const storno = new Set(mavjud.filter((q) => stornomi(q)).map((q) => q.qator_id));
        const daraxt = await daraxtOl(m, akt.obyekt_id);
        const tur = new Map(daraxt.map((q) => [q.id, q]));
        const olib = new Set<number>();
        const ishNatija: Array<Record<string, unknown>> = [];
        for (const id of ishlar) {
          const ish = tur.get(id);
          if (!ish) throw new Error(`ish #${id} bu obyektda yo'q`);
          if (ish.tur !== 'bl') throw new Error(`#${id} ish (bl) emas (${ish.tur}) — alohida resurs uchun f2_qoralama_tahrir olib_tashla ishlating.`);
          const avlod = [...avlodlar(daraxt, id)];
          const ichida = avlod.filter((x) => oddiy.has(x));
          if (!ichida.length) throw new Error(`ish #${id} va uning resurslari F-2 #${aktId} qoralamasida yo'q.`);
          const stornoQ = avlod.filter((x) => storno.has(x));
          if (stornoQ.length) ogoh.push(`ish #${id}: ${stornoQ.length} storno qator tegilmadi (${stornoQ.slice(0, 10).join(', ')}).`);
          if (!oddiy.has(id)) ogoh.push(`ish #${id} o'zi qoralamada yo'q — faqat resurs qatorlari (${ichida.length}) chiqariladi.`);
          for (const x of ichida) olib.add(x);
          ishNatija.push({ ish_id: id, nom: qisqa(ish.nom, 60), olib_tashlandi: ichida.length, resurs_idlar: ichida.filter((x) => x !== id) });
        }
        const oldin = await aktSummaServer(m, aktId, aktor);
        const r = await f2TahrirYadro(m, aktor, { akt_id: aktId, olib_tashla: [...olib], kutilgan_versiya: a.kutilgan_versiya, operation_id: uuidHosila(asos, 'olib') });
        const keyin = await aktSummaServer(m, aktId, aktor);
        ogoh.push('F-2 «yangilash» (f2_qoralama_yangila) fakt qoldig\'i bor ishni qayta qo\'shishi mumkin — fakt qoldig\'i bo\'lsa «bajarilmadi» belgilang.');
        return {
          rejim: 'f2_qoralama', akt_id: aktId, raqam: akt.raqam, versiya: r.versiya,
          ishlar: ishNatija, olib_tashlandi_jami: olib.size, qator_soni: { oldin: r.oldin.qatorlar, keyin: r.keyin.qatorlar },
          f2_summa: farqQur(oldin, keyin), tasirlangan_qatorlar: [...olib].sort((x, y) => x - y),
        };
      });
    }

    const obyektId = a.obyekt_id!;
    if (!a.sabab) throw new Error('Smeta rejimida `sabab` majburiy.');
    const sabab = a.sabab;
    return mu.yozish({ tool: 'ish_olib_tashla', args: a, dryRun: dry, obyektId, izoh: `smeta: ish ${ishlar.join(',')}: ${sabab.slice(0, 80)}` }, async (m, ogoh) => {
      await obyektBormi(m, obyektId);
      const oldin = await smetaSummaServer(m, obyektId);
      const ishNatija: Array<Record<string, unknown>> = [];
      for (const id of ishlar) {
        const r = await ishOchirYadro(m, ogoh, aktor, { obyekt_id: obyektId, qator_id: id, sabab, fakt_bilan: a.fakt_bilan, operation_id: uuidHosila(asos, `ish${id}`) });
        ishNatija.push({ ish_id: id, ...r });
      }
      const keyin = await smetaSummaServer(m, obyektId);
      return { rejim: 'smeta', obyekt_id: obyektId, ishlar: ishNatija, smeta_summa: farqQur(oldin, keyin) };
    });
  },
});

// ───────────────────────────── 2. norma_ozgartir ─────────────────────────────

export const normaOzgartir = tool({
  nom: 'norma_ozgartir',
  tavsif: 'ISH RESURSI NORMASINI o\'zgartirish: resurs hajmi = yangi norma × ISH hajmi qayta hisoblanadi (narx o\'zgarmaydi, summa = hajm × narx). '
    + '`akt_id` — F-2 QORALAMA qatlami (asl smeta qatori o\'zgarmaydi; F-2 dagi hajm qo\'lda-tahrir belgisi bilan saqlanadi — «yangilash» uni smeta normasiga qaytarmaydi). '
    + '`smeta_qatlam:true` — smeta qatlami: faqat qo\'shimcha/zamena qatorlari (asl smeta qatori const — o\'zgarmaydi, ro\'yxatda ko\'rsatiladi). Kamida bittasi kerak. '
    + 'Resurs shu ishning bevosita bolasi (ota_id = ish) bo\'lishi shart. Javob: har resurs norma/hajm oldin→keyin, F-2/smeta summasi OLDIN → KEYIN (server yadrosi).',
  kirish: {
    ish_qator_id: z.number().int().positive().describe('ish (bl) qator id'),
    resurslar: z.array(z.object({ qator_id: z.number().int().positive(), norma: z.number().positive() })).min(1).max(60).describe('[{qator_id: resurs, norma: yangi norma (ish birligiga)}]'),
    akt_id: z.number().int().positive().optional().describe('F-2 qoralama (F-2 qatlami)'),
    ish_f2_hajm: z.number().refine((v) => v !== 0, 'hajm 0 bo\'lmasin').optional().describe('ish F-2 dagi hajmi (berilmasa — F-2 qatoridan)'),
    smeta_qatlam: z.boolean().optional().describe('qo\'shimcha/zamena qatorlari smetada ham o\'zgarsin (asl — yo\'q)'),
    sabab: z.string().min(3).max(1000), kutilgan_versiya: z.number().int().optional(), operation_id: opS, dry_run: dryRunT,
  },
  yozadi: true,
  bajar: async (a, mu) => {
    const aktor = mu.aktorKerak(); const dry = quruq(a.dry_run); const asos = a.operation_id ?? randomUUID();
    if (a.akt_id == null && !a.smeta_qatlam) throw new Error('Qatlamni tanlang: `akt_id` (F-2 qoralama) va/yoki `smeta_qatlam:true`.');
    const idlar = a.resurslar.map((r) => r.qator_id);
    if (new Set(idlar).size !== idlar.length) throw new Error('resurslar ro\'yxatida takror qator_id bor.');
    return mu.yozish({
      tool: 'norma_ozgartir', args: a, dryRun: dry, izoh: `ish #${a.ish_qator_id}: ${a.sabab.slice(0, 80)}`,
      obyektId: async (m) => {
        const o = (await m.query<{ obyekt_id: number }>('select obyekt_id from public.t2_qator where id = $1', [a.ish_qator_id])).rows[0];
        if (!o) throw new Error(`ish #${a.ish_qator_id} topilmadi`);
        return Number(o.obyekt_id);
      },
    }, async (m, ogoh) => {
      const ish = (await m.query<TQ>(`select ${TQ_SQL} from public.t2_qator where id = $1`, [a.ish_qator_id])).rows.map(raqamQ)[0];
      if (!ish) throw new Error(`ish #${a.ish_qator_id} topilmadi`);
      if (ish.tur !== 'bl') throw new Error(`#${ish.id} ish (bl) emas (${ish.tur}).`);
      const res = (await m.query<TQ>(`select ${TQ_SQL} from public.t2_qator where id = any($1::bigint[]) and obyekt_id = $2`, [idlar, ish.obyekt_id])).rows.map(raqamQ);
      const resXar = new Map(res.map((r) => [r.id, r]));
      for (const r of a.resurslar) {
        const q = resXar.get(r.qator_id);
        if (!q) throw new Error(`resurs #${r.qator_id} bu obyektda yo'q`);
        if (!['rs', 'mat', 'ob'].includes(q.tur)) throw new Error(`#${q.id} resurs emas (${q.tur}).`);
        if (q.ota_id !== ish.id) throw new Error(`resurs #${q.id} ish #${ish.id} ning bolasi emas (ota_id=${q.ota_id}) — norma faqat o'z ishining resursida o'zgaradi.`);
      }
      const natija: Record<string, unknown> = { ish: { qator_id: ish.id, nom: qisqa(ish.nom, 60), birlik: ish.birlik } };
      const qatorlar = new Map<number, Record<string, unknown>>(a.resurslar.map((r) => { const q = resXar.get(r.qator_id)!; return [r.qator_id, { qator_id: r.qator_id, nom: qisqa(q.nom, 50), norma: [q.norma, r.norma] }]; }));
      const tasir = new Set<number>();

      if (a.akt_id != null) {
        const akt = await aktOl(m, a.akt_id);
        qoralamaTekshir(akt);
        if (akt.obyekt_id !== ish.obyekt_id) throw new Error(`akt #${akt.id} boshqa obyektniki (#${akt.obyekt_id}).`);
        const mavjud = (await aktQatorlari(m, akt.id)).filter((q) => !stornomi(q));
        const aq = new Map(mavjud.map((q) => [q.qator_id, q]));
        const ishQ = aq.get(ish.id);
        const ishHajm = a.ish_f2_hajm ?? (ishQ ? Number(ishQ.certified_quantity ?? ishQ.hajm) : null);
        if (ishHajm == null || !Number.isFinite(ishHajm)) throw new Error(`ish #${ish.id} F-2 #${akt.id} qoralamasida yo'q — \`ish_f2_hajm\` bering yoki avval ishni F-2 ga qo'shing.`);
        const yoq = a.resurslar.filter((r) => !aq.has(r.qator_id)).map((r) => r.qator_id);
        if (yoq.length) throw new Error(`resurs(lar) F-2 #${akt.id} qoralamasida yo'q: ${yoq.join(', ')} — avval f2_qoralama_tahrir qosh_mumkindan bilan qo'shing.`);
        const ozgartir = a.resurslar.map((r) => ({ qator_id: r.qator_id, hajm: y6(r.norma * ishHajm) }));
        const oldin = await aktSummaServer(m, akt.id, aktor);
        await f2TahrirYadro(m, aktor, { akt_id: akt.id, ozgartir, kutilgan_versiya: a.kutilgan_versiya, operation_id: uuidHosila(asos, 'f2') });
        const keyin = await aktSummaServer(m, akt.id, aktor);
        for (const o of ozgartir) {
          const eski = aq.get(o.qator_id)!;
          Object.assign(qatorlar.get(o.qator_id)!, { f2_hajm: [Number(eski.certified_quantity ?? eski.hajm), o.hajm] });
          tasir.add(o.qator_id);
        }
        Object.assign(natija, { akt_id: akt.id, raqam: akt.raqam, ish_f2_hajm: ishHajm, f2_summa: farqQur(oldin, keyin) });
        ogoh.push('F-2 qatlami: asl smeta qatori o\'zgarmadi; qoralamadagi hajm qo\'lda-tahrir belgisi bilan saqlandi.');
      }

      if (a.smeta_qatlam) {
        if (ish.hajm == null) throw new Error(`ish #${ish.id} smeta hajmi yo'q — smeta qatlamida norma hisoblab bo'lmaydi.`);
        const oldin = await smetaSummaServer(m, ish.obyekt_id);
        const asl: number[] = []; const yangilandi: number[] = [];
        for (const r of a.resurslar) {
          const q = resXar.get(r.qator_id)!;
          if (aslMi(q)) { asl.push(q.id); continue; }
          const hajm = y6(r.norma * ish.hajm);
          const summa = q.narx == null ? null : y2(hajm * q.narx);
          await m.query('update public.t2_qator set norma = $1, hajm = $2, summa = $3 where id = $4 and obyekt_id = $5', [r.norma, hajm, summa, q.id, ish.obyekt_id]);
          Object.assign(qatorlar.get(q.id)!, { smeta_hajm: [q.hajm, hajm], smeta_summa: [q.hajm != null && q.narx != null ? y2(q.hajm * q.narx) : null, summa] });
          yangilandi.push(q.id); tasir.add(q.id);
        }
        if (yangilandi.length && !aslMi(ish)) {
          const bolalar = (await m.query<{ summa: number | null }>(`select summa from public.t2_qator where ota_id = $1 and tur in ('rs','mat','ob')`, [ish.id])).rows.map((x) => ({ summa: x.summa == null ? null : Number(x.summa) }));
          await m.query('update public.t2_qator set summa = $1 where id = $2', [blSumma(bolalar), ish.id]);
          tasir.add(ish.id);
        }
        if (asl.length) ogoh.push(`ASL SMETA CONST: ${asl.length} ta asl resurs smeta qatlamida o'zgarmadi (${asl.join(', ')}) — o'zgarish F-2 qatlamida (\`akt_id\`).`);
        const keyin = await smetaSummaServer(m, ish.obyekt_id);
        Object.assign(natija, { smeta_summa: farqQur(oldin, keyin), smeta_asl_ozgarmadi: asl });
      }
      return { ...natija, resurslar: [...qatorlar.values()], tasirlangan_qatorlar: [...tasir].sort((x, y) => x - y) };
    });
  },
});

// ───────────────────────────── 3. ish_qosh ─────────────────────────────

const resursQ = z.object({
  nom: z.string().min(1).max(1000), birlik: z.string().min(1).max(50), kat: z.enum(KAT).optional(), norma: z.number().positive().optional(), hajm: z.number().positive().optional(),
  narx: z.number().min(0).optional(), narx_manba: z.string().max(40).optional(), kod: z.string().max(100).optional(),
});

export const ishQosh = tool({
  nom: 'ish_qosh',
  tavsif: 'ISHNI RESURSLARI BILAN BIRGA qo\'shish (atomar, t2_ish_abc_saqla_v1 additional). Ish tarkibi: `resurslar` (norma — ish birligiga) YOKI `nusxa_qator_id` — smetadagi mavjud ish (bl) tarkibidan nusxa '
    + '(normativ/variantlarni `normativ_qidir tur:"ish"` bilan toping — natijadagi qator_id shu yerga). To\'g\'ri bo\'lim: `bolim_id` (rz) YOKI `keyin_qator_id` (bog\'liq qator — yangi ish shu qator tarkibidan KEYIN, o\'sha bo\'lim ostida); '
    + 'ikkalasi ham yo\'q bo\'lsa rad (smeta tashqarisiga tashlanmaydi). Ixtiyoriy `akt_id`+`fakt_hajm`: fakt yoziladi va ish F-2 qoralamasiga ham qo\'shiladi. '
    + 'Ustuvorlik: avval mavjud smeta normasi → zamena → oxirgi chora qo\'shimcha ish. `sabab` majburiy. Javob: smeta (va F-2) summasi OLDIN → KEYIN (server yadrosi).',
  kirish: {
    obyekt_id: obyektIdS,
    bolim_id: z.number().int().positive().optional().describe('rz (bo\'lim) qator id'),
    keyin_qator_id: z.number().int().positive().optional().describe('shu qatordan (ish yoki uning resursi) keyin qo\'yiladi; bo\'lim — uning bo\'limi'),
    ish: z.object({ hajm: z.number().positive(), nom: z.string().min(1).max(1000).optional(), birlik: z.string().min(1).max(50).optional(), kod: z.string().max(100).optional() }),
    nusxa_qator_id: z.number().int().positive().optional().describe('mavjud ish (bl) — nom/birlik/kod va resurs tarkibi nusxalanadi (hajmlar ish hajmiga moslab)'),
    resurslar: z.array(resursQ).max(60).optional().describe('berilsa nusxa tarkibi o\'rniga ishlatiladi'),
    akt_id: z.number().int().positive().optional().describe('F-2 qoralama — ish va resurslari unga qo\'shiladi (fakt_hajm majburiy)'),
    fakt_hajm: z.number().positive().optional(), sana: sanaS.optional(),
    sabab: z.string().min(3).max(1000), operation_id: opS, dry_run: dryRunT,
  },
  yozadi: true,
  bajar: async (a, mu) => {
    const aktor = mu.aktorKerak(); const dry = quruq(a.dry_run); const asos = a.operation_id ?? randomUUID();
    if (a.bolim_id == null && a.keyin_qator_id == null) throw new Error('`bolim_id` (rz) yoki `keyin_qator_id` (bog\'liq qator) kerak — ish to\'g\'ri bo\'lim ostiga qo\'shiladi.');
    if (a.nusxa_qator_id == null && (!a.ish.nom || !a.ish.birlik)) throw new Error('`ish.nom` va `ish.birlik` kerak (yoki `nusxa_qator_id` bering).');
    if (a.akt_id != null && a.fakt_hajm == null) throw new Error('`akt_id` bilan `fakt_hajm` majburiy (F-2 ga faqat fakt qoldig\'i olinadi).');
    return mu.yozish({ tool: 'ish_qosh', args: a, dryRun: dry, obyektId: a.obyekt_id, izoh: `${a.ish.nom ?? `nusxa #${a.nusxa_qator_id}`}`.slice(0, 100) }, async (m, ogoh) => {
      const ob = await obyektBormi(m, a.obyekt_id);
      const daraxt = await daraxtOl(m, a.obyekt_id);
      const byId = new Map(daraxt.map((q) => [q.id, q]));

      // 1) bo'lim (rz) va joylashuv
      let bolim = a.bolim_id ?? null; let anchorMax: number | null = null;
      if (a.keyin_qator_id != null) {
        const k = byId.get(a.keyin_qator_id);
        if (!k) throw new Error(`keyin_qator #${a.keyin_qator_id} bu obyektda yo'q`);
        let ish = k;
        if (['rs', 'mat', 'ob'].includes(k.tur) && k.ota_id != null) ish = byId.get(k.ota_id) ?? k;
        const ota = ish.tur === 'rz' ? ish.id : ish.ota_id;
        if (a.bolim_id == null) bolim = ota;
        else if (ota !== a.bolim_id) throw new Error(`keyin_qator #${k.id} bo'lim #${a.bolim_id} ostida emas (uning bo'limi #${ota}).`);
        const sub = [...avlodlar(daraxt, ish.id)];
        const t = (await m.query<{ t: number | null }>('select max(tartib) as t from public.t2_qator where id = any($1::bigint[])', [sub])).rows[0]?.t;
        anchorMax = t == null ? null : Number(t);
      }
      if (bolim == null) throw new Error('bo\'lim aniqlanmadi (keyin_qator_id bo\'limsiz qator).');
      const rz = byId.get(bolim);
      if (!rz || rz.tur !== 'rz') throw new Error(`#${bolim} bo'lim (rz) emas${rz ? ` (${rz.tur})` : ' — obyektda yo\'q'}.`);

      // 2) tarkib: nusxa yoki berilgan resurslar
      let nom = a.ish.nom; let birlik = a.ish.birlik; let kod = a.ish.kod;
      let resurslar: z.infer<typeof resursQ>[] = a.resurslar ?? [];
      let nusxaInfo: Record<string, unknown> | undefined;
      if (a.nusxa_qator_id != null) {
        const src = (await m.query<TQ & { kompaniya_id: number | null }>(`select q.${TQ_SQL.split(', ').join(', q.')}, o.kompaniya_id from public.t2_qator q join public.t2_obyekt o on o.id = q.obyekt_id where q.id = $1`, [a.nusxa_qator_id])).rows[0];
        if (!src) throw new Error(`nusxa #${a.nusxa_qator_id} topilmadi`);
        if (src.kompaniya_id != null && ob.kompaniya_id != null && Number(src.kompaniya_id) !== Number(ob.kompaniya_id)) throw new Error(`nusxa #${a.nusxa_qator_id} boshqa kompaniyada.`);
        const s = raqamQ(src);
        if (s.tur !== 'bl') throw new Error(`nusxa #${s.id} ish (bl) emas (${s.tur}).`);
        nom = nom ?? s.nom ?? undefined; birlik = birlik ?? s.birlik ?? undefined; kod = kod ?? s.kod ?? undefined;
        if (!a.resurslar) {
          const bolalar = (await m.query<TQ>(`select ${TQ_SQL} from public.t2_qator where ota_id = $1 and tur in ('rs','mat','ob') order by tartib nulls last, id`, [s.id])).rows.map(raqamQ);
          const koef = s.hajm && s.hajm > 0 ? a.ish.hajm / s.hajm : null;
          const dlist: string[] = [];
          resurslar = [];
          for (const r of bolalar.slice(0, 60)) {
            const kat = (KAT as readonly string[]).includes(r.kat ?? '') ? (r.kat as typeof KAT[number]) : undefined;
            const hajm = r.norma != null && r.norma > 0 ? undefined : (r.hajm != null && r.hajm > 0 && koef != null ? y6(r.hajm * koef) : undefined);
            if ((r.norma == null || r.norma <= 0) && hajm == null) { dlist.push(`#${r.id}`); continue; }
            resurslar.push({ nom: r.nom ?? '', birlik: r.birlik ?? '', ...(kat ? { kat } : {}), ...(r.norma != null && r.norma > 0 ? { norma: r.norma } : { hajm }), ...(r.narx != null && r.narx > 0 ? { narx: r.narx, narx_manba: 'smeta_nusxa' } : {}), ...(r.kod ? { kod: r.kod } : {}) });
          }
          if (dlist.length) ogoh.push(`nusxada normasi ham, hajmi ham yo'q resurslar tashlandi: ${dlist.join(', ')}`);
          if (bolalar.length > 60) ogoh.push('nusxa: 60 dan ortiq resurs — birinchi 60 tasi olindi.');
          if (src.obyekt_id !== a.obyekt_id) ogoh.push(`nusxa boshqa obyektdan (#${src.obyekt_id}): narxlar o'sha smetadan — kerak bo'lsa narx_tuzat bilan tekshiring.`);
        }
        nusxaInfo = { qator_id: s.id, nom: qisqa(s.nom, 60), resurs_soni: resurslar.length };
      }
      if (!nom || !birlik) throw new Error('ish nomi/birligi aniqlanmadi.');
      for (const [i, r] of resurslar.entries()) if (r.norma == null && r.hajm == null) throw new Error(`resurs ${i + 1}: norma yoki hajm kerak`);

      // 3) server chaqiruvi (dry_run — ROLLBACK)
      const oldinSmeta = await smetaSummaServer(m, a.obyekt_id);
      const aktOldin = a.akt_id != null ? await (async () => { const akt = await aktOl(m, a.akt_id!); qoralamaTekshir(akt); if (akt.obyekt_id !== a.obyekt_id) throw new Error(`akt #${akt.id} boshqa obyektniki.`); return aktSummaServer(m, akt.id, aktor); })() : null;
      const versiya = Number((await m.query<{ versiya: number }>('select versiya from public.t2_qator where id = $1', [bolim])).rows[0]?.versiya ?? 0);
      const res = await rpcOk(m, 't2_ish_abc_saqla_v1', {
        p_actor_id: aktor, p_kompaniya_id: Number(ob.kompaniya_id), p_obyekt_id: a.obyekt_id, p_command: 'additional', p_ota_qator_id: bolim,
        p_almashtirilayotgan_qator_id: null, p_ish: { nom, birlik, hajm: a.ish.hajm, ...(kod ? { kod } : {}) }, p_resurslar: resurslar,
        p_fakt_hajm: a.fakt_hajm ?? null, p_sana: a.sana ?? null, p_sabab: a.sabab, p_operation_id: uuidHosila(asos, 'ish'), p_kutilgan_versiya: versiya,
      }, aktor);
      const yangiId = res.qator_id == null ? null : Number(res.qator_id);
      const resIds = (Array.isArray(res.resurs_ids) ? res.resurs_ids : []).map(Number);
      if (yangiId == null) throw new Error('t2_ish_abc_saqla_v1: qator_id qaytmadi');

      // 4) joylashuv: bog'liq qatordan keyin (tartib)
      let joylashdi = false;
      if (anchorMax != null) {
        await m.query('update public.t2_qator set tartib = $1 where id = any($2::bigint[]) and obyekt_id = $3', [anchorMax, [yangiId, ...resIds], a.obyekt_id]);
        joylashdi = true;
      } else if (a.keyin_qator_id != null) ogoh.push('keyin_qator tartibi aniqlanmadi — ish bo\'limning oxiriga qo\'shildi.');

      // 5) F-2 qoralamaga qo'shish
      let f2: Record<string, unknown> | undefined;
      if (a.akt_id != null) {
        const nomzod = [yangiId, ...resIds];
        const bor = new Set((await mumkinOl(m, a.obyekt_id, nomzod)).rows.map((r) => r.qator_id));
        const qosh = nomzod.filter((x) => bor.has(x));
        const yoq = nomzod.filter((x) => !bor.has(x));
        if (yoq.length) ogoh.push(`F-2 ga fakt qoldig'i yo'q qatorlar o'tmadi: ${yoq.join(', ')}`);
        if (!bor.has(yangiId)) throw new Error('yangi ish F-2 ga o\'tmadi (fakt qoldig\'i yo\'q) — fakt_hajm ni tekshiring.');
        await f2TahrirYadro(m, aktor, { akt_id: a.akt_id, qosh_mumkindan: qosh, operation_id: uuidHosila(asos, 'f2') });
        f2 = { akt_id: a.akt_id, qoshildi: qosh.length, f2_summa: farqQur(aktOldin, await aktSummaServer(m, a.akt_id, aktor)) };
      }
      const keyinSmeta = await smetaSummaServer(m, a.obyekt_id);
      const t = qoshimchaTaxmin(a.ish.hajm, resurslar);
      return {
        qator_id: yangiId, resurs_ids: resIds, bolim: { id: bolim, nom: qisqa(rz.nom, 60) }, ish: { nom: qisqa(nom, 80), birlik, hajm: a.ish.hajm, ...(kod ? { kod } : {}) },
        ...(nusxaInfo ? { nusxa: nusxaInfo } : {}), ...(a.keyin_qator_id != null ? { keyin_qator_id: a.keyin_qator_id, joylashdi } : {}),
        taxmin_summa_ustamasiz: t.summa, narxsiz_resurs: t.narxsiz, smeta_summa: farqQur(oldinSmeta, keyinSmeta), ...(f2 ? { f2 } : {}),
        tasirlangan_qatorlar: [yangiId, ...resIds],
      };
    });
  },
});

export const ISH_ATOMAR_TOOLLAR = [ishOlibTashla, normaOzgartir, ishQosh];
