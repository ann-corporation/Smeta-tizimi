/**
 * Hujjatdagi birlik -> Studio ishlatadigan jismoniy birlik va masshtab: «100 м2» -> м2 x100, «dona» -> шт, «кв.м» -> м2, «км» -> м x1000.
 * Yozuv TO'LIQ tushunilishi shart: birlikdan tashqari raqam, belgi yoki noma'lum qisqartma («м2 х100», «т.м2», «м2/100») qolsa — null, foydalanuvchidan so'raladi.
 */
import type { Birlik } from '../smeta-ai/protokol';
import { BIRLIK_YOZUVI, birlikTavsifi } from './hajm-lugat';

export type RoyxatBirligi = { birlik: Birlik; /** kanonik o'nlik matn */ koef: string };
const YOZUV = BIRLIK_YOZUVI.map(([b, r]) => [b, new RegExp(`^(?:${r})\\.?(?=$|[ ,(])`, 'u')] as const);

export function birlikOl(xom: string | null | undefined): RoyxatBirligi | null {
  const t = (xom ?? '').trim().toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').replace(/\.$/, '');
  if (!t) return null;
  const m = /^(\d{1,3}(?: \d{3})+|\d+)(?:[.,]0+)?\s*(?=\D)/.exec(t);
  let asos = (m ? t.slice(m[0].length) : t).trim(), kop = m ? Number(m[1].replace(/ /g, '')) : 1;
  const soz = /^(?:(тыс\.?|тысяч\p{L}*|ming|минг)|(yuz|юз)|(?:млн\.?|миллион\p{L}*|mln|million))(?!\p{L})\s*/u.exec(asos);
  if (soz) { kop *= soz[1] ? 1000 : soz[2] ? 100 : 1_000_000; asos = asos.slice(soz[0].length).replace(/^[. ]+/, ''); }
  // «100 м2», «1000 шт» — masshtab; «6 м», «2 шт» esa buyum o'lchami yoki xato.
  if (!/^10*$/.test(String(kop))) return null;
  for (const [b, re] of YOZUV) {
    const x = re.exec(asos);
    if (!x || !birlikTavsifi(asos.slice(x[0].length))) continue;
    return b === 'км' ? { birlik: 'м', koef: String(kop * 1000) } : { birlik: b, koef: String(kop) };
  }
  return null;
}

/** Norma birligi filtri uchun matn: bir o'lchamdagi birliklar birga («м» deb yozilgan quvur «км» li normani ham ko'radi). */
const BIR_OLCHAM: Partial<Record<Birlik, string>> = { м: 'м, км', т: 'т, кг', кг: 'кг, т' };
export const birlikFiltri = (b: Birlik): string => BIR_OLCHAM[b] ?? b;
