/**
 * Ish yozuvi va norma nomidan DALIL ajratish: harakat (buzish / qurish), qayerda, qaysi materialdan, qanday usulda va parametrlar
 * (qalinlik, diametr, chuqurlik …) oralig'i bilan. Saralash (norm-moslash) shu dalillarni solishtiradi. Hech narsa o'zi tanlanmaydi.
 *
 * Nega kerak: so'z o'xshashligi «толщиной до 10 мм» ni «толщиной 10 мм» deb, «В15 /М-200» beton markasini ish raqami deb,
 * «демонтаж трубопроводов» ni «прокладка трубопроводов» deb o'qiydi.
 */

export type ParamTur = 'qalinlik' | 'diametr' | 'balandlik' | 'chuqurlik' | 'kenglik' | 'massa' | 'hajm' | 'guruh' | 'marta' | 'oraliq' | 'tomir' | 'maydon' | 'quvvat';
/** `quyi`..`yuqori` oralig'i (asosiy birlikda); aniq qiymatda ikkalasi teng. */
export type Param = { tur: ParamTur; quyi: number; yuqori: number; son: string[] };
export type Dalil = { amal: 'BUZISH' | 'ISH' | null; /** «на каждые последующие…» — asosiy norma emas, qo'shimcha */ ustqoyma: boolean; guruh: Map<string, Set<string>>; param: Param[] };

const BETON = '(?:50|75|100|150|200|250|300|350|400|450|500)';
/** Material klassi, markasi va GOST: ish parametri emas, normani tanlashda ishtirok etmaydi. */
const SINF = String.raw`(?:3[.,]5|7[.,]5|10|12[.,]5|15|20|22[.,]5|25|27[.,]5|30|35|40)`;
/** Raqamdan keyin birlik, oraliq yoki sanoq kelsa — bu marka emas («в 10-15 мм», «6 м 100 шт», «в 10 слоев»). */
const EMAS = String.raw`(?![\p{L}\d.,]*\d)(?!\s*[-–xх×]\s*\d)(?!\s*(?:мм|см|м|м2|м3|км|кг|т|шт|штук|сло\p{L}*|ряд\p{L}*|раз\p{L}*|нит\p{L}*|этаж\p{L}*|мест\p{L}*|проц\p{L}*|%)(?!\p{L}))`;
const MARKA: RegExp[] = [
  /\(?\s*(?:из\s+)?бетон\p{L}*\s+тяжел\p{L}*,?\s*(?=класс|кл(?!\p{L})|[вb]\s?-?\d)/giu,
  new RegExp(`(?<![\\p{L}\\d])(?:кл(?:асс\\p{L}*)?\\.?\\s*(?:бетона\\s*)?[вb]\\s?-?\\s?|[вb]-?)${SINF}${EMAS}`, 'giu'),
  new RegExp(`(?<![\\p{L}\\d])(?<!\\d\\s)(?:марк\\p{L}*\\s*[мm]?\\s?-?\\s?|[мm]-?|(?<=(?:бетон|раствор)\\p{L}*\\s)[мm]\\s)${BETON}${EMAS}`, 'giu'),
  /(?<![\p{L}\d])[wf]\s?-?\d{1,3}(?!\d)/giu,
  /(?<!\p{L})(?:гост|шнқ|шнк|снип|ту)(?:у|а)?\s*р?\s*\d[\d.\-–]*/giu,
  /(?<!\p{L})а-?(?:i{1,3}|iv|[123]|240|400|500)с?(?![\p{L}\d])/giu,
];
export function markasiz(matn: string): string {
  let t = matn;
  for (const re of MARKA) t = t.replace(re, ' ');
  return t.replace(/\(\s*(?:из бетона)?\s*\)|\/\s*\/|(?<=\s)\/(?=\s|$)/giu, ' ').replace(/\s{2,}/g, ' ').trim();
}

export const BUZISH = /(?<!\p{L})(?:разборк|разобр|демонтаж|демонтир|снят|съем|сьем|отбивк|отбить|сбивк|сбить|вскрыти|вскрыть|удалени|удалить|слом(?!\p{L}*\s*бетон)|срезк|срубк|снос(?!\p{L})|снести)/iu;
/** Buzish so'zi bor, lekin ish faqat buzish emas: «без демонтажа», «монтаж и демонтаж лесов», «разборка и сборка» — yo'nalish aytilmagan deb olinadi. */
const BUZISH_EMAS = /без\s+(?:демонтаж|разборк|снят)|(?:сборк\p{L}*\s+и\s+разборк|разборк\p{L}*\s+и\s+сборк|установк\p{L}*\s+и\s+разборк|устройств\p{L}*\s+и\s+разборк)/iu;
const QURISH = /(?<!\p{L})(?:монтаж|установк|устройств|сборк|навеск|укладк|прокладк)/iu;
export const TAMIR_SOZ = /ремонт|восстанов|реконструкц|(?:^|\s)смен[аыу](?!\p{L})|замен[аыу](?!\p{L})|перетирк|заделк|ta['’‘ʻ]?mir|almashtir|таъмир|алмаштир/iu;
const USTQOYMA = /на\s+кажд\p{L}*|добавля|изменени\p{L}*\s+толщин|исключа|последующ/iu;

/** Bir guruhda ikkala tomon ham biror qiymat aytsa va umumiysi bo'lmasa — bu boshqa ish. */
const GURUH: Array<[string, Array<[string, RegExp]>]> = [
  ['joy', [['devor', /(?<!\p{L})стен(?!д)|перегород/iu], ['shift', /потол/iu], ['pol', /(?<!\p{L})пол(?:ы|а|ов|ам|ах|у)?(?!\p{L})|стяж/iu], ['ustun', /колонн|столб/iu], ['otkos', /(?<!с\s)(?<!с)откос(?!ами)/iu], ['zina', /ступен|лестни|крыл[ье]ц/iu], ['tom', /кровл|кровел|крыш/iu], ['poydevor', /фундамент/iu], ['yopma', /перекрыт/iu], ['tosin', /(?<!\p{L})балок|балк|ригел|прогон/iu], ['plintus', /плинтус/iu], ['proyom', /перемыч/iu]]],
  ['oyna', [['deraza', /окон|окна/iu], ['eshik', /двер/iu], ['darvoza', /ворот/iu], ['vitraj', /витраж/iu]]],
  ['tomon', [['tashqi', /наружн|фасад/iu], ['ichki', /внутр/iu]]],
  ['usul', [['qolda', /вручную/iu], ['mashina', /экскаватор|бульдозер|катк[аио]|каток|машин|механизир|скрепер|грейдер/iu]]],
  ['plita', [['mramor', /мрамор/iu], ['keramogranit', /керамогранит|керамическ\p{L}*\s+гранит/iu], ['granit', /(?<!керамо)(?<!ческого )(?<!ческий )гранит/iu], ['kafel', /глазурован|кафел|керамическ\p{L}*\s+(?:глазур\p{L}*\s+)?плит/iu], ['gipsokarton', /гипсокартон/iu], ['alyupan', /алюпан|алюкобонд|композитн/iu], ['travertin', /травертин/iu], ['laminat', /ламинир|ламинат/iu], ['linoleum', /линолеум/iu], ['parket', /паркет/iu], ['trotuar', /тротуарн\p{L}*\s+плит|брусчат/iu]]],
  ['quvur', [['polat', /стальн\p{L}*\s+(?:электросвар\p{L}*\s+|водогаз\p{L}*\s+)?труб|труб\p{L}*\s+стальн|трубопровод\p{L}*[^,;]*стальн/iu], ['choyan', /чугунн/iu], ['pe', /полиэтилен/iu], ['ppr', /полипропилен/iu], ['pvx', /поливинилхлорид|пвх/iu], ['asbest', /асбест/iu], ['mis', /медн/iu]]],
  ['tizim', [['suv', /водоснаб|водопровод/iu], ['isitish', /отоплен/iu], ['kanal', /канализ|водоотвед/iu], ['havo', /вентиляц|воздуховод/iu], ['gaz', /газоснаб|газопровод/iu]]],
  ['yon', [['gorizontal', /горизонтальн/iu], ['vertikal', /вертикальн|боков/iu]]],
  ['devorTosh', [['gisht', /кирпич/iu], ['gazo', /газобетон|пенобетон|ячеист/iu], ['shlako', /шлакобетон/iu], ['tosh', /бутов|природн\p{L}*\s+кам/iu]]],
  ['suvoq', [['oddiy', /прост(?:ая|ой)\s+штукат|штукатур\p{L}*[^,;]*прост/iu], ['yaxshi', /улучшен/iu], ['sifat', /высококачеств/iu]]],
];

const NUM = '\\d+(?:[.,]\\d+)?';
const BIRLIK_MM: Record<string, number> = { мм: 1, см: 10, м: 1000, дм: 100 };
const TURLAR: Array<{ tur: ParamTur; soz: RegExp; sukut: number; birlik: 'uzunlik' | 'massa' | 'hajm' | 'son' }> = [
  { tur: 'qalinlik', soz: /толщин\p{L}*|толщ\.?|толш\.?/iu, sukut: 1, birlik: 'uzunlik' },
  { tur: 'diametr', soz: /диаметр\p{L}*|диам\.?|(?<!\p{L})(?:ø|⌀|[dд]\s*[=-])/iu, sukut: 1, birlik: 'uzunlik' },
  { tur: 'balandlik', soz: /высот\p{L}*/iu, sukut: 1000, birlik: 'uzunlik' },
  { tur: 'chuqurlik', soz: /глубин\p{L}*/iu, sukut: 1000, birlik: 'uzunlik' },
  { tur: 'kenglik', soz: /ширин\p{L}*/iu, sukut: 1000, birlik: 'uzunlik' },
  { tur: 'massa', soz: /масс(?:а|ой|е|ы)(?!\p{L})|вес(?:ом|а)?(?!\p{L})/iu, sukut: 1000, birlik: 'massa' },
  { tur: 'hajm', soz: /вместимост\p{L}*|[её]мкост\p{L}*|объ[её]м\p{L}*|ковш\p{L}*/iu, sukut: 1, birlik: 'hajm' },
  { tur: 'oraliq', soz: /перемещени\p{L}*|на расстояни\p{L}*|перевозк\p{L}*/iu, sukut: 1000, birlik: 'uzunlik' },
];
const son = (s: string) => Number(s.replace(',', '.'));
const kalit = (s: string) => String(Number(s.replace(',', '.')));

/** «толщиной до 10 мм», «диаметром св. 50 до 100 мм», «глубиной более 3 м», «грунт 2 группы», «за 2 раза». */
export function parametrlar(matn: string): Param[] {
  const t = matn.replace(/ё/gi, 'е').replace(/\s+/g, ' ');
  const out: Param[] = [];
  for (const T of TURLAR) {
    const re = new RegExp(`(?:${T.soz.source})[^\\d;.()]{0,28}?[:\\s]*(не менее|не более|от|св\\.?|свыше|более|менее|до)?[:\\s]*(${NUM})\\s*(?:(?:-|–|до)\\s*(${NUM}))?\\s*(мм|см|дм|км|м3|м|кг|т|л)?(?![.,]?\\d)(?!\\s*%)(?!(?![xх×]\\s?\\d)\\p{L})`, 'giu'); // «159х6 мм» — diametr 159, «50% ГПС» — o'lcham emas
    for (const m of t.matchAll(re)) {
      const birlik = (m[4] ?? '').toLowerCase();
      if (birlik === 'м3' && T.birlik !== 'hajm') continue;
      const k = T.birlik === 'uzunlik' ? (birlik === 'км' ? 1e6 : BIRLIK_MM[birlik] ?? T.sukut) : T.birlik === 'massa' ? (birlik === 'кг' ? 1 : 1000) : 1;
      const a = son(m[2]) * k, b = m[3] ? son(m[3]) * k : null, op = (m[1] ?? '').toLowerCase();
      const [quyi, yuqori] = b != null ? [Math.min(a, b), Math.max(a, b)] : /^(?:до|менее|не более)/.test(op) ? [0, a] : /^не менее/.test(op) ? [a, Infinity] : /^(?:св|бол|от)/.test(op) ? [a * 1.0001, Infinity] : [a, a];
      out.push({ tur: T.tur, quyi, yuqori, son: [kalit(m[2]), ...(m[3] ? [kalit(m[3])] : [])] });
    }
  }
  // «стяжка 5 см», «газоблок перегородка 20 см»: qatlam ishida yagona yalang'och mm/sm — qalinlik.
  if (!out.some(p => p.tur === 'qalinlik' || p.tur === 'diametr') && /стяж|подготовк|сло[йяе]|асфальт|теплоизол|основани|подстилающ|перегород|наливн|подушк|отмостк/iu.test(t)) {
    const l = [...t.matchAll(/(?<![\d.,xх×*\/-])(\d+(?:[.,]\d+)?)\s*(мм|см)(?![\p{L}\d])(?!\s*[xх×*])/giu)];
    if (l.length === 1) { const v = son(l[0][1]) * BIRLIK_MM[l[0][2].toLowerCase()]; out.push({ tur: 'qalinlik', quyi: v, yuqori: v, son: [kalit(l[0][1])] }); }
  }
  // «труба 50», «трубопроводов ПВХ 110 мм»: turi aytilmagan raqam quvurda — diametr.
  if (!out.some(p => p.tur === 'diametr')) {
    const m = /труб\p{L}*[^\d;.,]{0,34}?(?<![\d.,\/x×х-])(\d{2,4})(?!\s*(?:м|км|шт|кг|т|л|%|м2|м3|кв)(?!\p{L}))(?![\d.,x×х\/])/iu.exec(t);
    if (m) out.push({ tur: 'diametr', quyi: son(m[1]), yuqori: son(m[1]), son: [kalit(m[1])] });
  }
  const RIM: Record<string, string> = { i: '1', ii: '2', iii: '3', iv: '4', v: '5' };
  for (const m of t.matchAll(/групп\p{L}*\s*(?:грунт\p{L}*)?\s*[:-]?\s*(\d(?:\s*[-,и]\s*\d)?|i{1,3}v?|iv)(?![\p{L}\d.,]*\d)|(\d|i{1,3}|iv)\s*[-–]?\s*(?:й|ой|я|ая)?\s*групп/giu)) {
    const x = (m[1] ?? m[2]).toLowerCase(), ns = [...x.matchAll(/\d/g)].map(y => y[0]); const l = ns.length ? ns : [RIM[x] ?? ''];
    if (l[0]) out.push({ tur: 'guruh', quyi: Math.min(...l.map(Number)), yuqori: Math.max(...l.map(Number)), son: l });
  }
  // «ДО 2,5 М2», «более 3 м2»: maydon chegarasi (miqdor emas — miqdor alohida ustunda keladi).
  for (const m of t.matchAll(new RegExp(`(до|более|свыше|св\\.?)\\s*:?\\s*(${NUM})\\s*м\\s*2(?!\\d)`, 'giu'))) {
    const a = son(m[2]), kam = /^до/i.test(m[1]); out.push({ tur: 'maydon', quyi: kam ? 0 : a * 1.0001, yuqori: kam ? a : Infinity, son: [kalit(m[2])] });
  }
  // «59 [80] кВт [л.с.]», «132 кВт», «80 л.с.» — kVt da.
  const kvt = new RegExp(`(${NUM})\\s*(?:[\\[(/]\\s*(${NUM})\\s*[\\])/]\\s*)?квт`, 'iu').exec(t), ls = new RegExp(`(${NUM})\\s*л\\.?\\s*с`, 'iu').exec(t);
  if (kvt) out.push({ tur: 'quvvat', quyi: son(kvt[1]), yuqori: son(kvt[1]), son: [kalit(kvt[1]), ...(kvt[2] ? [kalit(kvt[2])] : [])] });
  else if (ls) { const v = son(ls[1]) * 0.7355; out.push({ tur: 'quvvat', quyi: v, yuqori: v, son: [kalit(ls[1])] }); }
  const SOZ_SON: Record<string, string> = { один: '1', одну: '1', одним: '1', два: '2', две: '2', двумя: '2', три: '3', тремя: '3', четыре: '4' };
  for (const m of t.matchAll(/(?<![\p{L}\d.,])(\d|один|одну|одним|два|две|двумя|три|тремя|четыре)[-\s]+(?:сло[йяеё]\p{L}*|раз(?:а)?(?!\p{L}))/giu)) {
    const n = SOZ_SON[m[1].toLowerCase()] ?? m[1]; out.push({ tur: 'marta', quyi: Number(n), yuqori: Number(n), son: [n] });
  }
  for (const m of t.matchAll(/(\d+)(?:\s*-\s*(\d+))?\s*-?\s*(?:х\s*)?жильн/giu)) out.push({ tur: 'tomir', quyi: Number(m[1]), yuqori: Number(m[2] ?? m[1]), son: [m[1], ...(m[2] ? [m[2]] : [])] });
  return out;
}

export function dalilOl(matn: string): Dalil {
  const guruh = new Map<string, Set<string>>();
  for (const [g, l] of GURUH) {
    const s = new Set<string>();
    for (const [v, re] of l) if (re.test(matn)) s.add(v);
    if (s.size) guruh.set(g, s);
  }
  const toza = matn.replace(/ё/gi, 'е'), buz = BUZISH.test(toza);
  return { amal: !matn.trim() || (buz && !/(?<!\p{L})без\s/iu.test(toza) && (QURISH.test(toza) || BUZISH_EMAS.test(toza))) ? null : buz && !BUZISH_EMAS.test(toza) ? 'BUZISH' : 'ISH', ustqoyma: USTQOYMA.test(matn), guruh, param: parametrlar(matn) };
}

/** Ikki dalilni solishtirish. `param` -1..1, `zid` — zid guruhlar, `qoplangan` — norma oralig'iga tushgan raqamlar. */
export function dalilSolishtir(q: Dalil, d: Dalil, /** jadvalda «на каждые N мм» qatori bor: boshqa qalinlik ziddiyat emas, qo'shimcha bilan yopiladi */ qalinlikErkin = false): { amalZid: boolean; ustZid: boolean; zid: string[]; param: number; qoplangan: Set<string> } {
  const zid: string[] = [];
  for (const [g, a] of q.guruh) {
    const b = d.guruh.get(g);
    if (b && ![...a].some(x => b.has(x))) zid.push(g);
  }
  let jami = 0, n = 0;
  const qoplangan = new Set<string>();
  for (const p of q.param) {
    const bir = d.param.filter(x => x.tur === p.tur);
    n++;
    if (!bir.length) { jami -= 0.15; continue; }
    let eng = -1;
    for (const x of bir) {
      const v = p.yuqori === Infinity ? p.quyi : p.yuqori;
      let s: number;
      if (x.quyi === p.quyi && x.yuqori === p.yuqori) s = 1;
      else if (p.quyi !== p.yuqori && (p.yuqori <= x.quyi || x.yuqori <= p.quyi)) s = -1;
      else if (x.quyi === x.yuqori) { const f = Math.abs(v - x.yuqori) / Math.max(v, x.yuqori, 1e-9); s = p.tur === 'guruh' || p.tur === 'marta' ? -1 : f < 0.005 ? 1 : f <= 0.12 ? 0.3 : -Math.min(1, 0.4 + f); }
      else if (v >= x.quyi * 0.999 && v <= x.yuqori * 1.001) s = x.yuqori === Infinity ? 0.8 : 0.5 + 0.5 * (v / x.yuqori);
      else s = -1;
      if (qalinlikErkin && s < 0.1 && p.tur === 'qalinlik' && !d.ustqoyma) { s = 0.1; for (const y of p.son) qoplangan.add(y); }
      if (s > eng) eng = s;
    }
    if (eng > 0.4) for (const y of p.son) qoplangan.add(y);
    jami += eng;
  }
  return { amalZid: q.amal !== null && d.amal !== null && q.amal !== d.amal, ustZid: q.ustqoyma !== d.ustqoyma, zid, param: n ? jami / n : 0, qoplangan };
}
