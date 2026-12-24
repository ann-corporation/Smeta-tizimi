/** Prorab o'z obyektiga kompaniyada BOR ustani qo'yadi yoki oladi (20270220233000). Kutilgan shakl bo'lmasa — xato, bo'sh ro'yxat emas. */
import { yozAmali, yangiOperationId } from './supabase';
import { vaqtliOqish } from './vaqtli-fetch';

export type ObyektUsta = { id: number; ism: string; rol: string; bor: boolean };
export type UstalarNatija = { ok: true; odamlar: ObyektUsta[] } | { ok: false; code?: string };

export function ustalarTekshir(n: unknown): ObyektUsta[] | null {
  const j = n as { ok?: unknown; odamlar?: unknown } | null;
  if (!j || j.ok !== true || !Array.isArray(j.odamlar)) return null;
  const q = j.odamlar as (Record<string, unknown> | null)[];
  if (q.some((x) => !x || !Number.isSafeInteger(x.id) || typeof x.ism !== 'string' || typeof x.bor !== 'boolean')) return null;
  return q.map((x) => ({ id: x!.id as number, ism: x!.ism as string, rol: String(x!.rol ?? ''), bor: x!.bor as boolean }));
}

export async function obyektUstalarOl(kompaniyaId: number, obyektId: number): Promise<UstalarNatija> {
  try {
    const r = await vaqtliOqish('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ soro: 'obyekt_ustalar_v1', kompaniya_id: kompaniyaId, obyekt_id: obyektId }) });
    const j = await r.json().catch(() => null) as { ok?: boolean; natija?: unknown; code?: string } | null;
    const odamlar = j?.ok ? ustalarTekshir(j.natija) : null;
    return odamlar ? { ok: true, odamlar } : { ok: false, code: j?.ok ? 'SHAKL' : j?.code };
  } catch { return { ok: false }; }
}

export async function obyektUstaBiriktir(kompaniyaId: number, obyektId: number, foydalanuvchiId: number, bor: boolean): Promise<boolean> {
  const r = await yozAmali({ amal: 'obyekt_usta_biriktir_v1', kompaniya_id: kompaniyaId, obyekt_id: obyektId, foydalanuvchi_id: foydalanuvchiId, bor, operation_id: yangiOperationId() }) as { ok: boolean; bor?: unknown };
  return r.ok === true && r.bor === bor;
}
