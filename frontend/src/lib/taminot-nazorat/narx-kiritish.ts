/**
 * NARX KIRITISH — «bir marta kirit»: narxsiz kirimlar guruhi (material + ta'minotchi + oy) va Excel'dan kelgan narxlarni kirimlarga moslash.
 * Sof funksiyalar. Yozish: api/t2-taminot-nazorat.ts (narx_paket). QQS bilan narx yagona stavka bilan (narxSizga) QQS siz ga keltiriladi
 * va foydalanuvchiga yozishdan OLDIN ko'rsatiladi; QQS holati tanlanmagan narx qabul qilinmaydi.
 */
import { bol2 } from '../hisob-yadro';
import { narxSizga, narxSoni, type NarxRejim } from '../ombor-moslash/narx';
import { guruhla, materialKaliti, taminotchiKaliti, type Kirim } from './hisob';
import { oyi } from './statistika';

export type NarxsizGuruh = { kalit: string; nomi: string; birligi: string; taminotchi: string | null; oy: string; idlar: number[]; miqdor: number | null };

/** Narxi yo'q kirimlar: material + ta'minotchi + oy. Miqdor noma'lum kirim bo'lsa guruh miqdori ham noma'lum. Ko'p kirimli guruh tepada. */
export function narxsizGuruhlar(kirimlar: readonly Kirim[]): NarxsizGuruh[] {
  const g = guruhla(kirimlar.filter((x) => x.narx == null), (x) => {
    const m = materialKaliti(x.nomi, x.birligi);
    return m ? `${m}|${taminotchiKaliti(x.taminotchi) ?? ''}|${oyi(x.sana)}` : null;
  });
  return [...g.entries()].map(([kalit, xs]) => ({
    kalit, nomi: xs[0].nomi, birligi: xs[0].birligi, taminotchi: xs[0].taminotchi, oy: oyi(xs[0].sana), idlar: xs.map((x) => x.id),
    miqdor: xs.every((x) => x.miqdor != null) ? Math.round(xs.reduce((s, x) => s + x.miqdor!, 0) * 1e6) / 1e6 : null,
  })).sort((a, b) => b.idlar.length - a.idlar.length || b.oy.localeCompare(a.oy) || a.nomi.localeCompare(b.nomi));
}

/** Qator summasidan birlik narxi (2 xonagacha yaxlit). Miqdor yoki summa yaroqsiz — null. */
export const summadanNarx = (summa: number | null, miqdor: number | null): number | null => {
  if (summa == null || miqdor == null || !(summa > 0) || !(miqdor > 0)) return null;
  const n = bol2(summa, miqdor);
  return n > 0 ? n : null;
};

/** Narxning QQS holati: foydalanuvchi aytadi, tizim taxmin qilmaydi. */
export type NdsTanlov = NarxRejim | 'nomalum';
export type NarxQiymat = { narx: number; nds_holati: 'nds_siz' | 'nds_bilan' | 'nomalum'; narx_xom: number | null };
export type Moslik = 'aniq' | 'oyna' | 'tasdiqlangan';
export type NarxYozuv = NarxQiymat & { harakat_id: number; moslik: Moslik; asl_nom?: string | null };
export type HujjatYozuv = NarxQiymat & { nom: string; birlik: string; sana: string; postavshik: string | null; asl_nom: string | null; moslik: Moslik };
/** Foydalanuvchi narxi -> yoziladigan qiymat: QQS bilan bo'lsa QQS siz ga keltiriladi va xom qiymat ham saqlanadi. Yaroqsiz — null. */
export function narxQiymati(narx: number | null, nds: NdsTanlov): NarxQiymat | null {
  const siz = narxSizga(narx, nds === 'bilan' ? 'bilan' : 'siz');
  if (siz == null || !(siz > 0) || siz > 1e12) return null;
  return { narx: siz, nds_holati: nds === 'bilan' ? 'nds_bilan' : nds === 'siz' ? 'nds_siz' : 'nomalum', narx_xom: nds === 'bilan' ? narx : null };
}

/* ───── Excel ───── */
export type ExcelNarx = { qator: number; kod: string | null; nomi: string; birligi: string; sana: string | null; taminotchi: string | null; narx: number; hujjat: string | null; /** Faqat har kirim bo'yicha hisobotda (sana + hujjat + miqdor ustunlari). */ miqdor?: number | null };
export type ExcelOqish = { qatorlar: ExcelNarx[]; xatolar: { qator: number; kod: 'NOM_YOQ' | 'BIRLIK_YOQ' | 'NARX_YOQ' | 'SANA_XATO' }[]; sarlavha: 'topildi' | 'topilmadi' };
type Ustun = 'kod' | 'nomi' | 'birligi' | 'sana' | 'taminotchi' | 'narx' | 'summa' | 'miqdor' | 'hujjat';
const SARLAVHA: readonly [Ustun, RegExp][] = [
  ['kod', /^(код|kod|артикул|code)$/i],
  ['summa', /сумм|summa|стоимост|jami|жами/i], ['narx', /цен|narx|нарх|price/i], ['miqdor', /кол-?во|колич|miqdor|миқдор|микдор|hajm|qty/i],
  ['birligi', /ед\.?\s*изм|единиц|birlik|бирлик|unit|o['‘’ʻ]?lchov/i], ['sana', /дата|sana|сана|date/i], ['taminotchi', /постав|yetkazuv|ta['‘’ʻ]?minotchi|таъминотчи|supplier|контрагент|kontragent/i],
  ['hujjat', /накладн|с\/?ф|счет|счёт|фактур|faktura|hujjat|ҳужжат|документ|№\s*\S/i], ['nomi', /наимен|материал|material|nomi|номи|товар|tovar|name/i],
];
const matn = (v: unknown): string => (v == null ? '' : String(v)).replace(/\s+/g, ' ').trim();
const SANA = /^(\d{4})-(\d{2})-(\d{2})|^(\d{1,2})[./](\d{1,2})[./](\d{4}|\d{2})$/;
function sanaOl(v: unknown): string | null {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString().slice(0, 10);
  // Excel sana soni (1900 tizimi): 2009–2064 oralig'i.
  if (typeof v === 'number') return v >= 40_000 && v < 60_000 ? new Date(Math.round((Math.floor(v) - 25_569) * 86_400_000)).toISOString().slice(0, 10) : null;
  const m = SANA.exec(matn(v)); if (!m) return null;
  const [y, o, k] = m[1] ? [m[1], m[2], m[3]] : [m[6].length === 2 ? `20${m[6]}` : m[6], m[5].padStart(2, '0'), m[4].padStart(2, '0')];
  const d = new Date(`${y}-${o}-${k}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== `${y}-${o}-${k}` ? null : `${y}-${o}-${k}`;
}
const sonOl = (v: unknown): number | null => (typeof v === 'number' ? (v > 0 && Number.isFinite(v) ? v : null) : v == null || matn(v) === '' ? null : narxSoni(matn(v)));

/** Varaq qatorlari (1-qator = indeks 0) -> narxlar. Narx ustuni bo'lmasa summa / miqdor dan. Narxsiz qator jim tashlanmaydi. */
export function excelNarxOqi(varaq: readonly (readonly unknown[])[]): ExcelOqish {
  let bosh = -1; let u: Partial<Record<Ustun, number>> = {};
  for (let i = 0; i < Math.min(varaq.length, 20) && bosh < 0; i++) {
    const t: Partial<Record<Ustun, number>> = {};
    (varaq[i] ?? []).forEach((c, j) => { const s = matn(c); if (!s) return; const h = SARLAVHA.find(([k, re]) => t[k] == null && re.test(s)); if (h) t[h[0]] = j; });
    if (t.nomi != null && t.birligi != null && (t.narx != null || (t.summa != null && t.miqdor != null) || (varaq[i] ?? []).some((c) => /приход/i.test(matn(c))))) { bosh = i; u = t; }
  }
  // 1C: «Приход» ostida ikkinchi qavatda miqdor va summa. Narx ustuni bo'lmasa shulardan hisoblanadi.
  const kirimUstuni = bosh < 0 ? -1 : (varaq[bosh] ?? []).findIndex((c) => /приход|kirim|кирим/i.test(matn(c)));
  if (kirimUstuni >= 0) for (const j of [kirimUstuni, kirimUstuni + 1]) { const s = matn(varaq[bosh + 1]?.[j]); if (/кол|miqdor|миқдор/i.test(s)) u.miqdor = j; if (/сумм|summa/i.test(s)) u.summa = j; }
  if (bosh < 0) return { qatorlar: [], xatolar: [], sarlavha: 'topilmadi' };
  const out: ExcelOqish = { qatorlar: [], xatolar: [], sarlavha: 'topildi' };
  const ol = (r: readonly unknown[], k: Ustun) => (u[k] == null ? null : r[u[k]!]);
  varaq.slice(bosh + 1).forEach((r, k) => {
    const qator = bosh + k + 2;
    if (!r || r.every((c) => matn(c) === '')) return;
    const nomi = matn(ol(r, 'nomi')), birligi = matn(ol(r, 'birligi'));
    if (!nomi && !birligi) return; // sarlavha ikkinchi qavati yoki jami qatori
    const narx = sonOl(ol(r, 'narx')) ?? summadanNarx(sonOl(ol(r, 'summa')), sonOl(ol(r, 'miqdor')));
    if (!nomi) { out.xatolar.push({ qator, kod: 'NOM_YOQ' }); return; }
    if (!birligi) { out.xatolar.push({ qator, kod: 'BIRLIK_YOQ' }); return; }
    if (narx == null) { out.xatolar.push({ qator, kod: 'NARX_YOQ' }); return; }
    const sx = ol(r, 'sana'); const sana = sanaOl(sx);
    if (!sana && matn(sx)) { out.xatolar.push({ qator, kod: 'SANA_XATO' }); return; }
    out.qatorlar.push({ qator, kod: matn(ol(r, 'kod')) || null, nomi, birligi, sana, taminotchi: matn(ol(r, 'taminotchi')) || null, narx, hujjat: matn(ol(r, 'hujjat')) || null, ...(u.hujjat != null && u.sana != null && u.miqdor != null ? { miqdor: sonOl(ol(r, 'miqdor')) } : {}) });
  });
  return out;
}

/** 'kirim' — hisobot har kirim bo'yicha (sana, hujjat raqami, miqdor deyarli hamma qatorda); 'yigma' — material bo'yicha davr jamlanmasi. */
export const hisobotShakli = (xs: readonly ExcelNarx[]): 'kirim' | 'yigma' =>
  xs.length > 0 && xs.filter((x) => x.sana && x.hujjat && x.miqdor != null).length >= xs.length * 0.8 ? 'kirim' : 'yigma';
