/**
 * Ish yozuvi va norma nomi bir ish haqidami. Ikki joyda ishlatiladi: ishlar ro'yxatidan tanlangan norma (`shubha.ts`) va birov tuzgan smetaning shifri
 * (`begona-smeta/norma.ts`). Faqat farqni aytadi, qaror qilmaydi: qabul qilingan o'xshash norma (аналог) qonuniy.
 */
import { t } from '../../i18n/til';
import { ildizlar } from '../smeta-ai/matn-qidiruv';
import { dalilOl, dalilSolishtir, markasiz } from '../smeta-ai/norm-dalil';
import { normMatni } from '../smeta-ai/norm-moslash';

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
const amallar = (s: string) => {
  const x = s.trim().replace(/^(?:ручн\p{L}*|механизированн\p{L}*)\s+/iu, ''), a = AMALLAR.filter(([, re]) => re.test(x)).map(([n]) => n);
  // «Устройство обратной засыпки», «Устройство траншей»: umumiy fe'l, asl ish keyingi so'zda.
  if (/^устройств\p{L}*\s+(?:\S+\s+){0,2}(?:засып|подсып|насып|уплотнен)/iu.test(x)) a.push('toldirish');
  if (/^устройств\p{L}*\s+(?:\S+\s+)?(?:транше|котлован|выемк|приямк)/iu.test(x)) a.push('qazish');
  return a;
};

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
export const raqamlar = (s: string) => new Set([...markasiz(s).matchAll(/(?<![\p{L}\d])\d+(?:[.,]\d+)?/gu)].map(m => String(Number(m[0].replace(',', '.')))));
export const v = (x: string) => x.replace(/\./g, ',');
/** Ish yozuvi va norma nomi bir-birini inkor qiladimi: amal, raqam, joy, material yoki «без / с». Sababi, bo'lmasa null. */
export function nomZiddiyati(ish: string, norma: string, /** Turi noma'lum raqamlar ham solishtirilsinmi (marka va o'lcham yozuvlarida shovqin beradi) */ hammaRaqam = true): string | null {
  const q = normMatni(ish), n = norma;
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
  const RQ = raqamlar(q), RN = raqamlar(n), { qoplangan } = dalilSolishtir(dq, dn);
  const oraliqda = (x: string) => dq.param.some(p => dn.param.some(y => y.tur === p.tur && y.son.includes(x)));
  const royxatda = [...RQ].filter(x => !RN.has(x) && !qoplangan.has(x)), normada = [...RN].filter(x => !RQ.has(x) && !oraliqda(x));
  if (hammaRaqam && royxatda.length && normada.length && !dn.ustqoyma) return t('Raqam mos emas: ro‘yxatda {a}, normada {b}', { a: v(royxatda.join('; ')), b: v(normada.join('; ')) });
  return null;
}

const mavzu = (s: string) => new Set(ildizlar(normMatni(s)).filter(x => !/\d/.test(x)));
/**
 * Ikki nomning umumiy so'zi shundan kam bo'lsa — boshqa ish. O'lchangan: 572 ta tasdiqlangan juftda 9% belgilandi (ko'pi chindan o'xshash norma olingan ish);
 * shifr boshqa to'plamnikiga almashtirilsa 92%, boshqa jadvalga 70%, shu jadvalning boshqa qatoriga 35% topildi. Oxirgisi past: raqam nomda yozilmagan bo'ladi.
 */
export const MAVZU_CHEGARA = 0.2;
/** Smetadagi ish nomi shifridagi norma nomiga mos kelmaydimi. Nomlardan biri so'zsiz yoki nom o'zbekcha bo'lib ziddiyat topilmasa — null (solishtirilmadi). */
export function nomBoshqami(ish: string, norma: string): boolean | null {
  const a = mavzu(ish), b = mavzu(norma);
  if (!a.size || !b.size) return null;
  if (nomZiddiyati(ish, norma, false)) return true;
  // O'zbekcha nomning tarjimasi to'liq bo'lmasligi mumkin: umumiy so'z kamligi u yerda dalil emas.
  if (/[ўқғҳ]/iu.test(ish) || (ish.match(/[a-z]/giu)?.length ?? 0) > (ish.match(/[а-яё]/giu)?.length ?? 0)) return null;
  // Ildiz ajratgich «транш» va «транше» kabi ikki xil kesishi mumkin.
  const bir = (x: string) => [...b].some(y => x === y || (Math.min(x.length, y.length) >= 5 && (x.startsWith(y) || y.startsWith(x))));
  return [...a].filter(bir).length / Math.min(a.size, b.size) < MAVZU_CHEGARA;
}
