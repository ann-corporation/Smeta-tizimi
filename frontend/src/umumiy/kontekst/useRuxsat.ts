/**
 * Joriy ish joyidagi ruxsat: tugma ko'rsatishdan oldin so'raladi (ishlamaydigan tugma chizilmaydi). Qaror baribir serverda.
 * Ruxsatlar ro'yxati kelmagan bo'lsa (eski server) — true: ekran avvalgidek ishlaydi, server o'zi rad etadi.
 */
import { useKompaniya } from './KompaniyaKontekst';

export function useRuxsat(kod: string): boolean {
  const { superadmin, joriy } = useKompaniya();
  return !!superadmin || !joriy?.permissions || joriy.permissions.includes(kod);
}
