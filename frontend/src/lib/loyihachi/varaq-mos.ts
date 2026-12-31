/**
 * Chizma varag'i (marka + raqam) ↔ smeta bo'limi nomidagi varaq belgisi: FAQAT aniq normallashgan moslik, taxmin yo'q.
 * Alifbo xaritasi mavjud `lib/loyiha-smeta/tahlil.ts` dan (KJ → КЖ), belgi shakli PTO xaritasidagi (`t2_loyiha_varaq_xarita`) bilan bir xil: «КЖ-12».
 * SERVER EGIZAGI: smetani qidirish serverda (`_t2_chizma_varaq_belgi_v1`, `_t2_chizma_nomda_belgi_v1`); qoida o'zgarsa ikkalasi va umumiy namunalar fayli birga o'zgaradi.
 * Oraliq («КЖ-5…7», «КЖ-5-1») noaniq deb olinadi — mos hisoblanmaydi, foydalanuvchiga nima belgilash kerakligi aytiladi.
 */
import { LATIN_KIRILL } from '../loyiha-smeta/tahlil';

const norm = (s: string) => [...s.toUpperCase()].map((c) => LATIN_KIRILL[c] ?? c).join('').replace(/Ё/g, 'Е');
const RAQAM = '\\d+(?:\\.\\d+)*[А-Я]?';
const MARKA = /^[А-Я]{1,6}\d{0,3}$/;

/** «КЖ» + «12» → «КЖ-12». Varaq maydonida bitta aniq raqam bo'lmasa (oraliq, ro'yxat, matn) — null. */
export function varaqAniqBelgi(marka: string, varaq: string): string | null {
  const m = norm(marka).replace(/[\s.]+/g, '');
  let v = norm(varaq).replace(/\s+/g, '');
  if (!MARKA.test(m)) return null;
  const boshi = /^([А-Я]{1,6}\d{0,3})[-–_](?=\d)/.exec(v);   // varaq maydonida marka ham yozilgan: «КЖ-3.2»
  if (boshi) { if (boshi[1] !== m) return null; v = v.slice(boshi[0].length); }
  return new RegExp(`^${RAQAM}$`).test(v) ? `${m}-${v}` : null;
}

/** Nomda aynan shu varaq belgisi bormi: «(КЖ-12)», «КЖ 12», «КЖ, л. 12», «КЖ-2,12» (ro'yxat). Bir harfli marka nom bo'yicha izlanmaydi («бетон В 25»). */
export function nomdaBelgiBormi(nom: string, belgi: string): boolean {
  const ajrat = /^([А-Я]{2,6}\d{0,3})-(.+)$/.exec(belgi);
  if (!ajrat) return false;
  const [, m, v] = ajrat;
  const re = new RegExp(`(?:^|[^А-ЯA-Z0-9])${m}(?:[\\s\\-–_]{0,3}|[\\s,]{0,2}Л(?:ИСТ)?\\.?\\s*)(${RAQAM}(?:\\s*,\\s*${RAQAM})*)(?![А-ЯA-Z0-9])(?!\\s*[-–—/…]\\s*\\d)(?!\\s*\\.{1,3}\\s*\\d)(?!\\s*,\\s*\\d)`, 'g');
  for (const x of norm(nom).matchAll(re)) if (x[1].split(',').some((q) => q.trim() === v)) return true;
  return false;
}
