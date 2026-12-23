/**
 * 1C bilan moslash uchun qo'shimcha normallashtirish: standart raqami (ГОСТ/ТУ/DIN), so'z tartibi, o'lcham belgisi (ф, Ø, х).
 * Faqat TAKLIF uchun: shu bo'yicha teng chiqqan nom ham odam tasdiqlamaguncha yozilmaydi. Material kaliti (hisob.ts) o'zgarmaydi.
 * Lotin/kirill o'xshash harflar va marka yozilishi — mavjud `lugatKalit` (ombor-moslash).
 */
import { lugatKalit } from '../ombor-moslash/lugat';

const STANDART = /(?<![\p{L}\d])(?:гост|gost|ост|ту|tu|din)(?:\s*р)?\s*(?:№\s*)?\d[\d.:\-–]*/giu;

export const standartsiz = (nom: string): string => nom.replace(STANDART, ' ');
/** Nomdagi standart raqamlari (yil qo'shimchasi bilan), taqqoslash uchun. Bo'sh — yozilmagan. */
export const standartlar = (nom: string): string => (nom.match(STANDART) ?? []).map((x) => x.replace(/^\D+/, '').replace(/\D+/g, '-').replace(/-+$/, '')).sort().join(',');
/** Ikkala nomda standart yozilgan va raqami boshqa — boshqa material bo'lishi mumkin. */
export const standartZid = (a: string, b: string): boolean => { const x = standartlar(a), y = standartlar(b); return !!x && !!y && x !== y; };

const BELGI = new Set(['f', 'x']);
const SON = /^[0-9]+(?:\.[0-9]+)?$/;
/** So'z tartibi va o'lcham belgisiga bog'liq bo'lmagan kalit; sonlar tartibi saqlanadi (25х3 ≠ 3х25). */
export function normalKalit(nom: string): string {
  const t = lugatKalit(standartsiz(nom)).split(' ').filter((x) => x && !BELGI.has(x));
  return [...t.filter((x) => !SON.test(x)).sort(), ...t.filter((x) => SON.test(x))].join(' ');
}
