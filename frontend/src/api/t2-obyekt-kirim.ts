/**
 * Obyektga KELGAN material: `t2_sklad_harakat` ning obyekt tomonidagi kirimlari («Berdim → obyekt», zayavka «Keldi», to'g'ridan-to'g'ri).
 * Aynan shu yozuvlarni kirish nazorati qabul qiladi (`t2_sklad_kirish_nazorat_yoz_v1`: obyekt_id = obyekt, operatsiya = prixod).
 * Ombor hisobotining `obyekt` filtri KIRIM uchun hech narsa bermaydi (u faqat chiqimning mo'ljal obyektiga qaraydi). Pul o'qilmaydi.
 */
import { sbOqi } from './supabase';

export type ObyektKirim = { id: number; sana: string; nomi: string; birligi: string | null; obyomi: number | string | null; postavshik: string | null; izoh: string | null };

/** null — o'qib bo'lmadi yoki to'liq emas (chala ro'yxatdan jurnal tuzilmaydi). */
export async function obyektKirimlariOl(obyektId: number, dan: string, gacha: string): Promise<ObyektKirim[] | null> {
  const r = await sbOqi<ObyektKirim>({
    jadval: 't2_sklad_harakat', filtr: `obyekt_id=eq.${obyektId}&operatsiya=eq.prixod&holat=eq.faol&sana=gte.${dan}&sana=lte.${gacha}`,
    ustunlar: 'id,sana,nomi,birligi,obyomi,postavshik,izoh', tartib: 'id.asc', limit: 1000,
  });
  if (!r.ok || r.toliq === false || !Array.isArray(r.qatorlar) || r.qatorlar.length >= 1000) return null;
  return r.qatorlar;
}
