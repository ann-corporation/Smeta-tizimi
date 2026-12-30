/**
 * BUYURTMACHI O'QISHLARI (/api/tomon GET): hajm, sverka va F-2 qator izohlari.
 *
 * Bu uchtasida `obyekt_id` / `akt_id` odatda QARSHI tomonning yozuvi: buyurtmachi pudratchining obyektini ko'radi. Umumiy qoida («yozuv egasi bo'lgan kompaniyada ham
 * ruxsat bo'lsin») haqiqiy buyurtmachiga doim 403 berardi. Shu bois ruxsat faqat chaqiruvchining `kompaniya_id` sida tekshiriladi; aloqa faolligi, obyekt aloqa
 * egasinikimi, grant va taqdim — RPC ning birinchi qatorlarida: t2_zakazchik_hajm_v1, t2_zakazchik_sverka_v1 (_t2_zakazchik_egasi_v1) va t2_izohlar_v1 (_t2_izoh_taqdim).
 * Ro'yxatga faqat shu tekshiruvni O'ZI qiladigan o'qish qo'shiladi; yozish hech qachon.
 */
const BOLIMLAR = new Set(['hajm', 'sverka', 'izohlar']);

/** true — `kompaniya_id` aniq berilgan va o'qish shu ro'yxatdan (kompaniyasiz so'rov umumiy qoidada qoladi). */
export function ozKompaniyaOqishi(api: string, method: string, q: URLSearchParams): boolean {
  if (api !== 'tomon' || method !== 'GET' || !BOLIMLAR.has(q.get('bolim') ?? '')) return false;
  const idlar = q.getAll('kompaniya_id');
  return idlar.length === 1 && /^[1-9]\d{0,15}$/.test(idlar[0]) && q.getAll('bolim').length === 1;
}
