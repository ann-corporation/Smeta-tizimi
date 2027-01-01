/**
 * Ishonch yuqori, lekin norma boshqa ishniki bo'lishi mumkin: shunday qatorlar «Tayyor» bo'lib o'tib ketmaydi, foydalanuvchidan bir marta so'raladi.
 * Ball so'z o'xshashligini o'lchaydi, bu yerda esa smetachi ko'z yugurtiradigan farqlar tekshiriladi: raqam, amal, «без / с», bir-birini inkor
 * qiladigan sifat, bir jadvalning ro'yxatda aytilmagan qatori va bir xil nomli boshqa norma. Ro'yxat oqimiga xos: Smetachi AI tanloviga tegmaydi.
 */
import { t } from '../../i18n/til';
import { dalilOl } from '../smeta-ai/norm-dalil';
import { normMatni } from '../smeta-ai/norm-moslash';
import { ildizlar } from '../smeta-ai/matn-qidiruv';
import { kodKalit } from '../smeta-ai/resurs-kalit';
import { jadvalKalit } from '../smeta-ai/worker';
import { nomZiddiyati, raqamlar, v } from './nom-zidligi';

const qolip = (s: string) => s.toLowerCase().replace(/ё/g, 'е').replace(/\d+(?:[.,]\d+)?/g, '#').replace(/[^\p{L}#]+/gu, ' ').trim();
/** Yordamchi so'zlarsiz va raqamlar sonda: «диаметром до: 50 мм» = «диаметром 50 мм», «на две стороны» = «на 2 стороны». */
const aynan = (s: string) => s.toLowerCase().replace(/ё/g, 'е').replace(/(?<!\p{L})две(?!\p{L})/gu, '2').replace(/(?<!\p{L})(?:до|из|и|с|со|на|в|под|полы|по|для)(?!\p{L})/gu, ' ').replace(/[^\p{L}\d]+/gu, ' ').trim();

/** Ishni ajratmaydigan so'zlar: o'rnatish fe'llari (amal alohida tekshiriladi), o'lchov nomlari, umumiy otlar. */
const UMUMIY = new Set(ildizlar('работы работ устройство установка установленный монтаж прокладка укладка нанесение погружение забивка изготовление постановка ручным вручную способом механизированный здание сооружение новый старый эски янги существующий размер толщина толщ высота ширина длина глубина диаметр сечение мощность напряжение давление условный количество масса вес объем емкость вместимость площадь категория группа гр класс марка тип типа до более свыше один одна два две три раза слой слоев поверхность конструкция конструкций материал состав изделие общий общего назначения для при под по из на см мм кг тонн штук квт л.с требуется прочих прочие учетом'));
/** O'zak kesuvchi «железобетон»ni «железо» qiladi: «плита из бетона В25» va «плита железобетонная» — bir ish. */
const TB = (a: string, b: string) => a === 'бетон' && b.startsWith('железо');
const birIldiz = (a: string, b: string) => a === b || TB(a, b) || TB(b, a) || (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a)));
/** Matndagi ajratuvchi so'zlar: [ko'rsatiladigan so'z, ildizi]. */
function belgilar(matn: string): Array<[string, string]> {
  const out = new Map<string, string>();
  for (const s of matn.split(/[^\p{L}\d-]+/u)) {
    if (!s || /\d/.test(s)) continue;
    for (const i of ildizlar(s)) if (!UMUMIY.has(i) && !out.has(i)) out.set(i, s.toLowerCase());
  }
  return [...out].map(([i, s]) => [s, i]);
}
/** Bir tomonda bor, ikkinchisida yo'q ajratuvchi so'zlar. */
export function qoplanmagan(ish: string, norma: string): { ish: string[]; norma: string[] } {
  const a = belgilar(normMatni(ish)), b = belgilar(normMatni(norma));
  const yoq = (x: typeof a, y: typeof a) => x.filter(([, i]) => !y.some(([, j]) => birIldiz(i, j))).map(([s]) => s);
  return { ish: yoq(a, b), norma: yoq(b, a) };
}
/** «до 300», «более 1000»: chegara yozuvlari, o'lcham turi tanilmasa ham. */
const chegaralar = (s: string) => [...s.matchAll(/(?<!\p{L})(до|не\s+более|более|свыше|св\.?)\s*:?\s*(\d+(?:[.,]\d+)?)/giu)].map(m => ({ gacha: /до|не/iu.test(m[1]), son: Number(m[2].replace(',', '.')) }));
function chegaraZid(ish: string, norma: string): { a: string; b: string } | null {
  const x = chegaralar(ish), y = chegaralar(norma);
  for (const p of x) for (const n of y) if (p.son === n.son && p.gacha !== n.gacha) return { a: `${p.gacha ? 'до' : 'более'} ${p.son}`, b: `${n.gacha ? 'до' : 'более'} ${n.son}` };
  const p = x.find(z => z.gacha && !y.some(n => n.son === z.son)), n = y.find(z => z.gacha && !x.some(q => q.son === z.son));
  return p && n ? { a: `до ${p.son}`, b: `до ${n.son}` } : null;
}

export type ShubhaNomzod = { id: string; kod: string; nom: string };
/**
 * Tanlangan normani foydalanuvchi ko'rib chiqishi kerak bo'lgan sabab (birinchi topilgani), yo'q bo'lsa null. `yengil` — ziddiyat emas, norma faqat ro'yxatda
 * aytilmagan so'zni qo'shadi: bunday qatorlar ko'zdan kechirilib, birga tasdiqlansa bo'ladi.
 */
export function shubhaOl(ish: string, norma: ShubhaNomzod, nomzodlar: readonly ShubhaNomzod[]): { sabab: string; yengil: boolean } | null {
  const sabab = qattiqShubha(ish, norma, nomzodlar);
  if (sabab) return { sabab, yengil: false };
  // To'g'ri norma katalogda bo'lmasa, eng yaqin qo'shnisi baland ball oladi: farq qiladigan so'z ikki tomonda ham qolsa yoki norma ko'p narsa qo'shsa, so'raladi.
  const farq = qoplanmagan(ish, norma.nom), uch = (x: string[]) => x.slice(0, 3).join(', ');
  if (farq.ish.length && farq.norma.length) return { sabab: t('Ro‘yxatda «{a}», normada «{b}»: bir ishmi, tekshiring', { a: uch(farq.ish), b: uch(farq.norma) }), yengil: false };
  if (farq.norma.length > 2) return { sabab: t('Normada «{b}» ham yozilgan, ro‘yxatda aytilmagan', { b: uch(farq.norma) }), yengil: true };
  return null;
}
export const normaShubhasi = (ish: string, norma: ShubhaNomzod, nomzodlar: readonly ShubhaNomzod[]): string | null => shubhaOl(ish, norma, nomzodlar)?.sabab ?? null;

function qattiqShubha(ish: string, norma: ShubhaNomzod, nomzodlar: readonly ShubhaNomzod[]): string | null {
  const zid = nomZiddiyati(ish, norma.nom);
  if (zid) return zid;
  const cz = chegaraZid(normMatni(ish), norma.nom);
  if (cz) return t('Raqam mos emas: ro‘yxatda {a}, normada {b}', { a: v(cz.a), b: v(cz.b) });
  const q = normMatni(ish), n = norma.nom, dq = dalilOl(q), dn = dalilOl(n), RQ = raqamlar(q), RN = raqamlar(n);
  // Normaning o'z sharti (grunt guruhi, hajm, balandlik…) ro'yxatda umuman aytilmagan: narx shunga bog'liq, taxmin foydalanuvchida.
  const aytilgan = new Set(dq.param.map(p => p.tur)), aytilmagan = dn.param.find(p => p.tur !== 'qalinlik' && !aytilgan.has(p.tur) && !p.son.some(x => RQ.has(x)));
  if (aytilmagan && !dn.ustqoyma) return t('Normada {n} yozilgan, ro‘yxatda aytilmagan: jadvaldan to‘g‘ri qatorni tanlang', { n: v(aytilmagan.son.join('–')) });
  const jadval = jadvalKalit(kodKalit(norma.kod) ?? norma.kod), Q = qolip(n), A = aynan(n);
  for (const c of nomzodlar) {
    if (c.id === norma.id) continue;
    if (aynan(c.nom) === A) return t('Xuddi shu nomli boshqa norma ham bor: {k}', { k: c.kod });
    // Bir jadvalning faqat raqami bilan farq qiladigan qatori: qaysi biri ekani ro'yxatda aytilmagan.
    if (jadvalKalit(kodKalit(c.kod) ?? c.kod) !== jadval || qolip(c.nom) !== Q) continue;
    const C = raqamlar(c.nom), farq = [...RN].filter(x => !C.has(x));
    if (farq.length && !farq.some(x => RQ.has(x)) && !dq.param.some(p => dn.param.some(x => x.tur === p.tur && farq.some(f => x.son.includes(f)))))
      return t('Normada {n} yozilgan, ro‘yxatda aytilmagan: jadvaldan to‘g‘ri qatorni tanlang', { n: v(farq.join(', ')) });
  }
  return null;
}
