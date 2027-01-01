/**
 * Subpudrat amallarini kim bajara oladi. Server ro'yxatining nusxasi: `_t2_sub_rol_ok(rol, 'boshqarish')` va `_t2_tomon_rol_ok(rol, 'taqdim')`
 * (ikkalasi ham ruxsat bergan rollar; bosh muhandis faqat ikkinchisida bor, subpudratni boshqarmaydi; ruxsat.test.ts SQL bilan solishtiradi). Ruxsatni SERVER hal qiladi: bu yerda faqat rad etiladigan tugma ko'rsatilmaydi.
 * `f2.prepare` yetarli emas: u prorabda ham bor, server esa prorabga topshirish, yuborish va qabulni rad etadi.
 */
export const SUB_BOSHQARUV_ROLLARI = ['superadmin', 'admin', 'boss', 'rahbar', 'director', 'pto'] as const;

/** Rol noma'lum bo'lsa true: tugma yashirilmaydi, qarorni server beradi. */
export const subBoshqaraOladi = (rol: string | null | undefined, superadmin = false): boolean =>
  superadmin || !rol || (SUB_BOSHQARUV_ROLLARI as readonly string[]).includes(rol);
