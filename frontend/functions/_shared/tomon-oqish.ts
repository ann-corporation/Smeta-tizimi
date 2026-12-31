/**
 * IKKI TOMON O'QISHLARI, IKKITA ESHIK (faqat GET): foto lenta va grafikning tomon ko'rinishi.
 *
 * So'rovdagi `obyekt_id` pudratchiniki. Umumiy qoida («yozuv egasi bo'lgan kompaniyada ham ruxsat bo'lsin») haqiqiy buyurtmachi va nazoratchiga doim 403 berardi.
 * Shu bois ruxsat faqat chaqiruvchining `kompaniya_id` sida tekshiriladi; begona obyektni RPC ning O'ZI yopadi (supabase/tests/tashqi-tomon-pglite.mjs).
 *
 *  foto-dalil  egasi emasga faqat «foto/korish» granti bilan (t2_foto_dalil_royxat_v1)
 *  grafik      faqat TOMON ko'rinishi (t2_tomon_grafik_v1, grant «grafik»); egasining rejasi va kalendari umumiy qoidada
 *
 * /api/tomon va /api/laboratoriya amallari bu yerda EMAS: ular bitta aniq ro'yxatda (PR #1354, _shared/tomon-nishon.ts).
 * _middleware.ts dagi chaqiruv olib tashlansa functions/api/tomon-oqish.test.ts yiqiladi.
 */
const ID = /^[1-9]\d{0,15}$/;
const bitta = (q: URLSearchParams, kalit: string): boolean => { const v = q.getAll(kalit); return v.length === 1 && ID.test(v[0]); };

/** true — `kompaniya_id` va `obyekt_id` aniq bitta va o'qish shu ikkitadan (qolgani umumiy qoidada). */
export function ozKompaniyaOqishi(api: string, method: string, q: URLSearchParams): boolean {
  if (method !== 'GET' || !bitta(q, 'kompaniya_id') || !bitta(q, 'obyekt_id')) return false;
  return api === 'foto-dalil' || (api === 'grafik' && bitta(q, 'beruvchi_kompaniya_id') && !q.has('kalendar'));
}
