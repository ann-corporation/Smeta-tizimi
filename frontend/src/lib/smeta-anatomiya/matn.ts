import type { Katak } from './turlar';

/** Katakning asl matni: faqat chetdagi bo'shliq olinadi, ichi aynan qoladi. */
export function xom(v: Katak): string {
  if (v == null) return '';
  return String(v).trim();
}

/** Solishtirish kaliti: katta harf, Ё→Е, bo'shliqlar bitta. Ko'rsatish uchun EMAS. */
export function kalit(v: Katak): string {
  return xom(v).toUpperCase().replace(/Ё/g, 'Е').replace(/\s+/g, ' ');
}

/** «120¹»: sondan keyingi ustki raqam — izoh belgisi, sonning o'zi emas. Son o'qiladi, o'quvchi esa izohni tekshirishni so'raydi. */
export const izohRaqamisiz = (v: string): string => v.replace(/(\d\)?)\s*[⁰¹²³⁴⁵⁶⁷⁸⁹]+\)?\s*$/, '$1');
export const izohRaqamlimi = (v: Katak): boolean => typeof v === 'string' && izohRaqamisiz(v) !== v && son(v) != null;

/** Bo'shliq faqat minglik ajratgich bo'lsa olinadi: «1 234 567,5». «120⏎150» yoki «12 5000» — bitta son emas, null. */
function birSon(v: string): string | null {
  const s = izohRaqamisiz(v).trim().replace(/^[−–]\s*(?=[\d.,])/, '-').replace(/^-\s+/, '-');
  if (!/\s/.test(s)) return s;
  if (/[\r\n]/.test(s)) return null;
  const t = s.replace(/[^\S\r\n]+/g, ' ');
  if (/^\(?-?\d{1,3}(?: \d{3})+(?:[.,]\d+)?\)?$/.test(t)) return t.replace(/ /g, '');
  return /^-?0[.,] \d+$/.test(t) ? t.replace(' ', '') : /^\( ?-?[\d.,]+ ?\)$/.test(t) ? t.replace(/ /g, '') : null;
}

/** Son: `0,01017`, `1 234,5`, `1.234,56`, `(12)` ni o'qiydi. Bo'sh, son emas yoki ikki son → null (0 EMAS). */
export function son(v: Katak): number | null {
  if (v == null || typeof v === 'boolean') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  let s = birSon(v);
  if (!s) return null;
  if (/^\(.*\)$/.test(s)) s = '-' + s.slice(1, -1);
  if (/^-?\d{1,3}(?:\.\d{3})+,\d+$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(?:,\d{3})+\.\d+$/.test(s)) s = s.replace(/,/g, '');
  else if (/^-?\d+(,\d+)?$/.test(s)) s = s.replace(',', '.');
  if (!/^-?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Son katagida raqam bor, lekin bitta son deb o'qib bo'lmaydi («120 / 150», «120⏎150», «45 м2»): taxmin qilinmaydi, so'raladi. */
export const oqilmaganSon = (v: Katak): boolean => typeof v === 'string' && /\d/.test(v) && !v.trim().startsWith('#') && son(v) == null;
/** Harfsiz, faqat sonlardan iborat katak, lekin bittadan ko'p: qator sonli hisoblanadi (sarlavhaga aylanib ketmasin). */
export const kopSon = (v: Katak): boolean => oqilmaganSon(v) && !/\p{L}/u.test(String(v).replace(/[xх]/giu, ''));
/** Katakdagi alohida sonlar («120⏎150» → 120, 150): foydalanuvchiga tanlov sifatida ko'rsatiladi. */
export const katakSonlari = (v: Katak): number[] => [...new Set((String(v ?? '').replace(/[^\S\r\n]/g, ' ').match(/\d{1,3}(?: \d{3})+(?:[.,]\d+)?(?![\d])|\d+(?:[.,]\d+)?/g) ?? []).map(x => son(x)).filter((x): x is number => x != null))];

export function bosh(v: Katak): boolean {
  return xom(v) === '';
}

/** Qatordagi bo'sh bo'lmagan kataklar indekslari. */
export function toliqUstunlar(row: readonly Katak[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < row.length; i++) if (!bosh(row[i])) out.push(i);
  return out;
}
