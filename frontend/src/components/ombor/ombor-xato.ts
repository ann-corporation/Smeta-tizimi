import { t } from '../../i18n/til';

/** Omborchi xato kodlari -> tushunarli matn (web ekranlari uchun umumiy). */
const KOD: Record<string, string> = {
  QOLDIQ_YETMAYDI: 'Ostatka yetmaydi — chiqim yozilmadi.', PERMISSION_DENIED: 'Bu amal uchun ruxsat yo‘q.', DATE_IN_FUTURE: 'Sana kelajakda bo‘lishi mumkin emas.',
  INVALID_INPUT: 'Ma’lumot noto‘g‘ri (nom, birlik, miqdor).', OPERATION_ID_CONFLICT: 'Bu amal boshqa ma’lumot bilan yuborilgan. Sahifani yangilang.',
  NETWORK: 'Aloqa yo‘q. Qayta urinib ko‘ring.', ALREADY_REVERSED: 'Bu yozuv allaqachon tuzatilgan.', MOVEMENT_NOT_CORRECTABLE: 'Bu yozuvni tuzatib bo‘lmaydi.',
  TOKEN_YETMAYDI: 'Tokenlar yetarli emas.', BYUDJET_TUGADI: 'AI oylik limiti tugadi.', VOICE_NOT_CONFIGURED: 'Ovozni matnga o‘tkazish yoqilmagan.',
  MIQDOR_KOP: 'So‘ralganidan ko‘p berib bo‘lmaydi. Ro‘yxatni yangilang.', BIRLIK_FARQ: 'Birlik talabnomadagidan boshqa — boshqa materialni tanlang.',
  HOLAT_NOTOGRI: 'Bu talabnoma endi ochiq emas. Ro‘yxatni yangilang.', ZAYAVKA_TOPILMADI: 'Talabnoma topilmadi.', HUJJAT_TOPILMADI: 'Hujjat topilmadi.',
  JAVOB_NOTOGRI: 'Server javobi tushunarsiz. Birozdan keyin urinib ko‘ring.', MOVEMENT_NOT_FOUND: 'Bu yozuv topilmadi.',
  DATE_INVALID: 'Sana noto‘g‘ri.',
};
export const omborXatoMatni = (code?: string, xabar?: string) => t(KOD[code ?? ''] ?? xabar ?? 'Bajarilmadi. Birozdan keyin urinib ko‘ring.');