/**
 * Ro'yxatdan o'tgandan keyingi «Xush kelibsiz» xabari: bonusni FAQAT haqiqatan berilgan bo'lsa «sovg'a» deydi.
 * Telefon tasdig'i kutilayotgan bo'lsa (bonus ushlangan) — va'da emas, aniq keyingi qadam; holat noma'lum bo'lsa — hech narsa va'da qilmaydi.
 * Manba: /api/telefon-tasdiq (t2_token_sinov_holat_v1), ya'ni bazadagi HAQIQIY holat.
 */
import { t } from '../i18n/til';
import { BONUS_TOKEN, sonFormat } from '../components/public-entry/narxlar';
import type { TelefonHolat } from '../api/telefon-tasdiq';

export type BonusKorinish = 'berilgan' | 'kutmoqda' | 'yoq';

/** Holatdan ko'rinish: berilgan | kutmoqda (telefon tasdig'i kerak) | yoq (rad / noma'lum / bonus yo'q). */
export function bonusKorinish(h: TelefonHolat | null): BonusKorinish {
  if (!h) return 'yoq';
  if (h.bonus === 'berilgan' || h.bonus === 'berildi') return 'berilgan';
  if (h.bonus === 'kutmoqda' || (h.bonus === 'keyin' && !h.telefon_tasdiqlangan)) return 'kutmoqda';
  return 'yoq';
}

export function xushKelibsizMatni(h: TelefonHolat | null): string {
  const n = sonFormat(h && h.miqdor > 0 ? h.miqdor : BONUS_TOKEN);
  switch (bonusKorinish(h)) {
    case 'berilgan': return t('Xush kelibsiz! Hisobingiz tayyor, {n} token sovg‘a. Birinchi obyektingizni oching.', { n });
    case 'kutmoqda': return t('Xush kelibsiz! Hisobingiz tayyor. {n} token olish uchun telefonni tasdiqlang — «Bugun» sahifasida.', { n });
    default: return t('Xush kelibsiz! Hisobingiz tayyor. Birinchi obyektingizni oching.');
  }
}
