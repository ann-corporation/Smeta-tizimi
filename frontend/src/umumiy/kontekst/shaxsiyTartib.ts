/**
 * Ish joylari tartibi va boshlang'ich tanlov (egasi 2026-12-08: har foydalanuvchida shaxsiy ish joyi bor; almashtirgichda u BIRINCHI).
 * Sof funksiyalar (React yo'q) — KompaniyaKontekst ishlatadi.
 */
type Joy = { id: number; turi?: 'shaxsiy' | 'tashkilot' };

/** Shaxsiy ish joyi birinchi; qolgan tartib saqlanadi (barqaror). */
export function shaxsiyBirinchi<T extends Joy>(joylar: readonly T[]): T[] {
  return [...joylar.filter((j) => j.turi === 'shaxsiy'), ...joylar.filter((j) => j.turi !== 'shaxsiy')];
}

/** Saqlangan tanlov yo'q bo'lganda: bitta joy bo'lsa — o'sha; aynan bitta tashkilot bo'lsa — o'sha (avvalgi xulq: shaxsiy joy qo'shilgani
 *  kompaniya xodimini har safar tanlovga majburlamasin); aks holda — null (tanlagich ochiladi). */
export function boshlangichJoy<T extends Joy>(joylar: readonly T[]): T | null {
  if (joylar.length === 1) return joylar[0];
  const tashkilotlar = joylar.filter((j) => j.turi !== 'shaxsiy');
  return tashkilotlar.length === 1 ? tashkilotlar[0] : null;
}

/** Foydalanuvchida shaxsiy ish joyi yo'qmi (a'zolik ro'yxati yuklangan bo'lsa) — shunda ta'minlash so'raladi. */
export function shaxsiyYoq(joylar: readonly Joy[]): boolean {
  return !joylar.some((j) => j.turi === 'shaxsiy');
}
