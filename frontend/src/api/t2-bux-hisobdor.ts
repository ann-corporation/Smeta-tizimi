/** Xodimdagi naqd pul mijozi (20270304110500): o'qish /api/sb `bux_hisobdor_v1`, yozish /api/sb-yoz `bux_hisobdor_yoz_v1` (operation_id bilan). */
import { yozAmali } from './supabase';
import { vaqtliOqish } from './vaqtli-fetch';
import { hisobdorTekshir, type Hisobdor, type HisobdorJavob } from '../lib/buxgalteriya/hisobdor';

export async function hisobdorOl(kompaniyaId: number, kadrId?: number | null): Promise<{ ok: true; d: Hisobdor } | HisobdorJavob & { ok: false }> {
  try {
    const r = await vaqtliOqish('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ soro: 'bux_hisobdor_v1', kompaniya_id: kompaniyaId, ...(kadrId ? { kadr_id: kadrId } : {}) }) });
    const j = await r.json().catch(() => null) as { ok?: unknown; code?: string; error?: string; natija?: unknown } | null;
    if (!j || j.ok !== true) return { ok: false, code: j?.code ?? (r.status === 403 ? 'PERMISSION_DENIED' : undefined), error: j?.error };
    const d = hisobdorTekshir(j.natija);
    return d ? { ok: true, d } : { ok: false, error: 'Javob shakli notanish.' };
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : 'Tarmoq xatosi' }; }
}
export type HisobdorChekYuk = { tur: string; chek_raqam: string; chek_sana: string; summa: string; izoh?: string | null; kat?: string; obyekt_id?: number | null; xarajat_id?: number; harakat_id?: number; dt_kod?: string };
export type HisobdorAmal =
  | { amal: 'order'; tur: 'kirim' | 'chiqim'; sana: string; summa: string; kadr_id: number; asos?: string | null; tasdiq?: boolean; qaytim_tasdiq?: boolean }
  | { amal: 'bogla'; order_id: number; kadr_id: number }
  | { amal: 'hisobot'; kadr_id: number; sana: string; izoh?: string | null; cheklar: HisobdorChekYuk[]; tasdiq?: string[] }
  | { amal: 'hisobot_bekor'; id: number };
export const hisobdorYoz = (kompaniyaId: number, data: HisobdorAmal, operationId: string): Promise<HisobdorJavob> =>
  yozAmali({ amal: 'bux_hisobdor_yoz_v1', kompaniya_id: kompaniyaId, operation_id: operationId, data }) as Promise<HisobdorJavob>;
