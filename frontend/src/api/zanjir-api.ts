/**
 * Ta'minot zanjiri gateway mijozi — `/api/zanjir` (aktor/kompaniya sessiyadan; mijoz actor_id yubormaydi).
 * Javob chegarada `lib/zanjir/taminot` tozalovchilaridan o'tadi: kutilmagan shakl — `JAVOB_NOTOGRI` (sahifa yiqilmaydi).
 * Funksiya bazada yo'q — `ZANJIR_RPC_YOQ` (501): UI imkoniyatni sababi bilan o'chiradi.
 */
import {
  fakturalarTozala, navbatTozala, qatorZanjirTozala, ZanjirJavobXato,
  type Fakturalar, type Navbat, type QatorZanjir,
} from '../lib/zanjir/taminot';

export type ZanjirXato = { ok: false; code: string; status: number };
export type ZanjirNatija<T> = { ok: true; data: T } | ZanjirXato;
export type ZanjirYozTur = 'bog' | 'bog_bekor' | 'raqam' | 'teg';
export type ZanjirYozJavob = { ok: true; takror: boolean; id: number | null };
/** UI yuklash holati. */
export type ZanjirYuk<T> = { holat: 'yuklanmoqda' } | { holat: 'ok'; data: T } | { holat: 'xato'; code: string };
export function yukHolati<T>(r: ZanjirNatija<T>): ZanjirYuk<T> { return r.ok ? { holat: 'ok', data: r.data } : { holat: 'xato', code: r.code }; }

async function chaqir(yuk: Record<string, unknown>): Promise<{ status: number; j: Record<string, unknown> | null }> {
  try {
    const r = await fetch('/api/zanjir', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(yuk) });
    const j = await r.json().catch(() => null) as Record<string, unknown> | null;
    return { status: r.status, j: j && typeof j === 'object' && !Array.isArray(j) ? j : null };
  } catch { return { status: 0, j: null }; }
}
const xato = (status: number, j: Record<string, unknown> | null): ZanjirXato => ({ ok: false, status, code: status === 0 ? 'TARMOQ_XATO' : String(j?.code ?? 'SERVER_XATO') });

async function oqi<T>(yuk: Record<string, unknown>, tozala: (j: unknown) => T): Promise<ZanjirNatija<T>> {
  const { status, j } = await chaqir(yuk);
  if (status !== 200 || !j || j.ok !== true) return xato(status, j);
  try { return { ok: true, data: tozala(j) }; } catch (e) {
    if (e instanceof ZanjirJavobXato) return { ok: false, status: 502, code: 'JAVOB_NOTOGRI' };
    throw e;
  }
}

export const qatorZanjiri = (kompaniyaId: number, aktQatorId: number) =>
  oqi<QatorZanjir>({ amal: 'qator', kompaniya_id: kompaniyaId, akt_qator_id: aktQatorId }, qatorZanjirTozala);
export const raqamsizNavbat = (kompaniyaId: number, obyektId: number | null) =>
  oqi<Navbat>({ amal: 'navbat', kompaniya_id: kompaniyaId, ...(obyektId ? { obyekt_id: obyektId } : {}) }, navbatTozala);
export const fakturalarRoyxati = (kompaniyaId: number, obyektId: number | null) =>
  oqi<Fakturalar>({ amal: 'fakturalar', kompaniya_id: kompaniyaId, ...(obyektId ? { obyekt_id: obyektId } : {}) }, fakturalarTozala);

/** Yozish: bitta foydalanuvchi amali — bitta operation_id (qayta yuborish ikkinchi yozuv yaratmaydi). */
export async function zanjirYoz(kompaniyaId: number, operationId: string, tur: ZanjirYozTur, yuk: Record<string, unknown>): Promise<ZanjirYozJavob | ZanjirXato> {
  const { status, j } = await chaqir({ amal: 'yoz', kompaniya_id: kompaniyaId, operation_id: operationId, tur, yuk });
  if (status !== 200 || !j || j.ok !== true) return xato(status, j);
  const raw = j.bog_id ?? j.raqam_id ?? j.teg_id;
  const n = typeof raw === 'number' && Number.isSafeInteger(raw) ? raw : null;
  return { ok: true, takror: j.takror === true, id: n };
}

/** Server xato kodi -> o'zbekcha matn kaliti (t() chaqiruvchida). */
export function zanjirXatoMatni(code: string): string {
  const m: Record<string, string> = {
    ZANJIR_RPC_YOQ: 'Ta’minot zanjiri bazada hali yoqilmagan (migratsiya qo‘llanmagan).',
    PERMISSION_DENIED: 'Bu bo‘limni ko‘rishga yoki o‘zgartirishga ruxsat yo‘q.',
    AUTH_REQUIRED: 'Qayta kiring.', TOPILMADI: 'Topilmadi yoki bu kompaniyaga tegishli emas.', OBYEKT_YOQ: 'Obyekt topilmadi.',
    TARMOQ_XATO: 'Tarmoq xatosi — qayta urinib ko‘ring.', JAVOB_NOTOGRI: 'Server kutilmagan javob qaytardi.',
    RAQAM_NOTOGRI: 'Faktura raqami bo‘sh yoki juda uzun.', KALIT_NOTOGRI: 'Faktura kaliti noto‘g‘ri.', OBYEKT_KERAK: 'Obyektni tanlang.',
    QIYMAT_NOTOGRI: 'Hajm yoki summa noto‘g‘ri.', TUR_NOTOGRI: 'Bog‘lash turi noto‘g‘ri.',
  };
  return m[code] ?? 'Server xatosi — qayta urinib ko‘ring.';
}
