/**
 * hujjat-aylanish/kiritma.ts — shablon formasidagi ko'p qatorli maydonlarni tuzilgan ro'yxatga aylantirish (sof, tarmoq yo'q).
 * Ajratuvchi «;» (summada vergul kasr bo'lishi mumkin). Son o'qilmasa — null (0 emas): hujjatda bo'sh katak qoladi.
 */
import type { ShablonKirish } from './toliqlik';

/** «1 250 000,50» / «1250000.5» → 1250000.5; bo'sh yoki son emas — null. */
export function sonOl(v: string | null | undefined): number | null {
  const s = String(v ?? '').replace(/[\s ]/g, '').replace(',', '.');
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

const bolak = (x: string) => x.split(';').map((y) => y.trim());
const yoki = (v: string | undefined) => (v ? v : null);

/** Namuna seriyasi qatori: «seriya; soni; joy; izoh». */
export function namunaQatori(x: string): NonNullable<ShablonKirish['namunalar']>[number] {
  const [seriya = '', soni, joy, izoh] = bolak(x);
  return { seriya, soni: sonOl(soni), joy: yoki(joy), izoh: yoki(izoh) };
}

/** Taklif qatori: «ishtirokchi; summa (QQS siz); muddat; kafolat; izoh». */
export function taklifQatori(x: string): NonNullable<ShablonKirish['takliflar']>[number] {
  const [ishtirokchi = '', summa, muddat, kafolat, izoh] = bolak(x);
  return { ishtirokchi, summa: sonOl(summa), muddat: yoki(muddat), kafolat: yoki(kafolat), izoh: yoki(izoh) };
}

/** Nuqson qatori: «nuqson; joy (o'q, belgi)» — joy ixtiyoriy. */
export function nuqsonQatori(x: string): NonNullable<ShablonKirish['nuqsonlar']>[number] {
  const [matn = '', joy] = bolak(x);
  return { matn, joy: yoki(joy) };
}
