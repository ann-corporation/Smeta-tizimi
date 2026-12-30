/**
 * Reys bitimi va hujjatlari — gateway mijozi (`/api/yuk-tashish`, amallar: hujjat_ol, hujjat_saqla, bitim_bogla, sverka, lenta).
 * Server: 20270212013400_t2_yuk_bitim_hujjat_v1. Server yangilanmagan bo'lsa (SERVER_YANGILANMAGAN / AMAL_NOMA_LUM) — ekran sababini ko'rsatadi.
 * Javob chegarada tekshiriladi (qoida 16): kutilgan obyekt/ro'yxat bo'lmasa — JAVOB_NOTOGRI, sahifa yiqilmaydi.
 */
import { yangiOperationId } from './supabase';
import { hujjatOlTekshir, type ReysHujjatMalumot, type Sxema } from '../lib/yuk-tashish/bitim-hujjat';
import { sverkaTekshir, type SverkaJavob } from '../lib/yuk-tashish/hujjat-eksport';

export type YhNatija<T> = { ok: true; natija: T } | { ok: false; code: string };

async function chaqir(amal: string, body: Record<string, unknown>): Promise<YhNatija<Record<string, unknown>>> {
  try {
    const r = await fetch('/api/yuk-tashish', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ amal, ...body }) });
    const j = await r.json().catch(() => null) as { ok?: boolean; natija?: unknown; code?: string } | null;
    if (!j?.ok || !j.natija || typeof j.natija !== 'object' || Array.isArray(j.natija)) return { ok: false, code: j?.code ?? (j?.ok ? 'JAVOB_NOTOGRI' : 'HTTP_' + r.status) };
    const n = j.natija as Record<string, unknown>;
    if (n.ok === false) return { ok: false, code: typeof n.code === 'string' ? n.code : 'XATO' };
    return { ok: true, natija: n };
  } catch { return { ok: false, code: 'NETWORK' }; }
}
const tekshir = <T>(r: YhNatija<Record<string, unknown>>, f: (x: unknown) => T): YhNatija<T> => {
  if (!r.ok) return r;
  try { return { ok: true, natija: f(r.natija) }; } catch { return { ok: false, code: 'JAVOB_NOTOGRI' }; }
};

export const yhOl = async (bronId: number) => tekshir(await chaqir('hujjat_ol', { data: { bron_id: bronId } }), hujjatOlTekshir);

export type HujjatSaqla =
  | { tur: 'reys'; bron_id: number; sxema?: Sxema | null; yuk_jonatuvchi_nom?: string | null; yuk_oluvchi_nom?: string | null; ishonchnoma_kerak?: boolean | null }
  | { tur: 'mashina'; mashina_id: number; marka?: string | null; tirkama_raqami?: string | null }
  | { tur: 'haydovchi'; foydalanuvchi_id?: number; guvohnoma_raqam?: string | null; guvohnoma_toifa?: string | null; guvohnoma_sana?: string | null };
export const yhSaqla = async (d: HujjatSaqla, opId: string = yangiOperationId()) =>
  tekshir(await chaqir('hujjat_saqla', { data: d, operation_id: opId }), (x) => ({ takror: (x as { takror?: unknown }).takror === true }));

export const yhBitimBogla = async (bronId: number, opId: string = yangiOperationId()) =>
  tekshir(await chaqir('bitim_bogla', { data: { bron_id: bronId }, operation_id: opId }), (x) => {
    const id = Number((x as { bitim_id?: unknown }).bitim_id);
    if (!Number.isFinite(id) || id <= 0) throw new Error('JAVOB_NOTOGRI');
    return { bitim_id: id };
  });

export type SverkaSorov = { kompaniya_id?: number; tashuvchi_id: number; qarshi_kompaniya_id?: number; dan: string; gacha: string };
export const yhSverka = async (s: SverkaSorov) => tekshir(await chaqir('sverka', { data: s }), sverkaTekshir);

export type LentaYuk = {
  id: number; nom: string; yuk_turi: string | null; a_nom: string | null; b_nom: string | null; masofa_km: number | null; tonna: number | null; hajm_m3: number | null;
  sana_dan: string | null; sana_gacha: string | null; tolov_shakli: string | null; narx_taklif_qqs_siz: number | null; qqs_foiz: number | null; holat: string;
};
export function lentaTekshir(x: unknown): LentaYuk[] {
  const y = (x as { yuklar?: unknown } | null)?.yuklar;
  if (!Array.isArray(y)) throw new Error('JAVOB_NOTOGRI');
  const son = (v: unknown) => (v == null || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null);
  return y.filter((r): r is Record<string, unknown> => !!r && typeof r === 'object').map((r) => ({
    ...(r as unknown as LentaYuk), id: Number(r.id), tonna: son(r.tonna), hajm_m3: son(r.hajm_m3), masofa_km: son(r.masofa_km),
    narx_taklif_qqs_siz: son(r.narx_taklif_qqs_siz), qqs_foiz: son(r.qqs_foiz),
  }));
}
export const yhLenta = async () => tekshir(await chaqir('lenta', {}), lentaTekshir);

/** Firma nomidan qabul: mavjud `qabul` amali (tashuvchi_id + mashina_id). Narxli yuk — bron, narxsiz — taklif (narx bilan). */
export const yhQabul = async (y: Pick<LentaYuk, 'id' | 'narx_taklif_qqs_siz'>, tashuvchiId: number, mashinaId: number, narx: number | null, opId: string = yangiOperationId()) => {
  const harakat = y.narx_taklif_qqs_siz != null ? 'bron' : 'taklif';
  return tekshir(await chaqir('qabul', { operation_id: opId, data: { yuk_id: y.id, harakat, tashuvchi_id: tashuvchiId, mashina_id: mashinaId, ...(harakat === 'taklif' && narx != null ? { narx_qqs_siz: narx } : {}) } }),
    () => ({ harakat }));
};

/** Server bu amallarni hali bilmaydi (migratsiya qo'llanmagan) — funksiya o'chiq, sabab ko'rsatiladi. */
export const serverYoq = (code: string) => code === 'SERVER_YANGILANMAGAN' || code === 'AMAL_NOMA_LUM' || code === 'HTTP_404' || code === 'HTTP_503';

export const YH_XATO: Readonly<Record<string, string>> = {
  BRON_TOPILMADI: 'Reys topilmadi yoki sizga ko‘rinmaydi',
  PERMISSION_DENIED: 'Bu amal uchun ruxsat yo‘q',
  YOPILGAN: 'Reys yopilgan — hujjat ma’lumoti endi o‘zgarmaydi',
  SXEMA_NOTOGRI: 'Shartnoma sxemasi noto‘g‘ri',
  SXEMA_FIRMA_EMAS: 'Bu sxema faqat logistika firmasi uchun',
  SXEMA_YAKKA_EMAS: 'Bu sxema faqat yakka haydovchi uchun',
  YAKKA_KOMPANIYASIZ: 'Yakka haydovchi kompaniya emas — bitimlar reestriga yozilmaydi, shartnoma qog‘ozda imzolanadi',
  SANA_NOTOGRI: 'Sana noto‘g‘ri. Yilni to‘liq yozing.',
  DAVR_NOTOGRI: 'Davr noto‘g‘ri (ko‘pi bilan 366 kun)',
  TASHUVCHI_KERAK: 'Tashuvchini tanlang',
  QARSHI_TOMON_KERAK: 'Yuk egasini tanlang',
  YB_TASHUVCHI_YOQ: 'Tashuvchi topilmadi',
  JAVOB_NOTOGRI: 'Server javobi kutilgan shaklda emas',
  NETWORK: 'Tarmoq xatosi',
  SERVER_YANGILANMAGAN: 'Server hali yangilanmagan — bu bo‘lim keyinroq ishlaydi',
};
export const yhXato = (code: string) => YH_XATO[code] ?? code;
