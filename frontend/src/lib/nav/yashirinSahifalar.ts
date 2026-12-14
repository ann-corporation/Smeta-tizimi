/**
 * Vaqtincha YASHIRIN sahifalar (egasi tanlaydi, 2026-12-14): ishlamaydigan yoki bo'sh sahifalar menyu, Ctrl+K va yangi
 * Qobiq asboblaridan olinadi — marshrut QOLADI (saqlangan havolalar ochiladi), kod o'chirilmaydi. Superadmin hammasini
 * ko'radi (tekshirish uchun). Sahifani qaytarish — shu ro'yxatdan o'chirish kifoya.
 *
 * Ro'yxat bo'sh: qaysi sahifalar yashirilishini egasi hal qiladi (taklif PR tavsifida).
 */
export const YASHIRIN_YOLLAR: ReadonlySet<string> = new Set<string>([]);

export function yashirinSahifami(yol: string, royxat: ReadonlySet<string> = YASHIRIN_YOLLAR): boolean {
  return royxat.has(yol.split('?')[0]);
}
