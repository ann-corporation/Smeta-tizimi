/**
 * t2-bitim.ts — Bitim reestri klienti (faqat o'qish): /api/bitim. Ruxsat va «tomonmi» qoidasi serverda (bazada).
 */
import type { BitimQator, BitimTafsilot, Suhbat } from '../lib/bitim/bitim';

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
  return ol(q, (d) => { if (!Array.isArray(d.bitimlar)) throw new Error('Server javobi notoʻgʻri (bitimlar roʻyxati yoʻq)'); return d.bitimlar as BitimQator[]; });
}

export function suhbatOl(kompaniyaId: number, bitimId: number): Promise<Natija<Suhbat>> {
  return ol(new URLSearchParams({ kompaniya_id: String(kompaniyaId), bitim_id: String(bitimId), suhbat: '1' }), (d) => {
    if (!Array.isArray(d.kartalar) || !Array.isArray(d.takliflar) || !Array.isArray(d.mehmonlar)) throw new Error('Server javobi notoʻgʻri (suhbat)');
    return d as unknown as Suhbat;
  });
}

/** Yozish (POST /api/bitim). operation_id HAR AMAL uchun yangi uuid (takror bosish o'sha natijani beradi). Xato matni serverdan (kod). */
export async function bitimYoz<T = Record<string, unknown>>(yuk: Record<string, unknown>): Promise<Natija<T>> {
  try {
    const r = await fetch('/api/bitim', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(yuk) });
    const d = await r.json().catch(() => null) as (Record<string, unknown> & { ok?: boolean; error?: string; code?: string }) | null;
    if (!d || d.ok === false) return { ok: false, error: d?.error || d?.code || `Server javob bermadi (HTTP ${r.status})` };
    return { ok: true, natija: d as T };
  } catch (e) { return { ok: false, error: 'Tarmoq: ' + (e instanceof Error ? e.message : String(e)) }; }
}
export const yangiOperatsiya = (): string => crypto.randomUUID();

export function bitimOl(kompaniyaId: number, bitimId: number): Promise<Natija<BitimTafsilot>> {
  return ol(new URLSearchParams({ kompaniya_id: String(kompaniyaId), bitim_id: String(bitimId) }), (d) => {
    const b = d.bitim as Record<string, unknown> | null | undefined;
    if (!b || typeof b !== 'object' || !Array.isArray(b.tomonlar) || !Array.isArray(b.asboblar)) throw new Error('Server javobi notoʻgʻri (bitim)');
    return b as unknown as BitimTafsilot;
  });
}
