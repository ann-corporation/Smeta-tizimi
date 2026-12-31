/**
 * DALA ODAMI O'QISHI (usta, brigadir): o'z ishini ko'radi (self.work.read), smetani ko'rmaydi (smeta.read yo'q). Shlyuz uchta narsani ta'minlaydi:
 *   1) faqat O'ZIGA BIRIKTIRILGAN obyekt - baza qoidasi `_t2_obyekt_doira_ok` bilan bir xil jadval (t2_obyekt_foydalanuvchi_ruxsat, holat='faol');
 *   2) pul ustunlari umuman qaytmaydi (`document.read` / `object.read` orqali smeta jami, shartnoma summasi, ombor narxi ochilib qolardi);
 *   3) kompaniya hujjati emas: faqat o'zi yuklagan fayl yoki o'z obyektidagi ish surati.
 * Rol nomi yozilmaydi - capability bo'yicha: yangi dala roli shu huquqlar bilan qo'shilsa, qoida o'zi ishlaydi.
 */
import { supabaseBaseUrl } from './supabase-url';

type Env = { SUPABASE_URL: string; SUPABASE_KEY: string };
type SessShakli = { rol?: string; permissionsByCompany?: Record<number, string[]> } | null | undefined;

export const dalachimi = (sess: SessShakli, kompaniyaId: number): boolean => {
  if (!sess || sess.rol === 'superadmin') return false;
  const p = sess.permissionsByCompany?.[kompaniyaId];
  return !!p && p.includes('self.work.read') && !p.includes('smeta.read');
};

async function rest<T>(env: Env, yol: string): Promise<T[] | null> {
  const r = await fetch(supabaseBaseUrl(env.SUPABASE_URL) + '/rest/v1/' + yol, { headers: { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY } }).catch(() => null);
  if (!r?.ok) return null;
  const j: unknown = await r.json().catch(() => null);
  return Array.isArray(j) ? j as T[] : null;
}

/** Odam biriktirilgan obyektlar. null - o'qib bo'lmadi (chaqiruvchi yopadi: «hamma obyekt» deb o'ylanmaydi). */
export async function biriktirilganObyektlar(env: Env, foydalanuvchiId: number): Promise<number[] | null> {
  const q = await rest<{ obyekt_id: number }>(env, `t2_obyekt_foydalanuvchi_ruxsat?foydalanuvchi_id=eq.${Number(foydalanuvchiId)}&holat=eq.faol&select=obyekt_id&limit=1000`);
  return q ? [...new Set(q.map((x) => Number(x.obyekt_id)).filter((x) => Number.isSafeInteger(x) && x > 0))] : null;
}

/**
 * Ofis roli (omborchi, prorab) biror obyektga biriktirilgan bo'lsa - faqat o'shalarga yozadi; biriktirilmagan bo'lsa - hammasiga (bazadagi `_t2_obyekt_doira_ok` qoidasi).
 * Faqat AKTORNI BILMAYDIGAN eski RPC lar uchun (t2_skladga_yozish); qolganlari bazada o'zi tekshiradi. null - o'qib bo'lmadi.
 */
export async function begonaObyekt(env: Env, foydalanuvchiId: number, kompaniyaId: number, obyektId: number): Promise<boolean | null> {
  const ob = await biriktirilganObyektlar(env, foydalanuvchiId);
  if (!ob) return null;
  if (!ob.length || ob.includes(obyektId)) return false;
  // Biriktirish boshqa kompaniyaniki bo'lsa, bu kompaniyada cheklov yo'q.
  const shu = await rest<{ id: number }>(env, `t2_obyekt?id=in.(${ob.join(',')})&kompaniya_id=eq.${Number(kompaniyaId)}&select=id&limit=1`);
  return shu ? shu.length > 0 : null;
}

const PUL = /^(chel|mash|mat|ob|jami)$|(^|_)(summa|narx|narxsiz|byudjet|avans|tannarx|baho|stavka|maosh|qarz|nds|qqs|pul)(_|$)|_jami$/;
/** Pul bo'lmagan nomlar: `narxsiz` - narxi yo'q qatorlar SONI, `pul_yashirin` - «summa yopiq» belgisi (_shared/pul-yashirish.ts). */
const PUL_EMAS = new Set(['narxsiz', 'pul_yashirin']);
/** Pul (yoki pulni topib bo'ladigan) ustun nomi. Hajm, sana, nom va ID lar tegilmaydi. */
export const pulUstuni = (nom: string): boolean => !PUL_EMAS.has(nom.toLowerCase()) && PUL.test(nom.toLowerCase());
const ustunNomlari = (filtr?: string, tartib?: string): string[] => [
  ...String(filtr ?? '').split('&').filter(Boolean).map((q) => q.split('=')[0].split('->>')[0]),
  ...String(tartib ?? '').split(',').filter(Boolean).map((q) => q.split('.')[0]),
];
/** Filtr yoki tartib pul ustuni bo'yicha: qiymat qaytmasa ham summani «gt.» bilan topib bo'lardi. */
export const pulBoyichaSoro = (so: { filtr?: string; tartib?: string }): boolean => ustunNomlari(so.filtr, so.tartib).some(pulUstuni);
/**
 * `yopiq` kompaniyalar qatoridan pul olib tashlanadi; qatorda kompaniya_id bo'lmasa - olib tashlanadi (noma'lum = yopiq).
 * Umumiy yashirish (pul-yashirish.ts) summani null qilib `pul_yashirin` belgisini qo'ygan - o'sha null qoladi (ekran «yopiq» deydi, «smeta yo'q» emas);
 * bu yerda faqat u bilmaydigan pul ustunlari (yangi jadval yoki ustun) kesiladi.
 */
export const pulsiz = <T,>(qatorlar: T[], yopiq: readonly number[]): T[] => qatorlar.map((q) => (q && typeof q === 'object' && !Array.isArray(q)
  && ((q as Record<string, unknown>).kompaniya_id == null || yopiq.includes(Number((q as Record<string, unknown>).kompaniya_id)))
  ? Object.fromEntries(Object.entries(q as Record<string, unknown>).filter(([k, v]) => !pulUstuni(k) || (v === null && (q as Record<string, unknown>).pul_yashirin === true))) as T : q));

/** Mazmunida pul bo'lgan matn/snapshot jadvallari - ustunni olib tashlash yetmaydi. */
const YOPIQ_JADVAL = new Set(['t2_audit_reestr', 't2_hodisa_lenta', 't2_korzinka', 't2_ozgarish', 't2_manba', 't2_sozlama', 't2_overbilling_radar', 't2_birja_rfq', 't2_birja_taklif']);
/** Aktorsiz yoki pul mazmunli o'qish RPC lari: smeta konteksti, xarita grafi (v4 aktorli - ochiq), shartnoma, qarz, tahlil. */
const YOPIQ_SORO = /^(ai_kontekst|ai_umumiy|mindmap_grafi|mindmap_grafi_v2|hodisa_obyekt_lenta|sverka_moslash_v1|pul_tahlil_v2|moliya_tahlil_v1|solishtiruv_v1)$|^(shartnoma|qarz)/;
export const dalaYopiqJadval = (jadval: string): boolean => YOPIQ_JADVAL.has(jadval);
export const dalaYopiqSoro = (soro: string): boolean => YOPIQ_SORO.test(soro);

/** Obyekt bo'yicha qirqiladigan jadvallar: ID ustuni. */
export const DALA_DOIRA_USTUNI: Readonly<Record<string, string>> = { t2_obyekt: 'id', t2_obyekt_jami: 'id', t2_usta_fakt_qoralama: 'obyekt_id' };
const RASM_TURLARI = ['foto_dalil', 'hujjat'];
const royxat = (x: readonly number[]) => (x.length ? x : [0]).join(',');
export const doiraFiltri = (ustun: string, obyektlar: readonly number[], ofisKompaniyalar: readonly number[]): string => (ofisKompaniyalar.length
  ? `or=(kompaniya_id.in.(${ofisKompaniyalar.join(',')}),${ustun}.in.(${royxat(obyektlar)}))` : `${ustun}=in.(${royxat(obyektlar)})`);

/** Dala odami ocha oladigan hujjatlar (berilgan ID lar ichidan): o'zi yuklagan yoki o'z obyektidagi ish surati. null - tekshirib bo'lmadi. */
export async function dalaHujjatlari(env: Env, foydalanuvchiId: number, idlar: readonly number[]): Promise<Set<number> | null> {
  const id = idlar.filter((x) => Number.isSafeInteger(x) && x > 0);
  if (!id.length) return new Set();
  const men = Number(foydalanuvchiId);
  const ob = await biriktirilganObyektlar(env, men);
  if (!ob) return null;
  const q = await rest<{ id: number; actor_id: number | null; obyekt_id: number | null; document_type: string | null }>(env, `t2_document_registry?id=in.(${id.join(',')})&select=id,actor_id,obyekt_id,document_type&limit=1000`);
  if (!q) return null;
  return new Set(q.filter((x) => Number(x.actor_id) === men || (x.obyekt_id != null && ob.includes(Number(x.obyekt_id)) && RASM_TURLARI.includes(String(x.document_type)))).map((x) => Number(x.id)));
}
