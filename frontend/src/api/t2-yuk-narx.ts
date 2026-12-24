/** Yukning tizim narxi va tariflar — `/api/yuk-tashish` shlyuzi orqali (server 20270220150000). Funksiya yo'q bo'lsa SERVER_YANGILANMAGAN: ekran avvalgidek ishlaydi. */
import { ytChaqir, type YtNatija } from './t2-yuk-tashish';
import { yangiOperationId } from './supabase';
import { narxBelgiTekshir, tarifTekshir, tizimNarxTekshir, type NarxBelgi, type TarifJavob, type TarifParams, type TarifQator, type TizimNarx, type YukSinfi } from '../lib/yuk-tashish/tizim-narx';

export type NarxTanlov = { sinf?: YukSinfi; qaytish?: boolean; yuklash?: boolean; kutish_soat?: number };
export type NarxKirish = NarxTanlov & { nom: string; yuk_turi: string; mashina_sinf?: string; km: number | null; km_manba?: string; tonna: number | null; hajm_m3: number | null };

async function tekshirib<T>(r: Promise<YtNatija<unknown>>, f: (x: unknown) => T): Promise<YtNatija<T>> {
  const x = await r;
  if (!x.ok) return x;
  try { return { ok: true, natija: f(x.natija) }; } catch { return { ok: false, code: 'JAVOB_NOTOGRI' }; }
}
export const narxHisobla = (kompaniyaId: number, data: NarxKirish): Promise<YtNatija<TizimNarx>> => tekshirib(ytChaqir('narx_hisobla', { kompaniya_id: kompaniyaId, data }), tizimNarxTekshir);
export const narxYoz = (kompaniyaId: number, data: NarxTanlov & { yuk_id: number; km_manba?: string }): Promise<YtNatija<TizimNarx>> =>
  tekshirib(ytChaqir('narx_yoz', { kompaniya_id: kompaniyaId, operation_id: yangiOperationId(), data }), tizimNarxTekshir);
export const narxBelgilari = (yukIds: number[]): Promise<YtNatija<Map<number, NarxBelgi>>> => tekshirib(ytChaqir('narx_belgi', { data: { yuk_ids: yukIds.slice(0, 100) } }), narxBelgiTekshir);

/** kompaniyaId null — platforma sukuti (faqat superadmin; ruxsatni server tekshiradi). */
export const tarifOlish = (kompaniyaId: number | null): Promise<YtNatija<TarifJavob>> =>
  tekshirib(kompaniyaId == null ? ytChaqir('platforma_tarif_ol', {}) : ytChaqir('tarif_ol', { kompaniya_id: kompaniyaId, data: {} }), tarifTekshir);
export const tarifSaqlash = (kompaniyaId: number | null, versiya: number, params: TarifParams, qatorlar: TarifQator[], op: string): Promise<YtNatija<{ versiya: number }>> =>
  tekshirib(ytChaqir(kompaniyaId == null ? 'platforma_tarif_saqla' : 'tarif_saqla', { ...(kompaniyaId == null ? {} : { kompaniya_id: kompaniyaId }), operation_id: op, data: { versiya, ...params, qatorlar } }), (x) => {
    const v = Number((x as { versiya?: unknown }).versiya);
    if (!Number.isInteger(v) || v < 1) throw new Error('versiya');
    return { versiya: v };
  });

export const NARX_XATO: Readonly<Record<string, string>> = {
  SERVER_YANGILANMAGAN: 'Tariflar server yangilangach ochiladi.', PERMISSION_DENIED: 'Tarifni o‘zgartirishga ruxsatingiz yo‘q.', NETWORK: 'Tarmoq xatosi. Qayta urining.', JAVOB_NOTOGRI: 'Server javobi kutilgandek emas. Keyinroq urining.',
  VERSION_CONFLICT: 'Tarifni boshqa odam o‘zgartirdi. Sahifa yangilandi, qayta kiriting.', TARIF_0_KM_KERAK: 'Har yuk turida birinchi masofa 0 km dan boshlansin.', TARIF_TAKROR: 'Bir xil masofa ikki marta yozilgan.', TARIF_SON_NOTOGRI: 'Son noto‘g‘ri: 0 dan katta bo‘lsin.',
};
