/** Asbob va uskunalar mijozi — /api/ombor-buyruq (`asbob_*`). Javob shakli shu yerda tekshiriladi: ro'yxat massiv bo'lmasa — xato, bo'sh ro'yxat emas. */
import { omborShlyuz } from './t2-ombor';
import type { Asbob, AsbobHarakat, AsbobQolda, AsbobXodim, AsbobXulosa, KadrAsboblari } from '../lib/ombor-asbob/model';

export type AsbobXato = { ok: false; code: string; nom?: string; bor?: number; kerak?: number; muddat?: string };
export type AsbobFiltr = { qidir?: string; joy?: string; kategoriya?: string; belgi?: string };
/** shaxs = false — kimdaligi yashirilgan (ombor/kadr ruxsati yo'q): «hech kimda yo'q» deyilmaydi. */
export type AsbobRoyxat = { ok: true; bugun: string; shaxs?: boolean; jami: number; xulosa: AsbobXulosa; qatorlar: Asbob[] };
/** yashirin_soni — sizga ochiq bo'lmagan obyektlardagi yozuvlar soni (ro'yxatga kirmagan). */
export type AsbobKimda = { ok: true; bugun: string; shaxs?: boolean; yashirin_soni?: number; qatorlar: AsbobQolda[]; xodimlar: AsbobXodim[] };
export type AsbobTarix = { ok: true; jami: number; qatorlar: AsbobHarakat[] };
export type AsbobYozildi = { ok: true; takror: boolean; operatsiya_id: number; asbob_id?: number };

const obyektmi = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
async function chaqir<T extends { ok: true }>(tana: Record<string, unknown>, shakl: (r: Record<string, unknown>) => boolean): Promise<T | AsbobXato> {
  const r: unknown = await omborShlyuz<Record<string, unknown>>(tana);
  if (!obyektmi(r)) return { ok: false, code: 'SHAKL' };
  if (r.ok !== true) return { ...r, ok: false, code: typeof r.code === 'string' ? r.code : 'SHAKL' };
  return shakl(r) ? (r as T) : { ok: false, code: 'SHAKL' };
}
const qatorlarBor = (r: Record<string, unknown>) => Array.isArray(r.qatorlar) && r.qatorlar.every(obyektmi);

export const asbobRoyxat = (k: number, s: number, filtr: AsbobFiltr = {}, limit = 50, offset = 0) =>
  chaqir<AsbobRoyxat>({ amal: 'asbob_royxat', kompaniya_id: k, sklad_id: s, filtr, limit, offset }, (r) => qatorlarBor(r) && obyektmi(r.xulosa) && typeof r.jami === 'number' && (r.qatorlar as Record<string, unknown>[]).every((q) => obyektmi(q.soni) && Array.isArray(q.kimda)));
export const asbobKimda = (k: number, s: number) => chaqir<AsbobKimda>({ amal: 'asbob_kimda', kompaniya_id: k, sklad_id: s }, (r) => qatorlarBor(r) && Array.isArray(r.xodimlar));
export const asbobTarix = (k: number, s: number, p: { asbobId?: number; operatsiyaId?: number; limit?: number; offset?: number } = {}) =>
  chaqir<AsbobTarix>({ amal: 'asbob_tarix', kompaniya_id: k, sklad_id: s, ...(p.asbobId ? { asbob_id: p.asbobId } : {}), ...(p.operatsiyaId ? { operatsiya_id: p.operatsiyaId } : {}), limit: p.limit ?? 50, offset: p.offset ?? 0 }, (r) => qatorlarBor(r) && typeof r.jami === 'number');
/** Xodim qo'lidagi asboblar (hamma omborlardan) — HR kartasi ham shuni o'qiydi. */
export const asbobKadr = (k: number, kadrId: number) =>
  chaqir<KadrAsboblari>({ amal: 'asbob_kadr', kompaniya_id: k, kadr_id: kadrId }, (r) => obyektmi(r.kadr) && Array.isArray(r.asboblar) && r.asboblar.every(obyektmi) && Array.isArray(r.harakatlar));
export const asbobYoz = (k: number, s: number, harakat: string, yuk: Record<string, unknown>, operationId: string) =>
  chaqir<AsbobYozildi>({ amal: 'asbob_yoz', kompaniya_id: k, sklad_id: s, harakat, yuk, operation_id: operationId }, (r) => typeof r.operatsiya_id === 'number');
