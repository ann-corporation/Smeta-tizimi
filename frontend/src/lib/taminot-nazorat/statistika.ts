/**
 * TA'MINOT NAZORATI — STATISTIKA (mediana, foiz farq, oy). Bu BUXGALTERIYA HISOBI EMAS: bu yerda hech qanday summa yig'ilmaydi.
 * Pul (narx x miqdor, farq, yig'indi) faqat lib/hisob-yadro orqali — hisob.ts da. Noma'lum = null, hech qachon 0 emas.
 */

/** Mediana: toq sonda — o'rtadagisi, juft sonda — o'rtadagi ikkitasining o'rtachasi. Bo'sh ro'yxat — null. */
export function mediana(xs: readonly number[]): number | null {
  const s = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!s.length) return null;
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** `a` asosdan necha foiz farq qiladi (+ yuqori, - past). Asos noma'lum yoki musbat emas — null. */
export function foizFarq(a: number | null | undefined, asos: number | null | undefined): number | null {
  if (a == null || asos == null || !Number.isFinite(a) || !Number.isFinite(asos) || asos <= 0) return null;
  return ((a - asos) / asos) * 100;
}

/** Oddiy o'rtacha; bo'sh ro'yxat — null. */
export function ortacha(xs: readonly number[]): number | null {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
}

/** 'YYYY-MM-DD' -> 'YYYY-MM'. */
export const oyi = (sana: string): string => sana.slice(0, 7);

/** Ikki oy orasidagi hamma oylar (ikkala chegara kiradi). */
export function oylar(dan: string, gacha: string): string[] {
  const [y0, m0] = dan.split('-').map(Number), [y1, m1] = gacha.split('-').map(Number);
  const out: string[] = [];
  for (let i = y0 * 12 + m0 - 1; i <= y1 * 12 + m1 - 1 && out.length < 600; i++) out.push(`${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`);
  return out;
}

/** Bir yil oldingi shu kun ('2026-05-10' -> '2025-05-10'); matn bo'yicha solishtirish uchun. */
export const birYilOldin = (sana: string): string => `${Number(sana.slice(0, 4)) - 1}${sana.slice(4)}`;

/** 'YYYY-MM-DD' -> chorak kaliti '2026-Q2'. */
export const choragi = (sana: string): string => `${sana.slice(0, 4)}-Q${Math.ceil(Number(sana.slice(5, 7)) / 3)}`;
/** Ikki chorak orasidagi hamma choraklar (ikkala chegara kiradi). */
export function choraklar(dan: string, gacha: string): string[] {
  const i = (c: string) => Number(c.slice(0, 4)) * 4 + Number(c.slice(6)) - 1;
  const out: string[] = [];
  for (let k = i(dan); k <= i(gacha) && out.length < 200; k++) out.push(`${Math.floor(k / 4)}-Q${(k % 4) + 1}`);
  return out;
}

export type Davr ='3' | '6' | '12' | 'hammasi';
/** Davr boshi: 12 oy = joriy oy va undan oldingi 11 oy (oyning 1-kuni). `hammasi` — null. */
export function davrBoshi(bugun: string, davr: Davr): string | null {
  if (davr === 'hammasi') return null;
  const [y, m] = bugun.split('-').map(Number);
  const i = y * 12 + (m - 1) - (Number(davr) - 1);
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}-01`;
}
