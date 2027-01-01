/**
 * To'lov xabarini kimga taklif qilamiz — kompaniya kontekstidagi capability bo'yicha (rol ro'yxati yo'q). Yakuniy qaror serverda
 * (`_t2_tomon_tolov_azo_v1`): moliyani yuritadigan yoki ko'radigan a'zo yozadi, texnik nazoratchi (faqat quality.*) yozmaydi.
 *   'asosiy_ish' — buxgalter: pulni yozadi, obyekt/loyihani boshqarmaydi → forma sahifa ochilishi bilan turadi;
 *   'bor'        — tugma bosilganda ochiladi (ruxsatlar noma'lum bo'lsa ham: server hal qiladi);
 *   'yoq'        — taklif qilinmaydi.
 */
export type TolovHuquqi = 'asosiy_ish' | 'bor' | 'yoq';

export function tolovXabariHuquqi(ruxsatlar: readonly string[] | null | undefined): TolovHuquqi {
  if (!ruxsatlar) return 'bor';
  if (ruxsatlar.includes('financial.write')) return ruxsatlar.includes('project.read') ? 'bor' : 'asosiy_ish';
  return ruxsatlar.includes('financial.read') ? 'bor' : 'yoq';
}
