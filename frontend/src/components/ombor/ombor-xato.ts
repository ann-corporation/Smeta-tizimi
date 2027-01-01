import { t } from '../../i18n/til';

/** Omborchi xato kodlari -> tushunarli matn (web ekranlari uchun umumiy). */
const KOD: Record<string, string> = {
  QOLDIQ_YETMAYDI: 'Ostatka yetmaydi — chiqim yozilmadi.', PERMISSION_DENIED: 'Bu amal uchun ruxsat yo‘q.', DATE_IN_FUTURE: 'Sana kelajakda bo‘lishi mumkin emas.',
  INVALID_INPUT: 'Ma’lumot noto‘g‘ri (nom, birlik, miqdor).', OPERATION_ID_CONFLICT: 'Bu amal boshqa ma’lumot bilan yuborilgan. Sahifani yangilang.',
  NETWORK: 'Aloqa yo‘q. Qayta urinib ko‘ring.', ALREADY_REVERSED: 'Bu yozuv allaqachon tuzatilgan.', MOVEMENT_NOT_CORRECTABLE: 'Bu yozuvni tuzatib bo‘lmaydi.',
  TOKEN_YETMAYDI: 'Tokenlar yetarli emas.', BYUDJET_TUGADI: 'AI oylik limiti tugadi.', VOICE_NOT_CONFIGURED: 'Ovozni matnga o‘tkazish yoqilmagan.',
  DATE_INVALID: 'Sana noto‘g‘ri.',
  OBYEKT_QOLDIQ_YETMAYDI: 'Obyektda bu materialning qoldig‘i yetmaydi — tuzatilmadi (bir qismi ishga sarflangan bo‘lishi mumkin).',
  JUFT_TOPILMADI: 'Obyektga kirim yozuvi topilmadi — tuzatilmadi. Administratorga ayting.',
  XARID_KIRIMI: 'Bu kirim xarid qilingan (zayavka yoki qarz bog‘langan), buyurtmachi bergan deb belgilanmaydi.',
  KIRIM_BEKOR: 'Bu kirim bekor qilingan, belgilab bo‘lmaydi.', KIRIM_TOPILMADI: 'Kirim yozuvi topilmadi.', BOSHQA_OBYEKT: 'Bu kirim boshqa obyekt uchun belgilangan. Avval o‘sha yerda belgini oling.',
  IKKI_JOYDA: 'Bu material markaziy omborda yoki obyektda allaqachon belgilangan. Ikki marta sanalmasligi uchun bitta joyda belgilang.',
  OBYEKT_BEGONA: 'Bu obyektga ruxsatingiz yo‘q.', MIGRATSIYA_YOQ: 'Bu imkoniyat serverda hali yoqilmagan.',
};
export const omborXatoMatni = (code?: string, xabar?: string) => t(KOD[code ?? ''] ?? xabar ?? 'Bajarilmadi. Birozdan keyin urinib ko‘ring.');