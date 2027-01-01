/**
 * Server javobining SHAKLINI o'qish chegarasida tekshirish. Sahifa javobni `as` bilan ishonib olsa, kutilmagan shakl
 * (`{ok:true, qatorlar:[]}`, `natija: null`, eski server versiyasi) render ichida «Cannot read properties of undefined» bo'lib butun sahifani qulatadi.
 * Shu yerda ushlansa — chaqiruvchining bor «o'qilmadi» holati ko'rinadi (jim 0 ham, qulash ham emas).
 * Faqat sahifa SHARTSIZ ochadigan maydonlar yoziladi: `null` bo'lishi mumkin bo'lgan qiymat (narx, paket) ro'yxatga kirmaydi.
 */
export type ShaklTuri = 'obyekt' | 'royxat';
export type Shakl = Readonly<Record<string, ShaklTuri>>;

const obyektmi = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Shu maydonlar ro'yxat bo'lishi shart (eng ko'p uchraydigan hol). */
export const royxatlar = (...yollar: string[]): Shakl => Object.fromEntries(yollar.map((y) => [y, 'royxat' as const]));

/** Birinchi yetishmagan (yoki turi boshqa) yo'l; hammasi joyida bo'lsa `null`. Yo'l — nuqta bilan: `ozgarish.kesim.zamena`. */
export function shaklXatosi(javob: unknown, shakl: Shakl): string | null {
  if (!obyektmi(javob)) return '.';
  for (const [yol, tur] of Object.entries(shakl)) {
    let v: unknown = javob;
    for (const k of yol.split('.')) v = obyektmi(v) ? v[k] : undefined;
    if (tur === 'royxat' ? !Array.isArray(v) : !obyektmi(v)) return yol;
  }
  return null;
}
