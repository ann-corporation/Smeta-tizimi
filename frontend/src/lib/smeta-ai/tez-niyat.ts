/**
 * Fast intent for one everyday work sentence («20 m² kafel teraman», «polga 45 kv.m keramogranit») — no model call.
 *
 * Owner 2026-12-03: «Smeta Studio to'g'ri ish topolmaydi, tushunib qidirmaydi, faqat variant beradi». Production telemetry: the
 * estimator's model reply takes 10–20 s (deepseek-chat-v3.1, smeta_suhbat avg 14.7 s) and stops completely when the provider is
 * unavailable. A single clearly stated work with its quantity does not need the model: this glossary turns it into the same
 * IshNiyati the model would give (normative Russian phrase, physical unit, quantity formula from the user's own number) and the
 * catalogue step decides the norm. Anything longer, ambiguous, with two works or without a quantity goes to the model as before.
 * The glossary only proposes search phrases; it never picks a norm code itself.
 */
import { qidiruvKaliti } from '../../i18n/lotin-kirill';
import type { Birlik, IshNiyati } from './protokol';

type Qoida = {
  /** Tested against the search key (Latin, lower case, apostrophes removed). */
  bor: RegExp;
  /** None of these may be present (they mean another work). */
  yoq?: RegExp;
  birlik: Birlik;
  bolim: string;
  toplam: string[];
  /** Normative phrase; `{d}` is replaced by the diameter in mm when the sentence states one. */
  qidiruv: string;
};

/** «By hand», also typed on a Russian keyboard (к for қ, у for ў: «кулда», «qulda»). */
const QOLDA = /\b[qk][ou]lda\b|qol bilan|вручную|ruchn/;
const POL = /\bpol(ga|da|ni|lar|ning)?\b|\bpolga\b|yerga|\bпол/;
const QOIDALAR: Qoida[] = [
  // Demolition first: «eski kafelni sökib olish» is not tiling.
  { bor: /(kafel|plitk|кафел|плитк).*(s[oö]k|buz|demontaj|olib tashla|разбор)|(s[oö]k|buz|demontaj|разбор).*(kafel|plitk)/, birlik: 'м2', bolim: 'Demontaj', toplam: ['E46'], qidiruv: 'Разборка облицовки стен из глазурованных плиток' },
  { bor: /keramogranit|керамогранит/, yoq: /devor|девор|стен/, birlik: 'м2', bolim: 'Pollar', toplam: ['E11'], qidiruv: 'Устройство покрытий из керамогранитных плиток' },
  { bor: /keramogranit|керамогранит/, birlik: 'м2', bolim: 'Pardozlash', toplam: ['E15'], qidiruv: 'Гладкая облицовка стен плитками из керамического гранита' },
  { bor: /trotuar|bruschatka|брусчатк|тротуарн/, birlik: 'м2', bolim: 'Obodonlashtirish', toplam: ['E27'], qidiruv: 'Устройство покрытий из тротуарной плитки' },
  { bor: /kafel|plitk|кафел|плитк/, yoq: POL, birlik: 'м2', bolim: 'Pardozlash', toplam: ['E15'], qidiruv: 'Облицовка стен глазурованной плиткой' },
  { bor: /kafel|plitk|кафел|плитк/, birlik: 'м2', bolim: 'Pollar', toplam: ['E11'], qidiruv: 'Устройство покрытий на цементном растворе из плиток керамических' },
  { bor: /(suvoq|shtukatur|штукатур).*(otkos|откос)|(otkos|откос).*(suvoq|shtukatur|штукатур)/, birlik: 'м', bolim: 'Pardozlash', toplam: ['E15'], qidiruv: 'Улучшенная штукатурка откосов' },
  { bor: /suvoq|shtukatur|штукатур/, birlik: 'м2', bolim: 'Pardozlash', toplam: ['E15'], qidiruv: 'Улучшенная штукатурка цементно-известковым раствором по камню стен' },
  { bor: /shpakl|shpatl|шпакл|шпатл/, birlik: 'м2', bolim: 'Pardozlash', toplam: ['E15'], qidiruv: 'Шпатлевка поверхностей стен' },
  { bor: /boya|boyoq|bo'ya|emulsiya|эмульс|окраск|kraska|краск/, birlik: 'м2', bolim: 'Pardozlash', toplam: ['E15'], qidiruv: 'Окраска водоэмульсионными составами стен' },
  { bor: /styajk|стяжк/, birlik: 'м2', bolim: 'Pollar', toplam: ['E11'], qidiruv: 'Устройство стяжек цементных толщиной 20 мм' },
  { bor: /laminat|parket|ламинат|паркет/, birlik: 'м2', bolim: 'Pollar', toplam: ['E11'], qidiruv: 'Устройство покрытий из ламинированных досок' },
  { bor: /gipsokarton|gkl|гипсокартон|гкл/, yoq: /devor|девор|стен|peregorod|перегород/, birlik: 'м2', bolim: 'Pardozlash', toplam: ['E15'], qidiruv: 'Устройство подвесных потолков гипсокартонными плитами по металлическому каркасу' },
  { bor: /gipsokarton|gkl|гипсокартон|гкл/, birlik: 'м2', bolim: 'Pardozlash', toplam: ['E15'], qidiruv: 'Облицовка стен гипсокартонными листами по металлическому каркасу' },
  { bor: /(qazi|kovla|копк|разработк|котлован|kotlovan|transhey|траншe|траншея)/, yoq: QOLDA, birlik: 'м3', bolim: 'Yer ishlari', toplam: ['E01'],
    qidiruv: 'Разработка грунта в отвал экскаваторами с ковшом вместимостью 0,5 м3 группа грунтов 2' },
  { bor: /(qazi|kovla|копк|разработк|transhey|траншe|траншея|kotlovan)/, birlik: 'м3', bolim: 'Yer ishlari', toplam: ['E01'],
    qidiruv: 'Разработка грунта вручную в траншеях глубиной до 2 м без креплений с откосами группа грунтов 2' },
  { bor: /(komish|komil|zasyp|засыпк|qayta kom)/, yoq: QOLDA, birlik: 'м3', bolim: 'Yer ishlari', toplam: ['E01'], qidiruv: 'Засыпка траншей и котлованов бульдозерами группа грунтов 2' },
  { bor: /(komish|komil|zasyp|засыпк|qayta kom)/, birlik: 'м3', bolim: 'Yer ishlari', toplam: ['E01'], qidiruv: 'Засыпка вручную траншей, пазух котлованов и ям группа грунтов 2' },
  { bor: /podbeton|подбетон|beton tayyorlov|бетонной подготов/, birlik: 'м3', bolim: 'Fundament', toplam: ['E06'], qidiruv: 'Устройство бетонной подготовки' },
  { bor: /armatur|арматур/, yoq: /beton quy|бетонир/, birlik: 'т', bolim: 'Konstruksiyalar', toplam: ['E06'], qidiruv: 'Установка арматуры' },
  { bor: /(beton|бетон).*(lentali|fundament|фундамент)|(lentali|fundament|фундамент).*(beton|бетон)/, birlik: 'м3', bolim: 'Fundament', toplam: ['E06'], qidiruv: 'Устройство ленточных фундаментов железобетонных' },
  { bor: /(perekri|perekry|перекрыт|yopma plita|monolit plita)/, birlik: 'м3', bolim: 'Konstruksiyalar', toplam: ['E06'], qidiruv: 'Устройство перекрытий безбалочных' },
  { bor: /kolonn|колонн|ustun/, yoq: /gisht|кирпич/, birlik: 'м3', bolim: 'Konstruksiyalar', toplam: ['E06'], qidiruv: 'Устройство колонн в деревянной опалубке' },
  { bor: /(gazoblok|gazobeton|penoblok|газоблок|газобетон|пеноблок).*(peregorod|перегород|tosiq)|(peregorod|перегород|tosiq).*(gazoblok|gazobeton|газобетон)/, birlik: 'м2', bolim: 'Devorlar', toplam: ['E08'], qidiruv: 'Кладка перегородок из газобетонных блоков на клее' },
  { bor: /gazoblok|gazobeton|penoblok|газоблок|газобетон|пеноблок/, birlik: 'м3', bolim: 'Devorlar', toplam: ['E08'], qidiruv: 'Кладка стен из газобетонных блоков на клее' },
  { bor: /(gisht|кирпич|g'isht).*(peregorod|перегород|tosiq)|(peregorod|перегород|tosiq).*(gisht|кирпич)/, birlik: 'м2', bolim: 'Devorlar', toplam: ['E08'], qidiruv: 'Кладка перегородок из кирпича армированных толщиной в 1/2 кирпича' },
  { bor: /gisht|кирпич/, birlik: 'м3', bolim: 'Devorlar', toplam: ['E08'], qidiruv: 'Кладка стен наружных из кирпича' },
  { bor: /profnastil|profilli list|metallocherepits|профнастил|металлочерепиц/, birlik: 'м2', bolim: 'Tom', toplam: ['E12'], qidiruv: 'Устройство кровли из профнастила' },
  { bor: /gidroizol|гидроизол/, birlik: 'м2', bolim: 'Gidroizolyatsiya', toplam: ['E08', 'E12'], qidiruv: 'Гидроизоляция боковая обмазочная битумная в 2 слоя по выровненной поверхности бутовой кладки, кирпичу и бетону' },
  { bor: /(deraz|oyna|окон|окна).*(plastik|pvx|pvc|пвх|metalloplast)|(plastik|pvx|pvc|пвх|metalloplast).*(deraz|oyna|окон|окна)/, birlik: 'м2', bolim: 'Deraza va eshiklar', toplam: ['E10'], qidiruv: 'Установка оконных блоков из ПВХ профилей' },
  { bor: /(polipropilen|ppr|полипропилен)/, birlik: 'м', bolim: 'Suv ta’minoti', toplam: ['E16'], qidiruv: 'Прокладка внутренних трубопроводов водоснабжения из полипропиленовых труб диаметром {d} мм' },
  { bor: /kanaliz|канализ/, birlik: 'м', bolim: 'Kanalizatsiya', toplam: ['E23', 'E16'], qidiruv: 'Укладка безнапорных раструбных трубопроводов из поливинилхлорида диаметром {d} мм' },
  { bor: /asfalt|асфальт/, birlik: 'м2', bolim: 'Obodonlashtirish', toplam: ['E27'], qidiruv: 'Устройство асфальтобетонных покрытий дорожек и тротуаров' },
  { bor: /(utepl|утепл|issiqlik izol|теплоизол|mineral paxta|минвата|mineral vata)/, birlik: 'м2', bolim: 'Fasad', toplam: ['E26'], qidiruv: 'Наружная теплоизоляция фасада зданий плитами из минеральной ваты' },
  { bor: /(daraxt|kochat|дерев|саженц).*(ek|посад)|(ek|посад).*(daraxt|kochat|дерев)/, birlik: 'шт', bolim: 'Ko‘kalamzorlashtirish', toplam: ['E47'], qidiruv: 'Посадка деревьев с комом земли' },
  { bor: /maysa|gazon|газон/, birlik: 'м2', bolim: 'Ko‘kalamzorlashtirish', toplam: ['E47'], qidiruv: 'Посев газонов обыкновенных вручную' },
  { bor: /metall ?konstruk|металлоконструк|metallokonstruk|metall karkas/, birlik: 'т', bolim: 'Metall konstruksiyalar', toplam: ['E09'], qidiruv: 'Монтаж металлических конструкций каркаса здания' },
];

/** «20 m²», «45 kv.m», «15 kub», «2,5 tonna», «30 metr», «20 ta» → number + physical unit. */
const MIQDOR_TOP = /(\d+(?:[.,]\d+)?)\s*(kv\.?\s*m(?:etr)?\b|кв\.?\s*м\b|m\s*[²2](?![\p{L}\d])|м\s*[²2](?![\p{L}\d])|m\s*[³3](?![\p{L}\d])|м\s*[³3](?![\p{L}\d])|kub\p{L}*|куб\p{L}*|tonna\p{L}*|тонн\p{L}*|т(?![\p{L}\d])|t(?![\p{L}\d])|metr\p{L}*|метр\p{L}*|m(?![\p{L}\d²³])|м(?![\p{L}\d²³])|ta(?![\p{L}\d])|dona\p{L}*|шт\p{L}*)/giu;
function birlikOf(u: string): Birlik | null {
  const s = u.toLowerCase().replace(/\s|\./g, '');
  if (/^(kvm|kvmetr|квм|m²|m2|м²|м2)/.test(s)) return 'м2';
  if (/^(m³|m3|м³|м3|kub|куб)/.test(s)) return 'м3';
  if (/^(tonna|тонн|т$|t$)/.test(s)) return 'т';
  if (/^(metr|метр|m$|м$)/.test(s)) return 'м';
  if (/^(ta$|dona|шт)/.test(s)) return 'шт';
  return null;
}

export type TezNiyat = { ish: IshNiyati; qoida: string };

/**
 * One work with a stated quantity → the model-free IshNiyati; null when the sentence needs the model
 * (no or several matching works, no quantity in the work's unit, more than one quantity, long text, a question).
 */
export function tezNiyat(matn: string, id = 'w1'): TezNiyat | null {
  const asl = matn.trim();
  if (!asl || asl.length > 160 || /\?/.test(asl)) return null;
  const k = qidiruvKaliti(asl).replace(/[‘’ʻʼ`']/g, '');
  // Two works in one sentence go to the model («suvoq va bo‘yash», «qazish, keyin ko‘mish»).
  if (/\b(va|hamda|keyin|so[‘’']?ng|ham|и|затем)\b|[;+]/.test(k)) return null;
  // Rules are ordered specific → general; the first match wins.
  const mos = QOIDALAR.filter(q => q.bor.test(k) && !(q.yoq?.test(k)));
  if (!mos.length) return null;
  const q = mos[0];
  const miqdorlar = [...asl.matchAll(MIQDOR_TOP)].map(m => ({ son: m[1], birlik: birlikOf(m[2]) })).filter(m => m.birlik);
  const mosMiqdor = miqdorlar.filter(m => m.birlik === q.birlik);
  // A length that is a parameter (depth «chuqurligi 1,5 m») is not the quantity of an м3 work; exactly one quantity in the work's unit.
  if (mosMiqdor.length !== 1) return null;
  const hajm = mosMiqdor[0].son.replace('.', ',');
  const d = /(\d{2,3})\s*(?:mm|мм)\b/i.exec(asl)?.[1];
  if (q.qidiruv.includes('{d}') && !d) return null;
  const qidiruv = q.qidiruv.replace('{d}', d ?? '');
  return { qoida: q.qidiruv, ish: { id, bolim: q.bolim, tavsif: asl, qidiruv: [qidiruv], birlik: q.birlik, hajmIfoda: hajm,
    hajmIzoh: `foydalanuvchi aytgan hajm: ${hajm} ${q.birlik}`, taxmin: null, material: null, holat: 'TAYYOR', toplam: q.toplam } };
}
