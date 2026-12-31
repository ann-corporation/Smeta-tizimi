/**
 * Xavf xabarlari (qorovul va ishchi «Xavf ko'rdim») — mehnat muhofazasi muhandisi tomoni: /api/sb `hse_xabarlar_v1`, /api/sb-yoz `hse_xabar_yoz_v1`, `hse_hodisa_foto_v1`.
 * Server: 20270303204000_t2_hse_xabar_v1. Xabar hodisa jurnaliga O'ZI o'tmaydi: hodisani muhandis mavjud shaklda ochadi, bog' va hodisa bitta operatsiyada yoziladi.
 */
import { vaqtliOqish } from './vaqtli-fetch';
import { yangiOperationId, yozAmali } from './supabase';
import { hseQollanmagan, type HseKengYoz, type HseXato } from './t2-hse';
import { XAVF_HOLATLARI, type XavfHolati } from '../lib/darvoza/tur';

export type HseXabar = {
  yozuvId: number; obyektId: number; obyekt: string; vaqt: string; matn: string; foto: boolean; kim: string | null; kimRol: string | null;
  holat: XavfHolati; hodisaId: number | null; hodisaRaqam: string | null; izoh: string | null;
};
export type HseXabarlar = { yopaOladi: boolean; ochiqSoni: number; xabarlar: HseXabar[]; fotolar: Array<{ hodisaId: number; hujjatId: number }> };

const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const son = (v: unknown): number | null => (Number.isSafeInteger(Number(v)) && v != null && Number(v) > 0 ? Number(v) : null);
const matn = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** Kutilgan ro'yxatlar massiv bo'lmasa — null (ekran xato ko'rsatadi, yiqilmaydi). */
export function hseXabarlarTekshir(n: unknown): HseXabarlar | null {
  if (!obj(n) || n.ok !== true || !Array.isArray(n.xabarlar) || !Array.isArray(n.fotolar)) return null;
  const xabarlar: HseXabar[] = [];
  for (const x of n.xabarlar) {
    if (!obj(x)) continue;
    const yozuvId = son(x.yozuv_id); const obyektId = son(x.obyekt_id); const vaqt = matn(x.vaqt); const holat = x.holat as XavfHolati;
    if (!yozuvId || !obyektId || !vaqt || !XAVF_HOLATLARI.includes(holat)) continue;
    xabarlar.push({ yozuvId, obyektId, obyekt: matn(x.obyekt) ?? '', vaqt, matn: matn(x.matn) ?? '', foto: x.foto === true, kim: matn(x.kim), kimRol: matn(x.kim_rol), holat,
      hodisaId: son(x.hodisa_id), hodisaRaqam: matn(x.hodisa_raqam), izoh: matn(x.izoh) });
  }
  const fotolar = n.fotolar.filter(obj).map((f) => ({ hodisaId: son(f.hodisa_id) ?? 0, hujjatId: son(f.hujjat_id) ?? 0 })).filter((f) => f.hodisaId > 0 && f.hujjatId > 0);
  return { yopaOladi: n.yopa_oladi === true, ochiqSoni: son(n.ochiq_soni) ?? 0, xabarlar, fotolar };
}

export async function hseXabarlarOl(kompaniyaId: number, obyektId: number | null): Promise<({ ok: true } & HseXabarlar) | HseXato> {
  try {
    const r = await vaqtliOqish('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ soro: 'hse_xabarlar_v1', kompaniya_id: kompaniyaId, ...(obyektId != null ? { obyekt_id: obyektId } : {}) }) });
    const j = await r.json() as { ok?: boolean; natija?: unknown; error?: string } | null;
    const n = j?.ok === true ? hseXabarlarTekshir(j.natija) : null;
    if (n) return { ok: true, ...n };
    const kod = obj(j?.natija) && typeof j.natija.code === 'string' ? j.natija.code : null;
    const error = kod ?? j?.error ?? 'Xavf xabarlarini o‘qib bo‘lmadi.';
    return { ok: false, error, qollanmagan: hseQollanmagan(error) };
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : 'Tarmoq xatosi' }; }
}

const yoz = (amal: string, kid: number, operationId: string, maydon: Record<string, unknown>) => yozAmali({ amal, kompaniya_id: kid, operation_id: operationId, ...maydon }) as Promise<HseKengYoz>;
export const hseXabarYoz = (kid: number, operationId: string, yozuvId: number, amal: 'korildi' | 'bartaraf' | 'hodisa', p: { izoh?: string | null; hodisa?: Record<string, unknown> } = {}) =>
  yoz('hse_xabar_yoz_v1', kid, operationId, { yozuv_id: yozuvId, xabar_amal: amal, izoh: p.izoh ?? null, ...(p.hodisa ? { hodisa: p.hodisa } : {}) });
export const hseHodisaFoto = (kid: number, hodisaId: number, hujjatId: number, operationId = yangiOperationId()) => yoz('hse_hodisa_foto_v1', kid, operationId, { hodisa_id: hodisaId, hujjat_id: hujjatId });
