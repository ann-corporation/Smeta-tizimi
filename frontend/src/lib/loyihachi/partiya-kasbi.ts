/** Pudratchi bo'lmagan kompaniya rahbariga AI nomi va namuna savollar («Direktor yordamchisi» o'rniga). Ruxsat o'zgarmaydi. */
import type { Partiya } from '../../qobiq/tomon/tomonPartiya';
import { t } from '../../i18n/til';

export function partiyaKasbi(p: Partiya): { nom: string; vazifa: string; namuna_savollar: string[] } {
  if (p === 'loyihachi') return { nom: t('Loyihachi yordamchisi'), vazifa: t('Chizmalar, revizyalar, savollar va remarklar bo‘yicha yordam.'), namuna_savollar: [t('Javobsiz RFI qancha?'), t('Tasdiq kutayotgan reviziyalar qaysi?')] };
  if (p === 'texnadzor') return { nom: t('Texnik nazorat yordamchisi'), vazifa: t('Predpisaniyalar va tekshiruvlar bo‘yicha yordam.'), namuna_savollar: [t('Ochiq predpisaniyalar qancha?')] };
  if (p === 'laboratoriya') return { nom: t('Laboratoriya yordamchisi'), vazifa: t('Sinov so‘rovlari va namunalar bo‘yicha yordam.'), namuna_savollar: [t('Shu haftada qaysi namunalar sinaladi?')] };
  if (p === 'yetkazuvchi') return { nom: t('Yetkazib beruvchi yordamchisi'), vazifa: t('Buyurtmalar va to‘lovlar bo‘yicha yordam.'), namuna_savollar: [t('Bugun nima jo‘natishim kerak?'), t('Kim menga to‘lamagan?'), t('Menga qaysi so‘rovlar keldi?')] };
  return { nom: t('Buyurtmachi yordamchisi'), vazifa: t('Qabul navbati va shartnomalar bo‘yicha yordam.'), namuna_savollar: [t('Tasdiqimni nima kutyapti?')] };
}

/**
 * AI javobi ustidagi nom. Server «direktor» profili uchun doim «Direktor yordamchisi» deydi; panel esa kompaniya turiga qarab to'g'ri nomni biladi
 * (loyihachi, texnazorat...). Profil bir xil bo'lsa — panel nomi; boshqa profil (masalan «Bugalter yordamchisi») — serverniki.
 */
export function javobKasbNomi(javob: { nom?: string; profil?: string } | null | undefined, panel: { nom: string; profil: string } | null | undefined): string | null {
  if (panel && javob?.profil === 'direktor' && panel.profil === 'direktor') return panel.nom;
  return javob?.nom ?? null;
}
