/**
 * Miqdor atrofidagi yozuvlar (sarlavha, birlik, izoh) to'liq tushunilganmi. Qoida teskari: xavfli yozuvlar ro'yxati emas, TANILGAN so'zlar ro'yxati —
 * shundan tashqarida raqam, belgi yoki qisqa noma'lum so'z qolsa, hajm masshtabi noma'lum deb hisoblanadi va so'raladi.
 */
const kichik = (s: string): string => s.toLowerCase().replace(/ё/g, 'е').replace(/[ʻʼ’‘`´]/g, "'").replace(/[\u00A0\s]+/g, ' ').trim();

/** Tanilgan o'lchov birliklari (butun so'z): [kalit, yozuvlari]. */
export const BIRLIK_YOZUVI: ReadonlyArray<readonly ['м2' | 'м3' | 'км' | 'м' | 'т' | 'кг' | 'шт' | 'компл', string]> = [
  ['м2', String.raw`кв\.? ?м(?:етр\p{L}*)?|м\.? ?кв|[мm] ?\^? ?[2²]|квадрат\p{L}* ?метр\p{L}*|kv\.? ?m(?:etr\p{L}*)?|m\.? ?kv|kvadrat ?metr\p{L}*|metr ?kvadrat`],
  ['м3', String.raw`куб\.? ?м(?:етр\p{L}*)?|м\.? ?куб|[мm] ?\^? ?[3³]|кубометр\p{L}*|кубическ\p{L}* ?метр\p{L}*|кубик\p{L}*|кубов|куба|куб|kub\.? ?m(?:etr\p{L}*)?|m\.? ?kub|kub ?metr\p{L}*|metr ?kub|kub`],
  ['км', String.raw`км|km|километр\p{L}*|kilometr\p{L}*`],
  ['м', String.raw`п\.? ?м|пог\.? ?м(?:етр\p{L}*)?|погонн?\p{L}* ?м(?:етр\p{L}*)?|pogon\p{L}* ?m(?:etr\p{L}*)?|м\.? ?п(?:ог)?|п\/м|м\/п|p\.? ?m|pog\.? ?m(?:etr\p{L}*)?|m\.? ?p(?:og)?|метр\p{L}*|metr\p{L}*|м|m`],
  ['т', String.raw`тонн\p{L}*|тн|т|tonna\p{L}*|tn|t`],
  ['кг', String.raw`кг|килограмм\p{L}*|kg|kilogramm\p{L}*`],
  ['шт', String.raw`штук\p{L}*|pcs?|шт|sht|dona|дона|та|ta`],
  ['компл', String.raw`комплект\p{L}*|компл|к-т|к-кт|к\/т|komplekt\p{L}*|kompl`],
];
const HAR_BIRLIK = `(?:${BIRLIK_YOZUVI.map(([, r]) => r).join('|')})`;
/** «тыс.», «сотнях», «ming», «yuz m2»; «yuza» (sirt) emas. */
const SHKALA = String.raw`(?:тыс(?:яч)?\p{L}*|сот(?:н\p{L}*|\.)?|десят(?:к\p{L}*|и|ь)|миллион\p{L}*|млн|ming(?:ta|lik|da|larda|lab)?|минг(?:та|лик|да|ларда|лаб)?|yuz(?:ta|lik\p{L}*|larda|lab)?|юз(?:та|лик\p{L}*|ларда|лаб)?|mln|million\p{L}*|hundreds?|thousands?)`;
const OXIR = String.raw`(?![\p{L}\d])`;
const BOSH = String.raw`(?<![\p{L}\d])`;
const MASSHTAB = [
  new RegExp(`${BOSH}${SHKALA}(?!\\p{L})`, 'u'),
  new RegExp(String.raw`(?<![\d.,\p{L}])1 ?0{1,3}(?: ?000)*\.? ?(?:${HAR_BIRLIK}|ед)${OXIR}`, 'u'),
  /[хx×*] ?10+(?!\d)/u, /10 ?[\^²³]/u, /\/ ?10+(?!\d)/u,
  // «т.м2», «тшт»: «тыс.» yoki tonna — bilib bo'lmaydi.
  new RegExp(String.raw`${BOSH}т\.? ?(?:м\.? ?(?:[23²³]|кв|куб)|шт|п\.? ?м)`, 'u'),
];
/** Yozuvda ko'paytma (10, 100, 1000, «тыс.», «х100», «т.м2») ishorasi bormi. */
export const masshtabBormi = (s: string): boolean => { const x = kichik(s); return MASSHTAB.some(r => r.test(x)); };

const TANILGAN = new RegExp(`${BOSH}(?:${[
  String.raw`\d{1,2} ?-? ?(?:й|ый|ой|chi|чи)? ?-?(?:этаж\p{L}*|qavat\p{L}*|қават\p{L}*|кават\p{L}*)`, String.raw`(?:этаж|qavat|қават|блок|blok|корпус|секци\p{L}*|участ\p{L}*|подъезд|podyezd|лот|lot) ?№? ?\d{1,2}`,
  String.raw`\d{1,2}\.\d{1,2}\.\d{2,4}`, String.raw`20\d\d ?(?:г|год\p{L}*|yil|йил)?`,
  'кол-? ?-? ?во', 'к-? ?во', 'кол', String.raw`количеств\p{L}*`, String.raw`об[ъь']?ем\p{L}*`, String.raw`работ\p{L}*`, String.raw`(?:hajm|ҳажм|хажм|miqdor|миқдор|микдор)\p{L}*`, 'soni', 'сони', 'jami', 'жами', 'umumiy', 'умумий', String.raw`(?:ish|иш)(?:lar|лар)?(?:i|и|ning|нинг)?`,
  'всего', 'итого', String.raw`общ\p{L}*`, String.raw`(?:смет|проект|факт|план|акт)\p{L}*`, 'smeta', 'loyiha', 'fakt', 'reja', 'лойиҳа', 'режа', 'amalda', 'амалда', "bo'yicha", 'бўйича', String.raw`ед(?:иниц\p{L}*)?`, String.raw`изм\p{L}*`, String.raw`(?:birl?|бирл?)\p{L}*`, 'obyom', "ob'yom", 'obem', 'ed', 'izm', String.raw`(?:o'lchov|ўлчов|улчов|o'lch|ўлч)\p{L}*`,
  'qty', 'quantity', 'volume', 'unit', 'total', String.raw`т\.? ?ч`, 'по', 'на', 'в', 'и', 'va', 'ва', 'за', 'к', 'с', 'том', 'числе', HAR_BIRLIK,
].join('|')})(?![\\p{L}\\d])`, 'gu');
const qoldiq = (s: string): string[] => kichik(s).replace(TANILGAN, ' ').split(/[^\p{L}\p{N}²³^%×*]+/u).filter(Boolean);
/** Miqdor yoki birlik ustunining sarlavhasi to'liq tushunarlimi. Uzun begona so'z («земляных») zarar qilmaydi; raqam va qisqa noma'lum belgi — so'raladi. */
export function sarlavhaTushunarli(s: string): boolean {
  const x = kichik(s);
  // «Кол-во колонн», «Число опор»: elementlar soni, ish hajmi emas.
  if (/^(?:кол-? ?во|количество|число) (?!(?:работ|всего|итого|общ|факт|смет|проект|план|материал|издели|единиц|объ|по|на|в|за|из)(?:\p{L}|\s))\p{L}{4,}/u.test(x)) return false;
  // «Кол-во этажей», «Qavatlar soni»: bu necha marta takrorlanishi, ish hajmi emas.
  if (/(?:кол|число|soni|сони)/u.test(x) && /этажей|квартир|секци|сло[её]в|слоев|помещен|комнат|подъезд|захват|повтор|раз(?!\p{L})|(?:qavat|xona|xonadon|seksiya|podyezd|qatlam|қават|хона|хонадон|қатлам)(?:lar|лар)?(?:i|и)? ?(?:soni|сони)/u.test(x)) return false;
  // «Кол-во (1 этаж)», «Miqdori (1 qavatga)»: hajm bitta qism uchun.
  if (/\(\s*(?:на )?1 ?(?:эт|секц|qavat|қават|blok|блок|дом|uy|уй|подъезд|кварт|xonadon)\p{L}*\.?\s*\)|(?<!\d)1 \p{L}+(?:ga|га|uchun|учун)(?!\p{L})/u.test(x)) return false;
  // «Объем на 1 этаж», «на каждую секцию»: yozilgan son butun ish hajmi emas.
  if (masshtabBormi(x) || /(?:^| )на (?:1|один|одн[уо]|кажд\p{L}*) /u.test(x) || /[*×%^]/u.test(x)) return false;
  return qoldiq(x).every(q => /^\p{L}{5,}$/u.test(q));
}

const PUL = new RegExp(String.raw`[\d\s.,]*(?:${SHKALA}\.? ?)?(?:сум|сўм|so'm|руб|долл|usd|uzs|у\.е|тенге|\$)\p{L}*`, 'gu');
const HAJM_SOZI = /об[ъь']?ем|кол-? ?во|количеств|hajm|ҳажм|хажм|miqdor|миқдор|микдор|измер|(?<!\p{L})ед\.|birlig|birlik|бирлиг|бирлик|o'lchov|ўлчов|улчов/u;
const BINO = /здани|сооружен|помещени|строительн\p{L}* об|резервуар|bino|бино/u;
/** Hujjat izohi hamma hajmga ta'sir qiladi: «Объемы умножить на 1,1», «применить коэффициент 1,15», «Hajmlar bitta blok uchun, bloklar soni 3». */
export function umumiyKoef(s: string): { koef: number | null } | null {
  const x = kichik(s);
  if (!HAJM_SOZI.test(x) && !/ведомост|список|ro'yxat|рўйхат/u.test(x)) return null;
  const m = /(?:умнож\p{L}*|увелич\p{L}*|коэфф?\p{L}*|коэф\.?|ko'paytir\p{L}*|кўпайтир\p{L}*|koeffits\p{L}*|коэффиц\p{L}*|(?:bitta|битта|1 ta|1|одн\p{L}{2,3}|один|har bir|ҳар бир|кажд\p{L}*) (?:blok|блок|qavat|қават|seksiya|секц|uy|уй|дом|этаж|корпус|подъезд|podyezd|bino|бино|xonadon|хонадон|кварт|kvart|xona|хона|комнат|номер|коттедж|kottej|sanuzel|санузел)\p{L}*)([^]*)/u.exec(x);
  if (!m) return null;
  const n = Number((/\d+(?:[.,]\d+)?/.exec(m[1]) ?? /\d+(?:[.,]\d+)?/.exec(x.replace(m[0], '')))?.[0]?.replace(',', '.') ?? 0);
  return { koef: n > 0 && n !== 1 && n <= 500 ? n : null };
}
/** Matnning ajratilgan bo'lagi («(тыс. м2)», «…, 100 м2») faqat masshtabdan iboratmi. */
const SHKALA_SOZI = new RegExp(`${BOSH}(?:${SHKALA}|т|10+|[хx×*] ?10+)(?!\\p{L})`, 'gu');
export function masshtabBolagi(s: string): string | null {
  return kichik(s).split(/[(),;:]/).map(b => b.trim()).find(b => masshtabBormi(b) && !qoldiq(b.replace(SHKALA_SOZI, ' ').replace(/[*×^]/g, ' ')).length) ?? null;
}
/** Umumiy izoh («Объемы даны в тыс. м2», «Ҳажмлар минг м2 да») butun ro'yxat masshtabini aytadimi. Pul haqidagi izoh («100 млн сум») emas. */
export function izohMasshtabi(s: string): boolean {
  const x = kichik(s).replace(PUL, ' ');
  if (!masshtabBormi(x) || BINO.test(x)) return false;
  return HAJM_SOZI.test(x) || new RegExp(String.raw`(?:^|[ (])(?:в|in) (?:${SHKALA}|10+)(?!\p{L})`, 'u').test(x) || /^[^\p{L}]*$/u.test(x.replace(SHKALA_SOZI, '').replace(new RegExp(`${BOSH}${HAR_BIRLIK}(?!\\p{L})`, 'gu'), ''));
}

const QISM_SOZI = String.raw`(?:этаж|секц(?!ионн)|подъезд|блок|дом|кварт|корпус|здани|захват|участ|qavat|қават|seksiya|podyezd|xonadon|хонадон|kvartir|коттедж|kottej|uy|уй|bino|бино)`;
/** Ro'yxat bir qavat, seksiya … uchun tuzilgan («на 1 секцию (всего 4)», «на каждом этаже», «x3 этажа»): hajm ko'paytirilishi kerakdir. */
export const takrorIzohi = (s: string): boolean => { const x = kichik(s); return new RegExp(String.raw`(?:^|[ (])(?:на|для) (?:1|один|одн[уо]\p{L}*|кажд\p{L}*) ${QISM_SOZI}|(?:har bir|ҳар бир|1 ta|bitta) ${QISM_SOZI}|[xх×*] ?\d+ ${QISM_SOZI}|${QISM_SOZI}\p{L}* ?[-–:]? ?[xх×*] ?\d|(?:всего|jami) \d+ ${QISM_SOZI}`, 'u').test(x); };
const TAKROR_SONI = [/[xх×*] ?(\d+)(?![\d.,]*\d* ?(?:мм|см|м|mm|sm|m)(?!\p{L}))/u, new RegExp(String.raw`(\d+) ?-? ?(?:этажей|этажа|эт\.?(?!\p{L})|кварт|дом|секци|подъезд|блок|корпус|здани|шт|компл|та(?!\p{L})|ta(?!\p{L})|dona|дона|qavat|қават|xonadon|хонадон|uy|уй|bino|бино|seksiya|podyezd|колод|опор|комнат|xona|хона)`, 'u'), /(?:всего|jami|жами)[^\d]{0,14}(\d+)/u];
const BOLIM_TARTIBI = /^[\s(]*\d+(?:[.\-/]\d+)*(?:[.)]|(?=\s))(?!\s*(?:м|m|шт|т|кг|та|ta|dona|дона|кварт|дом|секц|этажей|этажа|xonadon|хонадон)(?!\p{L}{4}))/u;
/** «(12 квартир)», «- 8 шт», «×9», «всего 4», «S=450», «320 м2», «(5 беседок)»: nechta yoki qancha ekani. Raqamlash («2 этаж», «участок 3», «ТП-7», «ПК7+14») emas. */
const NECHTA = new RegExp([String.raw`(?:^|[\s(—–-])\d+(?:[.,]\d+)? ?-? ?(?:шт|sht|та(?!\p{L})|ta(?!\p{L})|dona|дона|компл|kompl|этажей|этажа|квартир(?!н)|дома(?!\p{L})|домов|секции|секций|подъезд(?:а|ов)|блок(?:а|ов)|корпус(?:а|ов)|колодц|колодез|опор(?!н)|комнат(?!н)|помещени[йя]|раза?(?!\p{L})|xonadon(?!li)|хонадон(?!ли)|m[23²³]|м[23²³]|м\.? ?п|п\.? ?м|м(?!\p{L})|т(?!\p{L}))`,
  String.raw`(?:^|[\s(])[xх×*] ?\d+(?![\d.,]*\d)`, String.raw`(?:всего|jami|жами)[^\d]{0,14}\d`, String.raw`(?<!\p{L})[slvf] ?= ?\d`, String.raw`\(\d+ (?:каб|пом|комн|кв|эт)\.?\)|\(\d+ \p{L}{3,}(?:ов|ев|ей|ок|ек|ых|их|а|я|lar|лар)\)`].join('|'), 'u');
/** Bo'lim bitta takrorlanuvchi qism uchun tuzilgan bo'lishi mumkin («Типовой этаж (3-9)», «Квартира тип А - 12 шт», «Одна секция (всего 4)»): sarlavha so'raladi. `koef` — necha marta, o'qilsa. */
/** Ro'yxat boshidagi o'lchovsiz satr takrorlanuvchi qism nomimi («Типовой этаж x9»): pastdagi ishning nomiga qo'shilmaydi. */
export const takrorBolimi = (s: string): boolean => /^(?:\d+[.)] ?)?(?:типов|tipov|namunaviy|намунавий|квартир|секци|дом(?!\p{L}{3})|xonadon|хонадон|этаж|корпус|блок(?!и))/u.test(kichik(s)) && bolimTakrori(s) != null;
export function bolimTakrori(s: string): { koef: number | null } | null {
  const x = kichik(s);
  if (!x) return null;
  const tipov = /(?<!\p{L})(?:типов|tipov|namunaviy|намунавий)|(?<!\p{L})(?:одн[аоу]\p{L}*|один|bitta|битта|1 ta|кажд\p{L}*|har bir|ҳар бир) (?:\p{L}+ )?(?:этаж|секц|дом|кварт|блок|подъезд|корпус|здани|комнат|qavat|қават|xonadon|хонадон|uy|уй|seksiya|bino|бино)/u.test(x);
  if (!tipov && !NECHTA.test(x.replace(/(?:дом|здани|корпус|школ|сад|больниц)\p{L}* на \d+ /u, ' ').replace(BOLIM_TARTIBI, ' ').replace(/\d+(?:[.,]\d+)?(?: ?[xх×*] ?\d+(?:[.,]\d+)?)* ?(?:мм|см|кв|квт|в|mm|sm|cm|kv|kvt)(?!\p{L})|(?:отм\p{L}*|от|до)\.? ?[+\-±]? ?\d+[.,]\d+ ?м?|\d+(?:, ?\d+)+(?= ?этаж)|(?<!\d)1 ?-? ?(?:шт|sht|та|ta|dona|дона|компл)(?!\p{L})/gu, ' '))) return null;
  const oraliq = tipov ? /(\d+) ?[-–—] ?(\d+)/u.exec(x) : null, n = oraliq ? Number(oraliq[2]) - Number(oraliq[1]) + 1 : TAKROR_SONI.map(re => Number(re.exec(x)?.[1] ?? 0)).find(k => k > 1 && k <= 500) ?? 0;
  return { koef: n > 1 ? n : null };
}
/** Hujjatda shu ishlarning boshqa tahriri yoki yig'ma jadvali ham bor deyilgan. */
export const nusxaIzohi = (s: string): boolean => /взамен|вариант|(?<!\p{L})(?:список|ro'yxat|рўйхат)|редакц|(?<!\p{L})ред\. ?\d|исправлен|уточнен|аннулир|отмен|(?<!\p{L})свод|сводн|o'rniga|ўрнига|(?<!\p{L})variant|svod|bekor/u.test(kichik(s));
/** Varaq nomi «аналог», «то же»: hajmlar boshqa blokdan ko'chirilgan. */
export const varaqAnalog = (s: string): boolean => takroriy(s) || /(?<!\p{L})(?:аналог|как в |xuddi|худди)/u.test(kichik(s));
/** Varaq nomi oldingi varaqning nusxasi yoki yangi tahriri ekanini aytadimi («ВОР испр.», «v2 (новый)», «Лист1 (2)»). */
export const nusxaVaraq = (s: string): boolean => nusxaIzohi(s) || /(?<!\p{L})(?:испр|копия|копи\p{L}|copy|nusxa|нусха|rev|версия|финал|final|послед|нов(?:ый|ая)|стар(?:ый|ая)|eski|yangi|эски|янги)(?!\p{L}{4})|(?<!\p{L})(?:v|в\.) ?\d+(?!\d)|\(\d\)$/u.test(kichik(s));
/** Norma qo'shimchasining o'z yozuvi («на каждые 5 мм изменения толщины добавлять или исключать», «исключить зат. труда»): hajmga aloqasi yo'q. */
export const normaYozuvisiz = (s: string): string => kichik(s).replace(/(?:на кажд\p{L}*|при изменении|изменени\p{L}*)[^;]*?(?:добавл\p{L}*|исключ\p{L}*)(?:[^;]*?или (?:исключ\p{L}*|добавл\p{L}*))?|на каждый (?:последующ\p{L}* )?(?:слой|раз|мм|см)|(?:исключ\p{L}*|добав\p{L}*) (?:к норме|зат)/gu, ' ');
/** Izohda hajmni o'zgartiradigan so'z: «красить с двух сторон», «половина», «ikki tomondan». Qatlam va marta («в 2 слоя», «за 2 раза») — normaniki. */
export const izohTasiri = (s: string): boolean => /(?:дв(?:е|ух|а|умя)|об(?:е|еих|а|оих)|2-?х?|одн(?:ой|а|у)|1-?й?|кажд\p{L}*) ?-?\s?сторон|дважды|удво|половин|\d ?\/ ?\d част|(?:ikki|икки|bir|бир|har|ҳар|2|1) (?:ta |та )?(?:tomon|томон)|yarm|ярм|(?<!(?:^|[\s(])за )(?<!\d)\d+(?:[.,]\d+)? ?-?х? ?(?:раза?(?!\p{L})|marta|марта|barobar|баробар|barava|баравар)|считат|посчит|пересчит|hisobla|ҳисобла|хисобла|увелич|уменьш|сокра[тщ]|прибав|добав(?:ит|ля|лен)|oshiril|оширил|kamayt|камайт|qo'sh|қўш|(?<!\p{L})(?:плюс|минус|ещ[её]|яна|yana|доп\.|дополн|больше|меньше|не хватает|вычест|вычет|кроме|считая|пересмотр|умножа)/u.test(kichik(s));
/** «Девор сувоғини 30% кўчириш, жами девор 400 м2», «10 ta ustun beton 40x40, balandligi 3 metr»: yozilgan son ishning o'z hajmi emas. */
export const boshqaAsos = (s: string, birlik: string): boolean => { const x = kichik(s); return (/\d ?%/.test(x) && /всего|общ\p{L}*|(?<!\p{L})от(?!\p{L})|jami|жами|umumiy|умумий/u.test(x)) || (birlik === 'шт' && /beton|бетон|монолит|(?<!\p{L})кладк|g'isht|ғишт/u.test(x) && /(?:balandlig|uzunlig|баландлиг|узунлиг|высот|длин)\p{L}* ?\d|\d ?[xх×*] ?\d+ ?[xх×*] ?\d/u.test(x)); };
/** Namuna qator yoki varaq («Пример заполнения», «(пример)»): haqiqiy ish emas. */
export const namunami = (s: string): boolean => /(?<!\p{L})(?:пример(?!н)|образец|шаблон|namuna(?!viy)|намуна(?!вий)|shablon)/u.test(kichik(s));
export const variantmi = (s: string): boolean => /(?<!\p{L})(?:вариант|variant|альтернатив|muqobil|муқобил)/u.test(kichik(s));
/** Shu qatorning o'zida hajm bekor qilingan, taxminiy yoki boshqacha deyilgan («не выполнять», «уточнить на месте», «факт 64», «на каждый»). */
export const hajmShubhasi = (s: string): boolean => /(?<!\p{L})не (?:вход|выполн|дела|треб|нуж|учит|учтен|включ|предусм|будет|надо)|(?<!\p{L})(?:исключ|отмен|аннулир|уточн|ориентир|приблиз|примерн|факт(?!ур|ор)|фактич|возможно|вместо|взамен|должн|умнож|исправлен|было|учтен[оаы]?(?!\p{L})|на кажд|кажд|около|исправ|верно|правильн|опечат|дубл|опцион|по желан|брутто|нетто|к оплате|без вычет|за вычет|(?<!(?:поставк|материал|оборудован|плитк)\p{L}* )заказчик|повтор(?!н)|\d+ \p{L}{3,} по \d+(?![\d.,]* ?(?:мм|см))|max(?!\p{L})|min(?!\p{L})|макс(?!\p{L}{3})|мин\.)|(?<!\p{L})не \p{L}{3,}(?:ть|ся|м)(?!\p{L})|(?<!\p{L})снят[оа](?!\p{L})|(?<!\p{L})(?:уже|если|где-то|наверн\p{L}*|кажется|вроде|сделали|заменили|покрасили|готов[оа]?|agar|агар|qilingan|қилинган)(?!\p{L})|(?<!\p{L})(?:штук|метров|квадратов|тонн|кубов) \d|(?<!\p{L})на (?:этаж|секцию|квартиру|подъезд|блок|дом|группу|класс|комнату|палату) \d|при необходимост|если (?:нужн|потреб|понадоб)|bo'lsa(?!\p{L})|бўлса(?!\p{L})|bekor|бекор|kirmaydi|кирмайди|buyurtmachi|буюртмачи|ixtiyoriy|ихтиёрий|kerak emas|керак эмас|(?:bajar|qil|бажар|қил)\p{L}*(?:ma|ма)(?:y|й|s|с|g|ган)|\d\S*(?: [^\s\d]+)? (?:или|либо|yoki|еки) \d|(?<!\p{L})(?:har bir|har (?:xona|qavat)|ҳар бир|ҳар (?:хона|қават)|хар бир)|\d ?(?:metr|метр|та|ta|kub|куб|kv|кв)\p{L}*(?<!ga|га)(?:cha|ча)(?!\p{L})|[~≈±]|taxmin|ko'paytir|кўпайтир|kerak(?!\p{L})|керак(?!\p{L})|(?:^|[ (])[xх×*] ?\d|тахмин|aniqla(?:n|sh|ng)|аниқла|o'rniga|ўрнига|\?/u.test(kichik(s));
/** Oldin yozilgan ishning hajmini tuzatuvchi satr («Исправление: плитка 54 м2», «suvoq 200 emas 260 m2»). */
export const tuzatishmi = (s: string): boolean => /^[>\s]*(?:\p{L}[\p{L} .]{1,24}: ?)?(?:ой(?!\p{L})|(?:нет|yo'q|йўқ)(?!\p{L})|ошибк|ошибся|исправ|поправк|поправил|вернее|точнее|xato|хато|tuzat|тузат|to'g'rila|тўғрила|aniqrog'i|аниқроғи|(?:и )?добав\p{L}* (?:ещ[её] )?\d.* к \p{L}|ещ[её] \d.* к \p{L}|к \p{L}.* ещ[её])|(?<!\p{L})(?:исправьте|исправить|поправьте)|(?<!\p{L})не \d[\d.,]*(?: \S+)?,? ?а \d|\d \S* ?(?:emas|эмас|yo'q|йўқ|нет)(?!\p{L})[,. ]*\d|\d \S* ?(?:emas|эмас|yo'q|йўқ|нет)(?!\p{L})/u.test(kichik(s));
/** Tonna va kilogramm birga («Арматура 2 т» + «300 кг»): nom dumida katta birlik qolgan. */
export const aralashOlchov = (nom: string, birlik: string): boolean => new RegExp(`\\d ?(?:${({ 'кг': 'т|t|тн|tn|тонн\\p{L}*|tonna', 'м': 'км|km' } as Record<string, string>)[birlik] ?? '(?!)'})\\.?$`, 'u').test(kichik(nom));
/** Nomda qism hajmlari sanalgan («1 эт - 120, 2 эт - 135», «кухня 12, зал 20»). */
export const qismHajmlari = (nom: string): boolean => { const x = kichik(nom); return new RegExp(String.raw`(?<!\p{L})(?:эт|qav|қав|${QISM_SOZI.slice(3, -1)})\p{L}*\.? ?[-–—:]? ?\d`, 'u').test(x) && /\d ?[,;+](?!\d)/.test(x) || /(?<!(?:м|m|гост|марк\p{L}*|кл|класс\p{L}*|№|п|фр|тип\p{L}*|толщ\p{L}*|на|до|от|по) ?)(?<=[\p{L}:–—-] )\d+(?:[.,]\d+)?[,;+] \p{L}/u.test(x); };

/** Matn satridagi nomda tushuniladigan sonlar: marka, o'lcham, sinf, qavat, qatlam. Shundan ortiq raqam qolsa — miqdorning bo'lagi yoki boshqa ish bo'lishi mumkin. */
const NOM_SONI = [
  /\d+\.\d+\.\d+|(?<!\p{L})(?:пк|пб|пно|бр|фбс|фл|бк|пр|кс|ип|2пб|3пб) ?\d+(?:[.,-]\d+)*|cat\.?\d\p{L}?|кат\.?\d\p{L}?/gu,
  /\d+ ?(?:порт|мп|mp|канал|шлейф|зон|вход|выход)\p{L}*/gu,
  /\d+(?:[.,]\d+)?(?: ?(?:мм|см|м|mm|sm|cm|m))?(?: ?[xх×*] ?\d+(?:[.,]\d+)?(?: ?(?:мм|см|м|mm|sm|cm|m)(?!\p{L}))?)+/gu,
  /(?:[\p{L}øδ][-–]?|№ ?|ø ?)\d+(?:[.,]\d+)?(?:[-/.xх×*]\d+(?:[.,]\d+)?)*\p{L}{0,3}(?=$|[\s),;:])/gu,
  /\d+(?:[.,]\d+)?(?: ?[-–] ?\d+(?:[.,]\d+)?)? ?-?(?:мм|см|дм|mm|sm|cm|мк|мкм|кв|квт|вт|в|а|kvt|vt|кпа|мпа|атм|бар|л|град|°|гр|кг\/м[23]?|%)(?!\p{L})/gu,
  /(?:толщ|высот|глубин|ширин|длин|диаметр|пролет|сечени|шаг|h|l|d|qalinl|balandl|uzunl|kengl|diametr|chuqurl|қалинл|баландл|узунл|кенгл|чуқурл)\p{L}* ?[=:]? ?(?:до |от )?\d+(?:[.,]\d+)?(?: ?(?:м|m)(?!\p{L}))?/gu,
  /\d+ ?-?(?:й|я|го|ти|х|та|ta|chi|чи)?[- ]?(?:этаж|эт|сло|раз|ряд|камер|створ|полюс|жил|фаз|секц|подъезд|блок|корпус|категор|класс|типа?(?!\p{L})|qavat|қават|qatlam|қатлам|marta|марта|xona|хона|клавиш|мест|кол[её]н)\p{L}*/gu,
  /(?:гост|снип|шнк|серия|лист|поз|п)\.? ?[\d.,-]+/gu,
];
export const ortiqchaSon = (nom: string): boolean => /\d/.test(NOM_SONI.reduce((s, re) => s.replace(re, ' '), kichik(nom).replace(/(гост|марк\p{L}*|кл|класс\p{L}*|фр\p{L}*|тип\p{L}*|бетон\p{L}*|сталь|ф|у|ду|dy|du)[.:]? ?(?=\d)/gu, '$1')));
/** Sanoq so'zi oldidagi son: «6 колонн», «3 секций», «4 подъездов» — hajm shu songa ko'paytirilgan-ko'paytirilmagani yozilmagan. */
const SANOQ_SONI = /(?<![\d.,\p{L}/-])\d+ (?:одинаков|типов|bir xil|бир хил)?\p{L}* ?(?:этаж(?:ей|ах)|секци(?:й|и|ях)|подъезд(?:а|ов|ах)|корпус(?:а|ов|ах)|блок(?:а|ов|ах)|колонн?|опор|колодц\p{L}+|домов|домах|нит(?:ок|ки|ках)|квартир(?:ах|ы)?(?!н)|комнат(?:ах|ы)?(?!н)|помещени(?:й|я|ях)|узл(?:ов|а|ах)|захват\p{L}*|qavatli|ta (?:qavat|blok|seksiya|xona|uy)|та (?:қават|блок|секция|хона|уй))(?!\p{L})/u;
/** «на 1 узел», «площадь одной 40 м2», «har biri 12 m2»: yozilgan son bitta qismniki bo'lishi mumkin. */
const BITTASI = /(?<!\p{L})на (?:1|один|одну|одно) (?!слой|раз|сторон|мм|см|м(?!\p{L})|м2|м3|т(?!\p{L})|кг)\p{L}{3,}|(?<!\p{L})(?:площад\p{L}*|об[ъь']?ем\p{L}*|длин\p{L}*) (?:одн|кажд)\p{L}*|(?<!\p{L})по \d+ на \p{L}{3,}|(?<!\p{L})(?:har biri|bittasi|ҳар бири|хар бири|биттаси)(?!\p{L})/u;
/** «всего 2×200», «корпусов А и Б (одинаковые)», «1/2 кровли» («1/2 кирпича» — qalinlik): jami, bir xil qismlar yoki ulush. */
const ULUSH = /(?<!\p{L})(?:всего|итого|jami|жами) ?[-–:=]? ?\d[^,;)]*|(?<!\p{L})(?:одинаков\p{L}*|bir xil|бир хил)(?!\p{L})|(?<![\d.,\p{L}/])[1-3]\/[2-5] (?!кирп|g'isht|ғишт|дюйм|du(?!\p{L})|на |м)\p{L}{4,}/u;
/** «yarmi bajarildi», «половина сделана», «выполнено»: son butun ishnikimi yoki qolganinikimi. */
const QISMAN = /(?<!\p{L})(?:yarmi|ярми|половин[ауы]|bajarildi|бажарилди|bajarilgan|бажарилган|выполнен[оа]?|сделан[оа]?|остал[оа]сь|осталс[яь]|qoldi|қолди)(?!\p{L})/u;
/** «Фундамент Ф-1 (8 шт) | м3 | 1,2», «Колодец (3 шт) | шт | 4»: nomdagi dona soni hajmga teng emas. */
export const nomdagiDona = (nom: string, hajm: number, birlik: string): string | null => { const m = /(?<![\d.,\p{L}-])(\d+) ?-?(?:шт|sht|dona|дона|компл)(?!\p{L})/u.exec(kichik(nom)); return m && Number(m[1]) > 1 && !(/^(?:шт|компл)$/.test(birlik) && Number(m[1]) === hajm) ? m[0] : null; };
export const muqobilSon = (nom: string): string | null => { const x = kichik(nom); return /радиатор|radiator|(?:дом|здани|корпус)\p{L}* на \d/u.test(x) ? null : (SANOQ_SONI.exec(x) ?? BITTASI.exec(x) ?? ULUSH.exec(x) ?? QISMAN.exec(x) ?? (takroriy(x) ? /этаж\p{L}* ?\d+ ?[-–—,] ?\d+|\d+ ?[-–—] ?\d+ ?-?(?:й |го )?этаж\p{L}*/u.exec(x) : null))?.[0].trim() ?? null; };
/** Nomda (vergul, qavs yoki chiziqchadan keyin) boshqa o'lchamdagi birlik: «Кладка стен, м3» va birlik м2. */
export const muqobilBirlik = (nom: string, birlik: string): string | null => {
  for (const [k, r] of BIRLIK_YOZUVI) {
    if (k === birlik || (k === 'км' && birlik === 'м') || (k === 'кг' && birlik === 'т') || (k === 'т' && birlik === 'кг') || (/^(?:шт|компл)$/.test(k) && /^(?:шт|компл)$/.test(birlik))) continue;
    const m = new RegExp(`(?:[,(;–—] ?|(?<!\\p{L})в )(?:${r})\\.? ?(?=[),;]|$)`, 'u').exec(kichik(nom));
    if (m) return m[0].replace(/^[\s,(;–—]+|[\s,(;]+$/g, '');
  }
  return null;
};
/** Izohda shu ishning boshqa hajmi yozilgan («в смете 38», «по проекту 90», yolg'iz «90»); «лист АР-12», «кабинеты 101-108» — emas. */
export const izohSoni = (s: string): boolean => /(?:смет|проект|план(?!к)|факт|акт|замер|договор|об[ъь']?ем|всего|итого|должно|smeta|loyiha|reja|jami|лойиҳа|режа|жами)\p{L}*\.? ?(?:[-–:=]|bo'yicha|бўйича)? ?\d+(?:[.,]\d+)?(?! ?(?:лист|л\.|г(?!\p{L})|\.\d))|^\d+(?:[.,]\d+)?$/u.test(kichik(s));
/** «12х8=86», «100×0,6×1 = 600»: yozilgan natija hisobiga to'g'ri kelmaydi. */
export const hisobXato = (s: string): boolean => [...s.matchAll(/(?<![\d.,])((?:\d+(?:[.,]\d+)?\s?[*xхХX×+]\s?)+\d+(?:[.,]\d+)?)\s*=\s*(\d+(?:\s\d{3})*(?:[.,]\d+)?)/gu)].some(([, ifoda, natija]) => {
  const n = Number(natija.replace(/\s/g, '').replace(',', '.')), q = ifoda.split('+').reduce((a, b) => a + b.split(/[*xхХX×]/).reduce((x, y) => x * Number(y.trim().replace(',', '.')), 1), 0);
  return ![1, 10, 100, 1000, 1e6].some(k => Math.abs(q / k - n) <= Math.max(n * 0.01, 0.0051));
});
/** Obyekt o'lchami yoki xona («Высота этажа», «Этажность», «Кухня», «Помещение 101»): ish emas, son esa hajm emas. */
export const obyektOlchami = (nom: string): boolean => /^(?:примечани\p{L}*|масса|вес|izoh|изоҳ|(?:общая )?площадь|про[её]мы?$|этажность|высота|периметр|площадь|длина|ширина|протяженность|(?:кол-? ?-?во|количество|число) (?:этаж|секц|подъезд|квартир|блок|корпус|помещ|комнат)\p{L}*|(?:помещение|кабинет|кухня|зал|спальня|коридор|санузел|ванная|туалет|комната|холл|тамбур|прихожая|гостиная|балкон|лоджия|oshxona|yotoqxona|mehmonxona|zal|xona|koridor|hojatxona|vannaxona|ошхона|ётоқхона|етоқхона|меҳмонхона|хона|ҳожатхона|ваннахона)(?: ?№? ?\d+\p{L}?)?$)(?!\p{L})/u.test(kichik(nom)) && !/окрас|облиц|уклад|отдел|монтаж|устр|ремонт/u.test(kichik(nom));

/** Nomda ish yo'q, faqat bo'lagi («1 этаж», «секция 2»): yuqoridagi ishning qismi bo'lishi mumkin. */
export const faqatQism = (nom: string): boolean => /^(?:участок )?(?:пк|pk) ?\d[\d+.,]*(?: ?[-–—] ?(?:пк|pk)? ?\d[\d+.,]*)?$|^(?:qolgan|қолган|остальн|остаток|остатк)\p{L}*$/u.test(kichik(nom)) || new RegExp(String.raw`^[\d\s.,№()–—-]*${QISM_SOZI}\p{L}{0,3}[\d\s.,№()–—-]*$`, 'u').test(kichik(nom));

/** Bajarilmaydigan yoki ayiriladigan ishlar bo'limi. */
export const chiqarilganBolim = (s: string): boolean => /^(?:\S+ )?(?:исключ|не выполн|отмен|аннулир|снят)|bekor qilin|бекор қилин|chiqarib tashla|чиқариб ташла/u.test(kichik(s));
export const ayirmaNomi = (s: string): boolean => /^(?:\S{1,4} )?(?:вычит|вычет|за вычетом|исключа|минус|chegir|чегир|ayir|айир)/u.test(kichik(s));

/** «Ед. изм.: 100 м2», «Hajmlar 100 m2 da»: miqdorli ishga o'xshaydi, aslida masshtab izohi. */
export const masshtabIzohimi = (matn: string): boolean => new RegExp(String.raw`^(?:\(|примечани\p{L}*:? |все |единиц\p{L}* |barcha |izoh:? )*(?:${HAJM_SOZI.source})`, 'u').test(kichik(matn)) && izohMasshtabi(matn);
/** «Общая площадь здания 1000 м2»: obyekt tavsifi, ish emas. */
export const binoTavsifi = (matn: string): boolean => /^(?:общая )?(?:площадь|высота|этажность) (?:здани|сооружен|застройк|помещени|объект)|^строительн\p{L}* об[ъь']?ем|^(?:bino|obyekt|бино|объект)\p{L}*(?:ning|нинг)? (?:umumiy )?(?:maydon|майдон|hajm|ҳажм)/u.test(kichik(matn));

const KENG_SOZ = /^(?:\p{L}{4,}|и|в|по|из|для|с|от|под|над|при|без|или|за)$/u;
const VAQT = /смен|день|дней|час|сутк|месяц|soat|соат|kun|кун|рейс/u;
/** Birlikdan keyingi tavsif («100 м2 окрашиваемой поверхности»): faqat oddiy so'zlar. */
export const birlikTavsifi = (s: string): boolean => { const w = s.replace(/[(),]/g, ' ').replace(/[. ]+$/, '').split(/ +/).filter(Boolean); return w.every(x => KENG_SOZ.test(x)) && !masshtabBormi(s) && !VAQT.test(s); };

/** Izoh to'liq tanish va hajmga aloqasi yo'q: chizma varag'i, me'yor, sana, marka, rang, xona raqami, qalinlik. Qolgan har qanday yozuv hajm yonida ko'rsatib so'raladi. */
const IZOH_BEZARAR = new RegExp(`${BOSH}(?:${[
  String.raw`(?:рд|рп|ар|кж|км|кмд|ов|вк|эом|эс|ас|гп|тх|аи|см|чертеж\p{L}*|черт|лист\p{L}*|л|кс|узел|узлу|прил\p{L}*|тп|поз\p{L}*|серия|гост|снип|шнк|қмқ|кмк|ту|dst|раздел|стр|форм\p{L}*|chizma|varaq|чизма|варақ)\.? ?№? ?[\d./-]*\p{L}?`,
  String.raw`(?:цвет\p{L}*|rangi?|ранги?) \p{L}{3,}`, String.raw`\d{1,2}\.\d{1,2}\.(?:20)?\d\d`, String.raw`(?:марк\p{L}*|класс\p{L}*|кл|цвет\p{L}*|тип|ral|rang\p{L}*|marka\p{L}*|ранг\p{L}*|фракци\p{L}*|фр)\.? ?[\p{L}]?-?[\d.,-]*`, String.raw`[вbмm]-?\d{2,3}(?:[.,]\d)?`,
  String.raw`(?:толщ\p{L}*|qalinl\p{L}*|қалинл\p{L}*|диаметр\p{L}*|ду|ø)?\.? ?\d+(?:[.,]\d+)?(?: ?[-–xх×] ?\d+)* ?(?:мм|mm)`, String.raw`обмер\p{L}*`, String.raw`(?:гипсов|цементн|цементно-песчан|известков|полимерцементн|акрилов|латексн|водоэмульсионн|масл[яе]н|силиконов|полусух|ручн|механизированн|механическ|вручную)\p{L}*`,
  String.raw`(?:qo'lda|mexanizm\p{L}*|қўлда|механизм\p{L}*|gips\p{L}*|sement\p{L}*)`, 'раствор', 'смесь', 'способ', String.raw`(?:срочно|shoshilinch|шошилинч|латун|фланцев|оцинкован|нержаве|керамик|фанер|импорт|отечеств|led)\p{L}*`, String.raw`(?:gost|гост р) ?[\d.-]*`, 'проекту', 'проект', String.raw`[tλρδ] ?= ?\d+(?:[.,]\d+)?(?: ?мм)?`, 'по', 'и', 'из', 'на', 'см', 'смотри', "bo'yicha", 'бўйича',
].join('|')})(?![\\p{L}\\d])`, 'gu');
export const izohBezarar = (s: string): boolean => !/[\p{L}\p{N}?~±%]/u.test(kichik(s).replace(IZOH_BEZARAR, ' '));
/** Nomdagi «с двух сторон», «ikki tomondan»: hajm ikkala tomon uchun hisoblanganmi. */
export const ikkiTomon = (s: string): string | null => /(?:с |по )?(?:дв(?:ух|е|умя)|об(?:еих|е|оих)|2-?х|2) ?(?:-х )?сторон\p{L}*|двух?сторон\p{L}*|двусторон\p{L}*|(?:ikki|икки|2) (?:ta |та )?(?:tomon|томон)\p{L}*/u.exec(kichik(s))?.[0] ?? null;

const IMZO = /^\(?(?:составил|проверил|утвержд|согласов|подпис|(?:гл\.?|главный|ген\p{L}*\.?)? ?(?:директор|инженер|прораб|бухгалтер|сметчик)|начальник|мастер|бригадир|председател|член|комисс|представител|заказчик|подрядчик|исполнител|производител|приложение|объект|адрес|наименование|дата|лист|стр|ведомость|дефектн|локальн|смета|акт|список|перечень|спецификац|проект|tuz|tasdiq|tekshir|kelish|qabul qil|topshir|imzo|сдал|принял|direktor|muhandis|buyurtmachi|pudratchi|rahbar|prorab|obyekt|obekt|manzil|sana|sahifa|bet|nuqson|dalolat|loyiha|ishlar|туз|тасдиқ|текшир|қабул қил|топшир|имзо|буюртмачи|пудратчи|раҳбар|муҳандис|манзил|сана|нуқсон|далолат|лойиҳа|ишлар|м\.? ?п\.?$|_)/u;
/** Tartib, hujjat raqami, sana, manzil va chizma belgilaridan tashqari son qoldimi. */
const begonaSon = (s: string): boolean => /\d/.test(kichik(s).replace(IZOH_BEZARAR, ' ').replace(/^[\s(]*\d+(?:[.\-/]\d+)*[.)]?(?=\s)/u, ' ').replace(/(?:ул|пр|просп|пр-т|мкр|кўча|ko'cha|улица|проспект)\p{L}*\.? ?[^,;()]*?\d+\p{L}?(?=[\s,;)]|$)|\d+ (?:мест|o'rin|ўрин)\p{L}*|\d-?(?:х|х-)? ?(?:комн|xona|хона)\p{L}*|\(?(?:ф|f|кс)-? ?\d\)?|№ ?[\p{L}\d./-]+|\d{1,2}[./]\d{1,2}[./]\d{2,4}|20\d\d(?: ?-? ?20\d\d)?|(?:дом|д\.|корп\p{L}*\.?|квартира|кв\.|школ\p{L}*|сад\p{L}*|ул\p{L}*\.?|этаж|qavat|секция|блок|корпус|участок|лот|раздел|bo'lim|бўлим|глава|часть|этап|очередь|тп|рп|вк|пк|к)[ -]?№? ?\d+[\d./-]*\p{L}?|\d{1,2} ?-? ?(?:й |го |chi |чи )?(?:этаж(?!\p{L}*ей)|qavat(?!lar)|қават(?!лар)|секция|блок(?!\p{L}*ов)|подъезд(?!\p{L}*ов)|корпус(?!\p{L}*ов)|очередь|этап)\p{L}*|\d+(?:[.,]\d+)?(?: ?[xх×-] ?\d+)* ?(?:мм|mm|см|sm|квт|кв(?=\s|$))(?!\p{L})/gu, ' '));
/** Jadval ustidagi, orasidagi yoki ostidagi satr hajmga ta'sir qilishi mumkinmi: soni bor («всего 6 таких колодцев»), hajm haqida («объём уточняется») yoki imzo-rekvizit bo'lmagan izoh. */
/** Ish deb olinmagan yozuv ichida tushuntirilmagan son bor («Демонтаж 5 окон», «Обои 60»): ish tushib qolgan bo'lishi mumkin. */
const ISH_EMAS = /^(?:тел|срок|скидк|аванс|avans|chegirma|вариант|variant|бригада|brigada|муддат|muddat)/u;
/** Nomsiz qolgan miqdor («1240», «14 шт») yoki begona son sanog'iga tushmaydigan ish («64 листа», «3 xonaga bittadan»). */
const YETIM_MIQDOR = new RegExp(String.raw`(?:м[23²³]|m[23²³]|м|m|шт|т)\) ?[-–—:]? ?\d[\d ]*(?:[.,]\d+)?$|^(?:\d{4,}(?:[.,]\d+)?|\d{1,3}(?: \d{3})+|\d[\d ]*[.,]\d+|\d[\d ]*(?:[.,]\d+)? ?${HAR_BIRLIK})\.?$|\d ?лист(?:а|ов)(?!\p{L})|\d \p{L}+(?:ga|га) (?:bittadan|биттадан|\d+ ?tadan|\d+ ?тадан)`, 'u');
export const ishgaOxshash = (s: string): boolean => YETIM_MIQDOR.test(kichik(s)) || harfli(s) && !(ISH_EMAS.test(kichik(s)) && !new RegExp(String.raw`\d ?${HAR_BIRLIK}(?!\p{L})`, 'u').test(kichik(s))) && begonaSon(s) && !izohMasshtabi(s) && !masshtabIzohimi(s) && !binoTavsifi(s) && !IMZO.test(kichik(s)) && !ODOB.test(kichik(s));
export const hujjatIzohimi = (s: string, ostida: boolean): boolean => tuzatishmi(s) || takroriy(s) || harfli(s) && (begonaSon(s) || /(?<!\p{L})(?:на|для) (?:1|один|одн[уо]\p{L}*|кажд\p{L}*) \p{L}|(?<!\p{L})(?:bitta|har bir|1 ta|битта|ҳар бир|1 та) \p{L}/u.test(kichik(s)) || izohTasiri(s) || ikkiTomon(s) != null || (HAJM_SOZI.test(kichik(s)) && (ostida || /уточн|умнож|(?<!\p{L})(?:на|не|без|кроме|за|одн\p{L}*|bitta|битта|har|ҳар)(?!\p{L})|вычет|приблиз|измен|taxmin|тахмин|aniq|аниқ/u.test(kichik(s)))) || (ostida && !IMZO.test(kichik(s)) && !ODOB.test(kichik(s))));
/** «всё это умножить на 4», «hammasi 3 ta blokka»: matndagi oldingi hamma qatorga tegishli gap. */
export const hammagaTegishli = (s: string): boolean => takroriy(s) || /^\s*[*¹²³]/u.test(s) || muqobilSon(s) != null || ikkiTomon(s) != null || /(?<!\p{L})(?:умнож|всё|все|всех|hammasi|barcha|jami|ko'paytir|ҳаммаси|хаммаси|барча|кўпайтир|одинаков|bir xil|бир хил)|[xх×*] ?\d+ ?$/u.test(kichik(s));
/** Salom, rahmat va imzo satri: hajmga aloqasi yo'q. */
const ODOB = /^(?:(?:добрый (?:день|вечер)|доброе утро|здравствуйте|привет|спасибо(?: (?:большое|заранее))?|благодарю|с уважением|assalomu alaykum|assalom|salom|rahmat|raxmat|hurmat bilan|ассалому алайкум|ассалом|салом|раҳмат|рахмат|ҳурмат билан)[\s!.,)]*)+(?:\p{L}+(?: \p{L}+)?[!.]?)?$|^(?:лист|стр\p{L}*|sahifa|bet) \d+(?: из \d+)?(?: формат\p{L}* а\d)?$|^инв\. ?№/u;
const harfli = (s: string): boolean => /\p{L}{3}/u.test(s);
/** «Перетирка (30% площади)», «% готовности»: hajm to'liqmi yoki shu ulushimi. «до 10%» — me'yor nomi. */
export const foizli = (s: string): string | null => /(?<!(?:до|от|более|менее|свыше|от \d+) ?)(?<![\d.,-])\d+(?:[.,]\d+)? ?%(?! ?(?:gacha|гача|раствор|влажн))/u.exec(kichik(s))?.[0] ?? null;
/** «Блок 2 то же самое», «Повторить для второй кофейни»: yuqoridagi hajmlar ikkinchi marta kerak. */
export const takroriy = (s: string): boolean => /(?<!\p{L})(?:повтор(?:ить|яе|я)|(?:то|те|тот|та) же(?! \d)|так(?:ой|ие|ая) же|аналогичн|xuddi|shunday|shunaqa|худди|шундай|шунақа)/u.test(kichik(s));
/** «❌ Затирка 300 м²», «✅», «🔜»: belgi ishning holatini aytadi, ma'nosi noma'lum. */
export const belgili = (s: string): boolean => /(?![\d*#©®™])\p{Extended_Pictographic}|[✓✔✗✘☑☒]/u.test(s);
/** Ustun nomi ishning bir bo'lagini aytadi («1 этаж», «Секция Б», «Слева», «Подвал»): shunday ustunlar yig'indisi jami hajm. */
export const qismUstuni = (s: string): boolean => new RegExp(String.raw`${QISM_SOZI}|(?<!\p{L})эт\.|подвал|чердак|цокол|кровл|ось|оси|лев|прав|слева|справа|север|юг|запад|восток|помещ|комнат|xona|хона|podval|подвал|chap|o'ng|чап|ўнг|январ|феврал|март|апрел|май|июн|июл|август|сентябр|октябр|ноябр|декабр|квартал|yanvar|fevral|mart|aprel|may|iyun|iyul|avgust|sentabr|oktabr|noyabr|dekabr`, 'u').test(kichik(s));
/** «Площадь», «Масса» ustuni qaysi o'lchamda. */
export const ustunOlchami = (s: string): RegExp | null => { const x = kichik(s); return /^(?:площад|maydon|yuza|юза|майдон)/u.test(x) ? /^м2$/ : /^(?:масса|вес(?!\p{L})|og'irlig|оғирлиг)/u.test(x) ? /^(?:т|кг)$/ : null; };
const SOZ_SON = /(?<!\p{L})(?:полтор\p{L}|пол|половин\p{L}|один|одн[аоу]|дв[ае]|тр[иё]|четыре|пять|шесть|семь|восемь|девять|десять|\p{L}+надцать|двадцать|тридцать|сорок|пятьдесят|шестьдесят|семьдесят|восемьдесят|девяносто|сто|двести|триста|четыреста|\p{L}+сот|тысяч\p{L}*|yarim|ярим|bir|бир|ikki|икки|uch|уч|to'rt|тўрт|besh|беш|olti|олти|yetti|етти|sakkiz|саккиз|to'qqiz|тўққиз|o'n|ўн|yigirma|йигирма|o'ttiz|ўттиз|qirq|қирқ|ellik|эллик|oltmish|олтмиш|yetmish|етмиш|sakson|саксон|to'qson|тўқсон|yuz|юз|ming|минг)(?!\p{L})/u;
const SOZ_BIRLIK = /(?<!\p{L})(кв\p{L}*|kv\p{L}*|куб\p{L}*|kub\p{L}*|метр\p{L}*|metr\p{L}*|штук\p{L}*|тонн\p{L}*|дона|dona|та|ta|комплект\p{L}*|сотих|sotix)[.!]?$/u;
/** Miqdori so'z bilan yozilgan satr («двести сорок квадратов», «ikki yarim kub»): birligi, bo'lmasa null. */
export const sozliHajm = (s: string): string | null => { const x = kichik(s), b = SOZ_BIRLIK.exec(x); return b && SOZ_SON.test(x.slice(0, b.index)) && x.slice(0, b.index).replace(new RegExp(SOZ_SON.source, 'gu'), ' ').replace(/[^\p{L}]/gu, '').length >= 3 ? b[1] : null; };
/** Matn satridagi qavsli tushunilmagan izoh («3-этап (в следующем году)»). */
export const qavsliIzoh = (s: string): string[] => [...s.matchAll(/\(([^()]*\p{L}{3}[^()]*)\)/gu)].map(m => m[1].trim()).filter(x => !izohBezarar(x) && !/^\d+(?:[.,]\d+)? ?\p{L}{1,4}$/u.test(x));
/** «Окраска стен | м3», «Бетонирование плиты | м», «Штукатурка | шт»: ishga to'g'ri kelmaydigan birlik («м3» ning 3 i yo'qolgan bo'lishi mumkin). */
export const birlikZid = (nom: string, birlik: string): boolean => { const x = kichik(nom); return (/^(?:м3|шт|т)$/.test(birlik) && /^(?:окраск|покраск|побелк|штукатурк|шпа[тк]л[её]вк|грунтовк|поклейк|bo'ya|suvoq|suvash|shpakl|бўя|сувоқ|суваш|шпакл)/u.test(x) && !/раствор|смес|материал|(?<!\p{L})краск|qorishma|қоришма/u.test(x)) || (birlik === 'м' && /^(?:бетонирован|устройство (?:монолитн|бетонн)\p{L}* (?:плит|фундамент|стен)|beton quy|бетон қуй)/u.test(x)); };
