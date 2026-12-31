/**
 * DALA ROLLARI: bu odam faqat O'ZIGA BIRIKTIRILGAN obyektni ko'radi, biriktirilmasa hech narsa ko'rmaydi - biriktirish oynasida birinchi chiqadi.
 * Haqiqat - bazadagi `_t2_obyekt_doira_ok` rol ro'yxati; dala-rol.test.ts u bilan solishtiradi (bazaga yangi dala roli qo'shilsa, test shu ro'yxatni eslatadi).
 * Qolgan rollar (ofis): biriktirilmasa hamma obyektni ko'radi, birinchi biriktirish ko'rinishini TORAYTIRADI.
 */
export const DALA_ROLLARI: readonly string[] = ['usta', 'brigadir', 'ishchi', 'haydovchi', 'qorovul', 'geodezist', 'inspektor'];
export const dalaRolimi = (rol: string): boolean => DALA_ROLLARI.includes(rol);
