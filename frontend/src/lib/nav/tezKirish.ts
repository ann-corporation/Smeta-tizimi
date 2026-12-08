/**
 * «Tez kirish» (UX audit 2026-12-08, «≤3 bosish»): foydalanuvchi eng ko'p ochgan sahifalar yon menyu tepasida — 1 bosish.
 * Qolgani guruh (1) + band (2) = ≤2 bosish. Sof funksiyalar; saqlash — shu qurilmada (kalit foydalanuvchiga bog'lanadi).
 * Faqat KO'RINISH: ruxsat berilmaydi — ro'yxat doim joriy rol/modul filtridan o'tgan bandlardan olinadi.
 */
export type TezSanoq = Record<string, number>;
export const TEZ_MAX = 5;
/** Kamida shuncha ochilgan sahifa «tez» ro'yxatga tushadi (tasodifiy bosish emas). */
export const TEZ_MIN_OCHILISH = 2;
const MAX_YOZUV = 60;

export const tezKalit = (uid: number | null | undefined) => `fz-tez-kirish:${uid ?? 0}`;

/** Sahifa ochildi: sanoq +1; yozuvlar soni chegaralanadi (eng kam ochilganlari tushadi). */
export function tezYangila(s: TezSanoq, yol: string): TezSanoq {
  const n: TezSanoq = { ...s, [yol]: (s[yol] ?? 0) + 1 };
  const kalitlar = Object.keys(n);
  if (kalitlar.length <= MAX_YOZUV) return n;
  const tartib = kalitlar.sort((a, b) => n[b] - n[a]).slice(0, MAX_YOZUV);
  return Object.fromEntries(tartib.map((k) => [k, n[k]]));
}

/** Ko'rinadigan yo'llar orasidan eng ko'p ochilganlar (teng bo'lsa — menyudagi tartib). */
export function tezTop(s: TezSanoq, korinadi: readonly string[], n = TEZ_MAX): string[] {
  const tartib = new Map(korinadi.map((y, i) => [y, i]));
  return korinadi
    .filter((y) => (s[y] ?? 0) >= TEZ_MIN_OCHILISH)
    .sort((a, b) => (s[b] ?? 0) - (s[a] ?? 0) || (tartib.get(a) ?? 0) - (tartib.get(b) ?? 0))
    .slice(0, n);
}

export function tezOqi(uid: number | null | undefined): TezSanoq {
  try {
    const p = JSON.parse(localStorage.getItem(tezKalit(uid)) ?? '{}');
    return p && typeof p === 'object' ? Object.fromEntries(Object.entries(p).filter(([, v]) => typeof v === 'number')) as TezSanoq : {};
  } catch { return {}; }
}
export function tezYoz(uid: number | null | undefined, s: TezSanoq): void {
  try { localStorage.setItem(tezKalit(uid), JSON.stringify(s)); } catch { /* xotira yopiq */ }
}
