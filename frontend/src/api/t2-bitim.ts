/**
 * t2-bitim.ts — Bitim reestri klienti (faqat o'qish): /api/bitim. Ruxsat va «tomonmi» qoidasi serverda (bazada).
 */
import type { BitimQator, BitimTafsilot } from '../lib/bitim/bitim';

export type Natija<T> = { ok: true; natija: T } | { ok: false; error: string };

async function ol<T>(q: URLSearchParams, tanla: (d: Record<string, unknown>) => T): Promise<Natija<T>> {
  try {
    const r = await fetch('/api/bitim?' + q.toString(), { credentials: 'same-origin' });
    const d = await r.json().catch(() => null) as (Record<string, unknown> & { ok?: boolean; error?: string; code?: string }) | null;
    if (!d || d.ok === false) return { ok: false, error: d?.error || (d?.code === 'TOPILMADI' ? 'Bitim topilmadi' : `Server javob bermadi (HTTP ${r.status})`) };
    return { ok: true, natija: tanla(d) };
  } catch (e) { return { ok: false, error: 'Tarmoq: ' + (e instanceof Error ? e.message : String(e)) }; }
}

export function bitimlarOl(kompaniyaId: number, obyektId?: number | null): Promise<Natija<BitimQator[]>> {
  const q = new URLSearchParams({ kompaniya_id: String(kompaniyaId) });
  if (obyektId) q.set('obyekt_id', String(obyektId));
  return ol(q, (d) => (d.bitimlar as BitimQator[] | undefined) ?? []);
}

export function bitimOl(kompaniyaId: number, bitimId: number): Promise<Natija<BitimTafsilot>> {
  return ol(new URLSearchParams({ kompaniya_id: String(kompaniyaId), bitim_id: String(bitimId) }), (d) => d.bitim as BitimTafsilot);
}
