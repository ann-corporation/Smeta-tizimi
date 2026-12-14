/**
 * Kod xatlari uchun umumiy yuboruvchi (kirish-email va royxat-email-kod bir xil qoida).
 * EMAIL_FROM berilmasa — Resend sinov manzili: domen tasdiqlanmaguncha Resend kodni faqat Resend hisobi egasiga yetkazadi (403).
 * Hamma foydalanuvchiga yetishi uchun: Resend'da o'z domeningiz (masalan qurai.uz) tasdiqlanadi va Cloudflare Pages sirri
 * EMAIL_FROM = 'QURAI <kod@qurai.uz>' qo'yiladi. Kod o'zgarmaydi.
 */
export const STANDART_FROM = 'QURAI <onboarding@resend.dev>';

export const emailYuboruvchi = (env: { EMAIL_FROM?: string }): string => env.EMAIL_FROM?.trim() || STANDART_FROM;

/** Resend javobi ok emas: foydalanuvchiga aniq kod va HTTP holat. */
export function resendXatosi(status: number): { code: string; xabar: string; status: number } {
  if (status === 403) return { code: 'EMAIL_SINOV_REJIMI', xabar: 'Email xizmati sinov rejimida: domen hali tasdiqlanmagan, shuning uchun kod bu manzilga yuborilmadi. Google yoki login-parol bilan kiring.', status: 503 };
  if (status === 401) return { code: 'EMAIL_KALIT_XATO', xabar: 'Email xizmati kaliti noto‘g‘ri. Administratorga xabar bering.', status: 503 };
  return { code: 'EMAIL_YUBORILMADI', xabar: 'Kod yuborib bo‘lmadi. Keyinroq urinib ko‘ring.', status: 502 };
}
