/**
 * Bo'sh import himoyasi (2026-12-14 hodisa): fayldan bitta ham ish qatori o'qilmasa import jim «o'chiq tugma» bo'lib qolmasin
 * va qatorsiz obyektga podval / token yechiladigan hujjat yozilmasin. Sof yordamchilar - UI va tarmoq yo'q.
 */
import { t } from '../../../i18n/til';

/** Kamchilik oynasi (`kamchilik:ochish`) tayyor matn bilan ochiladi; fayl nomi va varaq nomlari - tashxis uchun. */
export function bosImportKamchilikMatni(p: { fayl?: string | null; varaqlar?: readonly string[]; sabab: string }): string {
  const varaqlar = (p.varaqlar ?? []).slice(0, 12).join(', ');
  return `Smeta importi: ${p.sabab}. Fayl: ${p.fayl || '?'}${varaqlar ? `. Varaqlar: ${varaqlar}` : ''}`.slice(0, 600);
}

export function kamchilikOynasiniOch(matn: string): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('kamchilik:ochish', { detail: { matn } }));
}

/** LRV daraxtidan bitta ham bo'lim/ish/resurs chiqmadi - import bloklanadi, sababi aniq ko'rsatiladi. */
export function bosDaraxtXabari(): string {
  return t('Fayldan bitta ham ish qatori o‘qilmadi, shuning uchun smeta yuklanmaydi. Ish va hajmlar jadvali bor faylni tanlang; fayl to‘g‘ri bo‘lsa, «Kamchilik ayting» tugmasi bilan xabar bering.');
}

/** Import yakunida 0 qator yozilgan - muvaffaqiyat emas. */
export function nolQatorXabari(): string {
  return t('Smeta yozilmadi: serverga bitta ham qator tushmadi. Yuklash tugmasini yana bosing; takrorlansa, «Kamchilik ayting» tugmasi bilan xabar bering.');
}

export function nolQatorMi(qatorSoni: number | null | undefined): boolean {
  const n = Number(qatorSoni ?? 0);
  return !Number.isFinite(n) || n <= 0;
}

/**
 * Token yechiladigan hujjat (sverka va h.k.) uchun: mazmun bo'sh bo'lsa sabab matni qaytadi (token yechilmaydi), aks holda null.
 * `pozitsiyalar` - hujjatga tushadigan qatorlar soni.
 */
export function bosHujjatSababi(pozitsiyalar: number): string | null {
  return pozitsiyalar > 0 ? null : t('Hujjatda bitta ham qator yo‘q — token yechilmaydi. Avval smeta faylini to‘g‘ri varaq va ustunlar bilan o‘qing.');
}
