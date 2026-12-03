import { t } from '../../i18n/til';

/** Server/gateway xato kodi → foydalanuvchi matni (4 tilda). Noma'lum kod — server matni yoki umumiy xabar. */
export function narxXatoMatni(r: { code?: string; error?: string; xabar?: string } | null | undefined): string {
  const kod = `${r?.code ?? ''} ${r?.error ?? ''}`;
  if (/VERSION_CONFLICT/.test(kod)) return t('Yozuv boshqa joyda oʻzgargan — sahifani yangilab, qayta urinib koʻring.');
  if (/INDEKS_TAKROR/.test(kod)) return t('Bu kategoriya/hudud/davr/baza uchun faol indeks bor — avval uni bekor qiling.');
  if (/IMPORT_XATO/.test(kod)) return t('Fayldagi qatorlar serverda qabul qilinmadi.');
  if (/BAZA_SANA_REQUIRED/.test(kod)) return t('Indeksli rejim uchun baza sana majburiy.');
  if (/CHEGARA_NOTOGRI/.test(kod)) return t('Chegara 0 dan 1000 gacha foiz boʻlishi kerak.');
  if (/QIYMAT_NOTOGRI/.test(kod)) return t('Sana yoki son notoʻgʻri.');
  if (/SHARTNOMA_NOT_FOUND/.test(kod)) return t('Shartnoma topilmadi.');
  if (/PERMISSION_DENIED|42501/.test(kod)) return t('Bu amal uchun ruxsat yoʻq.');
  return r?.error || r?.xabar || r?.code || t('Saqlab boʻlmadi.');
}
