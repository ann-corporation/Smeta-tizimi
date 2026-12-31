/**
 * Hujjatdagi birlik -> Studio ishlatadigan jismoniy birlik va masshtab: «100 м2» -> м2 x100, «dona» -> шт, «кв.м» -> м2, «км» -> м x1000.
 * Noma'lum birlik — null (taxmin yo'q).
 */
import type { Birlik } from '../smeta-ai/protokol';
import { birlikAsoslari } from '../smeta-ai/norm-moslash';

export type RoyxatBirligi = { birlik: Birlik; /** kanonik o'nlik matn */ koef: string };
const UZ: Array<[RegExp, Birlik]> = [
  [/^(?:kv\.?\s?(?:m|metr)\w*|[mм]\s?[²2]|metr\s?kvadrat|кв\.?\s?метр\S*|квадрат\s?метр\S*)$/, 'м2'], [/^(?:kub\.?(?:\s?(?:m|metr)\w*)?|[mм]\s?[³3]|metr\s?kub|куб(?:\.?\s?метр\S*)?)$/, 'м3'],
  [/^(?:tonna|t|tn|тонна)$/, 'т'], [/^(?:kg|kilogramm)$/, 'кг'], [/^(?:m|metr|pog\.?\s?m\w*|p\.?\s?m|метр\S*|погонный метр|погонных метров)$/, 'м'],
  [/^(?:dona|ta|sht|шт|дона|та|штук\S*)$/, 'шт'], [/^(?:komplekt|kompl|комплект\S*|компл|к-т)$/, 'компл'],
];
const ASOS: Record<string, Birlik> = { 'М3': 'м3', 'М2': 'м2', 'М': 'м', 'Т': 'т', 'КГ': 'кг', 'ШТ': 'шт', 'КОМПЛ': 'компл' };

export function birlikOl(xom: string | null | undefined): RoyxatBirligi | null {
  const t = (xom ?? '').trim().toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').replace(/\.$/, '');
  if (!t) return null;
  const m = /^(\d{1,3}(?: \d{3})+|\d+)(?:[.,]0+)?\s*(?=\D)/.exec(t);
  let asos = (m ? t.slice(m[0].length) : t).trim(), kop = m ? Number(m[1].replace(/ /g, '')) : 1;
  const ming = /^(?:(тыс\.?|тысяч\p{L}*|ming|минг)|(?:млн\.?|миллион\p{L}*|mln|million))(?!\p{L})\s*/u.exec(asos);
  if (ming) { kop *= ming[1] ? 1000 : 1_000_000; asos = asos.slice(ming[0].length); }
  if (!kop) return null;
  const koef = String(kop);
  // «т·км», «чел.-ч», «м2/смена»: murakkab o'lchov, bitta jismoniy birlik emas.
  if (/^[тt]\.?\s?[·*./xх-]?\s?(?:км|km)/.test(asos) || /\p{L}[\d²³]?\s*[*/·]\s*\p{L}/u.test(asos.replace(/к\/т|п\/м/g, ''))) return null;
  for (const [re, b] of UZ) if (re.test(asos)) return { birlik: b, koef };
  const a = [...birlikAsoslari(asos)];
  // Kvadrat yoki kub belgisi bor, lekin pogon metr chiqdi: yozuv tushunilmagan. Taxmin 100 barobar xato berishi mumkin — so'raladi.
  if (a[0] === 'М' && /кв|куб|kv|kub|\^|[23²³]/.test(asos)) return null;
  if (a.length !== 1) return null;
  if (a[0] === 'КМ') return { birlik: 'м', koef: String(Number(koef) * 1000) };
  if (/компл|к-т/.test(asos)) return { birlik: 'компл', koef };
  const b = ASOS[a[0]];
  return b ? { birlik: b, koef } : null;
}

/** Norma birligi filtri uchun matn: bir o'lchamdagi birliklar birga («м» deb yozilgan quvur «км» li normani ham ko'radi). */
const BIR_OLCHAM: Partial<Record<Birlik, string>> = { м: 'м, км', т: 'т, кг', кг: 'кг, т' };
export const birlikFiltri = (b: Birlik): string => BIR_OLCHAM[b] ?? b;
