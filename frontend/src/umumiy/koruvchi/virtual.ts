/** Katta ro'yxatni virtual chizish hisobi (jadval qatorlari/ustunlari, PDF sahifalari). */

/** O'lchamlardan boshlanish nuqtalari: natija uzunligi n+1, oxirgisi — jami. */
export function joylar(olcham: ArrayLike<number>, koef = 1, oraliq = 0): Float64Array {
  const y = new Float64Array(olcham.length + 1);
  for (let i = 0; i < olcham.length; i++) y[i + 1] = y[i] + olcham[i] * koef + oraliq;
  return y;
}

/** `nuqta` qaysi elementga tushadi (ikkilik qidiruv). */
export function indeksTop(y: ArrayLike<number>, nuqta: number): number {
  let a = 0, b = y.length - 2;
  if (b < 0) return 0;
  while (a < b) {
    const m = (a + b + 1) >> 1;
    if (y[m] <= nuqta) a = m; else b = m - 1;
  }
  return a;
}

/** Ko'rinadigan [birinchi, oxirgi] indekslar, `zaxira` bilan. Bo'sh ro'yxatda [0, -1]. */
export function oraliqTop(y: ArrayLike<number>, scroll: number, balandlik: number, zaxira = 0): [number, number] {
  const n = y.length - 1;
  if (n <= 0) return [0, -1];
  return [Math.max(0, indeksTop(y, scroll) - zaxira), Math.min(n - 1, indeksTop(y, scroll + balandlik) + zaxira)];
}

export const chegarala = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Masshtab o'zgarganda `p` (oynadagi nuqta) ostidagi joy o'sha yerda qolishi uchun yangi scroll. */
export const langarScroll = (scroll: number, p: number, eski: number, yangi: number) => Math.max(0, (scroll + p) * (yangi / eski) - p);
