/**
 * ovoz-hajm.ts — aytilgan gapdan «qaysi ish» va «qancha hajm» TAKLIFI (qoida asosida, model chaqirilmaydi, hech narsa yozilmaydi).
 * Masalan: «yigirma kvadrat suvoq» → ish: Штукатурка…, hajm: smeta birligi «100 m²» bo'lsa 0,2.
 * Lug'at — faqat so'z moslashtirish (o'zbekcha og'zaki nom ↔ smetadagi ruscha nom); norma yoki koeffitsiyent emas.
 * Noaniq bo'lsa taxmin qilinmaydi: ish bir nechta bo'lsa nomzodlar, son yoki birlik mos kelmasa hajm bo'sh.
 */
import { birlikTahlil } from './birlik';

export type OvozIsh = { id: number; nom: string; birlik: string | null };
export type OvozHajmTaklif = {
  /** Eng mos ish; bir nechta teng bo'lsa null (nomzodlar beriladi). */
  ish: OvozIsh | null;
  nomzodlar: OvozIsh[];
  /** Aytilgan son va birlik (asos birlikda: m², m³, m, tonna, kg, dona). */
  son: number | null;
  birlik: string | null;
};
/** Tanlangan ish birligiga o'tkazilgan hajm. */
export type OvozHajmNatija = { hajm: number | null; holat: 'tayyor' | 'birlik_aytilmadi' | 'birlik_mos_emas' | 'son_yoq' };

const SOZ_SON: Record<string, number> = {
  bir: 1, ikki: 2, uch: 3, "to'rt": 4, tort: 4, besh: 5, olti: 6, yetti: 7, sakkiz: 8, "to'qqiz": 9, toqqiz: 9,
  "o'n": 10, on: 10, yigirma: 20, "o'ttiz": 30, ottiz: 30, qirq: 40, ellik: 50, oltmish: 60, yetmish: 70, sakson: 80, "to'qson": 90, toqson: 90,
  один: 1, одна: 1, два: 2, две: 2, три: 3, четыре: 4, пять: 5, шесть: 6, семь: 7, восемь: 8, девять: 9, десять: 10,
  одиннадцать: 11, двенадцать: 12, тринадцать: 13, четырнадцать: 14, пятнадцать: 15, шестнадцать: 16, семнадцать: 17, восемнадцать: 18, девятнадцать: 19,
  двадцать: 20, тридцать: 30, сорок: 40, пятьдесят: 50, шестьдесят: 60, семьдесят: 70, восемьдесят: 80, девяносто: 90,
  сто: 100, двести: 200, триста: 300, четыреста: 400, пятьсот: 500, шестьсот: 600, семьсот: 700, восемьсот: 800, девятьсот: 900,
};
const YUZ = new Set(['yuz']);
const MING = new Set(['ming', 'тысяча', 'тысячи', 'тысяч']);
const YARIM = new Set(['yarim', 'половина', 'половиной']);

/* Tartib muhim: «kvadrat metr» va «kub metr» oddiy «metr»dan oldin. */
const BIRLIKLAR: Array<[RegExp, string]> = [
  [/^(kvadrat\S*|kv|м2|m2|м²|m²|квадрат\S*|кв)$/, 'm²'],
  [/^(kub|kubik|kubometr\S*|kubm|м3|m3|м³|m³|куб\S*)$/, 'm³'],
  [/^(tonna\S*|тонн\S*|тн)$/, 'tonna'],
  [/^(kilo|kg|kilogramm\S*|кг|килограмм\S*)$/, 'kg'],
  [/^(dona\S*|ta|шт|штук\S*)$/, 'dona'],
  [/^(metr\S*|pm|м|метр\S*)$/, 'm'],
];
const birlikSozi = (s: string) => BIRLIKLAR.find(([re]) => re.test(s))?.[1] ?? null;

/* o'zbekcha og'zaki ish so'zi → smetadagi ruscha (yoki o'zbekcha) nomda qidiriladigan o'zaklar. */
const LUGAT: Array<[RegExp, string[]]> = [
  [/^suvoq|^suva|^shtukatur/, ['штукатур', 'suvoq']],
  [/^beton|^quyish|^quydik/, ['бетон', 'beton']],
  [/^g'isht|^gisht|^terim|^terdik/, ['кладк', 'кирпич', "g'isht"]],
  [/^bo'yoq|^bo'ya|^boyoq|^kraska/, ['окраск', "bo'yoq"]],
  [/^kafel|^plitka/, ['плитк', 'облицов', 'kafel']],
  [/^armatur/, ['армат', 'armatur']],
  [/^qazi|^qazish|^kotlovan|^transheya/, ['разработк', 'котлован', 'транше', 'qazi']],
  [/^shpak|^shpat/, ['шпатлев', 'шпаклев']],
  [/^styajka|^stjajka/, ['стяжк']],
  [/^tom$|^krovl/, ['кровл', 'tom']],
  [/^payvand|^svarka/, ['сварк', 'payvand']],
  [/^quvur|^truba/, ['труб', 'quvur']],
  [/^kabel|^sim$/, ['кабел', 'провод']],
  [/^eshik/, ['двер', 'eshik']],
  [/^deraza|^oyna$/, ['окон', 'окн', 'deraza']],
  [/^izolyats|^gidroizol/, ['изоляц']],
  [/^pol$|^polni/, ['пол', 'pol']],
  [/^devor/, ['стен', 'devor']],
  [/^shift|^potolok/, ['потол']],
  [/^poydevor|^fundament/, ['фундамент', 'poydevor']],
  [/^ustun|^kolonna/, ['колонн', 'ustun']],
  [/^plita|^perekrit/, ['плит', 'перекрыт']],
  [/^opalubka|^qolip/, ['опалубк', 'qolip']],
  [/^demontaj|^buzish|^buzdik/, ['разборк', 'демонтаж']],
];
const BOSH_SOZ = new Set(['bugun', 'qildik', 'qildim', 'bajardik', 'bajardim', 'ish', 'va', 'ham', 'bo\'ldi', 'boldi', 'сегодня', 'сделали', 'сделал', 'выполнили', 'и', 'на']);

const tozala = (matn: string) => matn.toLowerCase().replace(/[‘’ʻʼ`´]/g, "'").replace(/(\d),(\d)/g, '$1.$2').replace(/[^\p{L}\p{N}'.²³ ]+/gu, ' ');

/** Gapdagi sonlar (raqam yoki so'z bilan) va ulardan keyingi birlik. */
function sonlar(sozlar: string[]): { qiymat: number; birlik: string | null; band: number[] }[] {
  const out: { qiymat: number; birlik: string | null; band: number[] }[] = [];
  for (let i = 0; i < sozlar.length; i++) {
    const boshi = i;
    let q: number | null = null;
    const raqam = /^(\d+(?:\.\d+)?)(\D*)$/.exec(sozlar[i]);
    if (raqam) {
      const ek = raqam[2];
      if (ek && !birlikSozi(ek)) continue;
      q = Number(raqam[1]);
      if (ek) { out.push({ qiymat: q, birlik: birlikSozi(ek), band: [i] }); continue; }
    } else if (sozlar[i] in SOZ_SON || YUZ.has(sozlar[i]) || MING.has(sozlar[i]) || sozlar[i] === 'полтора') {
      /* «on» ruscha emas, o'zbekcha 10: faqat son zanjirida yoki birlikdan oldin hisoblanadi. */
      let jami = 0, joriy = 0;
      while (i < sozlar.length) {
        const s = sozlar[i];
        if (s === 'полтора') joriy += 1.5;
        else if (s in SOZ_SON) joriy += SOZ_SON[s];
        else if (YUZ.has(s)) joriy = (joriy || 1) * 100;
        else if (MING.has(s)) { jami += (joriy || 1) * 1000; joriy = 0; }
        else break;
        i++;
      }
      q = jami + joriy;
      i--;
    } else continue;
    let j = i + 1;
    if (sozlar[j] === 'yarim' || (sozlar[j] === 'с' && YARIM.has(sozlar[j + 1] ?? ''))) { q += 0.5; j += sozlar[j] === 'с' ? 2 : 1; }
    let birlik = sozlar[j] ? birlikSozi(sozlar[j]) : null;
    if (sozlar[j] === 'pogon' || sozlar[j] === 'погонных') { birlik = 'm'; j++; }
    if (birlik) {
      /* «kvadrat metr», «kub metr», «кв м» — ikkinchi so'z ham birlikning qismi. */
      if ((birlik === 'm²' || birlik === 'm³') && /^(metr\S*|м|метр\S*)$/.test(sozlar[j + 1] ?? '')) j++;
      j++;
    }
    const band: number[] = [];
    for (let k = boshi; k < j; k++) band.push(k);
    out.push({ qiymat: q, birlik, band });
    i = j - 1;
  }
  return out;
}

export function ovozdanHajm(matn: string, ishlar: readonly OvozIsh[]): OvozHajmTaklif {
  const sozlar = tozala(matn).split(/\s+/).map((s) => s.replace(/^\.+|\.+$/g, '')).filter(Boolean);
  const topilgan = sonlar(sozlar);
  const birlikli = topilgan.filter((x) => x.birlik);
  const tanlangan = birlikli.length === 1 ? birlikli[0] : birlikli.length === 0 && topilgan.length === 1 ? topilgan[0] : null;
  const band = new Set(topilgan.flatMap((x) => x.band));
  const kalit = sozlar.filter((s, i) => !band.has(i) && !BOSH_SOZ.has(s) && s.length > 2);
  const ozaklar = kalit.map((s) => {
    const lugat = LUGAT.find(([re]) => re.test(s))?.[1];
    return lugat ?? [s.length > 6 ? s.slice(0, 6) : s];
  });
  const ball = ishlar.map((x) => {
    const nom = tozala(x.nom);
    const soz = nom.split(/\s+/);
    const b = ozaklar.filter((guruh) => guruh.some((o) => soz.some((w) => w.startsWith(o)))).length;
    return { x, b };
  }).filter((r) => r.b > 0).sort((a, c) => c.b - a.b);
  const eng = ball.filter((r) => r.b === ball[0]?.b).map((r) => r.x);
  const ish = eng.length === 1 ? eng[0] : ishlar.length === 1 ? ishlar[0] : null;
  return { ish, nomzodlar: ish ? [] : eng.slice(0, 4), son: tanlangan?.qiymat ?? null, birlik: tanlangan?.birlik ?? null };
}

/** Aytilgan son → ishning smeta birligidagi hajm («100 m²» bo'lsa 20 m² = 0,2). Mos kelmasa hajm bo'sh. */
export function hajmIshBirligida(taklif: Pick<OvozHajmTaklif, 'son' | 'birlik'>, ishBirligi: string | null): OvozHajmNatija {
  const { son, birlik } = taklif;
  if (son == null || !Number.isFinite(son) || son <= 0) return { hajm: null, holat: 'son_yoq' };
  if (!birlik) return { hajm: son, holat: 'birlik_aytilmadi' };
  const b = birlikTahlil(ishBirligi);
  if (!b) return { hajm: null, holat: 'birlik_mos_emas' };
  let q = son;
  if (birlik !== b.asos) {
    if (birlik === 'kg' && b.asos === 'tonna') q = son / 1000;
    else if (birlik === 'tonna' && b.asos === 'kg') q = son * 1000;
    else return { hajm: null, holat: 'birlik_mos_emas' };
  }
  return { hajm: Number((q / b.ko).toFixed(6)), holat: 'tayyor' };
}
