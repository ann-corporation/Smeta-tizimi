/** Tanlangan ish joyi brauzerda qaysi kalitda saqlanadi — bitta joy (KompaniyaKontekst o'qiydi, taklif qabul ekrani yozadi). */
export const KONTEKST_KALITI = 't2_kompaniya_kontekst';

/** Taklif qabul qilingach yangi ulangan kompaniyani joriy qiladi (provider'dan tashqaridagi sahifa uchun). A'zolikni baribir provider tekshiradi. */
export function joriyIshJoyiQoy(uid: number | null, id: number): void {
  if (uid == null) return;
  try { localStorage.setItem(KONTEKST_KALITI, JSON.stringify({ uid, id, global: false })); } catch { /* maxfiy rejim: odam ro'yxatdan o'zi tanlaydi */ }
}
