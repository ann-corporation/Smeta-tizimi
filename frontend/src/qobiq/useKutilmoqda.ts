import { useQuery } from '@tanstack/react-query';
import { kutilmoqdaOl } from '../api/t2-kutilmoqda';

/** «Sizdan kutilmoqda» (mavjud /api/kutilmoqda manbai): Bosh ro'yxatidagi qadalgan qator va «Bugun» oynasi uchun. */
export function useKutilmoqda(kompaniyaId: number | null) {
  return useQuery({
    queryKey: ['qobiq-kutilmoqda', kompaniyaId],
    enabled: kompaniyaId != null,
    staleTime: 60_000,
    retry: 1,
    placeholderData: (eski) => eski,
    queryFn: async () => {
      const r = await kutilmoqdaOl(kompaniyaId as number, { limit: 50 });
      if (!r.ok) throw new Error(r.error);
      return r.natija;
    },
  });
}
