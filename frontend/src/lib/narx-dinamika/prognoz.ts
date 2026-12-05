/**
 * NARX DINAMIKASI F6 — resurs narxi PROGNOZI (oddiy chiziqli trend). Sof funksiya (DOM/fetch yo'q).
 * Kirish: t2_narx_davr oylik agregatlari (SQL: t2_narx_davr_v1). Prognoz HECH QACHON `fakt` sifatida saqlanmaydi, yorlig'i doim «PROGNOZ».
 * Kamida 3 ta OYLIK nuqta bo'lmasa prognoz YO'Q (taxmin qilinmaydi). Manfiy/nol narx — prognoz YO'Q (ishonchsiz trend).
 */
export const PROGNOZ_YORLIQ = 'PROGNOZ' as const;
/** Lead qarori (F6 topshirig'i): kamida 3 ta oylik nuqta. */
export const PROGNOZ_MIN_OY = 3;

export interface DavrNuqta { oy: string; ortacha_narx: number; n?: number }
export type PrognozSabab = 'KAM_NUQTA' | 'TUGASH_NOTOGRI' | 'TUGASH_OTGAN' | 'TREND_MANFIY';
export interface PrognozNatija {
  ok: true;
  yorliq: typeof PROGNOZ_YORLIQ;
  /** Tugash oyi uchun trend qiymati (QQS siz, birlikka). */
  narx: number;
  /** Oyiga o'zgarish (so'm/birlik). */
  qiyaOy: number;
  oySoni: number;
  dan: string;
  oxirgi: string;
  tugash: string;
  /** Aniqlik koeffitsienti; barcha narx bir xil bo'lsa null. */
  r2: number | null;
}
export interface PrognozYoq { ok: false; sabab: PrognozSabab; oySoni: number }

const oyKalit = (s: string): { y: number; m: number } | null => {
  const t = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(String(s ?? '').trim());
  if (!t) return null;
  const y = Number(t[1]); const m = Number(t[2]);
  return m >= 1 && m <= 12 && y >= 2000 && y <= 2200 ? { y, m } : null;
};
const oyIndeks = (k: { y: number; m: number }) => k.y * 12 + (k.m - 1);
const oyMatni = (i: number) => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;

/** tugash — «YYYY-MM» yoki «YYYY-MM-DD» (loyiha tugash sanasi; tizim taxmin qilmaydi, chaqiruvchi beradi). */
export function prognozQur(nuqtalar: readonly DavrNuqta[], tugash: string): PrognozNatija | PrognozYoq {
  const xaritasi = new Map<number, number>();
  for (const p of nuqtalar) {
    const k = oyKalit(p.oy);
    if (k && typeof p.ortacha_narx === 'number' && Number.isFinite(p.ortacha_narx) && p.ortacha_narx > 0) xaritasi.set(oyIndeks(k), p.ortacha_narx);
  }
  const xs = [...xaritasi.keys()].sort((a, b) => a - b);
  if (xs.length < PROGNOZ_MIN_OY) return { ok: false, sabab: 'KAM_NUQTA', oySoni: xs.length };
  const t = oyKalit(tugash);
  if (!t) return { ok: false, sabab: 'TUGASH_NOTOGRI', oySoni: xs.length };
  const tIdx = oyIndeks(t);
  const oxirgi = xs[xs.length - 1]; const birinchi = xs[0];
  if (tIdx < oxirgi) return { ok: false, sabab: 'TUGASH_OTGAN', oySoni: xs.length };
  const n = xs.length;
  const X = xs.map(x => x - birinchi); const Y = xs.map(x => xaritasi.get(x) as number);
  const mx = X.reduce((s, v) => s + v, 0) / n; const my = Y.reduce((s, v) => s + v, 0) / n;
  let sxx = 0; let sxy = 0; let syy = 0;
  for (let i = 0; i < n; i++) { sxx += (X[i] - mx) ** 2; sxy += (X[i] - mx) * (Y[i] - my); syy += (Y[i] - my) ** 2; }
  const qiya = sxx === 0 ? 0 : sxy / sxx;
  const a = my - qiya * mx;
  const narx = a + qiya * (tIdx - birinchi);
  if (!(narx > 0)) return { ok: false, sabab: 'TREND_MANFIY', oySoni: n };
  const r2 = syy === 0 || sxx === 0 ? null : (sxy * sxy) / (sxx * syy);
  return { ok: true, yorliq: PROGNOZ_YORLIQ, narx, qiyaOy: qiya, oySoni: n, dan: oyMatni(birinchi), oxirgi: oyMatni(oxirgi), tugash: oyMatni(tIdx), r2 };
}
