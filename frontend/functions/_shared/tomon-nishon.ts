/**
 * QARSHI TOMON YOZUVI (/api/tomon va /api/laboratoriya): qaysi so'rovda yozuv egasi kompaniyada a'zolik talab qilinmaydi.
 *
 * Bu ikki eshik ikki kompaniya orasida ishlaydi: buyurtmachi, texnik nazorat, subpudratchi va laboratoriya PUDRATCHINING obyekti, qatori va akti
 * bilan ishlaydi. Darvozaning umumiy qoidasi («yozuv egasi bo'lgan kompaniyada ham ruxsat bo'lsin») ularga doim 403 berardi.
 * Shu bois bu yerda ruxsat faqat chaqiruvchining bitta, aniq `kompaniya_id` sida tekshiriladi; faol aloqa, obyekt aloqa egasinikimi va grantni RPC
 * o'zi tekshiradi (p_actor_id — sessiyadan). Hamma amal va bo'lim bo'yicha begona kompaniya rad etilishini supabase/tests/rollar/begona-tomon.mjs sinaydi:
 * RPC tekshiruvi yo'q yangi amal shu sinovda yiqiladi.
 *
 * Kompaniyasiz yoki bir nechta kompaniyali so'rov umumiy qoidada qoladi. `azolik_id` doim umumiy qoidada (o'z xodimi).
 */
const APILAR = new Set(['tomon', 'laboratoriya']);
const sonmi = (v: unknown) => /^[1-9]\d{0,15}$/.test(String(v ?? ''));

export function qarshiTomonSorovi(api: string, method: string, b: Record<string, unknown>, q: URLSearchParams): boolean {
  if (!APILAR.has(api)) return false;
  if (method === 'GET') { const k = q.getAll('kompaniya_id'); return k.length === 1 && sonmi(k[0]); }
  return sonmi(b.kompaniya_id) && !q.has('kompaniya_id');
}
