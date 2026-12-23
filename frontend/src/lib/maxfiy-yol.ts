/**
 * Havolaning o'zi sir bo'lgan sahifalar (token/kod yo'lda): yo'l saqlanishi yoki yuborilishidan OLDIN doimiy yorliqqa keltiriladi.
 * Ro'yxat App.tsx marshrutlaridan; public/manba.js (klassik skript, import qila olmaydi) shu ro'yxatni takrorlaydi —
 * ikkalasining va marshrutlarning mosligini maxfiy-yol.test.ts tekshiradi. Bu fayl hech narsa import qilmaydi.
 */
export const MAXFIY_YOLLAR = ['t', 'tekshir', 'tekshiruv', 'bitim-eshik', 'taklif', 'ulash', 'qoshil', 'kompaniya-taklif'] as const;

const RE = new RegExp(`^/+(${MAXFIY_YOLLAR.join('|')})/+[^/].*$`, 'i');

/** `/t/AbC…` → `/t/:token`; boshqa yo'l o'zgarmaydi. */
export const yolMaxfiy = (yol: string): string => yol.replace(RE, (_m, bolim: string) => `/${bolim.toLowerCase()}/:token`);
