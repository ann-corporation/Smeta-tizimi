/**
 * Bitta katak / bitta satr darajasidagi o'qish: birlik, miqdor, norma shifri, «Nom - 12,5 м2» satri. Toza funksiyalar.
 * Qoida: aniq bo'lmagan qiymat null + shubha belgisi; 0 yoki taxmin yozilmaydi.
 */
import { ifodaHisobla } from '../smeta-ai/ifoda';
import { birlikAsoslari } from '../smeta-ai/norm-moslash';

export type Xom = string | number | null | undefined;

/** Ko'rinadigan matn: NBSP, yumshoq defis va ortiqcha bo'shliqlarsiz. */
export const toza = (v: Xom): string => (v == null ? '' : String(v)).replace(/[\u00AD\u200B-\u200D\uFEFF]/g, '').replace(/\s+/g, ' ').trim();
/** Solishtirish shakli: kichik harf, ё→е, apostroflar bir xil. Ko'rsatish uchun emas. */
export const soz = (v: Xom): string => toza(v).toLowerCase().replace(/ё/g, 'е').replace(/[ʻʼ’‘`´]/g, "'");
export const harfSoni = (s: string): number => (s.match(/\p{L}/gu) ?? []).length;

// ---------------------------------------------------------------- birlik
/** Hajm birliklari (nom dumida ham, matn satrida ham ishonchli). мм/см/км/% bu yerda yo'q: ular odatda o'lcham. */
const HAJM_BIRLIK = [
  String.raw`(?:кв|куб)\.?\s?м(?:етр\p{L}*)?`, String.raw`(?:kv|kub)\.?\s?m(?:etr\p{L}*)?`, String.raw`[мm]\.?\s?(?:кв|куб|kv|kub)`,
  String.raw`[мm]\s?\^?\s?[23²³](?![.,]\d)`, String.raw`куб(?:ометр\p{L}*|ов|а|ик\p{L}*)?`, String.raw`(?:квадратн?\p{L}*|kvadrat|кубическ\p{L}*)\s?(?:метр\p{L}*|metr)`, String.raw`kub`, String.raw`(?:пог(?:он\p{L}*)?|pog(?:on\p{L}*)?)\.?\s?[мm](?:етр\p{L}*|etr\p{L}*)?`, String.raw`[пp]\.\s?[мm]`, String.raw`пм`, `pm`,
  String.raw`[мm]\.?\s?(?:пог|pog|п|p)`, String.raw`метр\p{L}*`, `metr`, String.raw`тонн\p{L}*`, `tonna`, `тн`, `tn`, `т`, `t`, `кг`, `kg`, `га`, `ga`, `gektar`, `гектар`, `сотка`, `sotix`,
  String.raw`штук\p{L}*`, `pcs`, `шт`, `sht`, `dona`, `дона`, `та`, `ta`, String.raw`комплект\p{L}*`, `компл`, `komplekt`, `kompl`, `к-?т`, `к-?кт`, "to'plam", 'тўплам', String.raw`литр\p{L}*`, `litr`, `л`, `l`,
  String.raw`рейс\p{L}*`, `reys`, String.raw`рулон\p{L}*`, `rulon`, String.raw`меш(?:ок|ка|ков)`, `qop`, `қоп`, 'пара', 'juft', 'жуфт', 'м', 'm',
];
/** Faqat birlik ustunida (katak butunlay birlik bo'lsa) tan olinadiganlar. */
const USTUN_BIRLIK = [
  `км`, `km`, `мм`, `mm`, `см`, `sm`, `cm`, `дм`, `г`, `гр`, `ц`, `мл`, `ml`, `%`,
  String.raw`чел(?:овек)?\.?\s?[-–/*·]?\s?ч(?:ас\p{L}*)?`, String.raw`маш(?:ино)?\.?\s?[-–/*·]?\s?ч(?:ас\p{L}*)?`, String.raw`(?:kishi|ishchi|odam)[-\s.]?\s?soat`, String.raw`(?:киши|ишчи|одам)[-\s.]?\s?соат`,
  String.raw`(?:mash|mashina)[-\s.]?\s?soat`, String.raw`(?:маш|машина)[-\s.]?\s?соат`, String.raw`[тt]\.?\s?[·*./xх-]?\s?(?:км|km)`, String.raw`час\p{L}*`, `ч`, `soat`, `соат`, String.raw`смен\p{L}*`, `smena`, String.raw`маш\.?\s?-?\s?смен\p{L}*`,
  `день`, `дней`, `сут`, `kun`, `кун`, String.raw`мест\p{L}*`, `joy`, `жой`, String.raw`точ(?:ка|ек|ки)`, `nuqta`, `нуқта`, String.raw`уз(?:ел|ла|лов)`, String.raw`стык\p{L}*`, String.raw`лист\p{L}*`, `list`, String.raw`секци\p{L}*`, `блок`, `blok`,
  String.raw`отверсти\p{L}*`, String.raw`проб\p{L}*`, String.raw`издели\p{L}*`, `квт`, `kvt`, String.raw`(?:усл\.?\s?)?ед(?:иниц\p{L}*)?`, `пог`,
];
const KOP = String.raw`(?:(?:1\s?0{1,3}|тыс\.?|млн\.?|ming|минг|mln)\s?)?`;
const B_HAJM = `(?:${HAJM_BIRLIK.join('|')})`;
const B_HAMMA = new RegExp(`^(?:\\d+\\s?)?${KOP}(?:${[...HAJM_BIRLIK, ...USTUN_BIRLIK].join('|')})\\.?$`, 'iu');

/** Katak butunlay birlikdan iboratmi («м2», «100 м²», «dona», «маш.-ч»). */
export const birlikKatagimi = (v: Xom): boolean => { const t = soz(v); return t !== '' && t.length <= 24 && B_HAMMA.test(t); };
/** Birlik matni tushunarlimi (uzunroq o'lchovlar ham: «100 м2 окрашиваемой поверхности»). */
export const birlikTanildimi = (v: Xom): boolean => birlikKatagimi(v) || birlikAsoslari(soz(v)).size > 0;
export const mehnatBirligimi = (v: Xom): boolean => /^(?:чел|kishi|киши|ishchi|ишчи|odam|одам).*(?:ч|soat|соат)/u.test(soz(v));
export const mashinaBirligimi = (v: Xom): boolean => /^(?:маш|mash).*(?:ч|soat|соат|смен|smena)/u.test(soz(v));

// ---------------------------------------------------------------- miqdor
const SON = String.raw`(?:\d{1,3}(?:\s\d{3})+(?!\d)(?:[.,]\d+)?|\d+(?:[.,]\d+)?)`;
const IFODA = String.raw`\(?\s?${SON}\s?\)?(?:\s?[*×xхXХ+/−-]\s?\(?\s?${SON}\s?\)?)+`;
const B_DUM = new RegExp(String.raw`^(.*[\d)])\s*(${KOP}(?:${B_HAJM}|км|km))\.?$`, 'iu');

/** «0,95 100 м2»: kasrli sondan keyingi 100 — birlikning ko'paytuvchisi. */
const B_KOPDUM = new RegExp(String.raw`^(.*[.,]\d+)\s+(1\s?0{1,3}\s?${B_HAJM})\.?$`, 'iu');

const QOSH_KOP = /\d\s+1\s?0{1,3}$/;
export type Hajm = { hajm: string | null; /** katakning o'zida yozilgan birlik */ birlik: string | null; noaniq: boolean };
const YOQ: Hajm = { hajm: null, birlik: null, noaniq: false };

/** Double shovqini va eksponentasiz o'nlik matn. */
function sonMatni(n: number): string {
  let s = String(Number(n.toPrecision(15)));
  if (/e/i.test(s)) s = n.toFixed(12).replace(/\.?0+$/, '');
  return s;
}
/** «1 234,5», «1.234,50», «0.95» → kanonik matn; son bo'lmasa null. */
function sonOqi(t: string): string | null {
  let s = t;
  if (/^\d{1,3}(?:\s\d{3})+(?:[.,]\d+)?$/.test(s)) s = s.replace(/\s/g, '');
  if (/^\d{1,3}(?:\.\d{3})+,\d+$/.test(s)) s = s.replace(/\./g, '');
  else if (/^\d{1,3}(?:,\d{3})+\.\d+$/.test(s)) s = s.replace(/,/g, '');
  if (!/^\d+(?:[.,]\d+)?$/.test(s)) return null;
  const [i, f = ''] = s.replace(',', '.').split('.');
  const butun = i.replace(/^0+(?=\d)/, ''); const kasr = f.replace(/0+$/, '');
  return kasr ? `${butun}.${kasr}` : butun;
}
const musbat = (h: string | null, birlik: string | null): Hajm => (h != null && Number(h) > 0 ? { hajm: h, birlik, noaniq: false } : { hajm: null, birlik, noaniq: true });

/** Miqdor katagi: son, «14,4 м2», «12*0,6*0,1», «2,5х4=10». Bo'sh yoki «-» — yo'q; qolgan tushunarsizi — noaniq. */
export function hajmOqi(v: Xom): Hajm {
  if (typeof v === 'number') return Number.isFinite(v) && v > 0 ? musbat(sonMatni(v), null) : { hajm: null, birlik: null, noaniq: true };
  // Bir katakda alt-alta (yoki keng oraliq bilan) yozilgan ikki son bitta songa yopishmaydi: «120⏎150» — 120 150 emas.
  const bolak = String(v ?? '').split(/[\r\n\t]+|(?<=\d)[ \u00A0]{2,}(?=\d)/).map(s => s.trim()).filter(s => /\d/.test(s));
  if (bolak.length > 1 && bolak.slice(1).some(s => !/^[+*×=]/.test(s))) return { hajm: null, birlik: null, noaniq: true };
  let t = toza(v).replace(/^=\s*/, '');
  if (!/[\p{L}\p{N}#?]/u.test(t)) return YOQ;
  let birlik: string | null = null;
  const bm = B_KOPDUM.exec(t) ?? B_DUM.exec(t);
  if (bm) { t = bm[1].trim(); birlik = bm[2].trim(); }
  t = t.replace(/(\d)[.,]$/, '$1');
  // «95 100 м2»: 95 100 м2 mi yoki 95 × 100 м2 mi — bilib bo'lmaydi.
  if (birlik && QOSH_KOP.test(t)) return { hajm: sonOqi(t), birlik, noaniq: true };
  const oddiy = sonOqi(t);
  if (oddiy != null) return musbat(oddiy, birlik);
  const noaniq: Hajm = { hajm: null, birlik, noaniq: true };
  if (!/^[\d\s.,()+*×xхXХ/=−–-]+$/.test(t)) return noaniq;
  const qism = t.split('=').map(s => s.trim());
  // Faqat «*» yoki «+» bor yozuv ifoda; «5-7», «5/3», «(12)» — oraliq/manfiy/ikki qiymat bo'lishi mumkin.
  if (qism.length > 2 || !/[*×xхXХ+]/.test(qism[0])) return noaniq;
  try {
    const { qiymat } = ifodaHisobla(qism[0].replace(/[–]/g, '-'));
    if (qism.length === 2) {
      const natija = sonOqi(qism[1]);
      const xona = (natija?.split('.')[1] ?? '').length;
      // Yozilgan natija hisobga (o'z aniqligida) to'g'ri kelmasa — qaysi biri to'g'riligi noma'lum.
      if (natija == null || Math.abs(Number(natija) - Number(qiymat)) > 0.5000001 * 10 ** -xona) return noaniq;
    }
    // «60х60» — plitka o'lchami ham bo'lishi mumkin: qiymat ko'rsatiladi, lekin tasdiq so'raladi.
    // «5×10²» darajasi yo'qolib «5×102» bo'lib keladi.
    if (qism.length === 1 && /[*×xхXХ]\s*10[2-9]$/.test(qism[0])) return { hajm: qiymat, birlik, noaniq: true };
    if (qism.length === 1 && /^\d{2,}\s*[xхXХ×]\s*\d{2,}$/.test(qism[0])) return { hajm: qiymat, birlik, noaniq: true };
    return musbat(qiymat, birlik);
  } catch { return noaniq; }
}

// ---------------------------------------------------------------- shifr
const KOD = String.raw`(?:[ЕEЦУCСR]{1,2}\s?\d{1,4}(?:\s?[-–.]\s?\d{1,4}){1,4}|\d{1,2}(?:[-–.]\d{1,3}){3}|\d{1,2}-\d{2}-\d{3}(?:-\d{1,3})?)(?![\p{L}\d])`;
const KOD_BOSHI = new RegExp(`^(${KOD})`, 'u');
const ME_YOR = /^(?:шн[кқ]|shn[qk]|гэсн\p{L}*|фер\p{L}*|тер\p{L}*|снип)(?!\p{L})[\s:№-]*/iu;
/** Norma/resurs shifri («Е11-01-011-01», «11-01-011-01», «С124-55»); «ШНК» old qo'shimchasi olinadi. Boshqa matn — null. */
export function kodOqi(v: Xom): string | null {
  let t = toza(v).replace(ME_YOR, '');
  // «ШНК 4.02.11-04 Е11-01-011-01»: hujjat raqami emas, harfli shifr olinadi.
  if (ME_YOR.test(toza(v))) t = t.replace(/^[\d.\-–\s]+(?=[ЕEЦУCС]\s?\d)/iu, '');
  const m = KOD_BOSHI.exec(t.toUpperCase());
  return m ? t.slice(0, m[1].length).trim() : null;
}
export const resursKodimi = (k: string | null): boolean => k != null && /^[СC]\s?\d/iu.test(k);
export const ishKodimi = (k: string | null): boolean => k != null && !resursKodimi(k);
/** Nom boshida yozilgan shifr: faqat harfli yoki 4 guruhli ko'rinish. */
export function nomdanKod(nom: string): { kod: string | null; nom: string } {
  const k = kodOqi(nom);
  if (!k) return { kod: null, nom };
  const qoldiq = nom.slice(nom.indexOf(k) + k.length).replace(/^[\s.,:;–-]+/, '');
  return harfSoni(qoldiq) >= 3 ? { kod: k, nom: qoldiq } : { kod: null, nom };
}

// ---------------------------------------------------------------- tartib raqami
export const raqamOqi = (v: Xom): string | null => {
  const t = toza(v);
  const m = /^(\d{1,4}(?:[.\-/]\d{1,3}){0,3}\p{L}?|[IVXХ]{1,5}|\p{L})[.)*]?$/u.exec(t);
  return m ? m[1] : null;
};

// ---------------------------------------------------------------- matn satri
export type Satr = { nom: string; birlik: string | null; hajm: string | null; izoh: string | null };
const AJR = String.raw`(?:\s*[:;=|]\s*|\s+[-–—]+\s*|\s*[–—]\s*|,\s+|\s*\(\s*)`;
const DUM = String.raw`\.?\s*\)?(?:\s*\(([^()]*)\))?\s*[.;,]?$`;
const CHEK = String.raw`(?![\p{L}\p{N}/])`;
const S_AJR = new RegExp(`^(.*?\\p{L}.*?)${AJR}(${IFODA}(?:\\s?=\\s?${SON})?|${SON})\\s*(${KOP}${B_HAJM})${CHEK}${DUM}`, 'iu');
const S_BIRLIK_OLDIN = new RegExp(`^(.*?\\p{L}.*?)(${AJR}|\\s+)(${KOP}${B_HAJM})${CHEK}\\.?\\s*(\\)?\\s*[-–—:;=,|]\\s*|\\s+)(${IFODA}|${SON})\\s*[.;]?$`, 'iu');
const S_BOSHLIQ = new RegExp(`^(.*?\\p{L}\\S*)\\s+((?:.*?\\s)??)(${IFODA}|${SON})\\s*(${KOP}${B_HAJM})${CHEK}${DUM}`, 'iu');
const S_HAJM_OLDIN = new RegExp(`^(${IFODA}|${SON})\\s*(${KOP}${B_HAJM})${CHEK}\\.?\\s*[-–—:,]?\\s*(\\p{L}.+)$`, 'iu');
const S_BIRLIKSIZ = new RegExp(`^(.*?\\p{L}.*?)(?:\\s*[:;=|]\\s*|\\s+[-–—]+\\s*)(${IFODA}|${SON})\\s*$`, 'iu');
const S_BIRINCHI = new RegExp(`^([^\\d(]*\\p{L}{3}[^\\d(]*?)\\s*[-–—:]?\\s(${SON})\\s*(${B_HAJM})${CHEK}\\s*((?:[xх×*]\\s*\\d[\\d\\s.,]*(?:=.*)?)|\\(${SON}\\s*${B_HAJM}\\))$`, 'iu');
/** «1 250», «12 000,5»: guruhlangan mingliklar yoki yonma-yon ikki son. */
export const mingSon = (s: string): boolean => /^[1-9]\d{0,2}(?:\s\d{3})+(?:[.,]\d+)?$/.test(s.trim());
/** Sondan oldin turganda son o'lcham bo'ladigan so'zlar («толщиной 50», «на 10», «до 4»). */
const OLCHAM_SOZI = /(?:^|\s)(?:до|от|на|по|в|из|с|со|за|при|свыше|более|менее|через|марки|класса|тип|типа|толщ\S*|высот\S*|глубин\S*|ширин\S*|длин\S*|диаметр\S*|пролет\S*|сечени\S*|массой|весом|объемом|площадью|qalinlig\S*|balandlig\S*|diametr\S*|uzunlig\S*|kenglig\S*|markali|қалинлиг\S*|баландлиг\S*)$/iu;
const YOLGIZ_HARF = /^[мmтtлl]\.?$/iu;

/**
 * «Nom - 12,5 м2», «Nom, м2 - 12,5», «12,5 м² nom» satri. `erkin` — tashlab yozilgan matn: ajratgichsiz «Nom 12,5 м2» ham;
 * jadval katagida (erkin=false) aniq ajratgich talab qilinadi. Tanilmasa null.
 */
export function satrOqi(matn: string, erkin: boolean): Satr | null {
  const s = satrOqish(matn, erkin);
  return s?.hajm && s.birlik && QOSH_KOP.test(s.hajm) ? { ...s, hajm: `${s.hajm} ${s.birlik}` } : s;
}
function satrOqish(matn: string, erkin: boolean): Satr | null {
  const t = toza(matn);
  // «h=1,1 м», «S=45 м2» — oldingi satrning o'lchami, ish emas.
  if (!/\d/.test(t) || /^[\p{L}Øø∅]{1,2}\s*=/u.test(t)) return null;
  // «Стяжка 45 м2 × 25000 = 1 125 000», «Щебень 12 м3 (29 т)»: birinchisi hajm, qolgani narx yoki boshqa o'lchov — izohga.
  const birinchi = erkin ? S_BIRINCHI.exec(t) : null;
  if (birinchi) return { nom: nomTozala(birinchi[1]), hajm: birinchi[2], birlik: birinchi[3].trim(), izoh: toza(birinchi[4]) };
  let m = S_AJR.exec(t);
  // Ajratgichdan keyin bitta son + bitta birlik: «Труба, 6 м» kabi o'lcham ham bo'lishi mumkin — faqat erkin matnda.
  if (m && (erkin || !/,\s*$|\(\s*$/.test(t.slice(m[1].length, t.indexOf(m[2], m[1].length))))) return { nom: nomTozala(m[1]), hajm: m[2], birlik: m[3].trim(), izoh: toza(m[4]) || null };
  if (erkin) {
    m = S_HAJM_OLDIN.exec(t);
    if (m) return { nom: nomTozala(m[3]), hajm: m[1], birlik: m[2].trim(), izoh: null };
  }
  m = S_BIRLIK_OLDIN.exec(t);
  // «…, М-200», «… М200»: beton/qorishma markasi, miqdor emas.
  // «Ферма Т-2», «Плита Пм-1»: marka.
  if (m && m[4] === '-' && !m[2].trim() && /^\d{1,2}$/.test(m[5].trim())) m = null;
  if (m && /^[мm]$/iu.test(m[3].trim()) && !/^\s*[:;=,|–—]|\s-\s/.test(m[4]) && /^\d{2,3}$/.test(m[5].trim())) m = null;
  // «Монтаж дверей 7 шт 250000»: miqdor birlikdan oldin, keyingisi narx bo'lishi mumkin.
  const oldin = m && erkin && !m[2].trim() && !/[-–—:;=,|)]/.test(m[4]) ? new RegExp(`^(.*\\p{L}.*?)\\s(${SON})$`, 'u').exec(m[1].trim()) : null;
  if (m && oldin) return { nom: nomTozala(oldin[1]), hajm: oldin[2], birlik: m[3].trim(), izoh: m[5] };
  if (m) {
    const aniq = m[2].trim() !== '' || /[-–—:;=,|)]/.test(m[4]);
    if (aniq || (erkin && !YOLGIZ_HARF.test(m[3]))) return { nom: nomTozala(m[1]), hajm: m[5], birlik: m[3].trim(), izoh: null };
  }
  if (!erkin) return null;
  m = S_BOSHLIQ.exec(t);
  if (m) {
    const oldi = toza(`${m[1]} ${m[2]}`);
    const son = m[3];
    // «… 50 120 м2», «плитка 60х60 м2» — miqdormi yoki o'lchammi, bilib bo'lmaydi.
    // «Асфальт 12 000 м2»: mingliklari bo'sh joyli son bo'lishi ehtimoli katta — qiymat ko'rsatiladi, `mingSon` bo'yicha baribir so'raladi. «3х4 130 м» emas.
    if (mingSon(son) && /\p{L}{2}$/u.test(oldi)) return { nom: nomTozala(oldi), hajm: son.trim(), birlik: m[4].trim(), izoh: toza(m[5]) || null };
    if (/\s/.test(son.trim()) || /[*×xх+/−-]/iu.test(son)) return { nom: t, hajm: `${son.trim()}?`, birlik: m[4].trim(), izoh: null };
    if (OLCHAM_SOZI.test(oldi)) return null;
    if (YOLGIZ_HARF.test(m[4]) && /(?:ой|ом|ью|ами|ими)$/iu.test(oldi)) return null;
    return { nom: nomTozala(oldi), hajm: son, birlik: m[4].trim(), izoh: toza(m[5]) || null };
  }
  m = S_BIRLIKSIZ.exec(t);
  return m ? { nom: nomTozala(m[1]), hajm: m[2], birlik: null, izoh: null } : null;
}
export const nomTozala = (s: string): string => toza(s).replace(/^[-–—•*·▪]+\s*/, '').replace(/[\s,;:–—|-]+$/, '').trim();

const ERKIN_OLCHOV = new RegExp(String.raw`(\S+)?\s*[=:]?\s*(?<![\d.,])(${SON})\s*(${HAJM_BIRLIK.filter(b => !/^(?:т|t|л|l|га|ga)$/.test(b)).join('|')})(?![\p{L}\p{N}/])`, 'giu');
/** Nom ichida yozilgan boshqa hajmlar («Замена труб ф20 - 35 м, ф25 …»): «высотой 3 м», «площадью до 5 м2» kabi o'lchamlar emas. */
export const nomdagiHajmlar = (nom: string): Array<{ hajm: string; birlik: string }> => [...nom.matchAll(ERKIN_OLCHOV)].filter(m => !OLCHAM_SOZI.test(m[1] ?? '') && !/(?:^|[^\p{L}])[hнldbrδøt]=?$/iu.test(m[1] ?? '')).map(m => ({ hajm: sonOqi(m[2]) ?? m[2], birlik: m[3] }));
/** Qavsdagi izoh hajmga tegishli bo'lishi mumkin: «(было 60)», «(секций 4)»; «(стена 380 мм)» emas. */
export const izohdaSon = (s: string): boolean => /(?<![\p{L}\d.,])\d+(?:[.,]\d+)?(?!\d)(?!\s*(?:мм|см|mm|sm|cm)(?!\p{L}))/u.test(s);
/** «120 м2» — nomsiz satr: oldingi satrdagi ishning o'lchovi. */
const YOLGIZ_OLCHOV = new RegExp(`^(${SON})\\s*(${KOP}${B_HAJM})\\.?$`, 'iu');
export const yolgizOlchov = (s: string): { hajm: string; birlik: string } | null => { const m = YOLGIZ_OLCHOV.exec(toza(s)); return m ? { hajm: m[1], birlik: m[2] } : null; };

/** Prorab yozuvidagi noaniq birliklar («340 kv», «180 квадрат», «210 кв/м», «2 kamaz») va «км»: ish qatori bo'ladi, birligini foydalanuvchi aytadi. «10 кВ» — kuchlanish. */
const NOANIQ_BIRLIK = /^(.*?\p{L}{3}.*?)(?:\s*[-–—:=]\s*|\s+)(\d{1,3}(?:\s\d{3})+|\d+(?:[.,]\d+)?)\s*((?:(?:тыс\.?|ming|минг)\s)?(?:кв|kv|кв\/м|kv\/m|квадрат(?:а|ов)?|kvadrat|км|km|километр\p{L}*|kilometr|камаз\p{L}*|kamaz|машин[аы]?|mashina|ведр\p{L}*|пач\p{L}*|pachka|qadoq))\.?$/iu;
/** «… — 34 foo»: ajratilgan son yonida notanish so'z — ish, birligi noma'lum. */
const NOTANISH_BIRLIK = /^(.*?\p{L}{3}.*?)(?:\s+[-–—]\s*|\s*[:=]\s*)(\d{1,3}(?:\s\d{3})+|\d+(?:[.,]\d+)?)\s*(?!(?:мм|см|дм|mm|sm|cm|этап|этаж|qavat|қават|секц|блок|год|г|лист|корпус|подъезд|очеред|захват|й|я|е)(?!\p{L}{4}))(\p{L}{1,12}(?:\s\p{L}{1,10})?)\.?$/iu;
export const noaniqBirlik = (s: string): Satr | null => { const m = NOANIQ_BIRLIK.exec(toza(s)); const n = m ?? NOTANISH_BIRLIK.exec(toza(s)); return n && n[3] !== 'кВ' && !OLCHAM_SOZI.test(n[1]) ? { nom: nomTozala(n[1]), hajm: n[2], birlik: n[3], izoh: null } : null; };
/** Messenjer belgisi: «[12:46, 28.12.2026] Ism: …», «28.12.2026, 12:46 - Ism: …». */
export const xabarBelgisiz = (s: string): string => s.replace(/^\s*(?:\[\d{1,2}[:.][^\]]{3,30}\]|\d{1,2}[./]\d{1,2}[./]\d{2,4},? \d{1,2}:\d{2}(?::\d{2})? ?-?)\s*[^:\d]{1,40}:\s*/u, '');

const NOM_DUMI = new RegExp(`^(.*\\p{L}{3}.*?)(?:\\s*[,;]\\s*|\\s+[-–—]\\s*|\\s*\\(\\s*)(${KOP}${B_HAJM})${CHEK}\\.?\\s*\\)?$`, 'iu');
/** «Стяжка, м2» → nom «Стяжка» + birlik «м2». */
export function nomdanBirlik(nom: string): { nom: string; birlik: string } | null {
  const m = NOM_DUMI.exec(nom);
  return m ? { nom: nomTozala(m[1]), birlik: m[2].trim() } : null;
}
