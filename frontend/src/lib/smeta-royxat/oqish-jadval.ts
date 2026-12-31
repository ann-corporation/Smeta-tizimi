/**
 * Kataklar qatorlari → RoyxatNatija. Toza va deterministik. Excel, Word, PDF va matn shu bitta yadrodan o'tadi:
 *   1) sarlavha bloklari topiladi (varaq ichida takrorlanishi mumkin), ustunlar aniqlanadi;
 *   2) har qator «yozuv»ga aylanadi, bir necha qatorga bo'lingan nom/birlik/miqdor birlashtiriladi;
 *   3) yozuv ish / sarlavha / jami / resurs / izoh deb ajratiladi.
 * Bo'sh bo'lmagan har qator ishlar yoki otkazilgan ichida qoladi.
 */
import { t } from '../../i18n/til';
import { birlikKatagimi, birlikTanildimi, hajmOqi, harfSoni, ishKodimi, izohdaSon, kodOqi, mashinaBirligimi, mehnatBirligimi, mingSon, nomTozala, nomdagiHajmlar, nomdanBirlik, nomdanKod, raqamOqi, resursKodimi, satrOqi, soz, noaniqBirlik, toza, xabarBelgisiz, yolgizOlchov, type Xom } from './oqish-katak';
import { zararsizUstun, begonaUstunlar, ishoraliSon, kopaytmaOl, sarlavhaBloki, ustunlarniAjrat, ustunTaxmin, ustunTuri, type Ustunlar } from './oqish-ustun';
import { birlikOl } from './birlik';
import { hammagaTegishli, nomdagiDona, varaqAnalog, aralashOlchov, ayirmaNomi, binoTavsifi, chiqarilganBolim, faqatQism, hajmShubhasi, boshqaAsos, namunami, izohMasshtabi, izohTasiri, izohBezarar, ikkiTomon, foizli, hujjatIzohimi, ishgaOxshash, sozliHajm, takroriy, qavsliIzoh, birlikZid, belgili, qismUstuni, ustunOlchami, obyektOlchami, ortiqchaSon, masshtabBolagi, masshtabIzohimi, normaYozuvisiz, bolimTakrori, hisobXato, izohSoni, muqobilBirlik, muqobilSon, nusxaIzohi, nusxaVaraq, qismHajmlari, takrorBolimi, takrorIzohi, tuzatishmi, umumiyKoef, variantmi } from './hajm-lugat';
import { ifodaHisobla } from '../smeta-ai/ifoda';
import { birlikAsoslari } from '../smeta-ai/norm-moslash';
import type { OtkazilganSatr, RoyxatIshi, RoyxatManba, RoyxatNatija, RoyxatOgohi, RoyxatTuri, HajmSavoli } from './turlar';

/** O'qigich ma'nosini bilmaydigan ustunlar: hajmga aloqasi yo'qligi sarlavhasidan ko'rinib tursa (sana, varaq, marka, ijrochi) so'ralmaydi. */
const IZOH_USTUNI_BEZARAR = /дата|срок|начал|оконч|лист|черт|марк|класс|гост|поставщ|производит|изготов|ответств|исполнит|бригад|фото|sana|muddat|rasm|mas'ul|ijrochi|сана|муддат|расм|масъул|ижрочи|помещ|комнат|кабинет|этаж|корпус|секци|подъезд|(?:^|\s)ос[иья]|xona|qavat|blok|хона|қават|блок|материал|диаметр|толщ|размер|цвет|элемент|характерист|параметр|зона|захватк|участ|раздел|вид работ|^№|шифр|код|обоснов|asos|асос|дефект|состоян|поврежд|nuqson|причин|ссылка|расч[её]т|sabab|сабаб|^item|нуқсон/u;
export type Varaq = { nom?: string; sahifa?: number; rows: Xom[][] };
/** Ichki ko'rinish: PDF/Word o'z manba raqamlarini va bir oqimligini beradi. */
export type IchkiVaraq = Varaq & {
  /** Har qatorning manbadagi raqami (1 dan); berilmasa indeks + 1. */
  raqamlar?: number[];
  /** Nomi bir necha satrdan yig'ilgan qatorlar. */
  kop?: Set<number>;
  /** Geometriya alohida deb ko'rsatgan qatorlar: qo'shniga qo'shilmaydi. */
  mustaqil?: Set<number>;
  /** Oldingi varaqning davomi: bo'lim va ustunlar meros (PDF sahifasi, Word jadvali). */
  davom?: boolean;
  /** Shubhali kataklar («qator:ustun», rows bo'yicha): bir necha ishga birlashtirilgan, ustidan chizilgan yoki izoh qo'yilgan. */
  birlashgan?: Set<string>;
  /** Jadval emas, matn satrlari. */
  satrlar?: boolean;
};

type Yozuv = {
  raqam: string | null; nom: string; birlik: string; hajm: Xom; kod: string | null; izoh: string;
  /** Boshqa miqdor ustunlari shu qatorda boshqacha qiymat bergan. */
  /** Shu qatorning o'zidagi g'alati yozuv: alohida so'raladi. */
  hajmFarqli: boolean;
  /** Butun ustunga tegishli savollar. */
  savol?: HajmSavoli[];
  ustunNomi?: string;
  /** Hajmga ta'siri noma'lum yozuvlar. */
  korilmagan?: string[];
  /** Jadvaldagi bitta katakda yozilgan, soni bor satr («Фундамент Фм-1 — 8 шт. (объёмы на один)»): ostidagi ishlarga ham tegishli bo'lishi mumkin. */
  birKatak?: true;
  kopaytma?: RoyxatIshi['kopaytma'];
  /** «Наименование ресурса» jadvalidan. */
  resursJadvali: boolean;
  matn: string; manba: RoyxatManba; kop: boolean; mustaqil: boolean;
  /** Undan oldin bo'sh qator (yoki jadval chegarasi) bor. */
  uzilgan: boolean;
  /** Jadval sarlavhasidan oldingi satr: hujjat nomi, obyekt. */
  oldin: boolean;
  jadvalSarlavhasi: boolean;
  /** Bo'lim va tartib raqami shu yerda uziladi (yangi Excel varag'i). */
  yangi: boolean;
};

const XB = String.raw`(?!\p{L})`;
const JAMI_RE = new RegExp(String.raw`^(?:итого|всего|подытог|итог|jami|жами|hammasi|ҳаммаси|total|ндс|ққс|qqs|накладные расходы|сметная прибыль|непредвиденн\p{L}*|к переносу|перенесено|перенос (?:с|на|из) (?:лист|стр)\p{L}*|переходящ\p{L}* остат\p{L}*)${XB}|^[σ∑]$`, 'u');
const IZOH_RE = new RegExp(String.raw`^\(?(?:составил\p{L}*|проверил\p{L}*|утвержда\p{L}*|утвердил|согласова\p{L}*|подпис\p{L}*|(?:гл\.?|главный|ген\p{L}*\.?)?\s*(?:директор|инженер|прораб|бухгалтер|сметчик)|начальник|мастер|бригадир|председател\p{L}*|член\p{L}*\s+комисси\p{L}*|комисси\p{L}*|представител\p{L}*|заказчик\p{L}*|подрядчик\p{L}*|исполнител\p{L}*|производител\p{L}*\s+работ|tuz(?:di|uvchi)|tasdiq\p{L}*|tekshir\p{L}*|kelish\p{L}*|imzo|direktor|(?:bosh\s+)?muhandis|buyurtmachi|pudratchi|rahbar|prorab|туз(?:ди|увчи)|тасдиқ\p{L}*|текшир\p{L}*|имзо|буюртмачи|пудратчи|раҳбар|муҳандис|м\.\s?п\.|дата|sana|сана|объект\p{L}*|obyekt|obekt|адрес|manzil|манзил|наименование\s+(?:объекта|стройки)|ведомость|список|перечень|ishlar\s+ro'yxati|ишлар\s+рўйхати|дефектн\p{L}*|nuqson\p{L}*|нуқсон\p{L}*|dalolatnoma|далолатнома|стр\.|страница|лист|sahifa|bet|основание|примечани\p{L}*|izoh|изоҳ|в\s+т(?:ом\s+числе|\.\s?ч)|в\s+ценах|материалы|shu jumladan|шу жумладан|договор|shartnoma|шартнома|г\.\s?\p{L}+\s*$)${XB}`, 'u');
const SANA_RE = /^[«"]?\s*(?:\d{1,2}|_+)\s*[»"]?[\s.]*(?:\d{1,2}|_+|\p{L}+)[\s.]*(?:\d{2,4}|_+)\s*(?:г\.?|yil|йил)?\.?$/u;
const BET_RE = /^(?:-\s*)?\d{1,3}(?:\s*(?:из|\/|of)\s*\d{1,3})?(?:\s*-)?$/u;
const BOLIM_RE = new RegExp(String.raw`^(?:(?:под)?раздел|глава|часть|bo'lim|бўлим|булим|bob|боб|qism|қисм)${XB}|^\d+\s*-?\s*(?:[iй]\s*)?(?:-\s*)?(?:этаж|qavat|қават|кават|секци\p{L}*|подъезд|podyezd|blok|блок|корпус)${XB}|^(?:этаж|qavat|қават|секция|блок|blok)\s*№?\s*\d|^[ivx]{1,5}\s*[.)]\s|(?:-|\s)(?:bo'lim|бўлим|булим)$`, 'u');
/** Bu so'z/belgi bilan tugagan nom hali tugamagan. */
const OCHIQ_RE = /(?:[,(–—-]|(?:^|\s)(?:толщ\.|толщиной|диам\.|диаметром|сеч\.|сечением|высотой|шириной|и|или|на|в|во|с|со|из|от|до|по|для|под|при|за|к|у|без|через|va|ва|г|ст))$/iu;
/** Bosh harf/raqam bilan boshlansa ham nomning davomi: «В15», «ГОСТ …», «50 мм». */
const DAVOM_RE = /^(?:[(«"]?\s*(?:гост|ту\s|ral\s|o'z\s?dst|[вbмm]\s?\d+(?:[.,]\d+)?(?!\p{L})|[dø⌀]\s?\d)|\d+(?:[.,]\d+)?\s*(?:мм|см|м|mm|sm|раз|раза|сло\p{L}*|qatlam|marta|м2|м3|кг|%)(?!\p{L}))/iu;

export const kichikBosh = (s: string): boolean => /^[(«"]?\p{Ll}/u.test(s) || /^\(/.test(s);
export const kattaHarfli = (s: string): boolean => harfSoni(s) >= 4 && s === s.toUpperCase();
export const ochiqNom = (s: string): boolean => OCHIQ_RE.test(s) || (s.match(/\(/g) ?? []).length > (s.match(/\)/g) ?? []).length;
const sozSoni = (s: string): number => s.split(/\s+/).filter(x => harfSoni(x) > 0).length;
export const nomUla = (a: string, b: string): string => (!a ? b : !b ? a : /\p{L}-$/u.test(a) && kichikBosh(b) ? a + b : `${a} ${b}`);
const olchovli = (y: Yozuv): boolean => toza(y.birlik) !== '' || toza(y.hajm) !== '';
export const davomi = (oldingi: string, keyingi: string): boolean => kichikBosh(keyingi) || DAVOM_RE.test(keyingi) || ochiqNom(oldingi);

// ---------------------------------------------------------------- 1. qator → yozuv
/** Mexanizm sig'imi («экскаватором 0,65 м3», «самосвал 10 м3») ish hajmi emas. */
const sigimsiz = (s: string): string => s.replace(/(?:экскават|ковш|самосвал|бетоносмес|бункер|[её]мкост|вместимост|ekskavator|cho'mich|sig'im|экскаватор|чўмич|сиғим)\p{L}*(?:\s+[^\s\d]+){0,4}\s+\d+(?:[.,]\d+)?\s*(?:м[3³]|m3|куб|kub)(?!\p{L})/giu, ' ').replace(/\d+(?:[.,]\d+)?\s*(?:м|m|кв|куб|kv|kub)\p{L}{0,3}[23²³]?\s*-?(?:гача|gacha)(?!\p{L})/giu, ' ');
/** «Уголок 1,2 т, лист» + 0,8 т: nomda boshqa ishning tonnasi qolgan. */
const BOSHQA_ISH_TONNA = /(?<![\d.,\p{L}])\d+(?:[.,]\d+)?\s*(?:т|t|л|l|га|ga)\.?\s*(?:[,;+/]|\s(?:и|va|ва|ҳамда|hamda)\s)/iu;
/** Yig'indisi ma'nosiz ustunlar: bir hajmning loyihasi va fakti, foizi, qalinligi, qavatlar soni. */
const QISM_EMAS = /проект|смет|факт|план|выполн|принят|предъяв|остат|треб|потреб|готов|%|процент|толщ|высот|этажей|сло[её]в|раз(?!\p{L})|коэф|корр|чист|smeta|loyiha|fakt|reja|bajar|qoldi|смета|лойи|режа|бажар|қолди/u;
const savolQosh = (y: Yozuv, tur: HajmSavoli['tur'], javoblar: HajmSavoli['javoblar']): void => { y.savol = [...(y.savol ?? []), { tur, javoblar }]; };
/** «Бордюр 350 м | м | 320», «двери – 8 шт | 6»: uzunlik va sonda faqat hajmga yaqin son shubhali, «труба 6 м» — buyum o'lchami. */
const yaqinSon = (a: number, b: number): boolean => a >= 5 && a / b > 0.3 && a / b < 3;
/** «Объем=96/100», «(1,5+1,8)*0,3*14 = 21,42»: yozilgan hisob hajmga (birlik masshtabini hisobga olib) to'g'ri kelmaydi. */
const hisobZid = (matn: string, hajm: number, koef: number): boolean => [...matn.matchAll(/=\s*([\d.,()*xхХX×+/\s-]*\d\)?)/gu)].some(m => {
  try { const n = Number(ifodaHisobla(m[1].trim().replace(/[xхХX×]/g, '*').replace(/(\d)\s+(?=\d{3}(?!\d))/g, '$1')).qiymat); return n > 0 && ![1, koef, 1 / koef].some(k => Math.abs(n * k - hajm) <= hajm * 0.005 + 1e-9); } catch { return true; }
});
/** Bir katakda ikki to'liq ish nomi («Монтаж унитаза⏎Монтаж умывальника»), miqdori esa bitta. */
const ikkiIsh = (v: Xom): boolean => { const l = typeof v === 'string' ? v.split('\n').map(s => s.trim()).filter(Boolean) : []; return l.length > 1 && l.every(s => /^[\d.)\s-]*\p{Lu}\p{Ll}{3}/u.test(s) && /^[\d.)\s-]*\p{L}*(?:аж|ка|ие|ние|тие|вка|sh|ish|иш|ш)(?!\p{L})/u.test(s)); };
const ustunNomi = (u: Ustunlar, i: number): string => u.nomlar[i] || t('{n}-ustun', { n: i + 1 });
const birlashtir = (row: readonly Xom[]): string => row.map(toza).filter(Boolean).join(' | ');

/** «Раздел 1. … S=450 м2», «Квартира тип А - 12 шт», «Колодец К-1, 14 шт»: takrorlanadigan qism yoki bo'lim nomi, ish emas. */
const bolimSarlavhasi = (s: string): boolean => BOLIM_RE.test(soz(s)) || /^(?:\d+[.)]?\s*)?(?:квартир|дом(?!\p{L}{3})|секци|подъезд|корпус|блок-?секц|колод|типов|xonadon|хонадон|podyezd|tipovoy|namunaviy)/u.test(soz(s));
function yozuvOl(row: readonly Xom[], u: Ustunlar, asos: Pick<Yozuv, 'manba' | 'kop' | 'mustaqil' | 'uzilgan' | 'oldin' | 'yangi'>, birlashgan = false): Yozuv {
  const k = (i: number): string => (i >= 0 ? toza(row[i]) : '');
  // «шт | 2 | Масса, кг | 6,8»: donalab sanaladigan buyumning og'irligi ikkinchi hajm emas.
  const ogirlik = /^(?:шт|компл)$/.test(birlikOl(k(u.birlik))?.birlik ?? '') ? u.hajmBoshqa.filter(i => /^(?:масса|вес(?!\p{L}))/u.test(soz(u.nomlar[i]))) : [];
  if (ogirlik.length) u = { ...u, hajmBoshqa: u.hajmBoshqa.filter(i => !ogirlik.includes(i)), tashlanadigan: [...u.tashlanadigan, ...ogirlik] };
  const y: Yozuv = { raqam: null, nom: k(u.nom), birlik: k(u.birlik), hajm: u.hajm >= 0 ? row[u.hajm] ?? null : null, kod: null, izoh: '', hajmFarqli: false, resursJadvali: u.resursJadvali, matn: birlashtir(row), jadvalSarlavhasi: false, ...asos };
  const izoh: string[] = [];
  let birKatak = false;
  const toliq = row.flatMap((v, i) => (toza(v) ? [i] : []));
  const ish = new Set(toliq);
  const ol = (i: number) => { ish.delete(i); };
  [u.nom, u.birlik, u.hajm, ...u.hajmBoshqa, ...u.tashlanadigan].forEach(ol);
  // Yakka matnli katak (birlashtirilgan sarlavha/jami) qaysi ustunda tursa ham — nom.
  if (toliq.length === 1 && toliq[0] !== u.nom && harfSoni(k(toliq[0])) >= 3 && !birlikKatagimi(k(toliq[0]))) {
    y.nom = k(toliq[0]); y.birlik = ''; y.hajm = null; ish.clear();
  }
  if (u.tartib >= 0 && ish.has(u.tartib)) {
    const t = k(u.tartib); const r = raqamOqi(t);
    if (r) { y.raqam = r; ol(u.tartib); }
    else if (kodOqi(t)) { y.kod = kodOqi(t); ol(u.tartib); }
    else { y.nom = y.nom && soz(t).includes(soz(y.nom)) ? t : nomUla(t, y.nom); ol(u.tartib); }
  }
  if (u.kod >= 0 && ish.has(u.kod)) {
    const t = k(u.kod); const c = kodOqi(t);
    if (c) { y.kod = c; const q = toza(t.slice(t.indexOf(c) + c.length)); if (q) izoh.push(q); ol(u.kod); }
    else if (!y.nom && harfSoni(t) >= 3) { y.nom = t; ol(u.kod); }
  }
  if (!y.nom) {
    const i = [...ish].find(x => x !== u.izoh && harfSoni(k(x)) >= 3 && !birlikKatagimi(k(x)));
    if (i != null) { y.nom = k(i); ol(i); }
  }
  // Tanilmagan ustundagi matn yo'qolmaydi: izohga; begona sonlar (narx kabi) ro'yxatga kerak emas.
  for (const i of ish) if (i === u.izoh || (harfSoni(k(i)) >= 4 && !/^[a-z0-9:_-]+$/i.test(k(i)))) izoh.push(k(i));
  y.izoh = izoh.join('; ');
  // Ma'nosi tanilmagan har bir yozuv («Согласовано: да, 30», «устранено», «2 (ред. 2)») hajm yonida ko'rsatib so'raladi.
  const korilmagan = row.flatMap((v, i) => {
    const s = k(i), nomi = u.nomlar[i] ?? '';
    // Sarlavhasiz ustundagi son («12 | 5»): «12,5» ikki katakka bo'lingan bo'lishi mumkin.
    if (s && !nomi && u.nomlar.length > 0 && i > u.hajm && u.hajm >= 0 && hajmOqi(v).hajm != null && ![...u.hajmBoshqa, ...u.tashlanadigan, ...u.boshqaOlchov, ...u.olchamlar, u.koef, u.norma].includes(i)) return [t('Sarlavhasiz katak: {s}', { s })];
    // Sarlavhasi notanish ustundagi yakka son: ustunning ko'pi bo'sh yoki matn bo'lsa ham e'tiborsiz qolmaydi.
    if (s && nomi && u.hajm >= 0 && ishoraliSon(v) != null && !zararsizUstun(nomi) && !IZOH_USTUNI_BEZARAR.test(soz(nomi)) && ![u.tartib, u.nom, u.birlik, u.hajm, u.kod, u.koef, u.norma, u.izoh, u.rascenka, ...u.hajmBoshqa, ...u.tashlanadigan, ...u.boshqaOlchov, ...u.olchamlar].includes(i)) return [`${nomi}: ${s}`];
    if (!s || typeof v === 'number' || [u.nom, u.birlik, u.hajm, u.kod, u.koef, u.norma, ...u.hajmBoshqa, ...u.tashlanadigan, ...u.boshqaOlchov, ...u.olchamlar].includes(i) || (!/\p{L}|[?!*%]/u.test(s) && (/^[-–—\d.,\s:]*$/.test(s) || hajmOqi(s).hajm != null)) || (i !== u.tartib && (s === y.nom || y.nom.startsWith(s)))) return [];
    if (i === u.tartib) return (raqamOqi(s) && !/\*$/.test(s)) || kodOqi(s) || toliq.length < 3 ? [] : [`№: ${s}`];
    if ((i !== u.izoh && IZOH_USTUNI_BEZARAR.test(soz(nomi)) && bolimTakrori(s) == null) || izohBezarar(s)) return [];
    return [nomi && i !== u.izoh ? `${nomi}: ${s}` : s];
  });
  // Miqdor × narx yozilgan summaga teng emas: hajm yoki narx xato bo'lishi mumkin.
  const pul = u.tashlanadigan.flatMap(i => { const x = hajmOqi(row[i]).hajm; return x == null ? [] : [Number(x)]; }), hn = Number(hajmOqi(y.hajm).hajm ?? 0);
  if (hn > 0 && pul.length === 2 && u.tashlanadigan.every(i => ustunTuri(u.nomlar[i]) === 'narx') && pul[0] > 0 && Math.abs(hn * pul[0] - pul[1]) > pul[1] * 0.01 && Math.abs(hn * pul[1] - pul[0]) > pul[0] * 0.01) korilmagan.push(t('Miqdor × narx yozilgan summaga teng emas'));
  // Soni × bittasining og'irligi yozilgan umumiy og'irlikka teng emas: soni xato bo'lishi mumkin.
  const og = u.nomlar.flatMap((m, i) => (/^(?:масса|вес(?!\p{L}))/u.test(soz(m)) && ishoraliSon(row[i]) != null ? [{ i, ed: /ед|1 ?шт|одн/u.test(soz(m)), n: ishoraliSon(row[i])! }] : [])), oe = og.find(x => x.ed), ou = og.find(x => !x.ed);
  if (hn > 0 && oe && ou && /^(?:шт|компл)$/.test(birlikOl(y.birlik)?.birlik ?? '') && ![1, 1000].some(z => Math.abs(hn * oe.n / z - ou.n) <= ou.n * 0.02)) korilmagan.push(t('Soni × og‘irligi umumiy og‘irlikka teng emas'));
  // Boshqa miqdor ustunida son o'rnida so'z («на рассмотрении»).
  for (const i of u.hajmBoshqa) if (/[\p{L}%?*]/u.test(k(i)) && ishoraliSon(row[i]) == null) korilmagan.push(`${u.nomlar[i] ?? ''}: ${k(i)}`);
  if (u.tartib >= 0 && !y.raqam) { const m = /^(\d{1,3}(?:\.\d{1,3})*)[\s(].*\p{L}/u.exec(k(u.tartib)); if (m && y.nom.startsWith(k(u.tartib)) && k(u.nom)) { y.raqam = m[1]; y.nom = k(u.nom); } }
  if (korilmagan.length) y.korilmagan = korilmagan.map(x => x.slice(0, 240));
  if (!y.kod) { const n = nomdanKod(y.nom); y.kod = n.kod; y.nom = n.nom; }
  if (!y.raqam && u.tartib < 0) {
    const m = /^(\d{1,3}(?:\.\d{1,3})*)[.)]\s*(?=\p{L})/u.exec(y.nom);
    if (m && !BOLIM_RE.test(soz(y.nom))) { y.raqam = m[1]; y.nom = y.nom.slice(m[0].length); }
  }
  if (y.nom && !toza(y.birlik) && !toza(y.hajm)) {
    const s = satrOqi(y.nom, false);
    // Jadvalda o'lchov ustunlari bor, bu esa bitta katak: «Кровля S=450 м2», «Квартира тип А - 12 шт» — bo'lim sarlavhasi bo'lishi mumkin.
    if (s && toliq.length === 1 && (u.birlik >= 0 || u.hajm >= 0)) {
      if (bolimSarlavhasi(y.nom)) return y;
      y.hajmFarqli = birKatak = y.birKatak = true;
    }
    if (s) { y.nom = s.nom; y.birlik = s.birlik ?? ''; y.hajm = s.hajm; if (s.izoh) y.izoh = [y.izoh, s.izoh].filter(Boolean).join('; '); }
  }
  // Resurs vedomosti: ish qatorida hajm «на единицу» ustuniga yozilgan (birlik normasi ish uchun ma'nosiz).
  if (!toza(y.hajm) && u.norma >= 0 && ishKodimi(y.kod) && hajmOqi(row[u.norma]).hajm != null) y.hajm = row[u.norma];
  if (!toza(y.birlik) && toza(y.hajm) && u.sarlavhaBirligi && !hajmOqi(y.hajm).birlik && !nomdanBirlik(y.nom)) y.birlik = u.sarlavhaBirligi;
  const h = hajmOqi(y.hajm);
  // Sarlavhadagi «100 м2»: birlikning o'zi shundan olingan yoki shu masshtab birlikda ham yozilgan bo'lsa aniq, aks holda so'raladi.
  if (u.kopaytma && h.hajm != null && !h.birlik && y.birlik !== u.sarlavhaBirligi && Number(birlikOl(y.birlik)?.koef ?? 1) !== u.kopaytma.koef) y.kopaytma = u.kopaytma;
  const hb = birlikOl(u.hajmBirligi), qb = birlikOl(h.birlik ?? y.birlik), k2 = u.koef >= 0 ? hajmOqi(row[u.koef]) : null;
  // Boshqa miqdor ustunlari («1 этаж», «2 этаж», «факт»): yig'indisi shu hajm bo'lsa yoki tanlangani aniq («по смете», «всего») va hammasi teng bo'lsagina savol yo'q.
  const boshqa = h.hajm == null ? [] : u.hajmBoshqa.flatMap(i => { const b = ishoraliSon(row[i]); return b == null || (b === 0 && !u.hajmAniq) ? [] : [b]; });
  // «сущ. | новое | всего»: yig'indisi to'g'ri bo'lsa ham ish faqat bittasi bo'lishi mumkin.
  const qayta = u.hajmBoshqa.some(i => /сущ|нов(?:ы|о)|демонт|выполн|остат|bajar|qoldi|бажар|қолди|mavjud|yangi|мавжуд|янги/u.test(soz(u.nomlar[i])));
  // «План | Факт» da fakt katagi bo'sh: bajarilmagan bo'lishi mumkin.
  const fakt = u.hajmBoshqa.filter(i => /факт|выполн|принят|предъяв|согласов|утвержд|bajar|бажар|amalda|амалда|qabul|қабул|kelish|келиш/u.test(soz(u.nomlar[i])));
  const yaqin = (a: number) => Math.abs(a - Number(h.hajm)) <= Number(h.hajm) * 1e-3 + 1e-9;
  if (h.hajm != null && ((boshqa.length > 0 && !(u.hajmAniq && boshqa.every(yaqin)) && !(!u.hajmQavat && !u.hajmTaxmin && u.nomlar.length > 0 && boshqa.length > 1 && !qayta && u.hajmBoshqa.every(i => qismUstuni(u.nomlar[i])) && yaqin(boshqa.reduce((a, b) => a + b, 0)))) || (fakt.length > 0 && fakt.some(i => !(Number(ishoraliSon(row[i])) > 0))) || u.hajmTaxmin || /остат|qoldi|қолди/u.test(soz(u.nomlar[u.hajm])))) {
    const ustunlar = [u.hajm, ...u.hajmBoshqa].sort((a, b) => a - b), son = (i: number) => (i === u.hajm ? h.hajm : ishoraliSon(row[i])?.toString()) ?? '';
    const jami = ustunlar.reduce((a, i) => a + Number(son(i) || 0), 0);
    savolQosh(y, 'USTUN', [...ustunlar.map(i => ({ nom: ustunNomi(u, i), hajm: Number(son(i)) > 0 ? son(i) : '' })), ...(ustunlar.length > 1 && jami > 0 && !ustunlar.some(i => QISM_EMAS.test(soz(u.nomlar[i]))) ? [{ nom: t('Hammasining yig‘indisi'), hajm: String(Number(jami.toFixed(9))) }] : [])]);
  }
  // «Длина | Ширина | Высота | Кол-во» va birlik м2/м3/м: miqdor ko'paytmaga teng bo'lmasa, u elementlar soni bo'lishi mumkin.
  if (h.hajm != null && qb && /^(?:м[23]?|т|кг)$/.test(qb.birlik)) {
    const o = u.olchamlar.flatMap(i => { const x = toza(row[i]), z = /\d\s*[xх×*]\s*\d/iu.test(x) ? hajmOqi(x.replace(/\s*(?:мм|см|м|mm|sm|m)\.?$/iu, '')).hajm : ishoraliSon(row[i])?.toString(); return z && Number(z) > 0 ? [z] : []; });
    const p = o.reduce((a, x) => a * Number(x), 1), n = Number(h.hajm) * Number(qb.koef);
    if (o.length && ![1, 1e3, 1e6, 1e9].some(k => Math.abs(p / k - n) <= n * 0.02)) savolQosh(y, 'USTUN', [{ nom: ustunNomi(u, u.hajm), hajm: h.hajm }, { nom: t('O‘lchamlar × soni'), hajm: `${h.hajm}*${o.join('*')}` }]);
  }
  // «Кладка стен, м3 | м2 | 84»: nom va birlik ustuni ikki xil o'lchov aytadi. «Площадь» ustunida м3, «Масса»da шт ham shunday.
  const nomB = u.birlik >= 0 && h.hajm != null && toza(y.birlik) ? birlikOl(nomdanBirlik(y.nom)?.birlik) : null, ustO = u.birlik >= 0 && h.hajm != null ? ustunOlchami(u.nomlar[u.hajm] ?? '') : null;
  y.hajmFarqli = birKatak || birlashgan || (!!nomB && !!qb && nomB.koef === '1' && qb.birlik !== 'шт' && qb.birlik !== 'компл' && nomB.birlik !== qb.birlik) || (!!ustO && !!qb && !ustO.test(qb.birlik))
    || (!!hb && !!qb && hb.birlik !== qb.birlik) || (h.hajm != null && !!k2?.noaniq);
  if (h.hajm != null && k2?.hajm != null && !k2.noaniq && k2.hajm !== '1') savolQosh(y, 'KOEF', [{ nom: t('Koeffitsient hisobga olingan'), hajm: h.hajm }, { nom: t('Koeffitsientga ko‘paytirilsin'), hajm: `${h.hajm}*${k2.hajm}` }]);
  const bo = u.boshqaOlchov.find(i => hajmOqi(row[i]).hajm != null);
  if (h.hajm != null && bo != null) savolQosh(y, 'USTUN', [{ nom: ustunNomi(u, u.hajm), hajm: h.hajm }]);
  // «Площадь, м2 | Объём, м3»: tanlangan ustun bo'sh, yonidagi o'lchovda son bor — ish yo'qolmaydi, birligi so'raladi.
  if (!toza(y.hajm) && bo != null && y.nom) { y.hajm = hajmOqi(row[bo]).hajm; y.birlik = ''; y.hajmFarqli = true; }
  // Birlik yonidagi alohida katakdagi «100» — birlikning ko'paytuvchisi bo'lishi mumkin.
  if (h.hajm != null && u.birlik >= 0 && !y.birlik.match(/^1\s?0{1,3}/) && [u.birlik - 1, u.birlik + 1].some(i => ![u.nom, u.hajm, u.tartib, u.kod, ...u.hajmBoshqa, ...u.tashlanadigan].includes(i) && /^1\s?0{1,3}$/.test(k(i)))) y.hajmFarqli = true;
  // «10*2*3 = 60» hisobi yozilgan, natijasi miqdorga teng emas.
  if (h.hajm != null && row.some((v, i) => { const m = i !== u.hajm && typeof v === 'string' ? /\d\s*[*xх×+]\s*\d.*[\d)²³]\s*=\s*(\d+(?:[.,]\d+)?)\s*\p{L}{0,2}[23²³]?\.?$/iu.exec(toza(v)) : null; const n = m ? Number(m[1].replace(',', '.')) : null; return n != null && ![1, Number(qb?.koef ?? 1)].some(q => Math.abs(n - Number(h.hajm) * q) <= n * 0.01); })) y.hajmFarqli = true;
  if (h.hajm != null && (hisobXato(y.matn) || izohSoni(y.izoh) || ikkiIsh(row[u.nom]))) y.hajmFarqli = true;
  // Nomda shu birlikdagi boshqa hajm yozilgan («Окраска 2 слоя, S=45 м2» — 90 м2).
  if (h.hajm != null && qb && nomdagiHajmlar(sigimsiz(y.nom)).some(x => { const b = birlikOl(x.birlik); return !!b && b.birlik === qb.birlik && (/^м[23]$/.test(b.birlik) || yaqinSon(Number(x.hajm) * Number(b.koef), Number(h.hajm) * Number(qb.koef))) && Math.abs(Number(x.hajm) * Number(b.koef) - Number(h.hajm) * Number(qb.koef)) > 1e-6; })) y.hajmFarqli = true;
  // Birlik ustuni bor, lekin bu qatorda bo'sh; nom dumidagi «100 м2» birlikmi yoki o'lchammi — noma'lum.
  const nd = u.birlik >= 0 && !toza(y.birlik) && !h.birlik ? birlikOl(nomdanBirlik(y.nom)?.birlik) : null;
  if (nd && nd.koef !== '1') y.hajmFarqli = true;
  if (h.hajm != null && (takrorIzohi(`${y.nom} ${y.izoh}`) || hajmShubhasi(normaYozuvisiz(y.nom)) || hajmShubhasi(y.izoh) || izohTasiri(y.izoh) || nomdagiHajmlar(y.izoh).some(x => { const b = birlikOl(x.birlik); return !!b && b.birlik === qb?.birlik && Math.abs(Number(x.hajm) * Number(b.koef) - Number(h.hajm) * Number(qb.koef)) > 1e-6 * Number(h.hajm) * Number(qb.koef); }))) y.hajmFarqli = true;
  // Shu qatorning nomi yoki izohidagi «(100 м2)», «в тыс. м2».
  const nomda = masshtabBolagi(y.nom), nb = nomda && birlikOl(nomda);
  if (!y.kopaytma && h.hajm != null && ((nomda && (!nb || (qb && nb.birlik === qb.birlik && nb.koef !== qb.koef))) || izohMasshtabi(y.izoh) || masshtabBolagi(y.izoh)))
    y.kopaytma = { matn: (nomda ?? y.izoh).slice(0, 80), koef: kopaytmaOl(nomda ?? y.izoh) };
  // Tanlangan ustun bo'sh, boshqa miqdor ustunida son bor: qaysi biri kerakligi noma'lum.
  if (!toza(y.hajm) && toza(y.birlik) && u.hajmBoshqa.some(i => hajmOqi(row[i]).hajm != null)) y.hajmFarqli = true;
  // Izohdagi «S=345 м2» va birlik «100 м2», miqdor 345: masshtab ikki marta qo'llangan bo'lishi mumkin.
  y.ustunNomi = u.hajm >= 0 ? u.nomlar[u.hajm] ?? '' : '';
  return y;
}

/** Matn satri → yozuv. Belgisiz raqam («3 Стяжка») faqat ketma-ketlikka tushsa tartib raqami. */
function satrYozuvi(matn: string, oldRaqam: string | null, asos: Pick<Yozuv, 'manba' | 'kop' | 'mustaqil' | 'uzilgan' | 'oldin' | 'yangi'>): Yozuv {
  // «~18~ 21 шт» (Telegram'da ustidan chizilgan): eski son olinmaydi, qator so'raladi.
  const asl = toza(matn), chizilgan = /~\s?[\d.,\s]+~/.test(asl);
  const y: Yozuv = { raqam: null, nom: asl, birlik: '', hajm: null, kod: null, izoh: '', hajmFarqli: false, resursJadvali: false, matn: asl, jadvalSarlavhasi: false, ...asos };
  // «Санузлы (8 шт одинаковые):» — ikki nuqta bilan tugagan satr sarlavha, soni pastdagi ishlarga tegishli.
  if (/:\s*$/.test(asl) && !/(?:числе|т\.?\s?ч\.?|них|jumladan|shundan|жумладан|шундан|всего|итого|jami|жами)\s*:\s*$/iu.test(asl) || BOLIM_RE.test(soz(asl)) && !satrOqi(asl, true)) return y;
  // «Штукатурка 540 м2, в том числе лестницы 120 м2»: ishning hajmi birinchisi, qolgani izoh.
  const ich = /^(.*\d.*?)[,;(\s]+((?:в\s+т(?:ом\s+числе|\.\s?ч)|из\s+них|shu\s+jumladan|shundan|шу\s+жумладан|шундан)(?!\p{L}).*\d.*)$/iu.exec(asl);
  let t = (ich ? ich[1] : asl).replace(/~\s?[\d.,\s]+~/g, ' ').trim();
  // «1 750 м2» — mingliklari bo'sh joy bilan yozilgan o'lchov, «1» tartib raqami emas.
  const ming = /^\d{1,3}(?: \d{3})+(?!\d)/.test(asl) ? yolgizOlchov(asl) : null;
  if (ming) return { ...y, nom: '', birlik: ming.birlik, hajm: ming.hajm };
  const m = /^(\d{1,3}(?:\.\d{1,3})*)(?:\)\s*|\.\s+|\.(?=\p{L}))(?=\S)/u.exec(t);
  if (m) { y.raqam = m[1]; t = t.slice(m[0].length); }
  else {
    const b = /^(\d{1,3}(?:\.\d{1,3})*)\s+(?=[\p{L}\d«"(])/u.exec(t);
    const kutilgan = oldRaqam == null ? 1 : Number.parseInt(oldRaqam, 10) + 1;
    // «1 категория 340 м3»: son nomning o'zi.
    if (b && !/^(?:категори|групп|класс|сорт|toifa|guruh|тоифа|гуруҳ)/iu.test(t.slice(b[0].length)) && (/\./.test(b[1]) ? /^\d{1,2}(?:\.\d{1,2})+$/.test(b[1]) && b[1].split('.')[0] === String(kutilgan - 1) : Number(b[1]) === kutilgan)) {
      // «1 м2 …» — son + birlik; «1 12,5 м2 стяжка» — raqam + son + birlik.
      const qolgan = t.slice(b[0].length);
      if (!birlikKatagimi(qolgan.split(' ')[0]) || oldRaqam != null) { y.raqam = b[1]; t = qolgan; }
    }
  }
  // «Кол-во: 164 м2» — oldingi satrdagi ishning o'lchovi.
  const yo = yolgizOlchov(t.replace(/^(?:кол-?\s?-?во|количество|об[ъь']?[её]м|hajmi?|miqdori?|soni|ҳажми?|хажми?|миқдори?|сони)\s*[:=–—-]?\s*(?=\d)/iu, ''));
  if (yo && !y.raqam) return { ...y, nom: '', birlik: yo.birlik, hajm: yo.hajm };
  // «~30 м2», «≈30»: son o'qiladi, hajmShubhasi so'raydi.
  let s = satrOqi(t.replace(/[~≈±]\s*(?=\d)/g, ''), true);
  if (!s || (!s.birlik && noaniqBirlik(t))) s = noaniqBirlik(t);
  if (s) { y.nom = s.nom; y.birlik = s.birlik ?? ''; y.hajm = s.hajm; y.izoh = s.izoh ?? ''; }
  else y.nom = toza(t).replace(/^[-–—•*·▪]+\s+/, '');
  // Ajratgichsiz «Асфальт 12 000 м2»: o'n ikki mingmi yoki «12» va «000» — bir marta tasdiqlanadi.
  if (s?.hajm && mingSon(s.hajm) && !/^\s*\(?\s*[-–—:;=,|]/.test(t.slice(t.indexOf(s.nom) + s.nom.length))) y.hajmFarqli = true;
  // Bir satrda bir necha hajm yoki hajmdan keyin sonli izoh: qaysi biri shu ishniki — noma'lum.
  if (s && s.hajm && (nomdagiHajmlar(y.nom).length || BOSHQA_ISH_TONNA.test(y.nom) || izohdaSon(y.izoh) || /^\d/.test(y.izoh) || takrorIzohi(asl) || hajmShubhasi(normaYozuvisiz(asl)) || (/\d/.test(y.nom) && ortiqchaSon(y.nom)) || hisobXato(asl) || aralashOlchov(y.nom, birlikOl(y.birlik)?.birlik ?? '') || qismHajmlari(y.nom) || /\s\d+(?:[.,]\d+)?$/.test(y.nom) && !/^\s*[-–—:;,=]/.test(t.slice(t.indexOf(y.nom) + y.nom.length)))) y.hajmFarqli = true;
  // Miqdor boshda va undan oldin yana son: «1.4 100 м2 …», «4 12 шт …», «1 200 м2 …» — tartib raqamimi yoki miqdorning o'zi.
  if (s?.hajm && /^\d{1,3}(?:[.,]\d{1,3})?\s+\d/.test(asl) && /^\d/.test(t) && (!y.raqam || /^\d{1,3} \d{3}(?!\d)/.test(asl))) { y.hajmFarqli = true; y.mustaqil = true; }
  // Miqdor boshida yozilgan satr oldingi satrning davomi emas.
  if (s?.hajm && /^\d/.test(t) && !/^\d+(?:[.,]\d+)? ?(?:мм|см|mm|sm)(?!\p{L})/iu.test(t)) y.mustaqil = true;
  // O'lchovi bor, lekin qolipga tushmagan satr («парапет 118 м.п. высотой 0,6», «Плитка 120 м2 * 95 000»): qo'shnisiga yopishmaydi, ish bo'lib so'raladi.
  const o = s ? null : nomdagiHajmlar(t).at(-1);
  if (o && !IZOH_RE.test(soz(t)) && !BOLIM_RE.test(soz(t)) && !JAMI_RE.test(soz(t)) && !izohMasshtabi(t) && !binoTavsifi(t) && !takrorIzohi(t)) { y.hajm = o.hajm; y.birlik = o.birlik; y.hajmFarqli = true; y.mustaqil = true; }
  // «suvoq 15 kv oshxona», «Кафель 35 кв қолди»: «кв» to'liq birlik emas, lekin bu alohida ish — oldingisiga yopishmaydi. «10 кВ» — kuchlanish.
  const kv = s || o ? null : /^(.*?\p{L}{3}.*?)\s(\d+(?:[.,]\d+)?)\s?(кв|kv|квадрат\p{L}*|kvadrat)(?![\p{L}])(?!\.? ?\d)/iu.exec(t);
  if (kv && !/кВ/.test(kv[3]) && !BOLIM_RE.test(soz(t)) && !IZOH_RE.test(soz(t)) && !JAMI_RE.test(soz(t))) { y.hajm = kv[2]; y.birlik = kv[3]; y.hajmFarqli = true; y.mustaqil = true; }
  // «кладка сто двадцать пять квадратов», «beton yarim kub»: soni so'z bilan — ish yo'qolmaydi, hajmini foydalanuvchi yozadi.
  const sozli = s || o || kv || /\d/.test(t) ? null : sozliHajm(t);
  if (sozli && !IZOH_RE.test(soz(t)) && !BOLIM_RE.test(soz(t)) && !JAMI_RE.test(soz(t))) { y.hajm = '?'; y.birlik = sozli; y.mustaqil = true; }
  // «Pol 4x5»: xona o'lchami — ish yo'qolmaydi, birligi so'raladi. «Плитка 60х60» — buyum o'lchami.
  const xona = s || o || kv || sozli ? null : /^(.*\p{L}{3}.*?)\s(\d{1,2}(?:[.,]\d+)?)\s?[xхXХ×*]\s?(\d{1,2}(?:[.,]\d+)?)$/u.exec(t);
  if (xona && [xona[2], xona[3]].every(z => Number(z.replace(',', '.')) <= 30) && !IZOH_RE.test(soz(t)) && !BOLIM_RE.test(soz(t))) { y.nom = xona[1]; y.hajm = `${xona[2]}*${xona[3]}`; y.birlik = ''; y.hajmFarqli = y.mustaqil = true; }
  if (chizilgan) y.hajmFarqli = true;
  if (toza(y.hajm) && boshqaAsos(asl, birlikOl(y.birlik)?.birlik ?? '')) y.hajmFarqli = true;
  if (ich && toza(y.hajm)) { y.hajmFarqli = true; y.izoh = ich[2]; }
  // «186 м 2)»: 2) izoh belgisi bo'lishi mumkin.
  if (toza(y.hajm) && /[мm] ?[23]\)/iu.test(asl) && !asl.includes('(')) y.hajmFarqli = true;
  if (y.izoh && !izohBezarar(y.izoh)) y.korilmagan = [y.izoh.slice(0, 240)];
  if (belgili(asl)) y.korilmagan = [asl.slice(0, 240)];
  if (toza(y.hajm)) for (const q of qavsliIzoh(y.nom)) y.korilmagan = [...(y.korilmagan ?? []), q.slice(0, 240)];
  const n = nomdanKod(y.nom); y.kod = n.kod; y.nom = n.nom;
  return y;
}
/** «Грунтовка 200 м2, шпатлевка 180 м2», «Демонтаж 34 м2 и вывоз мусора 2 т»: bir satrda bir necha ish. Har bo'lagi o'zi to'liq bo'lsagina ajratiladi. */
function satrBolaklari(s: string): string[] {
  // «сувоқ 120 м2 стяжка 85 м2 кафель 40 м2»: vergulsiz ketma-ket ishlar.
  const ketma = [...s.matchAll(/\s*(\p{L}[^\d,;]{3,}?)\s+(\d+(?:[.,]\d+)?)\s*((?:м|m)[23²³]?|шт|dona|дона|та|ta|кв|kv|куб|kub|т|кг)\.?(?=\s+\p{L}|\s*$)/giuy)].map(m => m[0].trim());
  if (ketma.length > 2 && ketma.join('').replace(/\s/g, '').length === s.replace(/\s/g, '').length) return ketma;
  const b = s.replace(/[.;,\s]+$/, '').split(/\s*;\s*|,\s+(?=\p{L}{3})|\s+(?:и|va|ва|ҳамда|hamda)\s+(?=\p{L}{3})/u);
  return b.length > 1 && b.every(x => { const o = satrOqi(x.replace(/^\s*\d{1,3}[.)]\s*/, ''), true); return !!o?.birlik && /^[\d.,\s]+$/.test(o.hajm ?? '') && harfSoni(o.nom) >= 4 && !nomdagiHajmlar(o.nom).length && !ICHIDA_RE.test(soz(x)); }) ? b : [s];
}

/** Bitta katakda bir necha ish («1⏎2⏎3» | «…⏎…⏎…»): barcha kataklar bir xil satrli va kamida bittasi sof sonlar bo'lsa ajratiladi. */
function kopIshniAjrat(row: readonly Xom[]): Xom[][] | null {
  const b = row.map(v => (typeof v === 'string' && v.includes('\n') ? v.split('\n').map(s => s.trim()).filter(Boolean) : null));
  const kop = b.filter((x): x is string[] => !!x && x.length > 1);
  const n = kop[0]?.length ?? 0;
  if (n < 2 || kop.length < 3 || row.some((v, i) => toza(v) && b[i]?.length !== n)) return null;
  if (!kop.some(x => x.every(s => /^\d+(?:[.,]\d+)?[.)]?$/.test(s)))) return null;
  return Array.from({ length: n }, (_, j) => row.map((_v, i) => b[i]?.[j] ?? null));
}

function varaqYozuvlari(v: IchkiVaraq, manba: { fayl: string; tur: RoyxatTuri }, meros: Ustunlar | null): { yozuvlar: Yozuv[]; ustunlar: Ustunlar | null } {
  const rows: Xom[][] = []; const src: number[] = [];
  v.rows.forEach((r, i) => { for (const q of kopIshniAjrat(r) ?? [r]) { rows.push(q); src.push(i); } });
  const out: Yozuv[] = [];
  let uzilgan = true; let yangi = !v.davom;
  const asos = (i: number, oldin: boolean) => {
    const a = {
      manba: { fayl: manba.fayl, tur: manba.tur, ...(v.nom ? { varaq: v.nom } : {}), ...(v.sahifa != null ? { sahifa: v.sahifa } : {}), qator: v.raqamlar?.[src[i]] ?? src[i] + 1 },
      kop: v.kop?.has(src[i]) ?? false, mustaqil: v.mustaqil?.has(src[i]) ?? false, uzilgan, oldin, yangi,
    };
    uzilgan = false; yangi = false;
    return a;
  };
  const bosh = (i: number) => !rows[i].some(x => toza(x));
  const sarlavhaYoz = (i: number) => { if (!bosh(i)) out.push({ raqam: null, nom: '', birlik: '', hajm: null, kod: null, izoh: '', hajmFarqli: false, resursJadvali: false, matn: birlashtir(rows[i]), jadvalSarlavhasi: true, ...asos(i, false) }); };

  // Sarlavha bloklari.
  const blok: Array<{ bosh: number; oxir: number; u: Ustunlar }> = [];
  if (!v.satrlar) for (let i = 0; i < rows.length; i++) {
    const s = sarlavhaBloki(rows, i);
    if (!s) continue;
    const oxir = s.raqamlar ?? s.oxir;
    blok.push({ bosh: i, oxir, u: s.ustunlar });
    i = oxir;
  }
  blok.forEach((b, j) => {
    const oraliq = rows.slice(b.oxir + 1, blok[j + 1]?.bosh ?? rows.length);
    // Sarlavhada nomi topilmagan ustun mazmunidan olinadi.
    // «Расценка» ustunida shifrlar yozilgan bo'lsa u shifr ustuni, aks holda narx.
    if (b.u.rascenka >= 0 && b.u.kod < 0) {
      const x = oraliq.map(r => r[b.u.rascenka]).filter(v => toza(v)), n = x.filter(v => kodOqi(v) != null).length;
      if (n && n >= x.length / 2) b.u = { ...b.u, kod: b.u.rascenka, tashlanadigan: b.u.tashlanadigan.filter(i => i !== b.u.rascenka) };
    }
    if (b.u.nom < 0 || b.u.birlik < 0 || b.u.hajm < 0) b.u = ustunTaxmin(oraliq, b.u) ?? b.u;
    b.u = begonaUstunlar(oraliq, b.u);
  });
  const birinchi = blok[0]?.bosh ?? rows.length;
  // Sarlavhasiz boshi (yoki butun varaq): oldingi sahifaning ustunlari yoki mazmundan taxmin.
  let boshUst: Ustunlar | null = null;
  if (!v.satrlar) {
    const kopKatak = rows.slice(0, birinchi).filter(r => r.filter(x => toza(x)).length >= 2);
    if (v.davom && meros) boshUst = meros;
    else if (!blok.length) boshUst = ustunTaxmin(kopKatak);
    else boshUst = kopKatak.some(r => toza(r[blok[0].u.nom]) && birlikKatagimi(r[blok[0].u.birlik]) && hajmOqi(r[blok[0].u.hajm]).hajm != null) ? blok[0].u : null;
  }
  let oldRaqam: string | null = null;
  const qatorYoz = (i: number, u: Ustunlar | null, oldin: boolean) => {
    if (bosh(i)) { uzilgan = true; return; }
    const satr = u ? '' : rows[i].map(toza).filter(Boolean).join(' '), bolak = u ? [] : satrBolaklari(satr);
    // «шпаклёвка шунча», «грунтовка столько же»: hajmi yuqoridagi ishniki — alohida qator bo'lib so'raladi.
    const shuncha = u ? null : /^(.*\p{L}{3}.*?)[\s,–—-]+(?:(?:ҳам|хам|ham|тоже|также)\s+)?(?:шунча|шу|shuncha|shu|столько же|то же(?: самое)?|тот же объ[её]м|o'shancha|ўшанча|аналогично)\.?$/iu.exec(satr), oxirgi = shuncha && out.findLast(y => toza(y.hajm) && toza(y.birlik));
    if (shuncha && oxirgi && !faqatQism(shuncha[1])) { out.push({ ...satrYozuvi(shuncha[1], null, asos(i, oldin)), hajm: oxirgi.hajm, birlik: oxirgi.birlik, hajmFarqli: true, mustaqil: true }); return; }
    if (bolak.length > 1) { for (const b of bolak) { const y = satrYozuvi(b, oldRaqam, asos(i, oldin)); if (y.raqam) oldRaqam = y.raqam; y.hajmFarqli = y.mustaqil = true; out.push(y); } return; }
    const y: Yozuv = u ? yozuvOl(rows[i], u, asos(i, oldin), u.hajm >= 0 && !!v.birlashgan?.has(`${src[i]}:${u.hajm}`)) : satrYozuvi(rows[i].map(toza).filter(Boolean).join(' '), oldRaqam, asos(i, oldin));
    if (!u && y.raqam) oldRaqam = y.raqam;
    // Excel jadvali ustidagi yakka katak («Дорога, протяжённость 8,5 км»): hujjat nomi, ish emas.
    if (!u && oldin && !v.satrlar && rows[i].filter(x => toza(x)).length === 1) y.birKatak = true;
    out.push(y);
  };
  for (let i = 0; i < birinchi; i++) qatorYoz(i, boshUst, blok.length > 0 && !(v.davom && meros));
  blok.forEach((b, j) => {
    for (let i = b.bosh; i <= b.oxir; i++) sarlavhaYoz(i);
    uzilgan = true;
    // Birlik faqat sarlavhada («Кол-во, м2»), oraliqda esa boshqasi yozilgan («Далее объёмы в м3», «Арматура, т»): keyingi qatorlar birligi noma'lum.
    let almashdi = false;
    for (let i = b.oxir + 1; i < (blok[j + 1]?.bosh ?? rows.length); i++) {
      const n = out.length;
      qatorYoz(i, b.u, false);
      const y = out[n];
      if (!y || !b.u.sarlavhaBirligi) continue;
      const m = toza(y.hajm) ? null : /(?:^|[,:(]\s*|\s(?:в|in)\s+)([^\s,:()]{1,12}(?:\s?\p{L}{1,6}\.?)?)\)?[.:]?$/iu.exec(y.matn), yangiBirlik = m && birlikOl(m[1]);
      if (yangiBirlik) { almashdi = yangiBirlik.birlik !== birlikOl(b.u.sarlavhaBirligi)?.birlik; y.mustaqil = true; }
      else if (almashdi && toza(y.hajm) && y.birlik === b.u.sarlavhaBirligi) y.hajmFarqli = true;
    }
  });
  return { yozuvlar: out, ustunlar: blok.at(-1)?.u ?? (v.satrlar ? meros : boshUst) };
}

// ---------------------------------------------------------------- 2. bo'lingan qatorlarni birlashtirish
type Umumiy = { kattaUlush: number; kichikUlush: number; raqamliUlush: number };
function umumiy(ys: readonly Yozuv[]): Umumiy {
  const t = ys.filter(y => y.nom && toza(y.birlik) && toza(y.hajm));
  const u = (f: (y: Yozuv) => boolean) => (t.length ? t.filter(f).length / t.length : 0);
  // Bo'lingan nomlarning davomi ham kichik harfda — shuning uchun bosh harfli satrlar ish soniga nisbatan sanaladi.
  const boshHarfli = ys.filter(y => y.nom && !y.oldin && !y.jadvalSarlavhasi && !kichikBosh(y.nom)).length;
  return { kattaUlush: u(y => kattaHarfli(y.nom)), kichikUlush: t.length ? 1 - Math.min(1, boshHarfli / t.length) : 0, raqamliUlush: u(y => y.raqam != null) };
}

/** Jami, izoh/imzo yoki bo'lim satri: nomning davomi bo'la olmaydi. Kichik harfli «основание …», «материалы …» esa davom bo'lishi mumkin («в том числе» emas). */
export const maxsusMatn = (matn: string): boolean => { const s = soz(matn); return JAMI_RE.test(s) || (IZOH_RE.test(s) && (!kichikBosh(toza(matn)) || /^(?:в|shu|шу)\s/u.test(s))) || BOLIM_RE.test(s) || SANA_RE.test(s); };
const maxsus = (y: Yozuv): boolean => maxsusMatn(y.nom);
const ulash = (a: Yozuv, b: Yozuv): void => {
  // «(поправка: по замеру 612 м2)» oldingi ishga qo'shilsa, «… 214,» ostida «6 м3» kelsa: hajm so'raladi.
  if ((toza(a.hajm) && b.nom && (hajmShubhasi(b.nom) || tuzatishmi(b.nom) || /поправ|tuzat|тузат/iu.test(b.nom) || nomdagiHajmlar(b.nom).length)) || (toza(b.hajm) && !toza(a.hajm) && /\d[.,]\s*$|\.{3,}\s*\d+\s*$/.test(a.matn))) { a.hajmFarqli = true; b.hajmFarqli = true; }
  // Matnda miqdordan keyin kelgan satr («нет, у нас 9,5», «согласны»): nomning davomi emas, javob yoki izoh bo'lishi mumkin.
  if (a.manba.tur === 'matn' && toza(a.hajm) && b.nom) a.korilmagan = [...(a.korilmagan ?? []), b.matn.slice(0, 240)];
  a.nom = nomUla(a.nom, b.nom); a.matn = `${a.matn} ${b.matn}`; a.kop = true;
  a.raqam ??= b.raqam; a.kod ??= b.kod;
  if (!toza(a.birlik)) a.birlik = b.birlik;
  if (!toza(a.hajm)) { a.hajm = b.hajm; a.savol = a.savol ?? b.savol; a.ustunNomi = b.ustunNomi; a.kopaytma ??= b.kopaytma; a.hajmFarqli = a.hajmFarqli || b.hajmFarqli; }
  a.izoh = nomUla(a.izoh, b.izoh);
  if (b.korilmagan) a.korilmagan = [...(a.korilmagan ?? []), ...b.korilmagan];
};

function birlashtirish(ys: readonly Yozuv[], u: Umumiy): Yozuv[] {
  const out: Yozuv[] = [];
  const kichikYoqiq = u.kichikUlush <= 0.5;
  for (const y of ys) {
    const a = out.at(-1);
    const boglanadi = a && !a.jadvalSarlavhasi && !y.jadvalSarlavhasi && !y.uzilgan && !y.yangi && !a.oldin && !y.oldin;
    if (boglanadi && !maxsus(a) && !(!olchovli(a) && takrorBolimi(a.nom))) {
      const aO = olchovli(a); const yO = olchovli(y);
      if (!y.nom && !y.raqam && !y.kod) {
        // Nomsiz qator: miqdor/birlik keyingi satrga tushgan yoki izoh davomi.
        const bosh = (!toza(y.birlik) || !toza(a.birlik)) && (!toza(y.hajm) || !toza(a.hajm));
        if (a.nom && (yO ? bosh : y.izoh !== '')) { const kop = a.kop; ulash(a, y); a.kop = kop; continue; }
        // Birlashgan nom ostida ikkinchi o'lchov («45 м2» va «2,25 м3»): ish qaysi biri bilan hisoblanadi — noma'lum.
        if (a.nom && toza(y.birlik) && toza(y.hajm) && toza(a.hajm)) a.hajmFarqli = true;
      } else if (y.nom && !maxsus(y) && !y.mustaqil && !(a.raqam && y.raqam)) {
        // «Установка поребрика» / «БР 100.20.8» / «215 м»: marka satri ham nomning davomi.
        const d = (kichikYoqiq ? davomi(a.nom, y.nom) : ochiqNom(a.nom)) || (!olchovli(y) && !olchovli(a) && /^\p{Lu}{1,4}[ -]?\d[\d.\-–xх×/]*$/u.test(y.nom));
        // Nomning davomi: o'lchovsiz qator oldingisiga qo'shiladi.
        if (d && !yO && !y.raqam && a.nom) { ulash(a, y); continue; }
        // Nom boshi yuqorida, o'lchov davomi qatorida. Bir so'zli yakka satr («Кровля») — bo'lim bo'lishi mumkin.
        if (d && yO && !aO && a.nom && (a.raqam || ochiqNom(a.nom) || sozSoni(a.nom) >= 2) && !(a.nom.endsWith(':')) && !(kattaHarfli(a.nom) && !kattaHarfli(y.nom))) { ulash(a, y); continue; }
      }
    }
    out.push({ ...y });
  }
  return out;
}

// ---------------------------------------------------------------- 3. ajratish
const butun = (r: string | null): number | null => (r && /^\d+$/.test(r) ? Number(r) : null);
const OLCHAMLI_RE = /\d\s*(?:мм|см|м|м2|м3|м²|м³|кг|т|км|mm|sm|m|m2|m3|kg|km)(?!\p{L})/u;
const RIM = /^[IVXХ]+$/u;

/** O'lchovsiz, lekin raqamli satr: miqdori yozilmagan ishmi (true) yoki bo'lim sarlavhasimi. */
function raqamliIshmi(ys: readonly Yozuv[], i: number, oldRaqam: string | null, raqamliRoyxat: boolean): boolean {
  const r = ys[i].raqam!;
  if (RIM.test(r) || /^\p{L}$/u.test(r)) return false;
  // Raqamli satr ostida raqamsiz ishlar — bo'lim; lekin ishlarning ko'pi raqamli bo'lsa bu tasodifiy raqamsiz qator.
  let k = i + 1; let raqamsizIsh = false;
  while (k < ys.length && !ys[k].raqam) { if (!raqamliRoyxat && olchovli(ys[k]) && ys[k].nom && !resursBirlik(ys[k])) raqamsizIsh = true; k++; }
  const oxirgi = (x: string) => { const p = x.split('.'); return { ota: p.slice(0, -1).join('.'), n: Number(p.at(-1)) }; };
  const o = oxirgi(r);
  if (k < ys.length) {
    const kr = ys[k].raqam!;
    if (kr.startsWith(`${r}.`) || raqamsizIsh) return false;
    const n = oxirgi(kr);
    return n.ota === o.ota && n.n === o.n + 1;
  }
  if (raqamsizIsh || oldRaqam == null) return false;
  const p = oxirgi(oldRaqam);
  return p.ota === o.ota && o.n === p.n + 1;
}
/** Oldingi qatorning qismi: «в том числе», «из них», «shu jumladan». */
const ICHIDA_RE = /^\(?(?:в\s+т(?:ом\s+числе|\.\s?ч)|из\s+н(?:их|ее)|shu\s+jumladan|jumladan|shundan|шу\s+жумладан|жумладан|шундан)(?!\p{L})/u;
/** «Кладка стен, всего», «Штукатурка — итого»: qismlari ostida alohida yozilgan bo'lishi mumkin. */
const JAMI_DUM = /(?:^|[\s,;(–—-])(?:всего|итого|jami|жами|hammasi|ҳаммаси)\s*[):.,]?$/u;
const birlikKaliti = (x: RoyxatIshi): string => { const b = birlikOl(x.birlik); return b ? `${b.birlik}*${b.koef}` : x.birlik ?? ''; };
const resursBirlik = (y: Yozuv): boolean => mehnatBirligimi(y.birlik) || mashinaBirligimi(y.birlik);

function ajrat(ys: readonly Yozuv[], u: Umumiy): Pick<RoyxatNatija, 'ishlar' | 'otkazilgan'> {
  const ishlar: RoyxatIshi[] = []; const otkazilgan: OtkazilganSatr[] = [];
  const tashla = (y: Yozuv, sabab: OtkazilganSatr['sabab']) => { otkazilgan.push({ matn: y.matn, sabab, manba: y.manba }); };
  // «Keyinda ish bormi» — sarlavha va yakuniy izohni farqlash uchun.
  const keyinIsh: boolean[] = Array(ys.length).fill(false) as boolean[];
  for (let i = ys.length - 2; i >= 0; i--) keyinIsh[i] = !ys[i + 1].yangi && (keyinIsh[i + 1] || (olchovli(ys[i + 1]) && ys[i + 1].nom !== ''));
  let bolim = '', ustIzoh = ''; let oldRaqam: string | null = null;
  /** Joriy ish shifrlimi va uning resurs satrlari ketyaptimi. */
  let otaKod: string | null = null; let resursda = false;
  // «Jami» qator va uning qismlari: `belgi` — «в том числе» yozilgan (qismlar shubhali), aks holda qismlar yig'indisi jamiga teng chiqsa.
  let jami: { i: number; qoldi: number; birlik: string; belgi: boolean; qismlar: number[] } | null = null;
  const jamiBoshla = (i: number, belgi: boolean) => { const x = ishlar[i]; jami = x?.hajm != null ? { i, qoldi: Number(x.hajm), birlik: birlikKaliti(x), belgi, qismlar: [] } : null; };
  /** «- наружные», «• …»: oldingi qatorning qismi bo'lishi mumkin. */
  const chiziqli = new Set<string>();
  const ichida = (i: number, ...birga: number[]) => ichidaGuruhla(ishlar, [i, ...birga]);
  const jamiTekshir = (i: number) => {
    const x = ishlar[i], j = jami;
    if (ICHIDA_RE.test(soz(x.nom))) { if (!j?.belgi && i > 0) jamiBoshla(i - 1, true); ichida(i, ...(i > 0 ? [jami?.i ?? i - 1] : [])); }
    else if (JAMI_DUM.test(soz(x.nom))) return jamiBoshla(i, false);
    if (!jami || jami.i === i) return;
    // «в том числе» qismlari raqamsiz ketayotgan edi, raqamli qator esa yangi ish.
    if (x.raqam && jami.qismlar.length && !ishlar[jami.qismlar.at(-1)!].raqam) { jami = null; return; }
    const h = x.hajm == null ? NaN : Number(x.hajm), chet = jami.qoldi * 0.005 + 1e-6;
    if (birlikKaliti(x) !== jami.birlik || !(h <= jami.qoldi + chet)) { jami = null; return; }
    jami.qoldi -= h; jami.qismlar.push(i);
    const tugadi = Math.abs(jami.qoldi) <= Math.max(1e-6, Number(ishlar[jami.i].hajm) * 0.005);
    if (jami.belgi || tugadi) ichida(jami.i, ...jami.qismlar);
    if (tugadi) jami = null;
  };

  ys.forEach((y, i) => {
    if (y.yangi) { ustIzoh = ''; bolim = ''; oldRaqam = null; otaKod = null; resursda = false; }
    if (y.jadvalSarlavhasi) return tashla(y, 'SARLAVHA');
    const s = soz(y.nom);
    const h = hajmOqi(y.hajm);
    const birlikBor = birlikTanildimi(y.birlik) || birlikTanildimi(h.birlik);
    const haqiqiy = birlikBor || h.hajm != null; // o'lchov ustunlarida chindan o'lchov bor
    if (JAMI_RE.test(s)) { resursda = false; return tashla(y, 'JAMI'); }
    if (!y.nom || harfSoni(y.nom) === 0) return tashla(y, SANA_RE.test(y.matn) || (!olchovli(y) && y.uzilgan && BET_RE.test(y.matn)) ? 'IZOH' : 'TANILMADI');

    if (h.hajm == null && !toza(y.birlik) && izohMasshtabi(y.matn)) return tashla(y, 'IZOH');
    // «Земляные работы, 1000 м3» — miqdorsiz va raqamsiz: masshtabi yozilgan bo'lim.
    const bolimBirligi = h.hajm == null && !y.raqam && !y.kod && !toza(y.hajm) && keyinIsh[i] ? birlikOl(toza(y.birlik) || nomdanBirlik(y.nom)?.birlik) : null;
    if (bolimBirligi && bolimBirligi.koef !== '1') { bolim = toza(y.birlik) ? `${nomTozala(y.nom)} (${toza(y.birlik)})` : nomTozala(y.nom); resursda = false; otaKod = null; return tashla(y, 'SARLAVHA'); }
    if ((haqiqiy && binoTavsifi(y.matn)) || (masshtabIzohimi(y.matn) && /^10+$/.test(h.hajm ?? '10'))) return tashla(y, 'IZOH');
    if (haqiqiy || (olchovli(y) && y.raqam && !IZOH_RE.test(s))) {
      if (y.oldin && (y.birKatak || !(birlikBor && h.hajm != null) || umumiyKoef(y.matn) || takrorIzohi(y.matn))) return tashla(y, 'IZOH');
      const mehnat = mehnatBirligimi(y.birlik) || /^(?:затраты труда|труд рабочих|mehnat sarfi|меҳнат сарфи)/u.test(s);
      const keyingiRaqam = y.raqam != null && (oldRaqam == null || butun(y.raqam) === (butun(oldRaqam) ?? -2) + 1);
      const shifrliOta = ishKodimi(otaKod);
      if (y.resursJadvali || mehnat || (mashinaBirligimi(y.birlik) && !ishKodimi(y.kod) && (shifrliOta || resursda || !keyingiRaqam) && (shifrliOta || resursda))
        || (resursKodimi(y.kod) && shifrliOta && !(/перевоз|автовоз|tashish|ташиш/u.test(s) && birlikOl(y.birlik)?.birlik === 'т')) || (shifrliOta && !y.kod && !keyingiRaqam && ((resursda && !y.raqam) || (y.raqam != null && oldRaqam != null && y.raqam.startsWith(`${oldRaqam}.`))))) {
        resursda = true; return tashla(y, 'RESURS');
      }
      resursda = false; otaKod = y.kod;
      if (y.raqam) oldRaqam = y.raqam;
      ishlar.push(ishQil(y, `r${ishlar.length + 1}`, bolim));
      if (y.birKatak) ustIzoh = y.matn.slice(0, 240); else if (ustIzoh) izohQosh(ishlar.at(-1)!, ustIzoh);
      if (/^(?:[^|]{0,6}\|\s*)?[-–—•*·▪]/u.test(y.matn) || /^[-–—•*·▪]/u.test(y.nom)) chiziqli.add(ishlar.at(-1)!.id);
      return jamiTekshir(ishlar.length - 1);
    }
    if (ICHIDA_RE.test(s) && ishlar.length) jamiBoshla(ishlar.length - 1, true);
    const sarlavha = () => { ustIzoh = ''; bolim = nomTozala(y.nom); resursda = false; otaKod = null; tashla(y, 'SARLAVHA'); };
    if (y.oldin) return BOLIM_RE.test(s) ? sarlavha() : tashla(y, 'IZOH');
    if (ustunTuri(y.nom) === 'nom' && sozSoni(y.nom) <= 4 && !hajmShubhasi(y.nom)) return tashla(y, 'SARLAVHA');
    if (IZOH_RE.test(s) || SANA_RE.test(s) || /_{3,}/.test(y.matn)) return tashla(y, 'IZOH');
    if (BOLIM_RE.test(s)) return sarlavha();
    if (olchovli(y)) return tashla(y, 'TANILMADI');
    if (kattaHarfli(y.nom) && u.kattaUlush < 0.5 && !y.raqam && keyinIsh[i]) return sarlavha();
    // O'lchami yozilgan yakka satr («… толщиной 50 мм») bo'lim nomi emas — miqdori yozilmagan ish.
    if ((y.raqam && raqamliIshmi(ys, i, oldRaqam, u.raqamliUlush > 0.6)) || (!y.raqam && (keyinIsh[i] || (y.manba.tur === 'matn' && ishlar.length > 0)) && OLCHAMLI_RE.test(s) && sozSoni(s) >= 3)) {
      oldRaqam = y.raqam ?? oldRaqam; otaKod = y.kod; resursda = false;
      return void ishlar.push(ishQil(y, `r${ishlar.length + 1}`, bolim));
    }
    if (keyinIsh[i] && y.nom.length <= 160) return sarlavha();
    return tashla(y, 'IZOH');
  });
  // «В п.3 было 120, стало 140»: izohda raqami aytilgan qator so'raladi.
  for (const o of otkazilgan) if (o.sabab !== 'JAMI' && o.sabab !== 'RESURS') for (const m of soz(o.matn).matchAll(/(?<!\p{L})(?:п\.?|пункт\p{L}*|поз\p{L}*\.?|строк\p{L}*)\s*№?\s*(\d+(?:\.\d+)*)|(\d+)\s*-?\s*(?:band|банд|punkt|пункт|qator|қатор)/gu)) { const j = ishlar.findIndex(x => x.raqam === (m[1] ?? m[2])); if (j >= 0 && /было|стало|измен|исправ|читать|вместо|отмен|исключ|не |emas|эмас|bekor|бекор|o'zgar|ўзгар/u.test(soz(o.matn))) ichida(j); }
  ichidaBelgila(ishlar, chiziqli, otkazilgan.some(o => nusxaIzohi(o.matn)) || ishlar.some(x => nusxaVaraq(x.manba.varaq ?? '')));
  return { ishlar, otkazilgan };
}

const izohQosh = (x: RoyxatIshi, matn: string): void => { if (x.hajm != null && !x.hajmIzohlari?.includes(matn)) x.hajmIzohlari = [...(x.hajmIzohlari ?? []), matn]; };
const JAMI_SOZLARI = /(?<!\p{L})(?:всего|итого|jami|жами|hammasi|ҳаммаси|общ\p{L}*|umumiy|умумий)(?!\p{L})/gu;
const nomKaliti = (s: string): string => soz(s).replace(JAMI_SOZLARI, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Ish turi so'zlari: jami va qismini tasodifan teng chiqqan boshqa ishdan ajratish uchun. */
const AMAL = /(?<!\p{L})(армир|устр|монт|демонт|разб|окрас|покрас|штукат|шпа[тк]л|грунт|клад|стяж|вырав|styaj|tekisl|текисл|облиц|уклад|установ|прокл|утеп|гидро|пароиз|засып|разраб|бетонир|оклей|замен|ремонт|очист|вывоз|suv[ao]|bo'ya|terish|yotqiz|o'rnat|quy|sok|buz|almasht|gruntov|shpak|сув[ао]|бўя|териш|ётқиз|ўрнат|қуй|соқ|буз|алмашт|грунтов|шпак)/gu;
/** Asos qatlami («Стяжка» = линолеум + кафель maydoni): qoplama materiallari uning qismi bo'lolmaydi. */
const ASOS_AMAL = /^(?:стяж|вырав|грунт|гидро|пароиз|утеп|окрас|покрас|bo'ya|бўя|штукат|шпа|suvoq|suv|сувоқ|сув|gruntov|грунтов|shpak|шпак|styaj|tekisl|текисл)/u;
const QOPLAMA = /линолеум|кафел|плитк|керамогран|ламинат|паркет|ковр|ковролин|(?<!\p{L})обо[ийе]|linoleum|kafel|plitka|laminat|keramogranit|parket|gilam|oboy|гулқоғоз|gulqog'oz/u;
const amallar = (s: string): string[] => [...soz(s).matchAll(AMAL)].map(m => m[1]);
/** Qatorlar boshqa-boshqa ish ekani nomidan ko'rinib turibdimi. */
const boshqaIsh = (jami: string, qism: string): boolean => { const a = amallar(jami), b = amallar(qism); return a.length > 0 && (b.length > 0 || (QOPLAMA.test(soz(qism)) && a.some(x => ASOS_AMAL.test(x)))) && !b.some(x => a.includes(x)); };
const boshSoz = (s: string): string => (/\p{L}{4,}/u.exec(soz(s))?.[0] ?? '').slice(0, 5);
/** Ish nomi emas, faqat aniqlovchi («наружных», «внутренняя», «tashqi»): yuqoridagi yoki pastdagi jami qatorning qismi bo'lishi mumkin. */
const aniqlovchi = (s: string): boolean => /^(?:\p{L}{3,}(?:ых|их|ая|яя|ое|ее|ые|ие|ый|ий|ой)|tashqi|ichki|ташқи|ички)(?!\p{L})/u.test(soz(s));
/** Birga hal qilinadigan qatorlar bitta guruh: «jami» olinsa qismlari chiqadi yoki aksincha. Guruhlar kesishsa, qo'shiladi. */
function ichidaGuruhla(ishlar: RoyxatIshi[], idx: readonly number[]): void {
  const eski = new Set(idx.flatMap(j => ishlar[j].ichidaGuruh ?? [])), g = [...eski][0] ?? ishlar[idx[0]].id;
  for (const x of ishlar) if (x.ichidaGuruh && eski.has(x.ichidaGuruh)) x.ichidaGuruh = g;
  for (const j of idx) { ishlar[j].ichidaGuruh = g; if (!ishlar[j].ogoh.includes('ICHIDA')) ishlar[j].ogoh.push('ICHIDA'); }
}
/**
 * Jami va uning qismlari ikkalasi ham ish bo'lib o'tsa hajm ikki marta sanaladi. Uch belgi: raqam («1» → «1.1», «1а»), chiziqcha («- наружные»),
 * yig'indi (ketma-ket qatorlar yig'indisi shu qatorga teng, ishi bir xil yoki qismlari faqat aniqlovchi). Faqat bir o'lchamdagi birliklar.
 */
function ichidaBelgila(ishlar: RoyxatIshi[], chiziqli: ReadonlySet<string>, nusxali: boolean): void {
  const q = ishlar.map(x => { const b = birlikOl(x.birlik); return { x, b: b?.birlik ?? null, n: x.hajm == null || !b ? null : Number(x.hajm) * Number(b.koef) }; });
  const belgila = (...i: number[]) => ichidaGuruhla(ishlar, i);
  // Yig'ma jadval yoki oxiridagi «всего»: bir xil nomli qatorlardan birining hajmi qolganlarining yig'indisiga teng.
  const guruh = new Map<string, number[]>();
  q.forEach(({ x, b, n }, i) => { if (n != null) { const k = `${nomKaliti(x.nom)}|${b}`; guruh.set(k, [...(guruh.get(k) ?? []), i]); } });
  for (const g of guruh.values()) {
    if (g.length < 2) continue;
    const s = g.reduce((a, i) => a + q[i].n!, 0);
    if (nusxali || (g.length > 2 && g.some(i => Math.abs(s - 2 * q[i].n!) <= s * 1e-3)) || (g.length === 2 && g.some(i => JAMI_DUM.test(soz(ishlar[i].nom))))) belgila(...g);
  }
  // «минус окна 38 м2»: shu bo'limda undan oldingi, o'sha birlikdagi hamma ishdan ayirilishi mumkin (suvoq ham, shpaklyovka ham).
  q.forEach(({ x }, i) => { if (ayirmaNomi(x.nom)) belgila(i, ...q.flatMap((y, j) => (j < i && y.b === q[i].b && y.x.bolim === x.bolim && y.x.manba.varaq === x.manba.varaq ? [j] : []))); if (chiqarilganBolim(x.bolim)) belgila(i); });
  // «Ой, штукатурка не 450, а 540»: tuzatuvchi qator ham, u tuzatgan ish ham (nomi o'xshashi, bo'lmasa oldingisi) so'raladi.
  const ozaklar = (s: string): string[] => [...nomKaliti(s).matchAll(/\p{L}{4,}/gu)].map(m => m[0].slice(0, 5));
  q.forEach(({ x }, i) => {
    if (!tuzatishmi(x.nom)) return;
    const band = [...soz(x.nom).matchAll(/(?:п\.|пункт\p{L}*|поз\p{L}*\.?|№)\s*(\d+(?:\.\d+)*)/gu)].flatMap(m => { const j = ishlar.findIndex(y => y.raqam === m[1]); return j >= 0 && j !== i ? [j] : []; });
    if (band.length) return belgila(i, ...band);
    const a = ozaklar(x.nom), oxshash = q.flatMap((y, j) => (j !== i && ozaklar(y.x.nom).some(o => a.includes(o)) ? [j] : []));
    belgila(i, ...(oxshash.length ? oxshash : i ? [i - 1] : []));
  });
  // «пункт 2 убрать, заказчик сам делает» boshqa qatorga yopishgan bo'lsa ham, raqami aytilgan ish so'raladi.
  ishlar.forEach((x, i) => { for (const z of x.hajmIzohlari ?? []) for (const m of soz(z).matchAll(/(?:(?<!\p{L})п\.|пункт\p{L}*|поз\p{L}*\.?)\s*№?\s*(\d+(?:\.\d+)*)|(\d+)\s*-?\s*(?:band|банд)/gu)) { const j = ishlar.findIndex(y => y.raqam === (m[1] ?? m[2]) && y.manba.varaq === x.manba.varaq); if (j >= 0 && j !== i) izohQosh(ishlar[j], z); } });
  // Yozishmada bir xil ish va birlik, hajmi boshqa: keyingisi oldingisini tuzatgan bo'lishi mumkin («Suvoq 120», «Suvoq 140»).
  q.forEach(({ x, b, n }, i) => { if (n == null || x.manba.tur !== 'matn') return; for (let j = i + 1; j < q.length; j++) if (q[j].b === b && q[j].n != null && q[j].n !== n && q[j].x.bolim === x.bolim && nomKaliti(q[j].x.nom) === nomKaliti(x.nom)) belgila(i, j); });
  // «Арматура d12 | т | 4850» yonida «Арматура d10 | кг | 2310»: birlik adashgan bo'lishi mumkin. `n` bir xil asosda emas, xom son solishtiriladi.
  q.forEach(({ x, b }, i) => { if (b !== 'т' || x.hajm == null) return; const s = boshSoz(x.nom); if (s && q.some((y, j) => j !== i && y.b === 'кг' && y.x.hajm != null && boshSoz(y.x.nom) === s && Number(x.hajm) >= Number(y.x.hajm) / 5)) izohQosh(x, t('Shunday ish yonida kg bilan yozilgan: birligi adashmaganmi?')); });
  // Matndagi birinchi satr belgisiz, qolgan hammasi raqamli yoki chiziqchali («Ремонт дороги 2,4 км»): ro'yxat nomi bo'lishi mumkin.
  const km = (x: RoyxatIshi) => /^(?:км|km)/iu.test(x.birlik ?? '');
  if (q.length > 2 && q.every(({ x }) => x.manba.tur === 'matn') && (q.every(({ x }, i) => (i === 0) !== (!!x.raqam || chiziqli.has(x.id))) || q.every(({ x }, i) => (i === 0) === km(x)))) izohQosh(ishlar[0], t('Birinchi satr ro‘yxat nomi bo‘lishi mumkin: {s}', { s: ishlar[0].nom }));
  // Yozishmada «всё это умножить на 4», «Shunaqa xona 4 ta»: faqat o'zi yopishgan qatorga emas, undan oldingi hammasiga tegishli bo'lishi mumkin.
  q.forEach(({ x }, i) => {
    if (x.manba.tur !== 'matn') return;
    const gap = [...(x.hajmIzohlari ?? []).filter(hammagaTegishli), ...(takroriy(x.nom) ? [x.asl?.hajm || x.nom] : [])];
    if (takroriy(x.nom)) belgila(i);
    for (const z of gap) for (let j = 0; j < i; j++) izohQosh(ishlar[j], z.slice(0, 240));
  });
  q.forEach(({ x }, i) => { if (namunami(x.nom) || namunami(x.manba.varaq ?? '')) belgila(i); });
  // «взамен п.1», «вместо поз. 3»: almashtirgan qator ham, almashtirilgani ham so'raladi.
  q.forEach(({ x }, i) => {
    const m = /(?:взамен|вместо|отмен\p{L}*|замен\p{L}* на|o'rniga|ўрнига)[^\d]{0,12}(\d+(?:\.\d+)*)|(\d+)-?\s?(?:band|банд|qator|қатор|п\.?|поз\p{L}*)\s*(?:o'rniga|ўрнига|bekor|бекор)/u.exec(soz(`${x.nom} ${x.izoh ?? ''}`)), n = m?.[1] ?? m?.[2];
    const j = n ? ishlar.findIndex((y, z) => z !== i && y.raqam === n && y.manba.varaq === x.manba.varaq) : -1;
    if (j >= 0) belgila(i, j);
  });
  // «2 | Стяжка | 90» va «2 (ред. 2) | Стяжка | 96»: bir raqamli ikki qator — biri ikkinchisining tahriri bo'lishi mumkin.
  q.forEach(({ x }, i) => { if (!x.raqam || !x.hajmIzohlari?.some(z => z.startsWith('№: '))) return; const g = q.flatMap((y, j) => (j !== i && y.x.raqam === x.raqam && y.x.manba.varaq === x.manba.varaq ? [j] : [])); belgila(i, ...g); });
  // Raqamli ro'yxatda raqamsiz qator («Полы 2 этажа | м2 | 430») va ostidagi ishning hajmi bir xil: sarlavhaning o'lchami bo'lishi mumkin.
  q.forEach(({ x, b, n }, i) => { const y = q[i + 1]; if (n != null && !x.raqam && y?.x.raqam && y.x.manba.varaq === x.manba.varaq && y.b === b && y.n === n && !amallar(x.nom).length) belgila(i, i + 1); });
  // «или Покрытие из гранита»: oldingi ish o'rniga.
  q.forEach(({ x }, i) => { if (/^(?:или|либо|yoki|ёки|еки)(?!\p{L})/u.test(soz(x.nom))) belgila(i, ...(i ? [i - 1] : [])); });
  // «Вариант А / Вариант Б»: faqat bittasi bajariladi.
  const variantlar = q.flatMap(({ x }, i) => (variantmi(x.nom) || variantmi(x.bolim) || variantmi(x.manba.varaq ?? '') ? [i] : []));
  if (variantlar.length) belgila(...variantlar);
  // «в комплекте: петли, замок»: butlovchilar ishning ichida, keyingi raqamli ish yoki bo'limgacha.
  let komplekt = false, ega = -1;
  q.forEach(({ x }, i) => {
    if (i && (x.raqam || x.bolim !== ishlar[i - 1].bolim)) komplekt = false;
    const s = soz(x.nom), bosh = /^[-–—(\s]*(?:в комплекте|в составе|комплектация|to'plamda|тўпламда|komplektda)/u.test(s);
    if (bosh) { komplekt = true; ega = i; }
    if (komplekt) belgila(i, ...(ega >= 0 && ega !== i ? [ega] : []));
    if (/(?:в комплекте|в составе|комплектация|komplektda)\s*:?$/u.test(s)) komplekt = true;
  });
  // Bir bo'limda nomi, birligi va hajmi aynan bir xil ikki qator — ro'yxat ikki marta qo'yilgan bo'lishi mumkin.
  const aynan = new Map<string, number>();
  q.forEach(({ x, b, n }, i) => { if (n == null) return; const k = `${x.manba.varaq ?? ''}|${x.bolim}|${soz(x.nom)}|${soz(x.izoh)}|${b}|${n}`; if (aynan.has(k)) belgila(aynan.get(k)!, i); else aynan.set(k, i); });
  const joyi = (i: number) => `${ishlar[i].manba.varaq ?? ''}|${ishlar[i].bolim}`;
  // Bir xil ro'yxat ikki varaqda: hamma ishining nomi, birligi va hajmi aynan bir xil.
  const varaq = new Map<string, number[]>();
  ishlar.forEach((x, i) => { const k = x.manba.varaq ?? ''; varaq.set(k, [...(varaq.get(k) ?? []), i]); });
  const izi = (i: number) => `${nomKaliti(ishlar[i].nom)}|${q[i].b}|${q[i].n}`, varaqlar = [...varaq.values()];
  varaqlar.forEach((a, k) => { for (const b of varaqlar.slice(k + 1)) { const iz = new Map(a.map(i => [izi(i), i])), juft = b.filter(i => iz.has(izi(i))); if (juft.length && juft.length >= Math.min(a.length, b.length) * 0.8) for (const i of juft) belgila(iz.get(izi(i))!, i); } });
  // Jadval boshqa tilda yana bir marta yozilgan: birlik va hajmlar ketma-ketligi bir xil, yozuvi esa boshqa.
  const kir = (i: number) => /[а-я]/iu.test(ishlar[i].nom), lot = (i: number) => /[a-z]{4}/iu.test(ishlar[i].nom) && !kir(i), teng = (i: number, j: number) => q[i].n != null && q[i].b === q[j].b && q[i].n === q[j].n && ((kir(i) && lot(j)) || (lot(i) && kir(j)));
  for (let i = 0; i < q.length; i++) for (let j = i + 2; j < q.length; j++) {
    let m = 0; while (i + m < j && j + m < q.length && teng(i + m, j + m)) m++;
    if (m >= 2 && new Set(Array.from({ length: m }, (_, a) => q[i + a].n)).size > 1) for (let a = 0; a < m; a++) belgila(i + a, j + a);
  }
  // Boshqa varaqdagi yoki uzoqdagi yig'ma qator: «Стяжка всего 278» = 140 + 138. Yig'ma varaqdagi har qator so'raladi.
  q.forEach(({ x, b, n }, i) => {
    const yigma = varaqlar.length > 1 && /(?<!\p{L})(?:свод|сводн|итог|общ(?:ий|ая|ее)|svod|jami|umumiy|жами|умумий)/u.test(soz(x.manba.varaq ?? ''));
    if (n == null || !(yigma || JAMI_DUM.test(soz(x.nom)))) return;
    const g = q.flatMap((y, j) => (j !== i && y.b === b && y.n != null && boshSoz(y.x.nom) === boshSoz(x.nom) && (!yigma || y.x.manba.varaq !== x.manba.varaq) ? [j] : []));
    if (yigma || (g.length && Math.abs(g.reduce((a, j) => a + q[j].n!, 0) - n) <= n * 0.01)) belgila(i, ...g);
  });
  // Ikki varaqda ishlarning ko'pi bir xil, varaq nomi esa qavat yoki blok demaydi («Лист1», «Лист2»): biri ikkinchisining yangi tahriri bo'lishi mumkin.
  const joyVaraq = (v: string) => /этаж|эт\.?(?!\p{L})|qavat|қават|секц|seksiya|блок|blok|корпус|korpus|подъезд|podyezd|кварт|xonadon|участ|uchast|(?<!\p{L})(?:дом|uy|уй|кв|каб|лот|lot|зд|ось|оси)|здани|bino|бино|объект|obyekt|подвал|кровл|фасад/u.test(soz(v));
  varaqlar.forEach((a, k) => { for (const c of varaqlar.slice(k + 1)) {
    if (joyVaraq(ishlar[a[0]].manba.varaq ?? '') && joyVaraq(ishlar[c[0]].manba.varaq ?? '')) continue;
    const kal = (i: number) => `${nomKaliti(ishlar[i].nom)}|${q[i].b}`, nom = new Map(a.map(i => [kal(i), i])), juft = c.filter(i => nom.has(kal(i)));
    if (juft.length > 1 && juft.length >= Math.min(a.length, c.length) * 0.6) for (const i of juft) belgila(nom.get(kal(i))!, i);
  } });
  // «Кладка, всего» yonida shu birlikdagi kichikroq qator: yaxlitlash sabab yig'indi aniq chiqmasa ham qismi bo'lishi mumkin.
  q.forEach(({ x, b, n }, i) => {
    if (n == null || !JAMI_DUM.test(soz(x.nom))) return;
    for (const yon of [1, -1]) {
      const g: number[] = []; let s = 0;
      for (let j = i + yon; j >= 0 && j < q.length && joyi(j) === joyi(i) && q[j].b === b && q[j].n != null && s + q[j].n! <= n * 1.05; j += yon) { s += q[j].n!; g.push(j); }
      if (s >= n * 0.95) return belgila(i, ...g);
    }
  });
  // «Umumiy pol yuzasi», «Штукатурка (сумма)»: oldingi qatorlardan bir nechtasining yig'indisi (oradagi boshqa birlikdagi ishlar hisobga olinmaydi).
  q.forEach(({ x, b, n }, i) => {
    if (n == null || !/^(?:общ(?:ая|ий|ее|ие) |umumiy|умумий)|(?<!\p{L})(?:сумма|всего|итого|jami|жами|yig'indi\p{L}*|йиғинди\p{L}*)(?!\p{L})/u.test(soz(x.nom))) return;
    const oldin: number[] = [];
    for (let j = i - 1; j >= 0 && ishlar[j].manba.varaq === x.manba.varaq; j--) if (q[j].b === b && q[j].n != null) oldin.push(j);
    for (let a = 0; a < oldin.length; a++) { let s = 0; for (let z = a; z < oldin.length && s < n * 0.999; z++) { s += q[oldin[z]].n!; if (Math.abs(s - n) <= n * 1e-3) return belgila(i, ...oldin.slice(a, z + 1)); } }
  });
  q.forEach(({ x, b, n }, i) => {
    if (n == null) return;
    const bola: number[] = [];
    for (let j = i + 1; j < q.length && q[j].x.manba.varaq === x.manba.varaq; j++) {
      const r = q[j].x.raqam, ota = x.raqam;
      const raqamli = !!ota && !!r && ((r.startsWith(ota) && /^(?:[.\-/]\d|\p{L})/u.test(r.slice(ota.length))) || (/^\d/.test(ota) && /^\p{L}$/u.test(r) && !RIM.test(r)));
      const chiziq = !r && chiziqli.has(q[j].x.id) && !chiziqli.has(x.id);
      if (!raqamli && !chiziq) break;
      if (q[j].b === b) bola.push(j);
    }
    if (bola.length) belgila(i, ...bola);
    for (const yon of [-1, 1]) {
      let s = 0; const qism: number[] = [];
      for (let j = i + yon; j >= 0 && j < q.length && joyi(j) === joyi(i) && q[j].b === b && q[j].n != null && s < n * 0.999; j += yon) { s += q[j].n!; qism.push(j); }
      if (Math.abs(s - n) > n * 1e-3 || !qism.length) continue;
      // Bitta qism — faqat «всего / общий» so'zi bilan. Donalab sanaladigan ishlarda (2 + 4 = 6) tasodif ko'p, nomi ham o'xshashi shart.
      const jamiSoz = JAMI_DUM.test(soz(x.nom)) || /^(?:общ|umumiy|умумий)/u.test(soz(x.nom));
      if (jamiSoz || (qism.length > 1 && ((b !== 'шт' && b !== 'компл' && !qism.every(j => boshqaIsh(x.nom, q[j].x.nom))) || qism.every(j => boshSoz(q[j].x.nom) === boshSoz(x.nom) || aniqlovchi(q[j].x.nom))))) belgila(i, ...qism);
    }
  });
}

function masshtabSavoli(k: NonNullable<RoyxatIshi['kopaytma']>, hajm: string): HajmSavoli {
  return { tur: 'MASSHTAB', javoblar: [{ nom: t('Yozilganidek, ko‘paytirilmaydi'), hajm }, ...(k.koef != null ? [k.koef] : bolimTakrori(k.matn) ? [] : [100, 1000]).map(x => ({ nom: `× ${x}`, hajm: `${hajm}*${x}` }))] };
}

/** «2500х3000х200» м3 (mm), «2,5х3» м3, «2,5х3х0,2» м2: o'lchamlar soni birlikka to'g'ri kelmaydi. «*» — oddiy hisob («4*2,5*3»), unda faqat м3 tekshiriladi. */
function olchamXato(s: string, birlik: string): boolean {
  if (!/^м[23]?$/.test(birlik)) return false;
  return s.split('=')[0].split('+').some(q => {
    const x = q.split(/[xхXХ×*]/).map(a => Number(a.replace(/[^\d.,]/g, '').replace(',', '.'))).filter(a => a > 0);
    if (x.length < 2) return false;
    return (/[xхXХ×]/.test(q) && ((birlik === 'м3' && x.length !== 3) || (birlik === 'м2' && x.length !== 2))) || (birlik !== 'м' && x.filter(a => a >= 100).length > 1);
  });
}

/** Umumiy qoida: qatorda ikkinchi son, birlik yoki takror soni ham o'qilishi mumkin bo'lsa, o'qigich tanlamaydi, so'raydi. */
function muqobillar(nom: string, birlik: string): Array<string | null> {
  const n = muqobilSon(normaYozuvisiz(nom)), b = birlik ? muqobilBirlik(nom, birlik) : null;
  return [n && t('Nomdagi yozuv hajmni o‘zgartirishi mumkin: {s}', { s: n }), b && t('Nomda boshqa birlik yozilgan: {s}', { s: b })];
}
function ishQil(y: Yozuv, id: string, bolim: string): RoyxatIshi {
  const h = hajmOqi(y.hajm);
  const ogoh: RoyxatOgohi[] = [];
  let nom = nomTozala(y.nom);
  // Miqdor yonida yozilgan birlik shu songa tegishli — birlik ustunidan ustun.
  let birlik = h.birlik ?? (toza(y.birlik) || null);
  if (!birlik) { const n = nomdanBirlik(nom); if (n) { nom = n.nom; birlik = n.birlik; } }
  let noaniq = h.noaniq || y.hajmFarqli || faqatQism(nom) || obyektOlchami(nom);
  const ob = birlikOl(h.birlik), ub = birlikOl(y.birlik);
  if (ob && ub && (ob.birlik !== ub.birlik || ob.koef !== ub.koef)) noaniq = true;
  if (h.birlik && toza(y.birlik)) {
    const a = birlikAsoslari(soz(h.birlik)); const b = birlikAsoslari(soz(y.birlik));
    if (a.size && b.size && ![...a].some(x => b.has(x))) noaniq = true;
  }
  // «860 x 1,1»: zaxira koeffitsienti bo'lishi mumkin.
  const zaxira = /^(\d+(?:[.,]\d+)?)\s*[*xхXХ×]\s*1[.,][0-3]\d?$/.exec(toza(y.hajm));
  if (zaxira && Number(zaxira[1].replace(',', '.')) >= 50) noaniq = true;
  if (h.hajm != null && olchamXato(toza(y.hajm), birlikOl(birlik)?.birlik ?? '')) noaniq = true;
  if (y.kopaytma) ogoh.push('KOPAYTMA');
  // «1000 шт | 2500»: birlik ko'paytuvchisidan katta butun son allaqachon natural o'lchovda yozilgan bo'lishi mumkin.
  const bk = birlikOl(birlik), kn = Number(bk?.koef ?? 1), hn = Number(h.hajm ?? 0);
  if (h.hajm != null && kn >= 100 && hn >= kn && Number.isInteger(hn) && !y.kopaytma) savolQosh(y, 'MASSHTAB', [{ nom: t('Birlikdagidek: {k} × {b}', { k: kn, b: bk!.birlik }), hajm: h.hajm }, { nom: t('Son {b} da yozilgan', { b: bk!.birlik }), hajm: String(Number((hn / kn).toFixed(9))) }]);
  // Bitta, butun ustunga tegishli savol birga hal qilinadi; bir nechta savol yoki qatorning o'zidagi g'alatilik — alohida.
  const savollar = [...(y.savol ?? []), ...(y.kopaytma && h.hajm != null ? [masshtabSavoli(y.kopaytma, h.hajm)] : [])];
  const hajmSavoli = !noaniq && savollar.length === 1 ? savollar[0] : null;
  // Butun buyum kasr bo'lmaydi: «3.12 шт анкера» — 3-band, 12 dona bo'lishi mumkin.
  const sb = birlikOl(birlik);
  if (h.hajm != null && sb && (sb.birlik === 'шт' || sb.birlik === 'компл') && Math.abs(Number(h.hajm) * Number(sb.koef) - Math.round(Number(h.hajm) * Number(sb.koef))) > 1e-6) noaniq = true;
  // Nomdagi (yoki unga qo'shilgan satrdagi) hisob natijasi.
  if (h.hajm != null && /=\s*[\d(]/.test(nom) && !/(?<!\p{L})[hнlрsdbδt] ?=/iu.test(nom) && hisobZid(nom, Number(h.hajm), Number(sb?.koef ?? 1))) noaniq = true;
  if (y.savol?.length) noaniq = true;
  if (noaniq) ogoh.push('HAJM_NOANIQ'); else if (h.hajm == null) ogoh.push('HAJM_YOQ');
  if (!birlik) ogoh.push('BIRLIK_YOQ'); else if (!birlikTanildimi(birlik)) ogoh.push('BIRLIK_NOMALUM');
  if (harfSoni(nom) < 6) ogoh.push('NOM_QISQA');
  if (y.kop) ogoh.push('KOP_QATORLI');
  const hajmIzohlari = h.hajm == null ? [] : [...new Set([...(y.korilmagan ?? []), ...[ikkiTomon(`${nom} ${y.birlik} ${y.ustunNomi ?? ''}`), foizli(nom), sb && birlikZid(nom, sb.birlik) ? t('Birlik bu ishga to‘g‘ri kelmasligi mumkin') : null,
    nomdagiDona(nom, Number(h.hajm) * Number(sb?.koef ?? 1), sb?.birlik ?? ''), ...muqobillar(nom, sb?.birlik ?? '')].filter((x): x is string => !!x)])];
  return { id, raqam: y.raqam, bolim, nom, birlik, hajm: h.hajm, kod: y.kod, izoh: y.izoh || null, manba: y.manba, ogoh, ...(y.kopaytma ? { kopaytma: y.kopaytma } : {}), ...(hajmSavoli ? { hajmSavoli } : {}), ...(hajmIzohlari.length ? { hajmIzohlari } : {}),
    asl: { hajm: (y.manba.tur === 'matn' && !y.ustunNomi ? y.matn : toza(y.hajm)).slice(0, 160), birlik: toza(y.birlik), ustun: y.ustunNomi ?? '' } };
}

// ---------------------------------------------------------------- kirish nuqtalari
/** «12.500», «1,234»: o'nlik kasrmi yoki mingliklarmi — hujjatdagi boshqa sonlar shu ajratgichni aniq o'nlik deb ko'rsatmasa, so'raladi. */
function onlikTekshir(ys: readonly Yozuv[]): void {
  const matn = ys.map(y => (typeof y.hajm === 'string' ? toza(y.hajm) : ''));
  const aniq = (s: string, a: string): boolean => [...s.matchAll(/(?<![\d.,])(\d+)([.,])(\d+)(?![\d.,])/g)].some(m => m[2] === a && (m[3].length !== 3 || new RegExp(`\\d[ \\u00A0]\\d{3}\\${a}\\d{3}(?!\\d)`).test(s) || /^0+$/.test(m[1]) || m[1].length > 3));
  const ming = (a: string): boolean => matn.some(s => (a === '.' ? /\d\.\d{3},\d/ : /\d,\d{3}\.\d/).test(s));
  const nuqta = matn.some(s => aniq(s, '.')) && !ming('.'), vergul = matn.some(s => aniq(s, ',')) && !ming(',');
  ys.forEach((y, i) => {
    const shubhali = [...matn[i].matchAll(/(?<![\d.,])[1-9]\d{0,2}([.,])\d{3}(?![\d.,])/g)].some(m => (m[1] === '.' ? !nuqta || vergul : !vergul || nuqta))
      // «1.200»: kasrida nol bilan tugagan uch xona — mingliklar ajratgichi bo'lishi ehtimoli katta; hujjatda uch xonali aniq kasr («0,125») bo'lsagina o'nlik.
      || (/(?<![\d.,])[1-9]\d{0,2}[.,]\d\d0(?![\d.,])/.test(matn[i]) && !matn.some(s => /(?<![\d.,])0[.,]\d{3}(?!\d)|\d[ \u00A0]\d{3}[.,]\d{3}(?!\d)/.test(s)));
    if (!shubhali) return;
    const m = /^(\d{1,3})[.,](\d{3})(?!\d)/.exec(matn[i]);
    if (m && m[0] === matn[i]) savolQosh(y, 'ONLIK', [{ nom: t('Kasr (1,234)'), hajm: `${m[1]}.${m[2]}` }, { nom: t('Mingliklar (1 234)'), hajm: `${m[1]}${m[2]}` }]);
    else y.hajmFarqli = true;
  });
}
/** Bir varaqda yonma-yon ikki jadval («№ | Наименование | Ед | Кол-во | № | Наименование | Ед | Кол-во»): har biri alohida o'qiladi. */
function yonmaYon(v: IchkiVaraq): IchkiVaraq[] {
  for (const r of v.satrlar ? [] : v.rows.slice(0, 60)) {
    const tur = r.map(ustunTuri), nom = tur.flatMap((x, i) => (x === 'nom' ? [i] : []));
    // «Демонтаж | Ед. | Кол-во | | Монтаж | Ед. | Кол-во»: nom ustunlari o'z nomi bilan atalgan.
    const birlar = tur.flatMap((x, i) => (x === 'birlik' ? [i] : []));
    if (nom.length < 2 && birlar.length > 1 && tur.filter(x => x === 'hajm').length > 1 && birlar[0] > 0 && birlar.every(i => toza(r[i - 1]) && tur[i - 1] !== 'hajm')) { const kes = birlar[1] - 1, resurs = /^(?:материал|ресурс|оборудован|material|ashyo|ашё)/u.test(soz(r[kes])); return [{ ...v, rows: v.rows.map(x => x.slice(0, kes)) }, ...yonmaYon({ ...v, davom: false, rows: v.rows.map(z => (resurs && z === r ? z.map((c, i) => (i === kes ? 'Наименование материалов' : c)) : z)).map(x => (x.slice(kes).some(c => toza(c)) ? [...Array<Xom>(kes).fill(null), ...x.slice(kes)] : [])) })]; }
    if (nom.length < 2 || tur.filter(x => x === 'hajm').length < 2) continue;
    const birinchi = tur.findIndex(x => x != null), kes = tur.findIndex((x, i) => i > nom[0] && x === tur[birinchi]);
    if (kes <= nom[0] || kes > nom[1]) continue;
    return [{ ...v, rows: v.rows.map(x => x.slice(0, kes)) }, ...yonmaYon({ ...v, davom: false, rows: v.rows.map(x => (x.slice(kes).some(c => toza(c)) ? [...Array<Xom>(kes).fill(null), ...x.slice(kes)] : [])) })];
  }
  return [v];
}
/** Ichki kirish: bir oqimdagi (davom) varaqlar bitta hujjat bo'lib o'qiladi. */
/** Ish emas, o'lcham nomi. */
const OLCHAM_NOMI = /^(?:площад|об[ъь']?ем|масса|вес|кол|длин|ширин|высот|глубин|толщ|размер|диаметр|периметр|отметк|расход|maydon|yuza|hajm|soni|uzunl|kengl|balandl|майдон|юза|ҳажм|сони|узунл|кенгл|баландл|s(?=$|\s)|v(?=$|\s))/u;
const MATRITSA_BIRLIGI = /^(.*\p{L}{3}.*?)[,(]\s*([^,()]+?)\)?$/u;
/** «Конструкция | Бетон, м3 | Арматура, т | Опалубка, м2», «Помещение | Пол, м2 | Стены, м2»: har ustun alohida ish. «Потолок | Площадь, м2 | Стены | Площадь, м2»: har juft alohida ish. Har qatorga bitta ish bo'lib yoyiladi, sarlavhasi va qatori nomida qoladi. */
function matritsa(v: IchkiVaraq): IchkiVaraq {
  if (v.satrlar || v.birlashgan?.size) return v;
  for (let h = 0; h < Math.min(v.rows.length, 30); h++) {
    const r = v.rows[h], tur = r.map(ustunTuri);
    const juft = r.flatMap((c, i) => { const m = /^(?:площад\p{L}*|пл\.|об[ъь']?ем|кол-? ?во|maydon\p{L}*|yuza\p{L}*|майдон\p{L}*|юза\p{L}*|hajm\p{L}*|ҳажм\p{L}*)[,( ]+([^,()]+?)\)?$/u.exec(soz(c)), b = m && birlikOl(m[1]); return b && i > 0 && harfSoni(toza(r[i - 1])) > 2 && !OLCHAM_NOMI.test(soz(r[i - 1])) && !/,/.test(toza(r[i - 1])) && [null, 'nom'].includes(tur[i - 1]) ? [{ i, nom: toza(r[i - 1]), birlik: m![1], matn: i - 1 }] : []; });
    const juftli = juft.length > 1 && juft[0].matn > 0;
    if (!juftli && tur.some(x => ['birlik', 'hajm', 'jami', 'narx', 'norma'].includes(x ?? ''))) return v;
    const ishlar: Array<{ i: number; nom: string; birlik: string; matn?: number }> = juftli ? juft : r.flatMap((c, i) => { const m = MATRITSA_BIRLIGI.exec(toza(c)), b = m && birlikOl(m[2]); return m && b && !OLCHAM_NOMI.test(soz(m[1])) && !/^(?:эни|бўйи|eni|bo'yi)(?!\p{L})/u.test(soz(m[1])) ? [{ i, nom: m[1].trim(), birlik: m[2].trim() }] : []; });
    const nom = r.findIndex((c, i) => toza(c) && tur[i] !== 'tartib' && !/^№/.test(toza(c)) && !ishlar.some(x => x.i === i || x.matn === i));
    if (ishlar.length < 2 || nom < 0 || nom > ishlar[0].i) continue;
    const rows: Xom[][] = v.rows.slice(0, h), raqamlar = rows.map((_, i) => v.raqamlar?.[i] ?? i + 1), boshqa = r.flatMap((_, i) => (i === nom || tur[i] === 'tartib' || ishlar.some(x => x.i === i || x.matn === i) ? [] : [i]));
    rows.push(['Наименование', 'Ед. изм.', 'Кол-во', 'Примечание']); raqamlar.push(v.raqamlar?.[h] ?? h + 1);
    v.rows.slice(h + 1).forEach((q, j) => {
      const qator = v.raqamlar?.[h + 1 + j] ?? h + 2 + j, jami = JAMI_RE.test(soz(q[nom]));
      const bor = ishlar.filter(x => toza(q[x.i]) && !/^[-–—]$/.test(toza(q[x.i])));
      if (!bor.length || jami) { rows.push([q.map(toza).filter(Boolean).join(' | ')]); raqamlar.push(qator); return; }
      for (const x of bor) { rows.push([x.matn != null ? `${x.nom}: ${toza(q[x.matn])} (${toza(q[nom])})` : `${x.nom}: ${toza(q[nom])}`, x.birlik, q[x.i], [t('Jadvalda har ustun alohida ish qilib olindi'), ...boshqa.map(i => toza(q[i]))].filter(Boolean).join('; ')]); raqamlar.push(qator); }
    });
    return { ...v, rows, raqamlar };
  }
  return v;
}
export function varaqlardan(varaqlar: readonly IchkiVaraq[], manba: { fayl: string; tur: RoyxatTuri }, qoshimcha: OtkazilganSatr[] = []): RoyxatNatija {
  varaqlar = varaqlar.flatMap(yonmaYon).map(matritsa);
  const ys: Yozuv[] = [];
  let meros: Ustunlar | null = null;
  let jadvalBor = !varaqlar.some(v => v.satrlar);
  for (const v of varaqlar) {
    const r = varaqYozuvlari(v, manba, meros);
    if (!v.davom && r.yozuvlar.length) r.yozuvlar[0].yangi = true;
    meros = r.ustunlar ?? (v.davom ? meros : null);
    // Word: sarlavhali birinchi jadvalgacha bo'lgan paragraflar — hujjat nomi va rekvizitlar (jadval tepasidagi qisqa «Кровля» — bo'lim).
    if (!jadvalBor && !v.satrlar && r.yozuvlar.some(y => y.jadvalSarlavhasi)) {
      jadvalBor = true;
      ys.forEach((y, i) => { if (i < ys.length - 1 || kichikBosh(y.nom) || sozSoni(y.nom) > 3) y.oldin = true; });
    }
    for (const y of r.yozuvlar) ys.push(y);
  }
  onlikTekshir(ys);
  // «1.5 м3 бетон», «2.45 м2 стяжка», «3.12 шт анкер»: butun qismlari 1, 2, 3 bo'lib ketsa, tartib raqami miqdorga yopishgan bo'lishi mumkin.
  const bosh = ys.map(y => (y.manba.tur === 'matn' && !y.raqam ? Number(/^(\d{1,3})\.\d+\s*\p{L}/u.exec(y.matn)?.[1] ?? 0) : 0));
  for (let i = 1; i < ys.length; i++) if (bosh[i] > 1 && ys[i - 1].raqam === String(bosh[i] - 1)) ys[i].hajmFarqli = true;
  for (let i = 0; i < ys.length; i++) if (bosh[i] === 1) { let j = i; while (bosh[j + 1] === bosh[j] + 1) j++; if (j > i) for (let z = i; z <= j; z++) ys[z].hajmFarqli = true; }
  const u = umumiy(ys);
  const { ishlar: xom, otkazilgan } = ajrat(birlashtirish(ys, u), u);
  // «Объемы даны в тыс. м2» kabi umumiy izoh butun ro'yxatga, bo'lim nomidagi «(100 м2)» shu bo'limga tegishli bo'lishi mumkin.
  const sarlavha = new Set(ys.filter(y => y.jadvalSarlavhasi).map(y => y.matn)), bolimlar = new Set(xom.map(x => x.bolim));
  const kataklar = [...varaqlar.map(v => v.nom ?? ''), ...[...otkazilgan, ...qoshimcha].flatMap(o => (sarlavha.has(o.matn) ? o.matn.split(' | ').filter(c => ustunTuri(c) === 'nom' || c.length > 40) : [o.matn]))];
  // Sarlavha bilan birinchi ish orasida miqdor yoki birlik ustunida nomsiz yozuv («100», «k»): masshtab bo'lishi mumkin.
  const yetim = ys.find((y, i) => { let j = i - 1; while (j >= 0 && !olchovli(ys[j]) && !ys[j].jadvalSarlavhasi) j--; return !y.nom && !y.jadvalSarlavhasi && olchovli(y) && !!ys[j]?.jadvalSarlavhasi; });
  // «100 м2 | 1245» va «100 м2 | 12.45»: birinchisi м2 da yozilgan bo'lishi mumkin.
  for (const x of xom) { const k = Number(birlikOl(x.birlik)?.koef ?? 1), n = Number(x.hajm ?? 0); if (k >= 10 && n > 0 && xom.some(z => z !== x && z.birlik === x.birlik && z.hajm != null && Math.abs(Number(z.hajm) * k - n) <= n * 1e-6) && !x.ogoh.includes('HAJM_NOANIQ')) { x.ogoh.push('HAJM_NOANIQ'); delete x.hajmSavoli; } }
  // Hech qaysi ishga olinmagan yozuvlar: jadval usti va ostidagi izohlar, soni bor bo'lim nomi. Ma'nosi taxmin qilinmaydi, hajmlar yonida bir marta ko'rsatiladi.
  const joy = (m: RoyxatManba) => `${m.varaq ?? ''}|${m.tur === 'excel' ? '' : m.fayl}`, boshi = new Map<string, number>();
  for (const x of xom) if (!boshi.has(joy(x.manba))) boshi.set(joy(x.manba), x.manba.sahifa ? -1 : x.manba.qator);
  for (const o of otkazilgan) {
    if (!['IZOH', 'SARLAVHA'].includes(o.sabab) || sarlavha.has(o.matn) || (bolimlar.has(nomTozala(o.matn)) && !tuzatishmi(o.matn) && !takroriy(o.matn)) || !hujjatIzohimi(o.matn, o.sabab === 'IZOH' && o.manba.qator > (boshi.get(joy(o.manba)) ?? 0))) continue;
    for (const x of xom) if (joy(x.manba) === joy(o.manba) && (o.sabab === 'IZOH' || o.manba.tur === 'matn' || takroriy(o.matn) || o.manba.qator < (boshi.get(joy(o.manba)) ?? 0))) izohQosh(x, o.matn.slice(0, 240));
  }
  for (const x of xom) if (x.manba.varaq && varaqAnalog(x.manba.varaq)) izohQosh(x, x.manba.varaq);
  for (const x of xom) if (x.bolim && (hujjatIzohimi(x.bolim, false) || hajmShubhasi(x.bolim))) izohQosh(x, x.bolim.slice(0, 240));
  const izoh = yetim?.matn ?? kataklar.find(c => izohMasshtabi(c) || (!bolimlar.has(nomTozala(c)) && !c.includes('|') && umumiyKoef(c)) || (takrorIzohi(c) && !c.includes('|')) || (!!masshtabBolagi(c) && !bolimlar.has(nomTozala(c)) && !c.includes('|') && c.length <= 60)) ?? null;
  const ishlar = xom.map((x): RoyxatIshi => {
    const takror = bolimTakrori(x.bolim), varaqda = takror ? null : bolimTakrori(x.manba.varaq ?? '');
    const m = takror || izohMasshtabi(x.bolim) || takrorIzohi(x.bolim) || masshtabBolagi(x.bolim) ? x.bolim : varaqda ? x.manba.varaq! : izoh;
    if (!m || x.hajm == null || x.kopaytma) return x;
    const koef = kopaytmaOl(m) ?? (m === x.bolim ? takror?.koef : varaqda ? varaqda.koef : umumiyKoef(m)?.koef) ?? null;
    return koef != null && Number(birlikOl(x.birlik)?.koef ?? 1) === koef ? x : { ...x, kopaytma: { matn: m.slice(0, 80), koef }, ogoh: ['KOPAYTMA', ...x.ogoh], ...(x.ogoh.includes('HAJM_NOANIQ') ? { hajmSavoli: undefined } : { hajmSavoli: masshtabSavoli({ matn: m, koef }, x.hajm) }) };
  });
  const oxshash = (o: OtkazilganSatr) => (o.sabab === 'TANILMADI' ? /\p{L}|\d/u.test(o.matn) && o.matn.split(' | ').filter(c => ustunTuri(c) != null).length < 2 : ['IZOH', 'SARLAVHA'].includes(o.sabab) && !sarlavha.has(o.matn) && ishgaOxshash(o.matn));
  return { ishlar, otkazilgan: [...otkazilgan, ...qoshimcha].map(o => (oxshash(o) ? { ...o, oxshash: true as const } : o)), skanSahifalar: [], xato: ishlar.length ? null : 'JADVAL_TOPILMADI' };
}

/** Tayyor kataklar (Excel varaqlari yoki PDF sahifalari). Sahifali varaqlar bitta uzluksiz hujjat deb olinadi. */
export function royxatQatorlardan(varaqlar: Varaq[], manba: { fayl: string; tur: RoyxatTuri }): RoyxatNatija {
  return varaqlardan(varaqlar.map((v, i) => ({ ...v, davom: i > 0 && v.sahifa != null && varaqlar[i - 1].sahifa != null })), manba);
}

const AJRATGICHLAR: Array<(s: string) => string[] | null> = [
  s => (s.includes('\t') ? s.split('\t') : null),
  s => (s.includes('|') ? s.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|') : null),
  s => ((s.match(/;/g) ?? []).length >= 2 ? s.split(';') : null),
  s => (/\S\s{2,}\S/.test(s) ? s.trim().split(/\s{2,}/) : null),
];

/** Joylangan matn: tab / «|» / «;» / 2+ bo'shliqli jadval yoki «Nom - 12,5 м2» satrlari. */
export function royxatMatndan(matn: string, fayl = ''): RoyxatNatija {
  const satrlar = matn.replace(/\r\n?/g, '\n').replace(/\u00A0/g, ' ').split('\n').map(xabarBelgisiz);
  const bor = satrlar.filter(s => s.trim());
  const manba = { fayl, tur: 'matn' as const };
  const oddiy = varaqlardan([{ rows: satrlar.map(s => [s]), satrlar: true }], manba);
  let eng = oddiy;
  for (const f of AJRATGICHLAR) {
    // Jadval deb qaraladi: kamida 3 katakli satrlar «chinakam» satrlarning yarmidan ko'p (yoki sarlavhasi bor).
    const uch = bor.filter(s => (f(s)?.filter(x => x.trim()).length ?? 0) >= 3).length;
    const ikki = bor.filter(s => (f(s)?.filter(x => x.trim()).length ?? 0) >= 2).length;
    if (!ikki || ikki < bor.length * 0.4) continue;
    const j = varaqlardan([{ rows: satrlar.map(s => (/^[\s|:+-]+$/.test(s) ? [] : f(s) ?? [s])) }], manba);
    // Ustun sarlavhasi bor bo'lsa bu jadval: oddiy o'qish «Кол-во, 100 м2» sarlavhasini ham ish deb sanab yutib ketardi.
    if (j.ishlar.length && bor.some(s => { const k = f(s); return !!k && k.length >= 3 && ustunlarniAjrat(k) != null; })) { eng = j; break; }
    if (toliqlik(j) >= toliqlik(eng) && (uch > 0 || toliqlik(j) > toliqlik(eng))) { eng = j; break; }
  }
  return eng;
}
/** Miqdori va birligi o'qilgan ishlar soni — ikki o'qish yo'lidan to'liqrog'ini tanlash uchun. */
const toliqlik = (n: RoyxatNatija): number => n.ishlar.filter(i => i.hajm != null && i.birlik != null && !i.ogoh.includes('BIRLIK_NOMALUM')).length;
