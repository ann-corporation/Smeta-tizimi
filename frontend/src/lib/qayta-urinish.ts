/**
 * Navbat/poller'lar uchun UMUMIY qayta urinish qoidasi (2026-12-27 «qayta urinish bo'roni»dan keyin).
 * Faqat tarmoq/5xx/vaqt chegarasi qayta uriniladi; biznes/validatsiya/versiya ziddiyati YAKUNIY.
 * Urinishlar soni ham, umumiy vaqt ham cheklangan — keyin yozuv «rad etildi» bo'lib qoladi (qo'lda qayta yuboriladi).
 */
export const MAX_URINISH = 30;
export const MAX_MUDDAT_MS = 7 * 24 * 3600 * 1000;
const ASOS_MS = 15_000;
const SHIFT_MS = 15 * 60_000;

/** HTTP holati bo'yicha: 0/noma'lum (tarmoq), 408, 429, 5xx — vaqtinchalik. */
export const qaytaUrinsaBoladi = (status: number | null | undefined): boolean => !status || status === 408 || status === 429 || status >= 500;

/** Eksponensial kutish + jitter: [yarmi, to'liq] oralig'ida. */
export function kechikish(urinish: number, tasodif: () => number = Math.random): number {
  const d = Math.min(SHIFT_MS, ASOS_MS * 2 ** Math.max(0, urinish - 1));
  return Math.round(d / 2 + tasodif() * (d / 2));
}

/** Shu urinishdan keyin yana urinilmaydimi. */
export const urinishTugadi = (urinish: number, yaratildi: number, hozir: number = Date.now()): boolean =>
  urinish >= MAX_URINISH || hozir - yaratildi >= MAX_MUDDAT_MS;
