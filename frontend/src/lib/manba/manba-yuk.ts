/**
 * Ro'yxat manbasi (first-touch): ro'yxat so'rovlariga qo'shiladigan yuk. Manba birinchi tashrifda `public/manba.js` tomonidan
 * (localStorage + cookie, 90 kun) BIR MARTA saqlanadi; bu yerda faqat o'qiladi. Server hammasini qayta tekshiradi va kanalni o'zi aniqlaydi.
 */
const KALIT = 'qurai_manba_v1';

type Oyna = { quraiManba?: { oqi?: () => unknown } };

/** Saqlangan manba (yo'q bo'lsa undefined - JSON.stringify uni tushirib qoldiradi). Hech qachon throw qilmaydi. */
export function manbaYuk(): Record<string, unknown> | undefined {
  try {
    const w = globalThis as unknown as Oyna;
    const a = w.quraiManba?.oqi?.();
    if (a && typeof a === 'object') return a as Record<string, unknown>;
    const s = globalThis.localStorage?.getItem(KALIT);
    const p = s ? JSON.parse(s) as unknown : null;
    return p && typeof p === 'object' ? p as Record<string, unknown> : undefined;
  } catch { return undefined; }
}