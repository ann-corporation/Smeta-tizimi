import { useMemo } from 'react';
import { useModullar } from '../api/t2-modul';
import { useKompaniya } from '../umumiy/kontekst/KompaniyaKontekst';
import type { NavKontekst } from '../lib/nav/navFiltr';

/** Joriy kompaniya kontekstidan menyu bilan BIR xil filtr konteksti (rol, ruxsat, modul) — AdminShell bilan bir xil. */
export function useNavKontekst(): NavKontekst {
  const k = useKompaniya();
  const modullar = useModullar(k.globalRejim ? null : k.joriy?.id).data;
  const rol = k.superadmin ? 'superadmin' : (k.joriy?.rol ?? '');
  return useMemo(() => ({ superadmin: !!k.superadmin, rol, permissions: k.joriy?.permissions, modullar }), [k.superadmin, rol, k.joriy?.permissions, modullar]);
}
