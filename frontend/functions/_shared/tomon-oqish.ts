/**
 * IKKI TOMON O'QISHLARI (faqat GET): buyurtmachi, texnik va davlat nazorati, bank/investor QARSHI tomonning obyektini ko'radi.
 *
 * Bu so'rovlarda `obyekt_id` / `akt_id` odatda pudratchining yozuvi. Umumiy qoida («yozuv egasi bo'lgan kompaniyada ham ruxsat bo'lsin») haqiqiy buyurtmachi va
 * nazoratchiga doim 403 berardi. Shu bois ruxsat faqat chaqiruvchining `kompaniya_id` sida tekshiriladi; begona obyektni RPC ning O'ZI yopadi.
 * Ro'yxatga faqat shunday o'qish qo'shiladi (har biri supabase/tests/tashqi-tomon-pglite.mjs da begona kompaniya bilan yurgiziladi); yozish hech qachon.
 *
 *  hajm, sverka, nazorat_qabul  aloqa faol + obyekt aloqa egasinikimi (_t2_zakazchik_egasi_v1)
 *  izohlar                      akt shu kompaniyaga taqdim qilinganmi (_t2_izoh_taqdim)
 *  obyektlar                    faqat grant berilgan obyektlar
 *  imzochilar                   «obyekt_holat» granti (_t2_imzochi_kontekst)
 *  nazorat_aosr_stol            faqat shu kompaniyaga kelgan (yoki uni vakil qilgan buyurtmachiga kelgan) taqdimlar
 *  tekshiruvlar                 faqat shu kompaniyaning o'z tekshiruvlari
 *  eslatmalar                   faqat shu kompaniya beruvchi yoki ijrochi bo'lgan murojaatlar
 */
const BOLIMLAR = new Set(['hajm', 'sverka', 'izohlar', 'nazorat_qabul', 'obyektlar', 'imzochilar', 'nazorat_aosr_stol', 'tekshiruvlar', 'eslatmalar']);
const ID = /^[1-9]\d{0,15}$/;
const bitta = (q: URLSearchParams, kalit: string): boolean => { const v = q.getAll(kalit); return v.length === 1 && ID.test(v[0]); };

/** true — `kompaniya_id` aniq berilgan va o'qish shu ro'yxatdan (kompaniyasiz so'rov umumiy qoidada qoladi). */
export function ozKompaniyaOqishi(api: string, method: string, q: URLSearchParams): boolean {
  if (method !== 'GET' || !bitta(q, 'kompaniya_id')) return false;
  if (api === 'tomon') return q.getAll('bolim').length === 1 && BOLIMLAR.has(q.get('bolim') ?? '');
  // Foto lenta: egasi emasga faqat «foto/korish» granti bilan (t2_foto_dalil_royxat_v1).
  if (api === 'foto-dalil') return bitta(q, 'obyekt_id');
  // Grafikning faqat TOMON ko'rinishi (t2_tomon_grafik_v1, grant «grafik»). Egasining rejasi va kalendari umumiy qoidada qoladi.
  if (api === 'grafik') return bitta(q, 'obyekt_id') && bitta(q, 'beruvchi_kompaniya_id') && !q.has('kalendar');
  return false;
}
