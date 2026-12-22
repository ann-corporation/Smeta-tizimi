/** «Nimani eslab qoldim» mijozi: /api/smeta-ai (amal: ai_xotira*). Javob chegarada tekshiriladi (qoida 16). */
import { xotiraJavobi, type XotiraBand, type XotiraDoira, type XotiraHavola, type XotiraTur } from '../lib/ai-xotira/xotira';
import type { Havola } from '../lib/ai-xotira/filtr';

export type XotiraRoyxat = { holat: 'ok'; yozuvlar: XotiraBand[] } | { holat: 'yoq' } | { holat: 'xato'; xabar: string };
export type XotiraYuklovchi = (kompaniyaId: number) => Promise<XotiraRoyxat>;
export type XotiraYozNatija = { ok: true; id: number | null } | { ok: false; code: string; sabab?: string; havola?: Havola };

async function post(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const r = await fetch('/api/smeta-ai', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => null);
  if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error('Server javobi noto‘g‘ri');
  return j as Record<string, unknown>;
}

export async function aiXotiraRoyxat(kompaniyaId: number): Promise<XotiraRoyxat> {
  try {
    const j = await post({ amal: 'ai_xotira', kompaniya_id: kompaniyaId });
    if (j.ok === false && j.code === 'FUNKSIYA_YOQ') return { holat: 'yoq' };
    if (j.ok === false) return { holat: 'xato', xabar: String(j.code ?? 'Xato') };
    return { holat: 'ok', yozuvlar: xotiraJavobi(j).yozuvlar };
  } catch (e) { return { holat: 'xato', xabar: e instanceof Error ? e.message : 'Xato' }; }
}

export const yangiAmalId = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`).replace(/[^A-Za-z0-9_-]/g, '');

export async function aiXotiraYoz(kompaniyaId: number, y: { id?: number | null; doira: Exclude<XotiraDoira, 'tizim'>; obyekt_id?: number | null; tur: XotiraTur; mazmun: string; havola?: XotiraHavola | null; manba?: 'qolda' | 'suhbat' }, operationId = yangiAmalId()): Promise<XotiraYozNatija> {
  try {
    const j = await post({ amal: 'ai_xotira_yoz', kompaniya_id: kompaniyaId, operation_id: operationId, ...y, manba: y.manba ?? 'qolda' });
    if (j.ok === true) return { ok: true, id: typeof j.id === 'number' ? j.id : null };
    const h = j.havola && typeof j.havola === 'object' ? j.havola as Havola : undefined;
    return { ok: false, code: String(j.code ?? 'XATO'), ...(typeof j.sabab === 'string' ? { sabab: j.sabab } : {}), ...(h ? { havola: h } : {}) };
  } catch { return { ok: false, code: 'TARMOQ' }; }
}

export async function aiXotiraOchir(kompaniyaId: number, id: number, operationId = yangiAmalId()): Promise<boolean> {
  try { return (await post({ amal: 'ai_xotira_ochir', kompaniya_id: kompaniyaId, id, operation_id: operationId })).ok === true; } catch { return false; }
}
