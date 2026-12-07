import { useQueries } from '@tanstack/react-query';
import { useMemo } from 'react';
import { OSTATKA_PAKET_CHUNK, objectOstatkaPaketOl, type OstatkaPaketQator } from '../../api/t2-object-ostatka';

/** Obyektlar bo'yicha ostatka paketi (3 daraja). O'qilmagan paket — xaritada yo'q: kartada ustamasiz yorlig'i bilan eski ko'rinish. */
export function useOstatkaPaketlari(companyId: number, ids: readonly number[]) {
  const sorted = useMemo(() => [...new Set(ids)].sort((a, b) => a - b), [ids]);
  const chunks = useMemo(() => {
    const out: number[][] = [];
    for (let i = 0; i < sorted.length; i += OSTATKA_PAKET_CHUNK) out.push(sorted.slice(i, i + OSTATKA_PAKET_CHUNK));
    return out;
  }, [sorted]);
  const queries = useQueries({
    queries: chunks.map(chunk => ({
      queryKey: ['pto-object-ostatka-paket', companyId, chunk],
      enabled: Number.isInteger(companyId) && companyId > 0,
      staleTime: 60_000, retry: false, refetchOnWindowFocus: false,
      queryFn: ({ signal }: { signal: AbortSignal }) => objectOstatkaPaketOl(companyId, chunk, signal),
    })),
  });
  const key = queries.map(q => q.dataUpdatedAt + ':' + q.status).join('|');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => new Map<number, OstatkaPaketQator>(queries.flatMap(q => q.data ?? []).map(r => [r.obyekt_id, r] as const)), [key]);
}
