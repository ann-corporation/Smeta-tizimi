/**
 * shartnoma-shablon — shartnoma va ilova qog'ozlari shablonlari kutubxonasi (2 va 3 tomonli). Hujjat dvigateli reestrida
 * `shartnoma` turi sifatida ro'yxatdan o'tgan (lib/hujjat-dvigatel/reestr.ts).
 */
import type { HujjatTur } from './turlar';

export * from './turlar';
export * from './katalog';
export * from './tomonlar';
export * from './matn';

/**
 * Token kaliti (meta.hujjat). FAQAT mavjud, tasdiqlangan kalit ishlatiladi; shartnoma hujjatlari uchun mos kalit YO'Q
 * (t2_token_narx_tolovchi da shartnoma qatori yo'q) → null: yuklab olish va shartnomaga fayl biriktirish yopiq, sababi ko'rsatiladi.
 * Egasi tasdiqlashi kerak bo'lgan kalitlar — KERAKLI_TOKEN_KALITLARI (tasdiqlangach shu yerga yoziladi, boshqa kod o'zgarmaydi).
 */
export const SHARTNOMA_HUJJAT_TOKEN: Readonly<Record<HujjatTur, string | null>> = { shartnoma: null, ds: null, bekor: null, qabul: null, pretenziya: null };

export const KERAKLI_TOKEN_KALITLARI: Readonly<Record<HujjatTur, string>> = {
  shartnoma: 'SHARTNOMA', ds: 'SHARTNOMA_DS', bekor: 'SHARTNOMA_BEKOR', qabul: 'SHARTNOMA_QABUL_AKT', pretenziya: 'PRETENZIYA',
};

export const TOKEN_YOQ_SABAB = 'Shartnoma hujjatlari uchun token kaliti hali tasdiqlanmagan — yuklab olish va shartnomaga biriktirish vaqtincha yopiq. Matnni ekranda ko‘rish mumkin.';

/** Yaratilgan fayl t2_shartnoma_hujjat ga qaysi tur bilan bog'lanadi (DS — faqat mavjud DS yozuvi tanlansa 'ds'). */
export function bogTuri(h: HujjatTur, dsId: number | null): 'asosiy' | 'ds' | 'ilova' {
  if (h === 'shartnoma') return 'asosiy';
  if (h === 'ds' && dsId != null) return 'ds';
  return 'ilova';
}
