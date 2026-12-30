/**
 * Ish joyi almashganda kompaniya keshi to'liq tozalanadi (qc.clear), lekin odamning o'z ma'lumoti (sessiya, a'zolik) ish
 * joyiga bog'liq emas: u saqlab qo'yiladi — aks holda butun qobiq skeletga qaytib, sekin serverda shu holda turardi.
 */
import type { QueryClient } from '@tanstack/react-query';

const SHAXSIY = [['sessiya'], ['men']] as const;

export const shaxsiyKeshOl = (qc: QueryClient) => SHAXSIY.map((k) => [k, qc.getQueryData(k)] as const);

export function shaxsiyKeshQoy(qc: QueryClient, saqlangan: ReturnType<typeof shaxsiyKeshOl>): void {
  for (const [k, v] of saqlangan) if (v !== undefined) qc.setQueryData(k, v);
}
