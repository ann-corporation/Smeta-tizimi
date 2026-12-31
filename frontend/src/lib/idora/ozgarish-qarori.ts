/**
 * Smeta o'zgarishini (t2_smeta_ozgarish) kim hal qiladi. Server ro'yxatining aynan o'zi: t2_smeta_ozgarish_tasdiqlash_v1 (20261101093000) va
 * t2_smeta_ozgarish_qaytar_v1. Rad etiladigan tugma chizilmaydi. Lavozim noma'lum (eski server) bo'lsa — avvalgidek ko'rsatiladi, qaror serverda.
 */
const RAHBARIYAT = ['boss', 'superadmin', 'rahbar'];
const CHIQARISH = [...RAHBARIYAT, 'admin', 'pto', 'prorab'];
export const ozgarishTasdiqlaydi = (rol: string | null | undefined, tur: string | null | undefined): boolean =>
  rol == null || (tur === 'olib_tashlash' ? CHIQARISH : RAHBARIYAT).includes(rol);
export const ozgarishQaytaradi = (rol: string | null | undefined): boolean => rol == null || RAHBARIYAT.includes(rol);
