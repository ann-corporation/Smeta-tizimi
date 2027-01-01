/** Shina hisobi mijozi (20270304110200): o'qish /api/sb `tr_shina_ol_v1`, yozish /api/sb-yoz `tr_shina_yoz_v1` (machinery.write; operation_id bilan). */
import { yozAmali } from './supabase';
import { vaqtliOqish } from './vaqtli-fetch';
import { chiqimTekshir, shinaTekshir, type ShinaChiqim, type ShinaXom } from '../lib/texnika-shina/model';

export type ShinaXato = { ok: false; code: string };
export type ShinaAmal = 'qosh' | 'tahrir' | 'ornat' | 'yech' | 'chiqar' | 'qaytar';

async function ol<T>(kompaniyaId: number, bolim: string, filtr: Record<string, string>, shakl: (n: unknown) => T | null): Promise<{ ok: true; d: T } | ShinaXato> {
  try {
    const r = await vaqtliOqish('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ soro: 'tr_shina_ol_v1', kompaniya_id: kompaniyaId, bolim, filtr }) });
    const j = await r.json().catch(() => null) as { ok?: unknown; code?: unknown; natija?: { ok?: unknown; code?: unknown } } | null;
    if (!j || j.ok !== true) return { ok: false, code: typeof j?.code === 'string' ? j.code : r.status === 403 ? 'PERMISSION_DENIED' : 'XATO' };
    if (j.natija && j.natija.ok === false) return { ok: false, code: String(j.natija.code ?? 'XATO') };
    const d = shakl(j.natija);
    return d ? { ok: true, d } : { ok: false, code: 'SHAKL' };
  } catch { return { ok: false, code: 'NETWORK' }; }
}
export const shinaRoyxat = (k: number) => ol<ShinaXom>(k, 'royxat', {}, shinaTekshir);
export const shinaChiqimlar = (k: number, qidir: string) => ol<ShinaChiqim[]>(k, 'chiqimlar', qidir.trim() ? { qidir: qidir.trim() } : {}, chiqimTekshir);
export async function shinaYoz(k: number, amal: ShinaAmal, data: Record<string, unknown>, operationId: string): Promise<{ ok: true } | ShinaXato> {
  const r = await yozAmali({ amal: 'tr_shina_yoz_v1', kompaniya_id: k, operation_id: operationId, data: { ...data, amal } }) as { ok?: unknown; code?: unknown } | null;
  return r?.ok === true ? { ok: true } : { ok: false, code: typeof r?.code === 'string' ? r.code : 'NETWORK' };
}
