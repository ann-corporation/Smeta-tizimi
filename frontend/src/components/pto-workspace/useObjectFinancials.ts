import { useQueries, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { T2Obyekt } from '../../api/supabase';
import { CHUNK_SIZE, objectFinancialsChunkOl, type ObjectFinancials } from '../../api/t2-object-financials';
import { onEntityChanged } from '../../api/entity-consistency';
import { makeFinancialSummarizer } from './financials';

export const RETRY_DELAY_MS = 5_000;
/** 'partial' — ba'zi obyektlar hali so'ralmagan (lazy): jami qisman, «noma'lum» — hech qachon 0 emas. */
export type FinancialScopeState = 'ready' | 'loading' | 'failed' | 'partial';
const EMPTY: readonly ObjectFinancials[] = [];

/**
 * Paketli (≤5 obyekt), progressiv o'qish: har paket o'z so'rovi, bir vaqtda ≤2 (api qatlamida), har biriga timeout.
 * Avtomatik qayta urinish — faqat BITTA (5 s kechikish bilan); undan keyin paket «failed» holatida qoladi va
 * foydalanuvchi «Qayta urinish» bosmaguncha so'rov yuborilmaydi (fokus/qayta mount ham so'rov yubormaydi).
 * Yuklanmagan/yiqilgan obyekt jamiga 0 bo'lib kirmaydi: summarizer uni «noma'lum» deb hisoblaydi.
 */
export function useObjectFinancials(companyId: number, objects: readonly T2Obyekt[], scope?: readonly number[]) {
  const cache = useQueryClient();
  useEffect(() => onEntityChanged(event => {
    if (event.detail.kompaniyaId === companyId) void cache.invalidateQueries({ queryKey: ['pto-object-financials', companyId] });
  }), [cache, companyId]);
  /* scope berilsa — faqat shu id'lar so'raladi (ochilgan loyiha); scope'dan tashqari obyekt so'ralmaydi va
     «noma'lum» bo'lib qoladi (0 emas). undefined — kompaniyaning hamma obyekti. */
  const scopeKey = scope ? [...new Set(scope)].sort((a, b) => a - b).join(',') : null;
  const ordered = useMemo(() => {
    const allowed = scopeKey === null ? null : new Set(scopeKey ? scopeKey.split(',').map(Number) : []);
    return [...new Map(objects.filter(o => o.kompaniya_id === companyId && (!allowed || allowed.has(o.id))).map(o => [o.id, o])).values()].sort((a, b) => a.id - b.id);
  }, [objects, companyId, scopeKey]);
  /* Paketlar barqaror: scope o'sganda (ildiz ko'rinishda qatorlar ko'ringan sari) avval olingan paket qayta so'ralmaydi —
     faqat yangi id'lar yangi paketlarga bo'linadi. Scope'dan chiqqan id bor paket qayta tuziladi. */
  const partition = useRef<{ companyId: number; chunks: number[][] }>({ companyId, chunks: [] });
  const chunks = useMemo(() => {
    if (partition.current.companyId !== companyId) partition.current = { companyId, chunks: [] };
    const byId = new Map(ordered.map(o => [o.id, o]));
    const kept: number[][] = [];
    const assigned = new Set<number>();
    for (const c of partition.current.chunks) {
      const ids = c.filter(id => byId.has(id));
      if (ids.length) { kept.push(ids); ids.forEach(id => assigned.add(id)); }
    }
    const fresh = ordered.filter(o => !assigned.has(o.id)).map(o => o.id);
    for (let i = 0; i < fresh.length; i += CHUNK_SIZE) kept.push(fresh.slice(i, i + CHUNK_SIZE));
    partition.current.chunks = kept;
    return kept.map(c => c.map(id => byId.get(id)!));
  }, [ordered, companyId]);
  const allIds = useMemo(() => new Set(objects.filter(o => o.kompaniya_id === companyId).map(o => o.id)), [objects, companyId]);
  const enabled = Number.isInteger(companyId) && companyId > 0;
  const queries = useQueries({
    queries: chunks.map(chunk => ({
      queryKey: ['pto-object-financials', companyId, chunk.map(o => [o.id, o.versiya, o.yangilandi])],
      enabled,
      staleTime: 60_000,
      retry: (count: number) => count < 1,
      retryDelay: RETRY_DELAY_MS,
      refetchOnWindowFocus: false, refetchOnReconnect: false, retryOnMount: false,
      queryFn: ({ signal }: { signal: AbortSignal }) => objectFinancialsChunkOl(companyId, chunk.map(o => o.id), signal),
    })),
  });
  const rows = useMemo(() => {
    const out: ObjectFinancials[] = [];
    for (const q of queries) if (!q.isError && q.data) out.push(...q.data.objects);
    return out.length ? out : EMPTY;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queries.map(q => q.dataUpdatedAt + ':' + q.status).join('|')]);
  const sum = useMemo(() => makeFinancialSummarizer(rows), [rows]);
  const chunkOf = useMemo(() => new Map(chunks.flatMap((c, i) => c.map(o => [o.id, i] as const))), [chunks]);
  const status = (i: number): FinancialScopeState => { const q = queries[i]; return q.isError ? 'failed' : q.data ? 'ready' : 'loading'; };
  const statusKey = queries.map(q => q.status).join('|');
  const state = useCallback((ids: readonly number[]): FinancialScopeState => {
    let loading = false, partial = false;
    for (const id of new Set(ids)) {
      const i = chunkOf.get(id);
      if (i === undefined) { if (allIds.has(id)) partial = true; continue; }
      const s = status(i);
      if (s === 'failed') return 'failed';
      if (s === 'loading') loading = true;
    }
    return loading ? 'loading' : partial ? 'partial' : 'ready';
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chunkOf, allIds, statusKey, rows]);
  const retry = useCallback(() => { queries.forEach(q => { if (q.isError) void q.refetch(); }); },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [statusKey]);
  return {
    loading: queries.some(q => !q.isError && !q.data),
    failed: queries.some(q => q.isError),
    retry,
    state,
    sum,
  };
}
