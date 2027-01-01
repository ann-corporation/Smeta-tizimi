/** Bozor (e'lon, so'rov, profil) server kodlari → odam tilidagi sabab. Matnlar chaqiruvchida t() dan o'tadi. */
export const BOZOR_XATO: Readonly<Record<string, string>> = {
  NARX_KERAK: 'Narx kiriting (QQS siz).', NARX_NOTOGRI: 'Narx noto‘g‘ri.', TAQIQLANGAN_SOZ: 'Matnda taqiqlangan so‘z bor.', SARLAVHA_KERAK: 'Nom kamida 3 belgi bo‘lsin.',
  BIRLIK_KERAK: 'Birlikni tanlang.', PROFIL_KERAK: 'Avval profilingizni saqlang.', YASHIRIN: 'Bu e‘lon moderator tomonidan yashirilgan.', OZ_SOROVINGIZ: 'O‘z kompaniyangiz so‘roviga taklif berib bo‘lmaydi.',
  SOROV_YOPIQ: 'So‘rov yopilgan.', RASM_NOTOGRI: 'Rasm noto‘g‘ri.', BLOKLANGAN: 'Profil bloklangan.', HAJM_NOTOGRI: 'Rasm 2 MB dan kichik bo‘lsin.', TUR_NOTOGRI: 'Rasm JPG, PNG yoki WEBP bo‘lsin.',
};
export const bozorXatosi = (kod: string) => BOZOR_XATO[kod] ?? 'Bajarib bo‘lmadi. Qayta urinib ko‘ring.';
