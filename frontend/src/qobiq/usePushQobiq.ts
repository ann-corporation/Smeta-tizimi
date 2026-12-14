import { useQueryClient } from '@tanstack/react-query';
import { usePushOqilmagan, usePushYangila } from '../push/usePush';

/**
 * Qobiq uchun push ulanishi (F3): «Sizdan kutilmoqda» server signalida qayta o'qiladi (polling yo'q); qaytadi — suhbatlardagi jami o'qilmagan
 * (WS `salom{oq}` va `royxat` freymlaridan; Bosh bo'limi nishoni uchun, HTTP so'rovisiz). Balans signali `Balanslar` ichida.
 */
export function usePushQobiq(): number {
  const qc = useQueryClient();
  usePushYangila('kutilmoqda', () => { void qc.invalidateQueries({ queryKey: ['qobiq-kutilmoqda'] }); });
  return usePushOqilmagan();
}

/** Nishon matni: 0 -> yashirin; 99 dan ortiq -> «99+». */
export const nishonMatni = (n: number): string | null => (n > 0 ? (n > 99 ? '99+' : String(n)) : null);