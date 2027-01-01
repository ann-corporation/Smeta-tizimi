/**
 * A'zoning o'zida pul ko'rish huquqi yo'q (kuzatuvchi): server summalarni null qiladi. Bu «pudratchi ochmagan» yoki «0» EMAS — sababi boshqa.
 * Aniq belgi — javobdagi `pul_korinadi: false`; kalit yo'q (eski server) — avvalgidek. Belgisi yo'q javoblar (obyektlar, grafik) uchun kompaniya
 * kontekstidagi capability (serverdagi `_t2_tomon_pul_korinadi` bilan bir xil: narx.read yoki financial.read); rol ro'yxati yo'q.
 */
export const pulsizJavob = (d: { pul_korinadi?: boolean } | null | undefined): boolean => d?.pul_korinadi === false;
/** Ruxsatlar noma'lum — false (da'vo qilinmaydi). Chaqiruvchi summalar haqiqatan kelmaganini ham tekshiradi: eski server ularni berib turadi. */
export const pulHuquqiYoq = (ruxsatlar: readonly string[] | null | undefined): boolean => !!ruxsatlar && !ruxsatlar.includes('narx.read') && !ruxsatlar.includes('financial.read');
