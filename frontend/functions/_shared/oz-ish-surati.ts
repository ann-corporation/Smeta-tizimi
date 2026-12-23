/**
 * O'Z ISHI SURATI: document.write YO'Q, self.work.write BOR (usta, brigadir) odam kanonik yuklashdan faqat shuni o'tkazadi -
 * o'ziga biriktirilgan obyektga, tizim hujjati shaxsisiz, haqiqiy rasm. Kompaniya hujjati EMAS; document.write kengaytirilmaydi.
 * Yozuv actor_id = sessiya egasi (reserve RPC); obyekt-kompaniya mosligini ham o'sha RPC tekshiradi.
 */
import { supabaseBaseUrl } from './supabase-url';
import type { Sess } from './auth';

export const OZ_ISH_MAX_BYTES = 12 * 1024 * 1024; // mobil/yukla chegarasi bilan bir xil
const TURLAR = new Set(['foto_dalil', 'hujjat']);
const TAQIQ = ['loyiha_id', 'revision', 'source_slot_key', 'manba_turi', 'manba_id', 'hujjat_kalit', 'korinish_nom', 'shartnoma_id'];

const rad = (code: string, xato: string, status = 403) => Response.json({ ok: false, code, xato, error: xato }, { status });

const rasmmi = (b: Uint8Array) => (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff)
  || (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47)
  || (String.fromCharCode(...b.slice(0, 4)) === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP');

/** null - odatdagi yuklash (yoki o'z ishi surati qoidalariga mos); aks holda rad javobi. Kompaniya FORMADAN - query'ga ishonilmaydi. */
export async function ozIshTekshir(env: { SUPABASE_URL: string; SUPABASE_KEY: string }, sess: Sess, form: FormData, file: File, p: { kompaniyaId: number; obyektId: number | null; turi: string }): Promise<Response | null> {
  if (sess.rol === 'superadmin' || !sess.permissionsByCompany) return null;
  const ruxsat = sess.permissionsByCompany[p.kompaniyaId];
  if (ruxsat?.includes('document.write')) return null;
  if (!ruxsat?.includes('self.work.write')) return rad('PERMISSION_DENIED', 'Bu amal uchun ruxsatingiz yo‘q.');
  const faqatSurat = () => rad('OZ_ISH_FAQAT_SURAT', 'Siz faqat o‘z ishingiz suratini yuklay olasiz.');
  const obyektId = p.obyektId;
  if (!TURLAR.has(p.turi) || !Number.isSafeInteger(obyektId) || (obyektId as number) <= 0) return faqatSurat();
  if (TAQIQ.some((k) => String(form.get(k) ?? '') !== '')) return faqatSurat();
  if (file.size > OZ_ISH_MAX_BYTES) return rad('FILE_TOO_LARGE', 'Surat juda katta.', 413);
  if (!rasmmi(new Uint8Array(await file.slice(0, 12).arrayBuffer()))) return faqatSurat();
  const r = await fetch(supabaseBaseUrl(env.SUPABASE_URL) + `/rest/v1/t2_obyekt_foydalanuvchi_ruxsat?obyekt_id=eq.${obyektId}&foydalanuvchi_id=eq.${Number(sess.foydalanuvchi_id)}&holat=eq.faol&select=obyekt_id&limit=1`,
    { headers: { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY } });
  if (!r.ok) return rad('SCOPE_UNAVAILABLE', 'Server vaqtincha javob bermadi.', 503);
  const qator = await r.json() as unknown[];
  if (!Array.isArray(qator) || qator.length === 0) return rad('OBYEKT_BIRIKTIRILMAGAN', 'Siz bu obyektga biriktirilmagansiz. Rahbaringizga ayting.');
  return null;
}
