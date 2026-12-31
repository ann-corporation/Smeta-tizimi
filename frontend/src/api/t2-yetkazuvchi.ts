/**
 * Yetkazuvchi ish joyi (20270302230000_t2_yet_ish_joyi_v1): prays-list, xaridor rekviziti, qabul qilingan buyurtmalar.
 * O'qish — /api/sb, yozish — /api/sb-yoz. Server funksiyasi hali qo'llanmagan bo'lsa ok=false + sabab qaytadi — ekran ishlayveradi.
 */
import { yozAmali, yangiOperationId } from './supabase';

export type PraysQator = { id: number; nom: string; birlik: string; narx: number | null; qqs_foiz: number | null; zaxira: number | null; yetkazish: string | null };
/** Berilmagan maydon bazada o'zgarmaydi; null — «noma'lum» deb yoziladi. */
export type PraysKirim = Pick<PraysQator, 'nom' | 'birlik'> & Partial<Omit<PraysQator, 'id' | 'nom' | 'birlik'>> & { ochir?: boolean };
export type Rekvizit = { nom: string; toliq_nom: string | null; inn: string | null; manzil: string | null };
/** Xaridor qabul qilgan buyurtma. `qabul_yozilgan=false` — qabul miqdori umuman yozilmagan: summa noma'lum (0 emas). */
export type QabulQarzi = {
  buyurtma_id: number; xaridor_kompaniya_id: number; xaridor_nom: string; holat: 'qabul_qilindi_yakuniy' | 'qisman'; yaratildi: string; qqs_foiz: number | null;
  yetkazish_narx: number | null; valyuta: string; tolov_sharti: string | null; qabul_yozilgan: boolean; qabul: Array<{ miqdor: number | null; narx: number | null; narx_qqs_bilan?: number | null }>;
};
type Javob<T> = ({ ok: true } & T) | { ok: false; error: string };

export const YET_TAYYOR_EMAS = 'Bu bo‘lim serverda hali yoqilmagan.';
const KOD_XABARI: Readonly<Record<string, string>> = { TOPILMADI: 'Buyurtma topilmadi.', PERMISSION_DENIED: 'Bu amal uchun ruxsatingiz yo‘q.', QATOR_SONI: 'Bir safarda 500 qatorgacha saqlanadi.', OPERATION_ID: 'Ro‘yxat shu orada o‘zgardi. Qayta saqlang.' };

/** O'qish — POST /api/sb (javob `natija` ichida), yozish — /api/sb-yoz. */
async function oqiSorov(soro: string, kompaniyaId: number, yuk: Record<string, unknown>): Promise<Record<string, unknown>> {
  const r = await fetch('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ soro, kompaniya_id: kompaniyaId, ...yuk }) });
  const j = await r.json() as { ok?: boolean; natija?: Record<string, unknown>; error?: string; code?: string };
  return j.ok === true && j.natija && typeof j.natija === 'object' ? j.natija : { ok: false, error: j.error, code: j.code };
}

async function chaqir<T>(yubor: () => Promise<unknown>, tekshir: (j: Record<string, unknown>) => boolean): Promise<Javob<T>> {
  try {
    const j = await yubor() as Record<string, unknown>;
    if (j.ok !== true) {
      const x = `${String(j.code ?? '')} ${String(j.error ?? '')}`;
      return { ok: false, error: /* /api/sb funksiya yo'qligini «So'rov bajarilmadi (404)» deb qaytaradi (sb.ts), kodsiz. */ /FUNKSIYA_YOQ|PGRST202|Could not find the function|bajarilmadi \(404\)/i.test(x) ? YET_TAYYOR_EMAS : KOD_XABARI[String(j.code ?? '')] ?? String(j.error || j.code || 'Xato yuz berdi') };
    }
    return tekshir(j) ? j as unknown as { ok: true } & T : { ok: false, error: 'Server noto‘g‘ri javob qaytardi' };
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : 'Tarmoq xatosi' }; }
}

export const praysOl = (k: number) => chaqir<{ qatorlar: PraysQator[] }>(() => oqiSorov('yet_prays_v1', k, {}), (j) => Array.isArray(j.qatorlar));
export const praysSaqla = (k: number, qatorlar: PraysKirim[], operationId = yangiOperationId()) =>
  chaqir<{ soni: number; ozgardi?: number }>(() => yozAmali({ amal: 'buyurtma_prays_saqla_v1', kompaniya_id: k, qatorlar, operation_id: operationId }), (j) => typeof j.soni === 'number');
export const rekvizitOl = (k: number, buyurtmaId: number) =>
  chaqir<{ xaridor: Rekvizit; tolov_sharti: string | null; valyuta: string }>(() => oqiSorov('yet_rekvizit_v1', k, { buyurtma_id: buyurtmaId }), (j) => !!j.xaridor && typeof j.xaridor === 'object');
export const qabulQarziOl = (k: number) => chaqir<{ qatorlar: QabulQarzi[]; toliq: boolean }>(() => oqiSorov('yet_qarz_v1', k, {}), (j) => Array.isArray(j.qatorlar));
