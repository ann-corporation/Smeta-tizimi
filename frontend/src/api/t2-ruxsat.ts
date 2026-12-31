/** Obyekt ruxsatnomalari va TSh reestri klienti: /api/ruxsat (actor sessiyadan; tahrir roli bazada tekshiriladi). */
import type { RuxsatForma, RuxsatRoyxat } from '../lib/ruxsat/ruxsat';

export type RuxsatNatija<T> = ({ ok: true } & T) | { ok: false; error: string; code?: string };

export async function ruxsatRoyxat(kompaniyaId: number, obyektId: number): Promise<RuxsatRoyxat> {
  const r = await fetch(`/api/ruxsat?kompaniya_id=${kompaniyaId}&obyekt_id=${obyektId}`, { credentials: 'same-origin' });
  const j = await r.json().catch(() => null) as (RuxsatRoyxat | { ok: false; error?: string }) | null;
  if (!j || j.ok !== true) throw new Error((j && 'error' in j && j.error) || `Server javob bermadi (HTTP ${r.status})`);
  return j;
}

export async function ruxsatSaqla(p: { kompaniyaId: number; obyektId: number; id?: number | null; forma: RuxsatForma; /** Server `kengaytma` bergan bo'lsa ariza sanasi ham yuboriladi. */ keng?: boolean; operationId?: string }): Promise<RuxsatNatija<{ id: number }>> {
  const f = p.forma;
  try {
    const r = await fetch('/api/ruxsat', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
      kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId, id: p.id ?? undefined, tur: f.tur, beruvchi_nom: f.beruvchi_nom, raqam: f.raqam,
      ...(p.keng ? { ariza_sana: f.ariza_sana || null } : {}), sana: f.sana || null, muddat: f.muddat || null, holat: f.holat, masul_id: f.masul_id ? Number(f.masul_id) : null, fayl_id: f.fayl_id, izoh: f.izoh,
      operation_id: p.operationId ?? crypto.randomUUID() }) });
    const j = await r.json().catch(() => null) as { ok?: boolean; id?: number; error?: string; code?: string } | null;
    return j?.ok && j.id != null ? { ok: true, id: j.id } : { ok: false, error: j?.error || 'Saqlanmadi', code: j?.code };
  } catch { return { ok: false, error: 'Tarmoq xatosi' }; }
}
