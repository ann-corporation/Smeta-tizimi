/** Server cap (functions/api/object-financials.ts) bilan bir xil: bitta so'rovda ko'pi bilan 10 obyekt. */
export const OBJECT_FINANCIALS_MAX_IDS = 10;
/** Mijoz paketi: 5 obyekt, bir vaqtda 2 so'rov, har biriga 12 s. */
export const CHUNK_SIZE = 5;
export const MAX_IN_FLIGHT = 2;
export const CHUNK_TIMEOUT_MS = 12_000;
export type FinancialAmount = { known: number | null; unknown: number };
export type ObjectFinancials = {
  obyekt_id: number;
  smeta: FinancialAmount; fakt: FinancialAmount; f2: FinancialAmount; ostatka: FinancialAmount;
  f2_legacy_count?: number;
};
export type ObjectFinancialsResponse = { ok: true; kompaniya_id: number; objects: ObjectFinancials[] };

/** Session-authenticated server read model; no client reconstruction from all acts. */
export async function objectFinancialsOl(companyId: number, ids: readonly number[], signal?: AbortSignal): Promise<ObjectFinancialsResponse> {
  signal?.throwIfAborted();
  const unique = [...new Set(ids)].sort((a, b) => a - b);
  if (!Number.isInteger(companyId) || companyId <= 0 || !unique.length || unique.length > OBJECT_FINANCIALS_MAX_IDS || unique.some(id => !Number.isInteger(id) || id <= 0)) throw new Error('OBJECT_FINANCIALS_SCOPE');
  const params = new URLSearchParams({ kompaniya_id: String(companyId), obyektlar: unique.join(',') });
  const response = await fetch('/api/object-financials?' + params, { signal });
  const data = await response.json();
  signal?.throwIfAborted();
  if (!response.ok || data?.ok !== true || data.kompaniya_id !== companyId || !Array.isArray(data.objects)) throw new Error('OBJECT_FINANCIALS_READ_FAILED');
  const seen = new Set<number>();
  for (const row of data.objects) {
    if (!row || !unique.includes(row.obyekt_id) || seen.has(row.obyekt_id)) throw new Error('OBJECT_FINANCIALS_SCOPE');
    seen.add(row.obyekt_id);
    for (const key of ['smeta', 'fakt', 'f2', 'ostatka'] as const) {
      const amount = row[key];
      if (!amount || (amount.known !== null && (typeof amount.known !== 'number' || !Number.isFinite(amount.known))) || !Number.isInteger(amount.unknown) || amount.unknown < 0) throw new Error('OBJECT_FINANCIALS_INVALID');
    }
    if (row.f2_legacy_count !== undefined && (!Number.isInteger(row.f2_legacy_count) || row.f2_legacy_count < 0)) throw new Error('OBJECT_FINANCIALS_INVALID');
  }
  if (seen.size !== unique.length) throw new Error('OBJECT_FINANCIALS_INCOMPLETE');
  return data;
}

/* ---- Paketli o'qish: ≤5 obyekt, ≤2 parallel, har biriga timeout; bir xil obyektlar uchun bitta so'rov. ---- */
let active = 0;
const waiters: Array<() => void> = [];
function acquire(signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const abort = () => { const i = waiters.indexOf(go); if (i >= 0) waiters.splice(i, 1); reject(new DOMException('aborted', 'AbortError')); };
    const go = () => { signal.removeEventListener('abort', abort); active++; resolve(); };
    if (signal.aborted) return abort();
    signal.addEventListener('abort', abort, { once: true });
    if (active < MAX_IN_FLIGHT) go(); else waiters.push(go);
  });
}
function release() { active--; waiters.shift()?.(); }
type Flight = { company: number; ids: Set<number>; users: number; ctl: AbortController; promise: Promise<ObjectFinancialsResponse> };
const flights = new Set<Flight>();

/** Bitta paket (≤5 id). Bir xil/ichki parallel so'rovlar uchib turgan so'rovga ulanadi (takroriy chaqiriq yo'q). */
export function objectFinancialsChunkOl(companyId: number, ids: readonly number[], signal?: AbortSignal): Promise<ObjectFinancialsResponse> {
  const unique = [...new Set(ids)].sort((a, b) => a - b);
  if (unique.length > CHUNK_SIZE) return Promise.reject(new Error('OBJECT_FINANCIALS_SCOPE'));
  if (signal?.aborted) return Promise.reject(new DOMException('aborted', 'AbortError'));
  let flight = [...flights].find(f => f.company === companyId && unique.every(id => f.ids.has(id)));
  if (!flight) {
    const ctl = new AbortController();
    const created: Flight = { company: companyId, ids: new Set(unique), users: 0, ctl, promise: undefined as unknown as Promise<ObjectFinancialsResponse> };
    created.promise = (async () => {
      await acquire(ctl.signal);
      let timedOut = false;
      const timer = setTimeout(() => { timedOut = true; ctl.abort(); }, CHUNK_TIMEOUT_MS);
      try { return await objectFinancialsOl(companyId, unique, ctl.signal); }
      catch (e) { throw timedOut ? new Error('OBJECT_FINANCIALS_TIMEOUT') : e; }
      finally { clearTimeout(timer); release(); }
    })().finally(() => { flights.delete(created); });
    created.promise.catch(() => undefined);
    flights.add(created);
    flight = created;
  }
  const shared = flight;
  shared.users++;
  return new Promise<ObjectFinancialsResponse>((resolve, reject) => {
    const onAbort = () => { if (--shared.users <= 0) shared.ctl.abort(); reject(new DOMException('aborted', 'AbortError')); };
    signal?.addEventListener('abort', onAbort, { once: true });
    shared.promise.then(r => { signal?.removeEventListener('abort', onAbort); resolve({ ...r, objects: r.objects.filter(o => unique.includes(o.obyekt_id)) }); },
      e => { signal?.removeEventListener('abort', onAbort); reject(e); });
  });
}
