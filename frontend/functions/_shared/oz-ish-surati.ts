/**
 * O'Z ISHI SURATI: document.write YO'Q, self.work.write BOR (usta, brigadir) odam kanonik yuklashdan faqat shuni o'tkazadi -
 * o'ziga biriktirilgan obyektga, tizim hujjati shaxsisiz, haqiqiy rasm. Kompaniya hujjati EMAS; document.write kengaytirilmaydi.
 * OMBOR/TA'MINOT (omborchi, ta'minotchi; document.write yo'q): faqat kirim hujjatining asl fayli - nakladnoy surati/PDF, ESF JSON, prixod Excel
 * (KIRIM_TURLAR). Smeta, shartnoma, F-2 va boshqa kompaniya hujjati - rad; tizim hujjati maydonlari - rad.
 * GEODEZIST (survey.write; document.write yo'q): faqat ijro sxemasi / geodezik akt fayli (GEODEZ_TURLAR) - rasm, PDF, DWG yoki DXF, faqat biriktirilgan obyektga;
 *   geodezik aktga o'lchov jadvalining asli ham (Excel yoki asbobning matn fayli: sonli qatorlar, «<» belgisisiz).
 * Yozuv actor_id = sessiya egasi (reserve RPC); obyekt-kompaniya mosligini ham o'sha RPC tekshiradi.
 */
import { supabaseBaseUrl } from './supabase-url';
import type { Sess } from './auth';

export const OZ_ISH_MAX_BYTES = 12 * 1024 * 1024; // mobil/yukla chegarasi bilan bir xil
const TURLAR = new Set(['foto_dalil', 'hujjat']);
const TAQIQ = ['loyiha_id', 'revision', 'source_slot_key', 'manba_turi', 'manba_id', 'hujjat_kalit', 'korinish_nom', 'shartnoma_id'];

export const KIRIM_MAX_BYTES = 25 * 1024 * 1024; // prixod Excel (PrixodKitobPreview SERVER_HASH_CHEGARA)
const KIRIM_TURLAR = new Set(['asl_boshqa', 'warehouse_receipt']);
const KIRIM_RUXSAT = ['warehouse.write', 'warehouse.receive', 'procurement.write'];

export const GEODEZ_MAX_BYTES = 25 * 1024 * 1024;
const GEODEZ_TURLAR = new Set(['ijro_sxema', 'geodezik_akt']);

const rad = (code: string, xato: string, status = 403) => Response.json({ ok: false, code, xato, error: xato }, { status });

const rasmmi = (b: Uint8Array) => (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff)
  || (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47)
  || (String.fromCharCode(...b.slice(0, 4)) === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP');

const bosh = (b: Uint8Array) => String.fromCharCode(...b);
/** Rasm, PDF, Excel (xlsx/xls) yoki JSON - baytlar bo'yicha; fayl nomi va MIME ga ishonilmaydi (HTML/SVG/EXE o'tmaydi). */
const kirimFayliMi = (b: Uint8Array) => rasmmi(b) || bosh(b.slice(0, 5)) === '%PDF-' || (b[0] === 0x50 && b[1] === 0x4b && b[2] === 3 && b[3] === 4)
  || (b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0) || /^(?:\xef\xbb\xbf)?\s*[[{]/.test(bosh(b));

const GEODEZ_MATN_MAX = 5 * 1024 * 1024;
/** O'lchov jadvali: Excel (xlsx/xls) yoki matn. Matn BUTUN o'qiladi: HTML/SVG niqobi (birinchi «<») va ikkilik fayl o'tmaydi, kamida bitta sonli qator bo'lishi shart. */
async function olchovJadvaliMi(file: File, b: Uint8Array): Promise<boolean> {
  if (b[0] === 0x50 && b[1] === 0x4b && b[2] === 3 && b[3] === 4) return /\.xlsx$/i.test(file.name);
  if (b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0) return /\.xls$/i.test(file.name);
  if (!/\.(?:csv|txt)$/i.test(file.name) || file.size > GEODEZ_MATN_MAX) return false;
  const m = await file.text(); return !/[<\0]/.test(m) && /^[^\r\n]*[\s;,]-?\d+(?:[.,]\d+)?\s*$/m.test(m);
}
/** Rasm, PDF, DWG (AC10xx) yoki DXF (matnli / binar) - baytlar bo'yicha. */
const sxemaFayliMi = (b: Uint8Array) => rasmmi(b) || bosh(b.slice(0, 5)) === '%PDF-' || /^AC10\d\d/.test(bosh(b.slice(0, 6)))
  || bosh(b).startsWith('AutoCAD Binary DXF') || /^\s*(?:999\r?\n[^\n]*\n\s*)*0\r?\n\s*SECTION/.test(bosh(b));

/** Odam shu obyektga aniq (faol) biriktirilganmi; yo'q bo'lsa rad javobi. */
async function biriktirishRadi(env: { SUPABASE_URL: string; SUPABASE_KEY: string }, sess: Sess, obyektId: number): Promise<Response | null> {
  const r = await fetch(supabaseBaseUrl(env.SUPABASE_URL) + `/rest/v1/t2_obyekt_foydalanuvchi_ruxsat?obyekt_id=eq.${obyektId}&foydalanuvchi_id=eq.${Number(sess.foydalanuvchi_id)}&holat=eq.faol&select=obyekt_id&limit=1`,
    { headers: { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY } });
  if (!r.ok) return rad('SCOPE_UNAVAILABLE', 'Server vaqtincha javob bermadi.', 503);
  const qator = await r.json() as unknown[];
  if (!Array.isArray(qator) || qator.length === 0) return rad('OBYEKT_BIRIKTIRILMAGAN', 'Siz bu obyektga biriktirilmagansiz. Rahbaringizga ayting.');
  return null;
}

/** null - odatdagi yuklash (yoki o'z ishi surati qoidalariga mos); aks holda rad javobi. Kompaniya FORMADAN - query'ga ishonilmaydi. */
export async function ozIshTekshir(env: { SUPABASE_URL: string; SUPABASE_KEY: string }, sess: Sess, form: FormData, file: File, p: { kompaniyaId: number; obyektId: number | null; turi: string }): Promise<Response | null> {
  if (sess.rol === 'superadmin' || !sess.permissionsByCompany) return null;
  const ruxsat = sess.permissionsByCompany[p.kompaniyaId];
  if (ruxsat?.includes('document.write')) return null;
  if (KIRIM_TURLAR.has(p.turi) && KIRIM_RUXSAT.some((r) => ruxsat?.includes(r))) {
    if (TAQIQ.some((k) => String(form.get(k) ?? '') !== '')) return rad('KIRIM_FAQAT_ASL_FAYL', 'Siz faqat kirim hujjatining asl faylini yuklay olasiz.');
    if (file.size > KIRIM_MAX_BYTES) return rad('FILE_TOO_LARGE', 'Fayl juda katta.', 413);
    if (!kirimFayliMi(new Uint8Array(await file.slice(0, 12).arrayBuffer()))) return rad('KIRIM_FAQAT_ASL_FAYL', 'Faqat surat, PDF, Excel yoki ЭСФ JSON qabul qilinadi.');
    return null;
  }
  if (ruxsat?.includes('survey.write') && (GEODEZ_TURLAR.has(p.turi) || !ruxsat.includes('self.work.write'))) {
    const faqatSxema = () => rad('GEODEZ_FAQAT_SXEMA', 'Siz faqat o‘z obyektingizning ijro sxemasi yoki geodezik akt faylini (rasm, PDF, DWG, DXF) yuklay olasiz.');
    if (!GEODEZ_TURLAR.has(p.turi) || !Number.isSafeInteger(p.obyektId) || (p.obyektId as number) <= 0) return faqatSxema();
    if (TAQIQ.some((k) => String(form.get(k) ?? '') !== '')) return faqatSxema();
    if (file.size > GEODEZ_MAX_BYTES) return rad('FILE_TOO_LARGE', 'Fayl juda katta.', 413);
    const b = new Uint8Array(await file.slice(0, 256).arrayBuffer());
    if (!sxemaFayliMi(b) && !(p.turi === 'geodezik_akt' && await olchovJadvaliMi(file, b))) return faqatSxema();
    return biriktirishRadi(env, sess, p.obyektId as number);
  }
  if (!ruxsat?.includes('self.work.write') && KIRIM_RUXSAT.some((r) => ruxsat?.includes(r))) return rad('KIRIM_FAQAT_ASL_FAYL', 'Siz faqat kirim hujjatining asl faylini yuklay olasiz.');
  if (!ruxsat?.includes('self.work.write')) return rad('PERMISSION_DENIED', 'Bu amal uchun ruxsatingiz yo‘q.');
  const faqatSurat = () => rad('OZ_ISH_FAQAT_SURAT', 'Siz faqat o‘z ishingiz suratini yuklay olasiz.');
  const obyektId = p.obyektId;
  if (!TURLAR.has(p.turi) || !Number.isSafeInteger(obyektId) || (obyektId as number) <= 0) return faqatSurat();
  if (TAQIQ.some((k) => String(form.get(k) ?? '') !== '')) return faqatSurat();
  if (file.size > OZ_ISH_MAX_BYTES) return rad('FILE_TOO_LARGE', 'Surat juda katta.', 413);
  if (!rasmmi(new Uint8Array(await file.slice(0, 12).arrayBuffer()))) return faqatSurat();
  return biriktirishRadi(env, sess, obyektId as number);
}

/** Ko'rish uchun ham faqat shu rastr turlar (yuklash qoidasi `rasmmi` bilan bir xil). */
const KORISH_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

/**
 * O'ZI YUKLAGAN SURAT (egasi ruxsati 2026-12-28): document.read YO'Q (haydovchi), self.work.write BOR odam /api/hujjat-ol dan faqat O'ZI yuklagan
 * ish suratini qayta ochadi. Bu rol granti EMAS: ro'yxat, boshqa odamning yoki boshqa turdagi hujjat ochilmaydi. Yuklovchi — registrdagi actor_id
 * (reserve RPC sessiyadan yozadi). document.read shaxsan yopilgan bo'lsa yopiq qoladi. null — baza javob bermadi.
 */
export async function ozSuratmi(env: { SUPABASE_URL: string; SUPABASE_KEY: string }, sess: Sess, documentId: number): Promise<boolean | null> {
  const uid = Number(sess.foydalanuvchi_id);
  if (!Number.isSafeInteger(uid) || uid <= 0 || !Number.isSafeInteger(documentId) || documentId <= 0) return false;
  try {
    const r = await fetch(supabaseBaseUrl(env.SUPABASE_URL) + `/rest/v1/t2_document_registry?id=eq.${documentId}&actor_id=eq.${uid}&select=kompaniya_id,actor_id,document_type,mime_type&limit=1`,
      { headers: { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY } });
    if (!r.ok) return null;
    const d = (await r.json() as { kompaniya_id?: number; actor_id?: number; document_type?: string; mime_type?: string }[])[0];
    if (!d || Number(d.actor_id) !== uid || !TURLAR.has(String(d.document_type)) || !KORISH_MIME.has(String(d.mime_type).toLowerCase())) return false;
    const kid = Number(d.kompaniya_id), ruxsat = sess.permissionsByCompany?.[kid];
    return !!ruxsat?.includes('company.read') && ruxsat.includes('self.work.write') && !sess.explicitDenialsByCompany?.[kid]?.includes('document.read');
  } catch { return null; }
}
