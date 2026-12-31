/**
 * t2-kutilmoqda.ts — «Sizdan kutilmoqda» klienti. O'qish: /api/kutilmoqda (t2_kutilmoqda_v1). «O'qildi» belgisi — MAVJUD
 * /api/hujjat-aylanish (bildirishnoma_oqildi); yangi yozuvchi yo'l yo'q. Ruxsat serverda.
 */
import type { Karta } from '../lib/kutilmoqda/kutilmoqda';
import { navbatmi, type QarorTuri, type TexnikNavbat } from '../lib/idora/texnik-navbat';
import { bildirishnomaOqildi } from './t2-hujjat-aylanish';

export type KutilmoqdaJavob = { qatorlar: Karta[]; jami: number; oqilmagan: number };
export type Natija<T> = { ok: true; natija: T } | { ok: false; error: string };

export async function kutilmoqdaOl(kompaniyaId: number, p: { limit?: number; offset?: number; obyektId?: number | null } = {}): Promise<Natija<KutilmoqdaJavob>> {
  const q = new URLSearchParams({ kompaniya_id: String(kompaniyaId) });
  if (p.limit) q.set('limit', String(p.limit));
  if (p.offset) q.set('offset', String(p.offset));
  if (p.obyektId) q.set('obyekt_id', String(p.obyektId));
  try {
    const r = await fetch('/api/kutilmoqda?' + q.toString(), { credentials: 'same-origin' });
    const d = await r.json().catch(() => null) as (Partial<KutilmoqdaJavob> & { ok?: boolean; error?: string }) | null;
    if (!d || d.ok === false) return { ok: false, error: d?.error || `Server javob bermadi (HTTP ${r.status})` };
    return { ok: true, natija: { qatorlar: d.qatorlar ?? [], jami: d.jami ?? 0, oqilmagan: d.oqilmagan ?? 0 } };
  } catch (e) { return { ok: false, error: 'Tarmoq: ' + (e instanceof Error ? e.message : String(e)) }; }
}

/** Kartani ochganda unga tegishli o'qilmagan bildirishnomalar mavjud yo'l bilan o'qilgan deb belgilanadi. */
export const kartaOqildi = (idlar: number[]) => (idlar.length ? bildirishnomaOqildi(idlar) : Promise.resolve({ ok: true as const, natija: {} }));

/** Bosh muhandis: texnik qarorlar navbati (shu shlyuz, korinish=texnik). */
export async function texnikNavbatOl(kompaniyaId: number, p: { tur?: QarorTuri | null; limit?: number; offset?: number } = {}): Promise<Natija<TexnikNavbat>> {
  const q = new URLSearchParams({ kompaniya_id: String(kompaniyaId), korinish: 'texnik' });
  if (p.tur) q.set('tur', p.tur);
  if (p.limit) q.set('limit', String(p.limit));
  if (p.offset) q.set('offset', String(p.offset));
  try {
    const r = await fetch('/api/kutilmoqda?' + q.toString(), { credentials: 'same-origin' });
    const d = await r.json().catch(() => null) as { ok?: boolean; error?: string } | null;
    if (!d || d.ok === false) return { ok: false, error: d?.error || `Server javob bermadi (HTTP ${r.status})` };
    return navbatmi(d) ? { ok: true, natija: d } : { ok: false, error: 'Server javobi tushunarsiz' };
  } catch (e) { return { ok: false, error: 'Tarmoq: ' + (e instanceof Error ? e.message : String(e)) }; }
}
