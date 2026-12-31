/**
 * Kataklar qatorlari → RoyxatNatija. Toza va deterministik. Excel, Word, PDF va matn shu bitta yadrodan o'tadi:
 *   1) sarlavha bloklari topiladi (varaq ichida takrorlanishi mumkin), ustunlar aniqlanadi;
 *   2) har qator «yozuv»ga aylanadi, bir necha qatorga bo'lingan nom/birlik/miqdor birlashtiriladi;
 *   3) yozuv ish / sarlavha / jami / resurs / izoh deb ajratiladi.
 * Bo'sh bo'lmagan har qator ishlar yoki otkazilgan ichida qoladi.
 */
import { birlikKatagimi, birlikTanildimi, hajmOqi, harfSoni, ishKodimi, kodOqi, mashinaBirligimi, mehnatBirligimi, nomTozala, nomdanBirlik, nomdanKod, raqamOqi, resursKodimi, satrOqi, soz, toza, type Xom } from './oqish-katak';
import { kopaytmaOl, sarlavhaBloki, ustunlarniAjrat, ustunTaxmin, ustunTuri, type Ustunlar } from './oqish-ustun';
import { birlikOl } from './birlik';
import { birlikAsoslari } from '../smeta-ai/norm-moslash';
import type { OtkazilganSatr, RoyxatIshi, RoyxatManba, RoyxatNatija, RoyxatOgohi, RoyxatTuri } from './turlar';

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
  /** Jadval emas, matn satrlari. */
  satrlar?: boolean;
};

type Yozuv = {
  raqam: string | null; nom: string; birlik: string; hajm: Xom; kod: string | null; izoh: string;
  /** Boshqa miqdor ustunlari shu qatorda boshqacha qiymat bergan. */
  hajmFarqli: boolean;
  kopaytma?: { matn: string; koef: number };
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
const JAMI_RE = new RegExp(String.raw`^(?:итого|всего|подытог|итог|jami|жами|hammasi|ҳаммаси|total|ндс|ққс|qqs|накладные расходы|сметная прибыль|непредвиденн\p{L}*)${XB}`, 'u');
const IZOH_RE = new RegExp(String.raw`^\(?(?:составил\p{L}*|проверил\p{L}*|утвержда\p{L}*|утвердил|согласова\p{L}*|подпис\p{L}*|(?:гл\.?|главный|ген\p{L}*\.?)?\s*(?:директор|инженер|прораб|бухгалтер|сметчик)|начальник|мастер|бригадир|председател\p{L}*|член\p{L}*\s+комисси\p{L}*|комисси\p{L}*|представител\p{L}*|заказчик\p{L}*|подрядчик\p{L}*|исполнител\p{L}*|производител\p{L}*\s+работ|tuz(?:di|uvchi)|tasdiq\p{L}*|tekshir\p{L}*|kelish\p{L}*|imzo|direktor|(?:bosh\s+)?muhandis|buyurtmachi|pudratchi|rahbar|prorab|туз(?:ди|увчи)|тасдиқ\p{L}*|текшир\p{L}*|имзо|буюртмачи|пудратчи|раҳбар|муҳандис|м\.\s?п\.|дата|sana|сана|объект\p{L}*|obyekt|obekt|адрес|manzil|манзил|наименование\s+(?:объекта|стройки)|ведомость|список|перечень|ishlar\s+ro'yxati|ишлар\s+рўйхати|дефектн\p{L}*|nuqson\p{L}*|нуқсон\p{L}*|dalolatnoma|далолатнома|стр\.|страница|лист|sahifa|bet|основание|примечани\p{L}*|izoh|изоҳ|в\s+т(?:ом\s+числе|\.\s?ч)|в\s+ценах|материалы|shu jumladan|шу жумладан|договор|shartnoma|шартнома|г\.\s?\p{L}+\s*$)${XB}`, 'u');
const SANA_RE = /^[«"]?\s*(?:\d{1,2}|_+)\s*[»"]?[\s.]*(?:\d{1,2}|_+|\p{L}+)[\s.]*(?:\d{2,4}|_+)\s*(?:г\.?|yil|йил)?\.?$/u;
const BET_RE = /^(?:-\s*)?\d{1,3}(?:\s*(?:из|\/|of)\s*\d{1,3})?(?:\s*-)?$/u;
const BOLIM_RE = new RegExp(String.raw`^(?:(?:под)?раздел|глава|часть|bo'lim|бўлим|булим|bob|боб|qism|қисм)${XB}|^\d+\s*-?\s*(?:[iй]\s*)?(?:-\s*)?(?:этаж|qavat|қават|кават|секци\p{L}*|подъезд|podyezd|blok|блок|корпус)${XB}|^(?:этаж|qavat|қават|секция|блок|blok)\s*№?\s*\d|^[ivx]{1,5}\s*[.)]\s|(?:-|\s)(?:bo'lim|бўлим|булим)$`, 'u');
/** Bu so'z/belgi bilan tugagan nom hali tugamagan. */
const OCHIQ_RE = /(?:[,(–—-]|(?:^|\s)(?:и|или|на|в|во|с|со|из|от|до|по|для|под|при|за|к|у|без|через|va|ва|г|ст))$/iu;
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
const birlashtir = (row: readonly Xom[]): string => row.map(toza).filter(Boolean).join(' | ');

function yozuvOl(row: readonly Xom[], u: Ustunlar, asos: Pick<Yozuv, 'manba' | 'kop' | 'mustaqil' | 'uzilgan' | 'oldin' | 'yangi'>): Yozuv {
  const k = (i: number): string => (i >= 0 ? toza(row[i]) : '');
  const y: Yozuv = { raqam: null, nom: k(u.nom), birlik: k(u.birlik), hajm: u.hajm >= 0 ? row[u.hajm] ?? null : null, kod: null, izoh: '', hajmFarqli: false, resursJadvali: u.resursJadvali, matn: birlashtir(row), jadvalSarlavhasi: false, ...asos };
  const izoh: string[] = [];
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
  if (!y.kod) { const n = nomdanKod(y.nom); y.kod = n.kod; y.nom = n.nom; }
  if (!y.raqam && u.tartib < 0) {
    const m = /^(\d{1,3}(?:\.\d{1,3})*)[.)]\s*(?=\p{L})/u.exec(y.nom);
    if (m && !BOLIM_RE.test(soz(y.nom))) { y.raqam = m[1]; y.nom = y.nom.slice(m[0].length); }
  }
  if (y.nom && !toza(y.birlik) && !toza(y.hajm)) {
    const s = satrOqi(y.nom, false);
    if (s) { y.nom = s.nom; y.birlik = s.birlik ?? ''; y.hajm = s.hajm; if (s.izoh) y.izoh = [y.izoh, s.izoh].filter(Boolean).join('; '); }
  }
  // Resurs vedomosti: ish qatorida hajm «на единицу» ustuniga yozilgan (birlik normasi ish uchun ma'nosiz).
  if (!toza(y.hajm) && u.norma >= 0 && ishKodimi(y.kod) && hajmOqi(row[u.norma]).hajm != null) y.hajm = row[u.norma];
  if (!toza(y.birlik) && toza(y.hajm) && u.sarlavhaBirligi && !hajmOqi(y.hajm).birlik && !nomdanBirlik(y.nom)) y.birlik = u.sarlavhaBirligi;
  const h = hajmOqi(y.hajm);
  // Sarlavhadagi «100 м2»: birlikning o'zi shundan olingan yoki shu masshtab birlikda ham yozilgan bo'lsa aniq, aks holda so'raladi.
  if (u.kopaytma && h.hajm != null && !h.birlik && y.birlik !== u.sarlavhaBirligi && Number(birlikOl(y.birlik)?.koef ?? 1) !== u.kopaytma.koef) y.kopaytma = u.kopaytma;
  y.hajmFarqli = !u.hajmAniq && u.hajmBoshqa.some(i => { const b = hajmOqi(row[i]); return b.hajm != null && h.hajm != null; });
  // Tanlangan ustun bo'sh, boshqa miqdor ustunida son bor: qaysi biri kerakligi noma'lum.
  if (!toza(y.hajm) && toza(y.birlik) && u.hajmBoshqa.some(i => hajmOqi(row[i]).hajm != null)) y.hajmFarqli = true;
  return y;
}

/** Matn satri → yozuv. Belgisiz raqam («3 Стяжка») faqat ketma-ketlikka tushsa tartib raqami. */
function satrYozuvi(matn: string, oldRaqam: string | null, asos: Pick<Yozuv, 'manba' | 'kop' | 'mustaqil' | 'uzilgan' | 'oldin' | 'yangi'>): Yozuv {
  const asl = toza(matn);
  const y: Yozuv = { raqam: null, nom: asl, birlik: '', hajm: null, kod: null, izoh: '', hajmFarqli: false, resursJadvali: false, matn: asl, jadvalSarlavhasi: false, ...asos };
  if (BOLIM_RE.test(soz(asl)) && !satrOqi(asl, true)) return y;
  let t = asl;
  const m = /^(\d{1,3}(?:\.\d{1,3})*)(?:\)\s*|\.\s+|\.(?=\p{L}))(?=\S)/u.exec(t);
  if (m) { y.raqam = m[1]; t = t.slice(m[0].length); }
  else {
    const b = /^(\d{1,3}(?:\.\d{1,3})*)\s+(?=[\p{L}\d«"(])/u.exec(t);
    const kutilgan = oldRaqam == null ? 1 : Number.parseInt(oldRaqam, 10) + 1;
    if (b && (/\./.test(b[1]) ? /^\d{1,2}(?:\.\d{1,2})+$/.test(b[1]) && b[1].split('.')[0] === String(kutilgan - 1) : Number(b[1]) === kutilgan)) {
      // «1 м2 …» — son + birlik; «1 12,5 м2 стяжка» — raqam + son + birlik.
      const qolgan = t.slice(b[0].length);
      if (!birlikKatagimi(qolgan.split(' ')[0]) || oldRaqam != null) { y.raqam = b[1]; t = qolgan; }
    }
  }
  const s = satrOqi(t, true);
  if (s) { y.nom = s.nom; y.birlik = s.birlik ?? ''; y.hajm = s.hajm; y.izoh = s.izoh ?? ''; }
  else y.nom = toza(t).replace(/^[-–—•*·▪]+\s+/, '');
  const n = nomdanKod(y.nom); y.kod = n.kod; y.nom = n.nom;
  return y;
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
    if (b.u.nom < 0 || b.u.birlik < 0 || b.u.hajm < 0) b.u = ustunTaxmin(oraliq, b.u) ?? b.u;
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
    const y = u ? yozuvOl(rows[i], u, asos(i, oldin)) : satrYozuvi(rows[i].map(toza).filter(Boolean).join(' '), oldRaqam, asos(i, oldin));
    if (!u && y.raqam) oldRaqam = y.raqam;
    out.push(y);
  };
  for (let i = 0; i < birinchi; i++) qatorYoz(i, boshUst, blok.length > 0 && !(v.davom && meros));
  blok.forEach((b, j) => {
    for (let i = b.bosh; i <= b.oxir; i++) sarlavhaYoz(i);
    uzilgan = true;
    for (let i = b.oxir + 1; i < (blok[j + 1]?.bosh ?? rows.length); i++) qatorYoz(i, b.u, false);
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
  a.nom = nomUla(a.nom, b.nom); a.matn = `${a.matn} ${b.matn}`; a.kop = true;
  a.raqam ??= b.raqam; a.kod ??= b.kod;
  if (!toza(a.birlik)) a.birlik = b.birlik;
  if (!toza(a.hajm)) { a.hajm = b.hajm; a.hajmFarqli = a.hajmFarqli || b.hajmFarqli; }
  a.izoh = nomUla(a.izoh, b.izoh);
};

function birlashtirish(ys: readonly Yozuv[], u: Umumiy): Yozuv[] {
  const out: Yozuv[] = [];
  const kichikYoqiq = u.kichikUlush <= 0.5;
  for (const y of ys) {
    const a = out.at(-1);
    const boglanadi = a && !a.jadvalSarlavhasi && !y.jadvalSarlavhasi && !y.uzilgan && !y.yangi && !a.oldin && !y.oldin;
    if (boglanadi && !maxsus(a)) {
      const aO = olchovli(a); const yO = olchovli(y);
      if (!y.nom && !y.raqam && !y.kod) {
        // Nomsiz qator: miqdor/birlik keyingi satrga tushgan yoki izoh davomi.
        const bosh = (!toza(y.birlik) || !toza(a.birlik)) && (!toza(y.hajm) || !toza(a.hajm));
        if (a.nom && (yO ? bosh : y.izoh !== '')) { const kop = a.kop; ulash(a, y); a.kop = kop; continue; }
      } else if (y.nom && !maxsus(y) && !y.mustaqil && !(a.raqam && y.raqam)) {
        const d = kichikYoqiq ? davomi(a.nom, y.nom) : ochiqNom(a.nom);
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
  let bolim = ''; let oldRaqam: string | null = null;
  /** Joriy ish shifrlimi va uning resurs satrlari ketyaptimi. */
  let otaKod: string | null = null; let resursda = false;
  // «Jami» qator va uning qismlari: `belgi` — «в том числе» yozilgan (qismlar shubhali), aks holda qismlar yig'indisi jamiga teng chiqsa.
  let jami: { i: number; qoldi: number; birlik: string; belgi: boolean; qismlar: number[] } | null = null;
  const jamiBoshla = (i: number, belgi: boolean) => { const x = ishlar[i]; jami = x?.hajm != null ? { i, qoldi: Number(x.hajm), birlik: birlikKaliti(x), belgi, qismlar: [] } : null; };
  const ichida = (i: number) => { if (!ishlar[i].ogoh.includes('ICHIDA')) ishlar[i].ogoh.push('ICHIDA'); };
  const jamiTekshir = (i: number) => {
    const x = ishlar[i], j = jami;
    if (ICHIDA_RE.test(soz(x.nom))) { if (!j?.belgi && i > 0) jamiBoshla(i - 1, true); ichida(i); if (i > 0) ichida(jami?.i ?? i - 1); }
    else if (JAMI_DUM.test(soz(x.nom))) return jamiBoshla(i, false);
    if (!jami || jami.i === i) return;
    const h = x.hajm == null ? NaN : Number(x.hajm), chet = jami.qoldi * 0.005 + 1e-6;
    if (birlikKaliti(x) !== jami.birlik || !(h <= jami.qoldi + chet)) { jami = null; return; }
    jami.qoldi -= h; jami.qismlar.push(i);
    const tugadi = Math.abs(jami.qoldi) <= Math.max(1e-6, Number(ishlar[jami.i].hajm) * 0.005);
    if (jami.belgi || tugadi) { ichida(jami.i); jami.qismlar.forEach(ichida); }
    if (tugadi) jami = null;
  };

  ys.forEach((y, i) => {
    if (y.yangi) { bolim = ''; oldRaqam = null; otaKod = null; resursda = false; }
    if (y.jadvalSarlavhasi) return tashla(y, 'SARLAVHA');
    const s = soz(y.nom);
    const h = hajmOqi(y.hajm);
    const birlikBor = birlikTanildimi(y.birlik) || birlikTanildimi(h.birlik);
    const haqiqiy = birlikBor || h.hajm != null; // o'lchov ustunlarida chindan o'lchov bor
    if (JAMI_RE.test(s)) { resursda = false; return tashla(y, 'JAMI'); }
    if (!y.nom || harfSoni(y.nom) === 0) return tashla(y, SANA_RE.test(y.matn) || (!olchovli(y) && y.uzilgan && BET_RE.test(y.matn)) ? 'IZOH' : 'TANILMADI');

    if (haqiqiy || (olchovli(y) && y.raqam && !IZOH_RE.test(s))) {
      if (y.oldin && !(birlikBor && h.hajm != null)) return tashla(y, 'IZOH');
      const mehnat = mehnatBirligimi(y.birlik) || /^(?:затраты труда|труд рабочих|mehnat sarfi|меҳнат сарфи)/u.test(s);
      const keyingiRaqam = y.raqam != null && (oldRaqam == null || butun(y.raqam) === (butun(oldRaqam) ?? -2) + 1);
      const shifrliOta = ishKodimi(otaKod);
      if (y.resursJadvali || mehnat || (mashinaBirligimi(y.birlik) && !ishKodimi(y.kod) && (shifrliOta || resursda || !keyingiRaqam) && (shifrliOta || resursda))
        || (resursKodimi(y.kod) && shifrliOta) || (shifrliOta && !y.kod && !keyingiRaqam && ((resursda && !y.raqam) || (y.raqam != null && oldRaqam != null && y.raqam.startsWith(`${oldRaqam}.`))))) {
        resursda = true; return tashla(y, 'RESURS');
      }
      resursda = false; otaKod = y.kod;
      if (y.raqam) oldRaqam = y.raqam;
      ishlar.push(ishQil(y, `r${ishlar.length + 1}`, bolim));
      return jamiTekshir(ishlar.length - 1);
    }
    if (ICHIDA_RE.test(s) && ishlar.length) jamiBoshla(ishlar.length - 1, true);
    const sarlavha = () => { bolim = nomTozala(y.nom); resursda = false; otaKod = null; tashla(y, 'SARLAVHA'); };
    if (y.oldin) return BOLIM_RE.test(s) ? sarlavha() : tashla(y, 'IZOH');
    if (ustunTuri(y.nom) === 'nom' && sozSoni(y.nom) <= 4) return tashla(y, 'SARLAVHA');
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
  return { ishlar, otkazilgan };
}

function ishQil(y: Yozuv, id: string, bolim: string): RoyxatIshi {
  const h = hajmOqi(y.hajm);
  const ogoh: RoyxatOgohi[] = [];
  let nom = nomTozala(y.nom);
  // Miqdor yonida yozilgan birlik shu songa tegishli — birlik ustunidan ustun.
  let birlik = h.birlik ?? (toza(y.birlik) || null);
  if (!birlik) { const n = nomdanBirlik(nom); if (n) { nom = n.nom; birlik = n.birlik; } }
  let noaniq = h.noaniq || y.hajmFarqli;
  if (h.birlik && toza(y.birlik)) {
    const a = birlikAsoslari(soz(h.birlik)); const b = birlikAsoslari(soz(y.birlik));
    if (a.size && b.size && ![...a].some(x => b.has(x))) noaniq = true;
  }
  if (y.kopaytma) ogoh.push('KOPAYTMA');
  if (noaniq) ogoh.push('HAJM_NOANIQ'); else if (h.hajm == null) ogoh.push('HAJM_YOQ');
  if (!birlik) ogoh.push('BIRLIK_YOQ'); else if (!birlikTanildimi(birlik)) ogoh.push('BIRLIK_NOMALUM');
  if (harfSoni(nom) < 6) ogoh.push('NOM_QISQA');
  if (y.kop) ogoh.push('KOP_QATORLI');
  return { id, raqam: y.raqam, bolim, nom, birlik, hajm: h.hajm, kod: y.kod, izoh: y.izoh || null, manba: y.manba, ogoh, ...(y.kopaytma ? { kopaytma: y.kopaytma } : {}) };
}

// ---------------------------------------------------------------- kirish nuqtalari
/** Ichki kirish: bir oqimdagi (davom) varaqlar bitta hujjat bo'lib o'qiladi. */
export function varaqlardan(varaqlar: readonly IchkiVaraq[], manba: { fayl: string; tur: RoyxatTuri }, qoshimcha: OtkazilganSatr[] = []): RoyxatNatija {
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
  const u = umumiy(ys);
  const { ishlar: xom, otkazilgan } = ajrat(birlashtirish(ys, u), u);
  // «Объемы даны в тыс. м2» kabi umumiy izoh: masshtab butun ro'yxatga tegishli bo'lishi mumkin.
  const umumiyIzoh = otkazilgan.find(o => o.sabab !== 'JAMI' && /(?:объ[её]м|количеств|hajm|ҳажм|miqdor)\p{L}*[^.;]{0,40}?(?:\sв\s|:|\()\s*(?:тыс|1\s?0{1,3}\s|ming|минг|млн)/iu.test(o.matn) && !o.matn.includes('|'));
  const koef = umumiyIzoh ? kopaytmaOl(umumiyIzoh.matn) : null;
  const ishlar = koef ? xom.map((x): RoyxatIshi => (x.hajm == null || x.kopaytma || Number(birlikOl(x.birlik)?.koef ?? 1) === koef ? x : { ...x, kopaytma: { matn: umumiyIzoh!.matn.slice(0, 80), koef }, ogoh: ['KOPAYTMA', ...x.ogoh] })) : xom;
  return { ishlar, otkazilgan: [...otkazilgan, ...qoshimcha], skanSahifalar: [], xato: ishlar.length ? null : 'JADVAL_TOPILMADI' };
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
  const satrlar = matn.replace(/\r\n?/g, '\n').replace(/\u00A0/g, ' ').split('\n');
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
    if (toliqlik(j) > 0 && bor.some(s => { const k = f(s); return !!k && k.length >= 3 && ustunlarniAjrat(k) != null; })) { eng = j; break; }
    if (toliqlik(j) >= toliqlik(eng) && (uch > 0 || toliqlik(j) > toliqlik(eng))) { eng = j; break; }
  }
  return eng;
}
/** Miqdori va birligi o'qilgan ishlar soni — ikki o'qish yo'lidan to'liqrog'ini tanlash uchun. */
const toliqlik = (n: RoyxatNatija): number => n.ishlar.filter(i => i.hajm != null && i.birlik != null && !i.ogoh.includes('BIRLIK_NOMALUM')).length;
