/**
 * Ishonch yuqori, lekin norma boshqa ishniki bo'lishi mumkin: shunday qatorlar «Tayyor» bo'lib o'tib ketmaydi, foydalanuvchidan bir marta so'raladi.
 * Ball so'z o'xshashligini o'lchaydi, bu yerda esa smetachi ko'z yugurtiradigan farqlar tekshiriladi: raqam, amal, «без / с», bir-birini inkor
 * qiladigan sifat, bir jadvalning ro'yxatda aytilmagan qatori va bir xil nomli boshqa norma. Ro'yxat oqimiga xos: Smetachi AI tanloviga tegmaydi.
 */
import { t } from '../../i18n/til';
import { dalilOl, dalilSolishtir, markasiz } from '../smeta-ai/norm-dalil';
import { normMatni } from '../smeta-ai/norm-moslash';
import { kodKalit } from '../smeta-ai/resurs-kalit';
import { jadvalKalit } from '../smeta-ai/worker';

/** Nom boshidagi amal: ikkala tomonda ham tanilsa va umumiysi bo'lmasa — bu boshqa ish. */
const AMALLAR: Array<[string, RegExp]> = [
  ['tayyorlash', /^(?:изготовлен|сборка\s+щит)/iu],
  ['ornatish', /^(?:установк|монтаж|укладк|прокладк|навеск|устройств|постановк|крепл|облицовк|настилк|кладк|возведен|бетонирован)/iu],
  // «Устройство пароизоляционного слоя» ham o'rnatish, ham himoya: izolyatsiya so'zi nom boshida bo'lsa ikkalasi yoziladi.
  ['himoya', /^(?:(?:\S+\s+){0,2}[\p{L}-]*изоляц|огрунтовк|грунтовк|окраск|покраск|побелк|окрашив|обмазочн|антикорроз|нанесен|шпатлевк|оклейк)/iu],
  ['qazish', /^(?:разработк|рытье|копан|выемк)/iu],
  ['toldirish', /^(?:засыпк|обратная\s+засыпк|подсыпк|уплотнен|трамбован)/iu],
  ['tashish', /^(?:перевозк|\p{L}*возка|погрузк|транспортир|доставк|вывоз)/iu],
  ['sinash', /^(?:испытан|промывк|проверк|наладк)/iu],
];
const amallar = (s: string) => { const x = s.trim().replace(/^(?:ручн\p{L}*|механизированн\p{L}*)\s+/iu, ''); return AMALLAR.filter(([, re]) => re.test(x)).map(([n]) => n); };

/** Bir ishda ikkalasi birga bo'lmaydigan belgilar. */
const QARSHI: Array<Array<[string, RegExp]>> = [
  [['осевой', /осев(?:ой|ых|ого|ые|ым)/iu], ['радиальный', /радиальн/iu], ['канальный', /канальн\p{L}*\s+вентилят|вентилят\p{L}*\s+канальн/iu], ['крышный', /крышн/iu]],
  [['в отвал', /в\s+отвал/iu], ['с погрузкой', /с\s+погрузк/iu]],
  [['с каркасом', /(?<!без\s)(?:с\s+)?устройств\p{L}*\s+каркас/iu], ['без каркаса', /без\s+(?:устройств\p{L}*\s+)?каркас/iu]],
  [['сухой', /сух(?:их|ой|ие)\s+грунт/iu], ['мокрый', /мокр\p{L}*\s+грунт/iu]],
  [['однослойный', /однослойн|в\s+один\s+слой/iu], ['двухслойный', /двухслойн|в\s+два\s+слоя/iu], ['трёхслойный', /тр[её]хслойн|в\s+три\s+слоя/iu]],
  [['однополюсный', /однополюсн/iu], ['двухполюсный', /двухполюсн/iu], ['трёхполюсный', /тр[её]хполюсн/iu]],
  [['сборный', /(?<!\p{L})сборн(?:ых|ые|ого|ый|ой)/iu], ['монолитный', /монолитн/iu]],
  [['съёмный', /(?<!\p{L})съ[её]мн/iu], ['несъёмный', /несъ[её]мн/iu]],
  [['открытый', /открыт\p{L}*\s+(?:проводк|способ)/iu], ['скрытый', /скрыт\p{L}*\s+(?:проводк|способ)/iu]],
  [['розетка', /розетк/iu], ['выключатель', /выключател/iu], ['переключатель', /переключател/iu]],
  [['на клею', /(?<!\p{L})кле(?:й|е|ю|я|ем)(?!\p{L})/iu], ['на винтах', /(?<!\p{L})(?:винт|шуруп|саморез|дюбел)/iu]],
  [['горячий', /горяч/iu], ['холодный', /холодн/iu]],
];
const belgi = (g: Array<[string, RegExp]>, s: string) => g.filter(([, re]) => re.test(s)).map(([n]) => n);
const raqamlar = (s: string) => new Set([...markasiz(s).matchAll(/(?<![\p{L}\d])\d+(?:[.,]\d+)?/gu)].map(m => String(Number(m[0].replace(',', '.')))));
const qolip = (s: string) => s.toLowerCase().replace(/ё/g, 'е').replace(/\d+(?:[.,]\d+)?/g, '#').replace(/[^\p{L}#]+/gu, ' ').trim();
/** Yordamchi so'zlarsiz va raqamlar sonda: «диаметром до: 50 мм» = «диаметром 50 мм», «на две стороны» = «на 2 стороны». */
const aynan = (s: string) => s.toLowerCase().replace(/ё/g, 'е').replace(/(?<!\p{L})две(?!\p{L})/gu, '2').replace(/(?<!\p{L})(?:до|из|и|с|со|на|в|под|полы|по|для)(?!\p{L})/gu, ' ').replace(/[^\p{L}\d]+/gu, ' ').trim();

export type ShubhaNomzod = { id: string; kod: string; nom: string };
/** Tanlangan normani foydalanuvchi ko'rib chiqishi kerak bo'lgan sabab (birinchi topilgani), yo'q bo'lsa null. */
export function normaShubhasi(ish: string, norma: ShubhaNomzod, nomzodlar: readonly ShubhaNomzod[]): string | null {
  const q = normMatni(ish), n = norma.nom;
  const a = amallar(q), b = amallar(n);
  if (a.length && b.length && !a.some(x => b.includes(x))) return t('Ro‘yxatdagi amal bilan normadagi amal boshqa ko‘rinadi');
  const dq = dalilOl(q), dn = dalilOl(n);
  const turlar = new Set(dq.param.map(p => p.tur));
  turlar.delete('qalinlik'); // qalinlik farqi qo'shimcha norma bilan hal bo'ladi (moslash.ts, bogla)
  for (const tur of turlar) {
    const normada = dn.param.filter(x => x.tur === tur), royxatda = dq.param.filter(p => p.tur === tur);
    if (!normada.length) continue;
    // Bir xil raqam ikki xil chegarada («до 20 кг» — «более 20 кг») boshqa qator; qolgan hollarda umumiy raqam yetarli.
    const teskari = royxatda.some(p => normada.some(y => (p.quyi === 0 && y.yuqori === Infinity) || (y.quyi === 0 && p.yuqori === Infinity)));
    if (!teskari && royxatda.some(p => p.son.some(x => normada.some(y => y.son.includes(x))))) continue;
    if (royxatda.every(p => dalilSolishtir({ amal: null, ustqoyma: dn.ustqoyma, guruh: new Map(), param: [p] }, dn).param < 0))
      return t('Raqam mos emas: ro‘yxatda {a}, normada {b}', { a: royxatda[0].son.join('–').replace(/\./g, ','), b: normada[0].son.join('–').replace(/\./g, ',') });
  }
  if (dalilSolishtir({ ...dq, param: [] }, dn).zid.length) return t('Ish joyi yoki materiali normada boshqa yozilgan');
  for (const g of QARSHI) {
    const x = belgi(g, q), y = belgi(g, n);
    if (x.length && y.length && !x.some(v => y.includes(v))) return t('Ro‘yxatda «{a}», normada «{b}»', { a: x[0], b: y[0] });
  }
  // «Без поручней» va «с поручнями»: bir tomonda inkor qilingan narsa ikkinchisida inkorsiz turibdi.
  for (const [x, y] of [[q, n], [n, q]]) for (const m of x.matchAll(/(?<!\p{L})без\s+(\p{L}{5,})/giu)) {
    const ildiz = m[1].slice(0, Math.max(5, m[1].length - 3));
    if (new RegExp(`(?<!без\\s)(?<!\\p{L})${ildiz}`, 'iu').test(y) && !new RegExp(`(?<!\\p{L})без\\s+${ildiz}`, 'iu').test(y)) return t('Ro‘yxatda «{a}», normada «{b}»', x === q ? { a: m[0], b: ildiz } : { a: ildiz, b: m[0] });
  }
  // Ikkala tomonda ham egasiz raqam qolsa («10 kv» — «16 мм2»), norma ro'yxatdagi o'lchamniki emas.
  const RQ = raqamlar(q), RN = raqamlar(n), { qoplangan } = dalilSolishtir(dq, dn), v = (x: string) => x.replace(/\./g, ',');
  const oraliqda = (x: string) => dq.param.some(p => dn.param.some(y => y.tur === p.tur && y.son.includes(x)));
  const royxatda = [...RQ].filter(x => !RN.has(x) && !qoplangan.has(x)), normada = [...RN].filter(x => !RQ.has(x) && !oraliqda(x));
  if (royxatda.length && normada.length && !dn.ustqoyma) return t('Raqam mos emas: ro‘yxatda {a}, normada {b}', { a: v(royxatda.join('; ')), b: v(normada.join('; ')) });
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
