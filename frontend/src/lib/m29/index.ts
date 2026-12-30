/**
 * М-29 — ОТЧЁТ О РАСХОДЕ ОСНОВНЫХ МАТЕРИАЛОВ В СТРОИТЕЛЬСТВЕ В СОПОСТАВЛЕНИИ
 * С РАСХОДОМ, ОПРЕДЕЛЁННЫМ ПО ПРОИЗВОДСТВЕННЫМ НОРМАМ.
 *
 * Egasi (2026-09-28): "M29 oylik va umumiy hamma davr uchun qilib beradigan
 * narsa yo'q. Haqiqiy tizimda resurs va ostatka nazorati to'g'ridan-to'g'ri
 * foydaga katta aloqasi bor" + (o'sha kun) "sarflash kiritilmagan bo'lsa tizim
 * aytsin — bularni qayerga ishlatding".
 *
 * TOZA modul (UI yo'q, ikkinchi hisob yo'q). Manbalar kanonik:
 *   - NORMA BO'YICHA sarf — tasdiqlangan F2 (`t2_f2_tafsilot`, akt_holat=
 *     'tasdiqlangan'): resurs qatorining o'z F2 miqdori (F2 resurs sarfini
 *     o'zi yozadi) yoki, resurs F2 da alohida bo'lmasa, ish (bl) F2 hajmi ×
 *     smeta normasi (`t2_qator.norma`; yo'q bo'lsa resurs hajmi / ish hajmi).
 *     Bazada tekshirilgan: resurs hajmi = norma × ish hajmi.
 *     Qaysi biri ekani HAR AKT bo'yicha alohida hal qilinadi (bir aktda resurs
 *     yozilgan, boshqasida faqat ish bo'lsa — ikkalasi qo'shiladi).
 *   - HAQIQIY sarf — sklad chiqimi (`t2_sklad_harakat`, operatsiya='rasxod');
 *     kirim ('prixod') va obyektlararo ko'chirish — oy balansi uchun.
 * Bog'lash: material = normNom(nom) + normBir(birlik) (M-29 materiallar
 * bo'yicha, kodlar farq qilsa ham bir material). Sklad yozuvi shu kalit,
 * tasdiqlangan sinonim va aniq birlik nisbati bilan (./moslash).
 *
 * Qonunlar: NULL ≠ 0 — chiqimi yozilmagan material uchun "фактически"
 * NOMA'LUM (bo'sh), nol emas (faqat kirim bo'lsa ham); farq ham bo'sh. Oy
 * normasi bor, shu oyda chiqim yozuvi yo'q — oy fakti noma'lum. Hech narsa jim
 * to'g'irlanmaydi — perерасход, asossiz chiqim ("qayerga ishlatildi?"), normasi
 * noma'lum ish, smetada yo'q sklad materiali — hammasi DIQQAT ro'yxatida.
 */
import { kopN, qosh as qoshA } from '../hisob-yadro/yaxlit';
import { m29Moslagich, matKalit, type M29Sinonim } from './moslash';
import { yaxlit2 } from '../hisob-yadro';
import { nakrutkaKat } from '../nakrutka-podval';

export { m29Moslagich, matKalit } from './moslash';
export type { M29Moslagich, M29Sinonim } from './moslash';

export interface M29SmetaQator {
  id: number; ota_id: number | null; tur: string | null;
  kod: string | null; nom: string | null; birlik: string | null;
  hajm: number | null; narx: number | null; norma?: number | null; kat: string | null;
}
export interface M29F2Qator { qator_id: number; oy: string; hajm: number | null; akt_holat: string; /** Bitta F-2 uchun M-29 (WP-10): qator qaysi aktdan. */ akt_id?: number; raqam?: string | null }
export interface M29SkladQator { operatsiya: string; sana: string; nomi: string | null; birligi: string | null; obyomi: number | null }

/** Obyektlararo ko'chirish (t2_sklad_kochirish_harakat) — t2_sklad_harakat ga yozilmaydi, shuning uchun alohida. */
export interface M29Kochirish { sana: string; tomon: 'kirim' | 'chiqim'; nomi: string | null; birligi: string | null; miqdor: number | null }
/** Og'ish sababi: PTO (spisaniya tasdig'ida majburiy) yoki omborchi (Me'yor va chiqim). davr — «YYYY-MM». */
export interface M29SababYozuvi { manba: 'pto' | 'omborchi'; davr: string; sana: string; nomi: string | null; birligi: string | null; sabab: string }
export interface M29Sabab { matn: string; manba: 'pto' | 'omborchi'; sana: string }

export interface M29Kirish {
  smeta: readonly M29SmetaQator[]; f2: readonly M29F2Qator[]; sklad: readonly M29SkladQator[];
  /** Almashtirilgan (eski) smeta versiyasi qatorlari — tasdiqlangan F-2 shularga tegishli bo'lsa. Faqat NORMA manbai: smeta hajmi va narxiga kirmaydi. */
  tarix?: readonly M29SmetaQator[];
  /** null/yo'q — o'qilmagan (noma'lum): «sabab yozilmagan» deb da'vo qilinmaydi, ko'chirish ustunlari bo'sh qoladi. */
  kochirish?: readonly M29Kochirish[] | null;
  sabablar?: readonly M29SababYozuvi[] | null;
  sinonimlar?: readonly M29Sinonim[] | null;
}

/** M-29 guruhlari (hujjat tartibi). ЧЕЛ/МАШ — M-29 ga kirmaydi. */
export const M29_GURUHLAR = [
  { kat: 'МАТ', nom: 'МАТЕРИАЛЫ' },
  { kat: 'КАБ', nom: 'КАБЕЛИ И ПРОВОДА' },
  { kat: 'М/К', nom: 'МЕТАЛЛОКОНСТРУКЦИИ' },
  { kat: 'ОБ', nom: 'ОБОРУДОВАНИЕ' },
] as const;
export type M29Kat = typeof M29_GURUHLAR[number]['kat'];

export interface M29Ish {
  blId: number; kod: string | null; nom: string; birlik: string | null;
  /** Material izi: shu sarfni bergan smeta RESURS qatori (t2_qator.id) — ombor chiqimi shunga bog'lanadi. */
  qatorId: number;
  /** Ish birligiga material normasi (null — noma'lum). */
  norma: number | null;
  /** Ish hajmi (tasdiqlangan F2): davr va boshidan. */
  /** null — F2 da ish hajmi yozilmagan (faqat resurs miqdori bor): NULL ≠ 0. */
  hajmOy: number | null; hajmJami: number | null;
  /** Shu ish bo'yicha normativ sarf. */
  normaOy: number; normaJami: number;
  /** Kamida bitta aktda resurs F2 da o'zi yozilgan (true) — miqdor aktdan; false — hammasi ish hajmi × norma. */
  toGridan: boolean;
  /** Norma noma'lum, ish esa bajarilgan: normaOy/normaJami to'liq emas (0 — «sarf yo'q» degani emas). */
  normaNomalum?: boolean;
}

/** Hisobot oyi bo'yicha ombor harakati: boshi + kirim + kochKirim − chiqim − kochChiqim = oxiri. */
export interface M29Balans {
  boshi: number; kirim: number; chiqim: number; oxiri: number;
  /** null — ko'chirishlar o'qilmagan (noma'lum), hisobga kirmagan. */
  kochKirim: number | null; kochChiqim: number | null;
}

export interface M29Material {
  kalit: string; kat: M29Kat; kod: string | null; nom: string; birlik: string | null;
  /** Smeta narxi (hajm bo'yicha o'rtacha); farqli narxlar bo'lsa ham o'rtacha, izohda. */
  narx: number | null; narxlarFarqli: boolean;
  smetaHajm: number;
  normaOy: number; normaJami: number;
  /** Sklad chiqimi — hech bir chiqim yozilmagan bo'lsa null (faqat kirim bo'lsa ham). Oy: normasi bor, chiqimi yozilmagan oy — null. */
  faktOy: number | null; faktJami: number | null;
  /** fakt − norma: + перерасход, − экономия. */
  farqOy: number | null; farqJami: number | null;
  /** farqJami × narx — foydaga ta'sir (+ yo'qotish, − tejash). */
  farqSummaJami: number | null;
  /** farqOy × narx — shu oyning ta'siri. */
  farqSummaOy?: number | null;
  /** Norma bor-u, chiqim yozilmagan oylar («YYYY-MM»): boshidan beri tejash yakuniy emas. */
  chiqimsizOylar?: string[];
  /** Og'ish sababi (matn, kim, qachon). undefined — sabablar o'qilmagan; null — yozilmagan. */
  sabab?: M29Sabab | null;
  /** Hisobot oyi balansi; null — ombor yozuvi yo'q (noma'lum). */
  balans?: M29Balans | null;
  /** Ombordagi o'z nomi/birligi (chiqim aynan shu nom bilan yozilishi kerak) va qoldig'i, koef: 1 ombor birligi = koef smeta birligi. */
  omborNomlari?: Array<{ nomi: string; birligi: string | null; koef: number; qoldiq: number }>;
  kirimJami: number | null;
  /** Skladdagi qoldiq oy oxirida = kirim − chiqim ± ko'chirish (boshidan). */
  skladQoldiq: number | null;
  ishlar: M29Ish[];
}

export interface M29Diqqat { tur: 'PERERASXOD' | 'ASOSSIZ_CHIQIM' | 'NORMA_YOQ' | 'SMETADA_YOQ' | 'SKLAD_KIRITILMAGAN' | 'NARX_FARQLI' | 'OY_CHIQIMI_YOQ' | 'SABAB_YOQ' | 'F2_QATOR_YOQ'; nom: string; sabab: string; summa?: number | null; /** Material kaliti (jadval qatoriga bog'lash). */ kalit?: string }

export interface M29Natija {
  davr: string;
  guruhlar: Array<{ kat: M29Kat; nom: string; materiallar: M29Material[]; farqSummaJami: number | null; normaSummaJami: number | null }>;
  /** Smetada yo'q, lekin skladdan chiqarilgan materiallar — "qayerga ishlatildi?". */
  smetadaYoq: Array<{ nomi: string; birligi: string | null; kirimJami: number; chiqimOy: number; chiqimJami: number; balans?: M29Balans | null }>;
  diqqat: M29Diqqat[];
  jami: { farqSummaJami: number | null; tejashSumma: number; ortiqchaSumma: number; /** Shu oyning o'zi (farqSummaOy bo'yicha). */ tejashOy?: number; ortiqchaOy?: number };
}

const EPS = 1e-9;
const r6 = (x: number) => kopN(x, 1, 6);

export function m29Kat(q: M29SmetaQator): M29Kat | null {
  const k = nakrutkaKat(q.kat);
  if (k === 'МАТ' || k === 'КАБ' || k === 'М/К' || k === 'ОБ') return k;
  if (k) return null; // ЧЕЛ / МАШ
  return q.tur === 'mat' ? 'МАТ' : q.tur === 'ob' ? 'ОБ' : null;
}

type Sklad = {
  nomi: string; birligi: string | null; noaniq: string[];
  kirimOldin: number; kirimOy: number; chiqimOldin: number; chiqimOy: number; kochKirimOldin: number; kochKirimOy: number; kochChiqimOldin: number; kochChiqimOy: number;
  chiqimBor: boolean; chiqimOylari: Set<string>;
  nomlar: Map<string, { nomi: string; birligi: string | null; koef: number; qoldiq: number }>;
};
const yangiSklad = (nomi: string, birligi: string | null, noaniq: string[]): Sklad => ({
  nomi, birligi, noaniq, kirimOldin: 0, kirimOy: 0, chiqimOldin: 0, chiqimOy: 0, kochKirimOldin: 0, kochKirimOy: 0, kochChiqimOldin: 0, kochChiqimOy: 0,
  chiqimBor: false, chiqimOylari: new Set(), nomlar: new Map(),
});
const yig = (...x: number[]) => r6(x.reduce((s, v) => qoshA(s, v), 0));

function balansOl(x: Sklad, kochBor: boolean): M29Balans {
  const boshi = yig(x.kirimOldin, -x.chiqimOldin, x.kochKirimOldin, -x.kochChiqimOldin);
  return {
    boshi, kirim: r6(x.kirimOy), chiqim: r6(x.chiqimOy), kochKirim: kochBor ? r6(x.kochKirimOy) : null, kochChiqim: kochBor ? r6(x.kochChiqimOy) : null,
    oxiri: yig(boshi, x.kirimOy, x.kochKirimOy, -x.chiqimOy, -x.kochChiqimOy),
  };
}

/** Akt kaliti: akt_id bo'lmasa (eski kirish) — oy. */
const aktKalit = (f: M29F2Qator) => (f.akt_id != null ? `a${f.akt_id}` : `o${f.oy.slice(0, 7)}`);
type AktHajm = Map<string, { oy: string; hajm: number }>;

const OY_NOMI = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
const oyMatni = (oy: string) => `${OY_NOMI[Number(oy.slice(5, 7)) - 1] ?? oy} ${oy.slice(0, 4)}`;

/**
 * Og'ish sababi: shu oyning yozuvi (PTO birinchi, keyin omborchi; bir manbada — eng yangisi). Shu oyda ortiqcha sarf bo'lmasa,
 * boshidan beri og'ishni oldingi oylar yozuvi ham tushuntiradi. Shu oyda ortiqcha sarf bo'lib, eski oy sababi bo'lsa — yetarli emas.
 */
function sababTanla(yozuvlar: readonly M29SababYozuvi[], davr: string, oldingiHam: boolean): M29Sabab | null {
  const tanla = (r: readonly M29SababYozuvi[]) => {
    for (const manba of ['pto', 'omborchi'] as const) {
      const eng = r.filter((x) => x.manba === manba && x.sabab.trim()).sort((a, b) => b.davr.localeCompare(a.davr) || b.sana.localeCompare(a.sana))[0];
      if (eng) return { matn: eng.sabab.trim(), manba, sana: eng.sana.slice(0, 10) };
    }
    return null;
  };
  return tanla(yozuvlar.filter((x) => x.davr === davr)) ?? (oldingiHam ? tanla(yozuvlar.filter((x) => x.davr < davr)) : null);
}

/** «YYYY-MM» (davr) — oy va boshidan beri. */
export function m29Hisobla(k: M29Kirish, davr: string): M29Natija {
  const tarix = k.tarix ?? [];
  const byId = new Map(k.smeta.map((q) => [q.id, q]));
  for (const q of tarix) if (!byId.has(q.id)) byId.set(q.id, q);

  // Tasdiqlangan F2 (hisobot oyigacha) — qator bo'yicha, HAR AKT alohida: keyingi oylar akti bu hisobotni o'zgartirmaydi.
  const f2 = new Map<number, AktHajm>();
  const topilmagan = new Set<number>();
  for (const f of k.f2) {
    if (f.akt_holat !== 'tasdiqlangan' || f.hajm == null) continue;
    const oy = f.oy.slice(0, 7);
    if (oy > davr) continue;
    if (!byId.has(f.qator_id)) topilmagan.add(f.qator_id);
    const m = f2.get(f.qator_id) ?? new Map<string, { oy: string; hajm: number }>();
    const a = aktKalit(f), x = m.get(a);
    if (x) x.hajm = qoshA(x.hajm, f.hajm); else m.set(a, { oy, hajm: f.hajm });
    f2.set(f.qator_id, m);
  }

  const diqqat: M29Diqqat[] = [];
  type Ich = M29Material & { _narxS: number; _narxH: number; _narxlar: Set<number>; _faol: boolean; _oyNorma: Map<string, number>; _nomalumOy: boolean; _nomalumJami: boolean };
  const mats = new Map<string, Ich>();
  const normaYoqIshlar = new Map<string, string>();

  const qatorQosh = (r: M29SmetaQator, faolQator: boolean) => {
    if (r.tur === 'rz' || r.tur === 'bl') return;
    const kat = m29Kat(r);
    if (!kat) return;
    const kalit = matKalit(r.nom, r.birlik);
    let m = mats.get(kalit);
    if (!m) {
      m = {
        kalit, kat, kod: r.kod, nom: r.nom ?? '', birlik: r.birlik, narx: null, narxlarFarqli: false, smetaHajm: 0,
        normaOy: 0, normaJami: 0, faktOy: null, faktJami: null, farqOy: null, farqJami: null, farqSummaJami: null, farqSummaOy: null, chiqimsizOylar: [],
        kirimJami: null, skladQoldiq: null, balans: null, omborNomlari: [], ishlar: [], _narxS: 0, _narxH: 0, _narxlar: new Set(), _faol: faolQator, _oyNorma: new Map(), _nomalumOy: false, _nomalumJami: false,
      };
      mats.set(kalit, m);
    }
    // Smeta hajmi — faqat joriy smeta. Narx — joriy smeta; materialning joriy qatori umuman bo'lmasa — eski versiya narxi.
    if (faolQator) m.smetaHajm = qoshA(m.smetaHajm, r.hajm ?? 0);
    if ((faolQator || !m._faol) && r.narx != null && r.narx > 0) {
      m._narxlar.add(r.narx);
      const w = r.hajm && r.hajm > 0 ? r.hajm : 1;
      m._narxS = qoshA(m._narxS, r.narx * w); m._narxH = qoshA(m._narxH, w);
    }

    const bl = r.ota_id != null ? byId.get(r.ota_id) : undefined;
    const R = f2.get(r.id), B = bl ? f2.get(bl.id) : undefined;
    if (!R && !B) return;
    const norma = r.norma ?? (bl?.hajm && bl.hajm > 0 && r.hajm != null ? r.hajm / bl.hajm : null);
    // To'g'ridan (aktda resurs o'zi yozilgan) + aktda faqat ish yozilganlar uchun hajm × norma.
    let togriOy = 0, togriJami = 0, ishOy = 0, ishJami = 0, hajmOy = 0, hajmJami = 0;
    const oylar = new Map<string, { togri: number; ish: number }>();
    const oyga = (oy: string, togri: number, ish: number) => { const o = oylar.get(oy) ?? { togri: 0, ish: 0 }; o.togri = qoshA(o.togri, togri); o.ish = qoshA(o.ish, ish); oylar.set(oy, o); };
    for (const { oy, hajm } of R?.values() ?? []) { togriJami = qoshA(togriJami, hajm); if (oy === davr) togriOy = qoshA(togriOy, hajm); oyga(oy, hajm, 0); }
    for (const [akt, { oy, hajm }] of B ?? []) {
      hajmJami = qoshA(hajmJami, hajm); if (oy === davr) hajmOy = qoshA(hajmOy, hajm);
      if (R?.has(akt)) continue; // shu aktda resursning o'z miqdori bor
      ishJami = qoshA(ishJami, hajm); if (oy === davr) ishOy = qoshA(ishOy, hajm);
      oyga(oy, 0, hajm);
    }
    const nomalumJami = norma == null && [...oylar.values()].some((o) => Math.abs(o.ish) > EPS);
    const nomalumOy = norma == null && Math.abs(oylar.get(davr)?.ish ?? 0) > EPS;
    const hajmdan = (h: number) => (norma == null ? 0 : kopN(norma, h, 6));
    const blNom = bl?.nom ?? '(ish aniqlanmagan)';
    const ish: M29Ish = {
      blId: bl?.id ?? r.id, kod: bl?.kod ?? null, nom: blNom, birlik: bl?.birlik ?? null, qatorId: r.id, norma,
      hajmOy: B ? hajmOy : null, hajmJami: B ? hajmJami : null,
      normaOy: qoshA(togriOy, hajmdan(ishOy)), normaJami: qoshA(togriJami, hajmdan(ishJami)), toGridan: !!R,
      ...(nomalumJami ? { normaNomalum: true } : {}),
    };
    if (nomalumJami) normaYoqIshlar.set(`${r.nom} — ${blNom}`, kalit);
    // Minus (tuzatish) qatorlari ham qoladi: oyning manfiy normasi ko'rinadi va jami to'g'ri yig'iladi.
    if (![ish.normaOy, ish.normaJami, ish.hajmOy ?? 0, ish.hajmJami ?? 0].some((x) => Math.abs(x) > EPS)) return;
    m.ishlar.push(ish);
    m.normaOy = qoshA(m.normaOy, ish.normaOy); m.normaJami = qoshA(m.normaJami, ish.normaJami);
    m._nomalumOy ||= nomalumOy; m._nomalumJami ||= nomalumJami;
    for (const [oy, o] of oylar) m._oyNorma.set(oy, qoshA(m._oyNorma.get(oy) ?? 0, qoshA(o.togri, hajmdan(o.ish))));
  };
  for (const r of k.smeta) qatorQosh(r, true);
  for (const r of tarix) qatorQosh(r, false);
  for (const [x, kalit] of normaYoqIshlar) diqqat.push({ tur: 'NORMA_YOQ', nom: x, kalit, sabab: 'норма расхода в смете не указана — расход по норме не определён' });
  if (topilmagan.size) {
    diqqat.push({ tur: 'F2_QATOR_YOQ', nom: `Строк Ф-2: ${topilmagan.size}`, sabab: 'строки утверждённых Ф-2 не найдены в смете (заменённая версия не прочитана) — расход по норме по ним не учтён' });
  }

  // Sklad: kalit (tasdiqlangan sinonim, aniq birlik nisbati) bo'yicha harakatlar.
  const mosla = m29Moslagich(mats.values(), k.sinonimlar ?? []);
  const kochBor = k.kochirish != null;
  const skl = new Map<string, Sklad>();
  const harakat = (nomi: string | null, birligi: string | null, sana: string, miqdor: number | null, tur: 'kirim' | 'chiqim' | 'kochKirim' | 'kochChiqim') => {
    if (miqdor == null || !sana) return;
    const oy = sana.slice(0, 7);
    if (oy > davr) return;
    const n = mosla(nomi, birligi);
    const kalit = n.mos ? n.mos.kalit : matKalit(nomi, birligi), koef = n.mos?.koef ?? 1;
    const x = skl.get(kalit) ?? yangiSklad(nomi ?? '', birligi, n.mos ? [] : n.noaniq);
    skl.set(kalit, x);
    const q = koef === 1 ? miqdor : kopN(miqdor, koef, 9);
    const maydon = `${tur}${oy === davr ? 'Oy' : 'Oldin'}` as const;
    x[maydon] = qoshA(x[maydon], q);
    if (tur === 'chiqim') { x.chiqimBor = true; x.chiqimOylari.add(oy); }
    const nk = `${nomi ?? ''}\u0000${birligi ?? ''}`, o = x.nomlar.get(nk) ?? { nomi: nomi ?? '', birligi, koef, qoldiq: 0 };
    o.qoldiq = qoshA(o.qoldiq, tur === 'kirim' || tur === 'kochKirim' ? miqdor : -miqdor);
    x.nomlar.set(nk, o);
  };
  for (const s of k.sklad) {
    if (s.operatsiya === 'prixod') harakat(s.nomi, s.birligi, s.sana, s.obyomi, 'kirim');
    else if (s.operatsiya === 'rasxod') harakat(s.nomi, s.birligi, s.sana, s.obyomi, 'chiqim');
  }
  for (const s of k.kochirish ?? []) harakat(s.nomi, s.birligi, s.sana, s.miqdor, s.tomon === 'kirim' ? 'kochKirim' : 'kochChiqim');

  const smetadaYoq: M29Natija['smetadaYoq'] = [];
  for (const [kalit, x] of skl) {
    const m = mats.get(kalit);
    const kirimJ = yig(x.kirimOldin, x.kirimOy), chiqimJ = yig(x.chiqimOldin, x.chiqimOy), balans = balansOl(x, kochBor);
    if (!m) {
      smetadaYoq.push({ nomi: x.nomi, birligi: x.birligi, kirimJami: kirimJ, chiqimOy: r6(x.chiqimOy), chiqimJami: chiqimJ, balans });
      if (chiqimJ > EPS) {
        const izoh = x.noaniq.length ? ` (подходит несколько позиций сметы: ${x.noaniq.slice(0, 3).join('; ')} — уточните)` : '';
        diqqat.push({ tur: 'SMETADA_YOQ', nom: `${x.nomi} (${x.birligi ?? '—'})`, sabab: `со склада списано ${fmt(chiqimJ)}, но в смете такого материала нет — где использован?${izoh}` });
      }
      continue;
    }
    m.kirimJami = kirimJ; m.balans = balans; m.skladQoldiq = balans.oxiri;
    m.omborNomlari = [...x.nomlar.values()].map((o) => ({ ...o, qoldiq: r6(o.qoldiq) })).sort((a, b) => kopN(b.qoldiq, b.koef, 9) - kopN(a.qoldiq, a.koef, 9));
    if (!x.chiqimBor) continue; // faqat kirim: haqiqiy sarf noma'lum (0 emas), kirim va qoldiq esa ma'lum
    m.faktJami = chiqimJ;
    m.faktOy = x.chiqimOylari.has(davr) ? r6(x.chiqimOy) : m._nomalumOy || r6(m.normaOy) > EPS ? null : 0;
    m.chiqimsizOylar = [...m._oyNorma].filter(([oy, n]) => r6(n) > EPS && !x.chiqimOylari.has(oy)).map(([oy]) => oy).sort();
  }

  const sababXarita = new Map<string, M29SababYozuvi[]>();
  for (const s of k.sabablar ?? []) {
    const n = mosla(s.nomi, s.birligi);
    if (n.mos) sababXarita.set(n.mos.kalit, [...(sababXarita.get(n.mos.kalit) ?? []), s]);
  }

  // Yakuniy hisob va diqqat.
  let tejash = 0, ortiqcha = 0, tejashOy = 0, ortiqchaOy = 0, farqJamiSum: number | null = 0;
  const guruhlar: M29Natija['guruhlar'] = M29_GURUHLAR.map((g) => ({ kat: g.kat, nom: g.nom, materiallar: [] as M29Material[], farqSummaJami: 0 as number | null, normaSummaJami: 0 as number | null }));
  for (const ich of mats.values()) {
    const { _narxS, _narxH, _narxlar, _faol, _oyNorma, _nomalumOy, _nomalumJami, ...m0 } = ich;
    void _faol; void _oyNorma;
    const m: M29Material = m0;
    const b = m.balans;
    const faol = m.ishlar.length > 0 || Math.abs(m.faktJami ?? 0) > EPS || (m.kirimJami ?? 0) > EPS || Math.abs(b?.oxiri ?? 0) > EPS || (b?.kochKirim ?? 0) > EPS || (b?.kochChiqim ?? 0) > EPS;
    if (!faol) continue;
    m.narx = _narxH > 0 ? r6(_narxS / _narxH) : null;
    m.narxlarFarqli = _narxlar.size > 1;
    m.normaOy = r6(m.normaOy); m.normaJami = r6(m.normaJami);
    // Norma qisman noma'lum bo'lsa farq ham noma'lum: chala norma ustidan «перерасход» chiqmaydi.
    if (m.faktOy != null && !_nomalumOy) m.farqOy = yig(m.faktOy, -m.normaOy);
    if (m.faktJami != null && !_nomalumJami) m.farqJami = yig(m.faktJami, -m.normaJami);
    m.farqSummaOy = m.farqOy == null || m.narx == null ? null : yaxlit2(kopN(m.farqOy, m.narx, 2));
    m.farqSummaJami = m.farqJami == null || m.narx == null ? null : yaxlit2(kopN(m.farqJami, m.narx, 2));
    const nomi = `${m.nom} (${m.birlik ?? '—'})`, kalit = m.kalit;
    if (m.faktJami == null && m.normaJami > EPS) {
      const kirim = (m.kirimJami ?? 0) > EPS ? ` (на объект поступило ${fmt(m.kirimJami!)})` : '';
      diqqat.push({ tur: 'SKLAD_KIRITILMAGAN', nom: nomi, kalit, sabab: `по норме израсходовано ${fmt(m.normaJami)}, списание со склада не внесено${kirim} — фактический расход неизвестен` });
    } else if (m.farqJami != null && m.farqJami > EPS) {
      if (m.normaJami <= EPS) diqqat.push({ tur: 'ASOSSIZ_CHIQIM', nom: nomi, kalit, sabab: `со склада списано ${fmt(m.faktJami!)}, а работ с этим материалом по утверждённым Ф-2 нет — где использован?`, summa: m.farqSummaJami });
      else diqqat.push({ tur: 'PERERASXOD', nom: nomi, kalit, sabab: `перерасход ${fmt(m.farqJami)} (${fmt(m.farqJami / m.normaJami * 100)} %) сверх нормы`, summa: m.farqSummaJami });
    }
    if (m.faktJami != null && m.chiqimsizOylar?.length) {
      const shuOy = m.chiqimsizOylar.includes(davr), tejaldi = (m.farqJami ?? 0) < -EPS;
      if (shuOy || tejaldi) {
        const shu = shuOy ? `за ${oyMatni(davr)} по норме израсходовано ${fmt(m.normaOy)}, списание со склада не внесено; ` : '';
        const yakun = tejaldi ? 'экономия с начала строительства не окончательная' : 'итог с начала строительства не окончательный';
        diqqat.push({ tur: 'OY_CHIQIMI_YOQ', nom: nomi, kalit, sabab: `${shu}нет списания за: ${m.chiqimsizOylar.map(oyMatni).join(', ')} — ${yakun}` });
      }
    }
    if (k.sabablar != null) {
      const oyOrtiq = (m.farqOy ?? 0) > EPS, jamiOrtiq = (m.farqJami ?? 0) > EPS;
      m.sabab = sababTanla(sababXarita.get(kalit) ?? [], davr, jamiOrtiq && !oyOrtiq);
      if (!m.sabab && (oyOrtiq || jamiOrtiq)) diqqat.push({ tur: 'SABAB_YOQ', nom: nomi, kalit, sabab: 'причина перерасхода не указана (ни ПТО при утверждении списания, ни кладовщиком)' });
    }
    if (m.narxlarFarqli) diqqat.push({ tur: 'NARX_FARQLI', nom: nomi, kalit, sabab: 'в смете у материала разные цены — сумма отклонения по средней цене' });
    if (m.farqSummaJami != null) { if (m.farqSummaJami > 0) ortiqcha = qoshA(ortiqcha, m.farqSummaJami); else tejash = qoshA(tejash, -m.farqSummaJami); }
    if (m.farqSummaOy != null) { if (m.farqSummaOy > 0) ortiqchaOy = qoshA(ortiqchaOy, m.farqSummaOy); else tejashOy = qoshA(tejashOy, -m.farqSummaOy); }
    guruhlar.find((x) => x.kat === m.kat)!.materiallar.push(m);
  }
  for (const g of guruhlar) {
    g.materiallar.sort((a, b) => a.nom.localeCompare(b.nom, 'ru'));
    let fs: number | null = 0, ns: number | null = 0;
    for (const m of g.materiallar) {
      if (m.farqSummaJami == null) { if (m.faktJami != null) fs = null; } else if (fs != null) fs = qoshA(fs, m.farqSummaJami);
      if (m.narx == null) ns = null; else if (ns != null) ns = qoshA(ns, m.normaJami * m.narx);
    }
    g.farqSummaJami = fs == null ? null : yaxlit2(fs);
    g.normaSummaJami = ns == null ? null : yaxlit2(ns);
    if (g.farqSummaJami == null) farqJamiSum = null; else if (farqJamiSum != null) farqJamiSum = qoshA(farqJamiSum, g.farqSummaJami);
  }
  // Tartib: eng katta pul ta'siri birinchi.
  diqqat.sort((a, b) => Math.abs(b.summa ?? 0) - Math.abs(a.summa ?? 0));
  return {
    davr, guruhlar: guruhlar.filter((g) => g.materiallar.length), smetadaYoq, diqqat,
    jami: {
      farqSummaJami: farqJamiSum == null ? null : yaxlit2(farqJamiSum), tejashSumma: yaxlit2(tejash), ortiqchaSumma: yaxlit2(ortiqcha),
      tejashOy: yaxlit2(tejashOy), ortiqchaOy: yaxlit2(ortiqchaOy),
    },
  };
}

function fmt(x: number): string {
  return x.toLocaleString('ru-RU', { maximumFractionDigits: 3 });
}
