/**
 * To'lov ishorasi: YAGONA joy. Qaytarilgan pul (tur = qaytarim) to'langan summadan BIR MARTA ayiriladi: 100 to'landi, 30 qaytarildi = 70.
 * Bazada qaytarim ikki xil yozilgan (forma manfiy, 1C sverka musbat), shuning uchun yozuvning o'z ishorasiga qaralmaydi: doim minus modul.
 * Bazadagi o'qish funksiyalarida xuddi shu qoida: 20270220160000_t2_qaytarim_ishora_v1.sql. To'lovlarni qo'shadigan har kod shu yerdan foydalanadi.
 */
import { yigindi2 } from '../hisob-yadro';

type TolovQatori = { summa: number | null; tur?: string | null };

/** Hisobga kiradigan qiymat (birlik o'zgarmaydi: so'm yoki tiyin). Noma'lum summa noma'lum qoladi, 0 emas. */
export function tolovIshorali(q: { summa: number; tur?: string | null }): number;
export function tolovIshorali(q: TolovQatori): number | null;
export function tolovIshorali(q: TolovQatori): number | null {
  if (q.summa == null || !Number.isFinite(q.summa)) return null;
  return q.tur === 'qaytarim' && q.summa !== 0 ? -Math.abs(q.summa) : q.summa;
}

/** To'langan sof summa (so'm). Yozuv yo'q yoki bittasining summasi noma'lum bo'lsa — null: chala yig'indi to'liq deb ko'rsatilmaydi. */
export function tolanganJami(qatorlar: readonly TolovQatori[]): number | null {
  const xs = qatorlar.map((q) => tolovIshorali(q));
  return xs.length === 0 || xs.includes(null) ? null : yigindi2(xs);
}
