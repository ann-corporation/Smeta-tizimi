/**
 * «Mashina ishi» (20270304110000): o'qish /api/sb (tr_mashina_tannarx_v1), yozish /api/sb-yoz (mashina_xarajat_v1).
 * Pul bu yerda hisoblanmaydi. Shubhali hujjatda server SHUBHA qaytaradi va hech narsa yozmaydi.
 */
import { useQuery } from '@tanstack/react-query';
import { OGIR_QUERY, OgirXato, ogirXabar, ogirYozildi } from '../lib/og-ir-rpc-navbat';
import { mashinaTekshir, type MashinaHujjat, type MashinaXom } from '../lib/real-tannarx/mashina';
import { vaqtliFetch, yangiOperationId, YOZISH_CHEGARA_MS } from './supabase';
import { qayta } from './t2-pul-va-zarar';
import { vaqtliOqish } from './vaqtli-fetch';

type Javob = { ok?: boolean; natija?: unknown; error?: string; code?: string; shubha?: unknown };
export async function mashinaTannarxOl(k: number, obyektId: number | null): Promise<MashinaXom> {
  let r: Response;
  try { r = await vaqtliOqish('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ soro: 'tr_mashina_tannarx_v1', kompaniya_id: k, ...(obyektId ? { obyekt_id: obyektId } : {}) }) }); }
  catch (e) { throw new OgirXato(ogirXabar(e, 'Tarmoq xatosi')); }
  const j = await r.json().catch(() => null) as Javob | null;
  if (!j || j.ok !== true) throw new OgirXato(ogirXabar(j, 'Hisobni o‘qib bo‘lmadi.'), r.status === 403 ? 'HTTP_403' : j?.code);
  const x = mashinaTekshir(j.natija);
  if (!x) throw new OgirXato('Server javobi kutilgan shaklda emas.', 'SHAKL');
  return x;
}
export const useMashinaTannarx = (k: number | null, obyektId: number | null, kerakmi = true) => useQuery({ queryKey: ['mashina-tannarx-v1', k, obyektId], enabled: k != null && kerakmi, ...OGIR_QUERY, retry: qayta, queryFn: () => mashinaTannarxOl(k as number, obyektId) });

export type YozishNatija = { ok: true } | { ok: false; code?: string; error: string; shubha?: string[] };
/** `tasdiq` — foydalanuvchi ko'rgan ogohlantirish kodlari; server yangi kod topsa yana SHUBHA qaytaradi. */
export async function mashinaXarajatYoz(k: number, h: Pick<MashinaHujjat, 'tur' | 'id'>, tasdiq: readonly string[], operationId = yangiOperationId()): Promise<YozishNatija> {
  try {
    const r = await vaqtliFetch('/api/sb-yoz', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ amal: 'mashina_xarajat_v1', kompaniya_id: k, operation_id: operationId, data: { tur: h.tur, id: h.id, tasdiq } }) }, YOZISH_CHEGARA_MS);
    const j = await r.json().catch(() => null) as Javob | null;
    if (j?.ok === true) { ogirYozildi(); return { ok: true }; }
    return { ok: false, code: j?.code, error: j?.error || 'Xarajatga yozib bo‘lmadi', ...(Array.isArray(j?.shubha) ? { shubha: j.shubha.filter((x): x is string => typeof x === 'string') } : {}) };
  } catch { return { ok: false, error: 'Javob kelmadi. Sahifani yangilab, yozilgan-yozilmaganini tekshiring.' }; }
}
