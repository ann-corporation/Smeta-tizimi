import { useMemo } from 'react';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import type { SozlamaKontekst } from './ruxsat';

/** Joriy kompaniya kontekstidan sozlama ko'rinish konteksti (rail va qatlam sahifasi BIR xil qoida). */
export function useSozlamaKontekst(): SozlamaKontekst {
  const k = useKompaniya();
  return useMemo(() => ({
    superadmin: !!k.superadmin, joriyId: k.globalRejim ? null : (k.joriy?.id ?? null), turi: k.joriy?.turi,
    isDirector: !!k.joriy?.is_director, permissions: k.joriy?.permissions,
  }), [k.superadmin, k.globalRejim, k.joriy?.id, k.joriy?.turi, k.joriy?.is_director, k.joriy?.permissions]);
}