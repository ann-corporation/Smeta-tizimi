/**
 * O'zgarish reestri (WP-14) — faqat O'QISH. Jadval `t2_ozgarish_reestr` (migratsiya 20270212012800) hali qo'llanmagan
 * yoki shlyuz ro'yxatida yo'q bo'lishi mumkin: bunda `null` qaytadi va ekran «asos kiritilmagan» holatida ishlaydi
 * (xato emas, ekran yiqilmaydi). Javob tekshiriladi: `qatorlar` massiv bo'lmasa oddiy xato (CI saboq 16).
 */
import { sbOqi, sbT2QatorHolatOl } from './supabase';
import { reestrXaritasi, type ReestrYozuv, type ZanjirF2 } from '../lib/ozgarish-reestr/zanjir';

export async function ozgarishReestriOl(obyektId: number): Promise<Map<number, ReestrYozuv> | null> {
  try {
    const r = await sbOqi<ReestrYozuv>({
      jadval: 't2_ozgarish_reestr', filtr: `obyekt_id=eq.${obyektId}&holat=neq.bekor`, tartib: 'qator_id.asc', limit: 5000,
      ustunlar: 'qator_id,asos_tur,asos_matn,holat,kelishgan_kim,chizma_varaq,akt_id',
    });
    if (!r.ok) return null; // jadval yo'q / ruxsat yo'q — reestr hali ishlamaydi
    return reestrXaritasi({ ok: true, qatorlar: r.qatorlar });
  } catch { return null; }
}

/** Tasdiqlangan F-2 hajm/summa (qator_id → qiymat). To'liq o'qilmasa — xato (chala ma'lumot ustida hisoblanmaydi). */
export async function zanjirF2Ol(obyektId: number): Promise<Map<number, ZanjirF2>> {
  const r = await sbT2QatorHolatOl(obyektId, 'qator_id,f2_hajm,f2_summa');
  if (!r.ok || r.toliq === false || !Array.isArray(r.qatorlar)) throw new Error('F-2 hajmlari to‘liq o‘qilmadi');
  const m = new Map<number, ZanjirF2>();
  for (const x of r.qatorlar as unknown as Array<{ qator_id: number } & ZanjirF2>) m.set(x.qator_id, { f2_hajm: x.f2_hajm, f2_summa: x.f2_summa });
  return m;
}
