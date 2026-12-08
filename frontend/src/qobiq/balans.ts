/**
 * Yuqori panel hisoblari (sof funksiyalar): «Men» — foydalanuvchining O'ZINING shaxsiy ish joyi, «Kompaniya» — tanlangan tashkilot.
 * Superadminning ish joylari ro'yxatida (t2_men_v1.context_kompaniyalar) BARCHA shaxsiy ish joylari bor — birinchisini olish
 * boshqa odamning hisobini so'rab 403 berardi; shuning uchun faqat o'zi a'zo bo'lgani (`azo !== false`) olinadi.
 */
type Joy = { id: number; turi?: 'shaxsiy' | 'tashkilot'; azo?: boolean };

export function shaxsiyIshJoyi<T extends Joy>(joylar: readonly T[]): T | null {
  return joylar.find((j) => j.turi === 'shaxsiy' && j.azo !== false) ?? null;
}

/** Server balansni son yoki matn («839782.00») qilib berishi mumkin; yaroqsiz -> null (— ko'rsatiladi). */
export function balansSoni(v: unknown): number | null {
  if (v == null || v === '') return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

/** 839782 -> «839 782» (ingichka probel U+2009; satr uzilmasligi uchun). */
export function balansMatni(v: number | null | undefined): string {
  if (v == null) return '—';
  const t = Math.trunc(v);
  return String(Math.abs(t)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u2009').replace(/^/, t < 0 ? '−' : '');
}
