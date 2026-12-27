import { queryOptions } from '@tanstack/react-query';
import { tokenHolatOl } from '../../api/t2-token';

/**
 * Token holati (`token_holat_v1`) uchun YAGONA so'rov keshi. Yuqori paneldagi balans ham, tugmadagi narx ham shu kalitdan o'qiydi —
 * aks holda bir sahifa ochilishida bitta o'qish 2–3 marta ketardi (soni vaqtga bog'liq).
 */
export function tokenHolatSorovi(kompaniyaId: number) {
  return queryOptions({
    queryKey: ['akkaunt-token', kompaniyaId] as const,
    queryFn: async () => { const r = await tokenHolatOl(kompaniyaId); if (!r.ok) throw new Error(r.error); return r.natija; },
  });
}
