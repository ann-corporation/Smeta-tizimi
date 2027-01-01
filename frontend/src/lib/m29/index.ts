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
 *     kirim ('prixod') va obyektlararo ko'chirish — oy balansi uchun. M-29 hujjatisiz
 *     yozilgan chiqim ham obyekt skladidan ketgan: sarfda BIR marta sanaladi va
 *     «hujjatsiz» qismi alohida aytiladi.
 *   - MARKAZIY OMBORDAN TO'G'RIDAN (eski `ombor_chiqim_v1`, obyekt nomiga): obyekt
 *     skladiga kirim qilinmagan, sarfi yozilmagan — sarf ham, qoldiq ham emas,
 *     alohida miqdor (`togridan`) va diqqat.
 * Bog'lash: material = normNom(nom) + normBir(birlik) (M-29 materiallar
 * bo'yicha, kodlar farq qilsa ham bir material). Sklad yozuvi shu kalit,
 * tasdiqlangan sinonim va aniq birlik nisbati bilan (./moslash).
 *
 * Qonunlar: NULL ≠ 0 — chiqimi yozilmagan material uchun "фактически"
 * NOMA'LUM (bo'sh), nol emas (faqat kirim bo'lsa ham); farq ham bo'sh. Oy
 * normasi bor, shu oyda chiqim yozuvi yo'q — oy fakti noma'lum; ishi bajarilgan,
 * smeta normasi yo'q — norma NOMA'LUM (null; ma'lum qismi normaMalum* da). Hech narsa jim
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
export interface M29SkladQator { operatsiya: string; sana: string; nomi: string | null; birligi: string | null; obyomi: number | null;
  manba?: string | null; /** Qaysi M-29 hujjati yozgan; null — hujjatsiz (qo'lda yoki eski avtomatik); undefined — o'qilmagan. */ m29_hujjat_id?: number | null }
/** Markaziy ombordan obyekt nomiga TO'G'RIDAN yozilgan eski chiqim (oy + nom + birlik jami). Obyekt skladiga kirim qilinmagan, sarfi yozilmagan. */
export interface M29TogridanYozuv { davr: string; nomi: string | null; birligi: string | null; /** null — miqdori yozilmagan. */ berildi: number | null; qaytdi: number | null; /** Berish yozuvlari soni. */ soni: number }

/** Buyurtmachi bergan (davalcheskiy) deb belgilangan kirim (t2_ombor_kirim_egasi). Markaziy ombordagisi ham: obyekt skladiga hali o'tmagan bo'lishi mumkin. */
export interface M29BuyurtmachiKirimi { sana: string; nomi: string | null; birligi: string | null; miqdor: number | null; /** Markaziy omborda shu materialdan o'zimizniki ham bor: obyektga qaysi biri berilgani yozilmagan. */ aralash?: boolean }

/** Obyektlararo ko'chirish (t2_sklad_kochirish_harakat) — t2_sklad_harakat ga yozilmaydi, shuning uchun alohida. */
export interface M29Kochirish { sana: string; tomon: 'kirim' | 'chiqim'; nomi: string | null; birligi: string | null; miqdor: number | null }
/** Og'ish sababi: PTO (spisaniya tasdig'ida majburiy) yoki omborchi (Me'yor va chiqim). davr — «YYYY-MM». */
export interface M29SababYozuvi { manba: 'pto' | 'omborchi'; davr: string; sana: string; nomi: string | null; birligi: string | null; sabab: string;
  /** true — eski yozuvda oy yo'q, davr saqlangan sanadan olingan. */ sanaBoyicha?: boolean }
export interface M29Sabab { matn: string; manba: 'pto' | 'omborchi'; sana: string; /** Yozuvda oy ko'rsatilmagan: oyi saqlangan sana bo'yicha olindi. */ sanaBoyicha?: boolean }

export interface M29Kirish {
  smeta: readonly M29SmetaQator[]; f2: readonly M29F2Qator[]; sklad: readonly M29SkladQator[];
  /** Almashtirilgan (eski) smeta versiyasi qatorlari — tasdiqlangan F-2 shularga tegishli bo'lsa. Faqat NORMA manbai: smeta hajmi va narxiga kirmaydi. */
  tarix?: readonly M29SmetaQator[];
  /** null/yo'q — o'qilmagan (noma'lum): «sabab yozilmagan» deb da'vo qilinmaydi, ko'chirish ustunlari bo'sh qoladi. */
  kochirish?: readonly M29Kochirish[] | null;
  /** null — o'qilmadi (hisobotda aytiladi); undefined — so'ralmagan. */
  togridan?: readonly M29TogridanYozuv[] | null;
  /** null — o'qilmadi (kimniki ekani noma'lum); undefined — so'ralmagan. Sklad yozuvlariga QO'SHILMAYDI: ularning ichidagi buyurtmachiniki qismi. */
  buyurtmachi?: readonly M29BuyurtmachiKirimi[] | null;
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
  /** Shu ish bo'yicha normativ sarf; null — ish bajarilgan, normasi noma'lum (0 emas). */
  normaOy: number | null; normaJami: number | null;
  /** Kamida bitta aktda resurs F2 da o'zi yozilgan (true) — miqdor aktdan; false — hammasi ish hajmi × norma. */
  toGridan: boolean;
  /** Norma noma'lum, ish esa bajarilgan (boshidan beri). */
  normaNomalum?: boolean;
}

/** Hisobot oyi bo'yicha ombor harakati: boshi + kirim + kochKirim − chiqim − kochChiqim = oxiri. */
export interface M29Balans {
  boshi: number; kirim: number; chiqim: number; oxiri: number;
  /** null — ko'chirishlar o'qilmagan (noma'lum), hisobga kirmagan. */
  kochKirim: number | null; kochChiqim: number | null;
}

/** Alohida ko'rsatiladigan miqdor (hisobot oyi va boshidan) va yozuvlar soni. null — miqdori yozilmagan yozuv bor. */
export interface M29Alohida { oy: number | null; jami: number | null; soniOy: number; soniJami: number }

/** Buyurtmachi bergan qism. Sarfi va qaytariladigan qoldig'i faqat materialning hammasi buyurtmachiniki bo'lsa ma'lum: aralash bo'lsa qaysi biri sarflangani yozilmagan. */
export interface M29Buyurtmachi extends M29Alohida {
  aralash: boolean;
  /** Olingan − obyektdan chiqib ketgan. null — noma'lum. */
  qoldiq: number | null;
}

export interface M29Material {
  kalit: string; kat: M29Kat; kod: string | null; nom: string; birlik: string | null;
  /** Smeta narxi (hajm bo'yicha o'rtacha); farqli narxlar bo'lsa ham o'rtacha, izohda. */
  narx: number | null; narxlarFarqli: boolean;
  smetaHajm: number;
  /** null — normasi noma'lum ish bor: jami norma noma'lum; ma'lum ishlar yig'indisi normaMalum* da («10 + noma'lum»). */
  normaOy: number | null; normaJami: number | null;
  normaMalumOy?: number; normaMalumJami?: number;
  /** Sklad chiqimi — hech bir chiqim yozilmagan bo'lsa null (faqat kirim bo'lsa ham). Oy: normasi bor, chiqimi yozilmagan oy — null. */
  faktOy: number | null; faktJami: number | null;
  /** Miqdori yozilmagan chiqim bor (fakt null): qolgan yozuvlar yig'indisi. */
  faktMalumOy?: number; faktMalumJami?: number;
  /** fakt − norma: + перерасход, − экономия. */
  farqOy: number | null; farqJami: number | null;
  /** farqJami × narx — foydaga ta'sir (+ yo'qotish, − tejash). */
  farqSummaJami: number | null;
  /** farqOy × narx — shu oyning ta'siri. */
  farqSummaOy?: number | null;
  /** F-2 tuzatish oyi (norma manfiy, chiqim yo'q): fakt − norma — oldingi davrlar tuzatmasi, ortiqcha sarf EMAS (farqOy null). */
  tuzatishOy?: number | null;
  /** Norma bor-u, chiqim yozilmagan oylar («YYYY-MM»): boshidan beri tejash yakuniy emas. */
  chiqimsizOylar?: string[];
  /** Og'ish sababi (matn, kim, qachon). undefined — sabablar o'qilmagan; null — yozilmagan. */
  sabab?: M29Sabab | null;
  /** Hisobot oyi balansi; null — ombor yozuvi yo'q (noma'lum). */
  balans?: M29Balans | null;
  /** Ombordagi o'z nomi/birligi (chiqim aynan shu nom bilan yozilishi kerak) va qoldig'i, koef: 1 ombor birligi = koef smeta birligi. */
  omborNomlari?: Array<{ nomi: string; birligi: string | null; koef: number; qoldiq: number }>;
  /** Markaziy ombordan to'g'ridan berilgan (qaytgani ayirilgan): sarflangani NOMA'LUM — faktga, farqqa va obyekt qoldig'iga KIRMAYDI. null — yo'q. */
  togridan?: M29Alohida | null;
  /** «Haqiqiy» ning ICHIDA: M-29 hujjatisiz yozilgan chiqim (ustiga qo'shilmaydi). null — yo'q. */
  hujjatsiz?: M29Alohida | null;
  /** Buyurtmachi bergan (davalcheskiy) miqdor. null — yo'q; undefined — o'qilmagan. */
  buyurtmachi?: M29Buyurtmachi | null;
  kirimJami: number | null;
  /** Skladdagi qoldiq oy oxirida = kirim − chiqim ± ko'chirish (boshidan). */
  skladQoldiq: number | null;
  ishlar: M29Ish[];
}

export interface M29Diqqat { tur: 'PERERASXOD' | 'ASOSSIZ_CHIQIM' | 'NORMA_YOQ' | 'SMETADA_YOQ' | 'SKLAD_KIRITILMAGAN' | 'NARX_FARQLI' | 'OY_CHIQIMI_YOQ' | 'SABAB_YOQ' | 'F2_QATOR_YOQ' | 'MIQDOR_YOQ' | 'TOGRIDAN_CHIQIM'; nom: string; sabab: string; summa?: number | null; /** Material kaliti (jadval qatoriga bog'lash). */ kalit?: string }

export interface M29Natija {
  davr: string;
  guruhlar: Array<{ kat: M29Kat; nom: string; materiallar: M29Material[]; farqSummaJami: number | null; normaSummaJami: number | null }>;
  /** Smetada yo'q, lekin skladdan chiqarilgan materiallar — "qayerga ishlatildi?". */
  smetadaYoq: Array<{ nomi: string; birligi: string | null; /** null — miqdori yozilmagan yozuv bor (noma'lum). */ kirimJami: number | null; chiqimOy: number | null; chiqimJami: number | null; balans?: M29Balans | null; togridan?: M29Alohida | null; buyurtmachi?: M29Buyurtmachi | null; hujjatsiz?: M29Alohida | null }>;
  /** Markaziy ombordan to'g'ridan chiqimlar o'qilmadi — «yo'q» deb da'vo qilinmaydi. */
  togridanOqilmagan?: true;
  /** Buyurtmachi bergan material belgilari o'qilmadi — «yo'q» deb da'vo qilinmaydi. */
  buyurtmachiOqilmagan?: true;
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
  /** Miqdori yozilmagan yozuvlar oylari (NULL ≠ 0). */
  miqdorsizChiqim: Set<string>; miqdorsizKirim: Set<string>; miqdorsizKoch: Set<string>;
  nomlar: Map<string, { nomi: string; birligi: string | null; koef: number; qoldiq: number }>;
  hujjatsiz: M29Alohida;
  /** Eski Fakt-trigger (manba 'trigger') yozmagan chiqim ham bor. */
  qolChiqim: boolean;
};
const yangiAlohida = (): M29Alohida => ({ oy: 0, jami: 0, soniOy: 0, soniJami: 0 });
/** Bitta miqdorsiz yozuv — jami ham noma'lum (null). */
function alohidaQosh(x: M29Alohida, shuOy: boolean, miqdor: number | null, soni: number): void {
  x.jami = miqdor == null || x.jami == null ? null : qoshA(x.jami, miqdor); x.soniJami += soni;
  if (shuOy) { x.oy = miqdor == null || x.oy == null ? null : qoshA(x.oy, miqdor); x.soniOy += soni; }
}
const alohidaBor = (x: M29Alohida) => x.oy == null || x.jami == null || Math.abs(x.oy) > EPS || Math.abs(x.jami) > EPS;
const alohidaOl = (x: M29Alohida | undefined): M29Alohida | null => (x && alohidaBor(x) ? { ...x, oy: x.oy == null ? null : r6(x.oy), jami: x.jami == null ? null : r6(x.jami) } : null);
const yangiSklad = (nomi: string, birligi: string | null, noaniq: string[]): Sklad => ({
  nomi, birligi, noaniq, kirimOldin: 0, kirimOy: 0, chiqimOldin: 0, chiqimOy: 0, kochKirimOldin: 0, kochKirimOy: 0, kochChiqimOldin: 0, kochChiqimOy: 0,
  chiqimBor: false, chiqimOylari: new Set(), miqdorsizChiqim: new Set(), miqdorsizKirim: new Set(), miqdorsizKoch: new Set(), nomlar: new Map(), hujjatsiz: yangiAlohida(), qolChiqim: false,
});
const yig = (...x: number[]) => r6(x.reduce((s, v) => qoshA(s, v), 0));

/** Miqdorsiz yozuv bo'lsa qoldiq ham noma'lum — balans yo'q. */
function balansOl(x: Sklad, kochBor: boolean): M29Balans | null {
  if (x.miqdorsizChiqim.size || x.miqdorsizKirim.size || x.miqdorsizKoch.size) return null;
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
      const eng = r.filter((x) => x.manba === manba && x.sabab.trim()).sort((a, b) => b.davr.localeCompare(a.davr) || Number(!!a.sanaBoyicha) - Number(!!b.sanaBoyicha) || b.sana.localeCompare(a.sana))[0];
      if (eng) return { matn: eng.sabab.trim(), manba, sana: eng.sana.slice(0, 10), ...(eng.sanaBoyicha ? { sanaBoyicha: true } : {}) };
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
  type Ich = Omit<M29Material, 'normaOy' | 'normaJami'> & { normaOy: number; normaJami: number; _narxS: number; _narxH: number; _narxlar: Set<number>; _faol: boolean; _oyNorma: Map<string, number>; _nomalumOy: boolean; _nomalumJami: boolean };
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
    /** Norma noma'lum bo'lsa — faqat ma'lum (aktda yozilgan) qismi; noma'lumligi nomalumOy/nomalumJami bilan alohida yuradi. */
    const hajmdan = (h: number) => (norma == null ? 0 : kopN(norma, h, 6));
    const malumOy = qoshA(togriOy, hajmdan(ishOy)), malumJami = qoshA(togriJami, hajmdan(ishJami));
    const blNom = bl?.nom ?? '(ish aniqlanmagan)';
    const ish: M29Ish = {
      blId: bl?.id ?? r.id, kod: bl?.kod ?? null, nom: blNom, birlik: bl?.birlik ?? null, qatorId: r.id, norma,
      hajmOy: B ? hajmOy : null, hajmJami: B ? hajmJami : null,
      normaOy: nomalumOy ? null : malumOy, normaJami: nomalumJami ? null : malumJami, toGridan: !!R,
      ...(nomalumJami ? { normaNomalum: true } : {}),
    };
    if (nomalumJami) normaYoqIshlar.set(`${r.nom} — ${blNom}`, kalit);
    // Minus (tuzatish) qatorlari ham qoladi: oyning manfiy normasi ko'rinadi va jami to'g'ri yig'iladi.
    if (![malumOy, malumJami, ish.hajmOy ?? 0, ish.hajmJami ?? 0].some((x) => Math.abs(x) > EPS)) return;
    m.ishlar.push(ish);
    m.normaOy = qoshA(m.normaOy, malumOy); m.normaJami = qoshA(m.normaJami, malumJami);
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
  const harakat = (nomi: string | null, birligi: string | null, sana: string, miqdor: number | null, tur: 'kirim' | 'chiqim' | 'kochKirim' | 'kochChiqim', hujjatsizmi = false, avto = false) => {
    if (!sana) return;
    const oy = sana.slice(0, 7);
    if (oy > davr) return;
    const n = mosla(nomi, birligi);
    const kalit = n.mos ? n.mos.kalit : matKalit(nomi, birligi), koef = n.mos?.koef ?? 1;
    const x = skl.get(kalit) ?? yangiSklad(nomi ?? '', birligi, n.mos ? [] : n.noaniq);
    skl.set(kalit, x);
    if (tur === 'chiqim' && !avto) x.qolChiqim = true;
    if (hujjatsizmi) alohidaQosh(x.hujjatsiz, oy === davr, miqdor == null ? null : koef === 1 ? miqdor : kopN(miqdor, koef, 9), miqdor == null || miqdor > 0 ? 1 : 0);
    if (miqdor == null) { // miqdori yozilmagan yozuv jim tashlanmaydi: jami noma'lum bo'ladi
      (tur === 'chiqim' ? x.miqdorsizChiqim : tur === 'kirim' ? x.miqdorsizKirim : x.miqdorsizKoch).add(oy);
      if (tur === 'chiqim') { x.chiqimBor = true; x.chiqimOylari.add(oy); }
      return;
    }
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
    else if (s.operatsiya === 'rasxod') harakat(s.nomi, s.birligi, s.sana, s.obyomi, 'chiqim', s.m29_hujjat_id === null, s.manba === 'trigger');
  }
  for (const s of k.kochirish ?? []) harakat(s.nomi, s.birligi, s.sana, s.miqdor, s.tomon === 'kirim' ? 'kochKirim' : 'kochChiqim');

  // Markaziy ombordan to'g'ridan chiqim: sarf ham, kirim ham emas — alohida miqdor (balans va fakt o'zgarmaydi).
  const togri = new Map<string, M29Alohida & { nomi: string; birligi: string | null; noaniq: string[] }>();
  for (const s of k.togridan ?? []) {
    if (!s.davr || s.davr > davr) continue;
    const n = mosla(s.nomi, s.birligi), kalit = n.mos ? n.mos.kalit : matKalit(s.nomi, s.birligi), koef = n.mos?.koef ?? 1;
    const x = togri.get(kalit) ?? { ...yangiAlohida(), nomi: s.nomi ?? '', birligi: s.birligi, noaniq: n.mos ? [] : n.noaniq };
    togri.set(kalit, x);
    const sof = s.berildi == null || s.qaytdi == null ? null : qoshA(s.berildi, -s.qaytdi);
    alohidaQosh(x, s.davr === davr, sof == null || koef === 1 ? sof : kopN(sof, koef, 9), s.soni);
  }
  const togridanOl = (kalit: string): M29Alohida | null => { const x = togri.get(kalit); return x ? alohidaOl({ oy: x.oy, jami: x.jami, soniOy: x.soniOy, soniJami: x.soniJami }) : null; };
  const togridanDiqqat = (nom: string, x: M29Alohida, oxiri: string, kalit?: string) => diqqat.push({ tur: 'TOGRIDAN_CHIQIM', nom, ...(kalit ? { kalit } : {}),
    sabab: `с центрального склада выдано напрямую ${x.jami == null ? 'неизвестное количество' : fmt(x.jami)} (записей: ${x.soniJami}), на склад объекта не оприходовано; израсходовано ли — неизвестно: в «Фактически» и остаток не входит${oxiri}` });

  // Buyurtmachi bergan qism: sklad jamisining ichidagi ulush — hech bir jami o'zgarmaydi.
  const bz = new Map<string, M29Alohida & { nomi: string; birligi: string | null; aralash?: boolean }>();
  for (const s of k.buyurtmachi ?? []) {
    const oy = s.sana.slice(0, 7);
    if (!oy || oy > davr) continue;
    const n = mosla(s.nomi, s.birligi), kalit = n.mos ? n.mos.kalit : matKalit(s.nomi, s.birligi), koef = n.mos?.koef ?? 1;
    const x = bz.get(kalit) ?? { ...yangiAlohida(), nomi: s.nomi ?? '', birligi: s.birligi };
    if (s.aralash) x.aralash = true;
    bz.set(kalit, x);
    alohidaQosh(x, oy === davr, s.miqdor == null || koef === 1 ? s.miqdor : kopN(s.miqdor, koef, 9), 1);
  }
  const buyurtmachiOl = (kalit: string): M29Buyurtmachi | null => {
    const x = bz.get(kalit), a = alohidaOl(x && { oy: x.oy, jami: x.jami, soniOy: x.soniOy, soniJami: x.soniJami });
    if (!a) return null;
    const y = skl.get(kalit);
    const kirim = !y ? 0 : y.miqdorsizKirim.size || y.miqdorsizKoch.size ? null : yig(y.kirimOldin, y.kirimOy, y.kochKirimOldin, y.kochKirimOy);
    const ketgan = !y ? 0 : y.miqdorsizChiqim.size || y.miqdorsizKoch.size || !kochBor ? null : yig(y.chiqimOldin, y.chiqimOy, y.kochChiqimOldin, y.kochChiqimOy);
    // Obyektga buyurtmachi berganidan ko'p kelgan yoki ombordan to'g'ridan berilgan: sarflangani kimniki ekani yozilmagan.
    const aralash = !!x?.aralash || a.jami == null || kirim == null || kirim > a.jami + 1e-6 || !!togridanOl(kalit);
    return { ...a, aralash, qoldiq: aralash || ketgan == null ? null : yig(a.jami!, -ketgan) };
  };

  const smetadaYoq: M29Natija['smetadaYoq'] = [];
  const smetasiz = new Set<string>();
  for (const [kalit, x] of skl) {
    const m = mats.get(kalit);
    const kirimJ = x.miqdorsizKirim.size ? null : yig(x.kirimOldin, x.kirimOy), balans = balansOl(x, kochBor);
    const chiqimMalum = yig(x.chiqimOldin, x.chiqimOy), chiqimJ = x.miqdorsizChiqim.size ? null : chiqimMalum;
    const chiqimOy = x.miqdorsizChiqim.has(davr) ? null : r6(x.chiqimOy);
    const miqdorsiz = [...new Set([...x.miqdorsizChiqim, ...x.miqdorsizKirim, ...x.miqdorsizKoch])].sort();
    if (miqdorsiz.length) {
      const yozuv = [x.miqdorsizChiqim.size ? 'списания' : '', x.miqdorsizKirim.size ? 'поступления' : '', x.miqdorsizKoch.size ? 'перемещения' : ''].filter(Boolean).join(', ');
      const oqibat = x.miqdorsizChiqim.size ? `фактический расход неизвестен (известная часть: ${fmt(chiqimMalum)})` : 'остаток на складе неизвестен';
      diqqat.push({ tur: 'MIQDOR_YOQ', nom: m ? `${m.nom} (${m.birlik ?? '—'})` : `${x.nomi} (${x.birligi ?? '—'})`, ...(m ? { kalit } : {}),
        sabab: `в складской записи ${yozuv} не указано количество (${miqdorsiz.map(oyMatni).join(', ')}) — ${oqibat}` });
    }
    if (!m) {
      smetadaYoq.push({ nomi: x.nomi, birligi: x.birligi, kirimJami: kirimJ, chiqimOy, chiqimJami: chiqimJ, balans, togridan: togridanOl(kalit), ...(bz.has(kalit) ? { buyurtmachi: buyurtmachiOl(kalit) } : {}), hujjatsiz: alohidaOl(x.hujjatsiz) });
      smetasiz.add(kalit);
      if (chiqimJ != null && chiqimJ > EPS) {
        const izoh = x.noaniq.length ? ` (подходит несколько позиций сметы: ${x.noaniq.slice(0, 3).join('; ')} — уточните)` : '';
        diqqat.push({ tur: 'SMETADA_YOQ', nom: `${x.nomi} (${x.birligi ?? '—'})`, sabab: `со склада списано ${fmt(chiqimJ)}, но в смете такого материала нет — где использован?${izoh}` });
      }
      continue;
    }
    m.kirimJami = kirimJ; m.balans = balans; m.skladQoldiq = balans?.oxiri ?? null;
    m.omborNomlari = [...x.nomlar.values()].map((o) => ({ ...o, qoldiq: r6(o.qoldiq) })).sort((a, b) => kopN(b.qoldiq, b.koef, 9) - kopN(a.qoldiq, a.koef, 9));
    m.hujjatsiz = alohidaOl(x.hujjatsiz);
    if (!x.chiqimBor) continue; // faqat kirim: haqiqiy sarf noma'lum (0 emas), kirim va qoldiq esa ma'lum
    // Eski avtomatik chiqim keyin to'liq qaytarilgan, boshqa chiqim yo'q: sarf yozilmagan — «0, hammasi tejaldi» emas, noma'lum (balans oylari joyida).
    if (!x.qolChiqim && chiqimJ != null && Math.abs(chiqimJ) <= EPS) continue;
    m.faktJami = chiqimJ;
    if (chiqimJ == null) m.faktMalumJami = chiqimMalum;
    if (chiqimOy == null) m.faktMalumOy = r6(x.chiqimOy);
    m.faktOy = x.chiqimOylari.has(davr) ? chiqimOy : m._nomalumOy || r6(m.normaOy) > EPS ? null : 0;
    m.chiqimsizOylar = [...m._oyNorma].filter(([oy, n]) => r6(n) > EPS && !x.chiqimOylari.has(oy)).map(([oy]) => oy).sort();
  }

  for (const [kalit, x] of togri) {
    if (mats.has(kalit)) continue;
    const a = togridanOl(kalit);
    if (!a) continue;
    // Obyekt skladida yozuvi yo'q: kirim va chiqim — yozilmagan (0), balans yo'q; to'g'ridan berilgani alohida ustunda.
    if (!skl.has(kalit)) { smetadaYoq.push({ nomi: x.nomi, birligi: x.birligi, kirimJami: 0, chiqimOy: 0, chiqimJami: 0, balans: null, togridan: a, ...(bz.has(kalit) ? { buyurtmachi: buyurtmachiOl(kalit) } : {}), hujjatsiz: null }); smetasiz.add(kalit); }
    if (a.jami !== 0) togridanDiqqat(`${x.nomi} (${x.birligi ?? '—'})`, a, `; в смете такого материала нет${x.noaniq.length ? ` (подходит несколько позиций: ${x.noaniq.slice(0, 3).join('; ')} — уточните)` : ''}`);
  }

  // Buyurtmachi bergani markazda turibdi, obyektga hali berilmagan va smetada yo'q: baribir ko'rinadi.
  for (const [kalit, x] of bz) {
    if (mats.has(kalit) || smetasiz.has(kalit)) continue;
    const b = buyurtmachiOl(kalit);
    if (b) smetadaYoq.push({ nomi: x.nomi, birligi: x.birligi, kirimJami: 0, chiqimOy: 0, chiqimJami: 0, balans: null, togridan: null, buyurtmachi: b, hujjatsiz: null });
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
    // Norma qisman noma'lum bo'lsa jami norma noma'lum (null): chala norma ustidan foiz ham, «перерасход» ham chiqmaydi.
    const malumOy = r6(m0.normaOy), malumJami = r6(m0.normaJami);
    const m: M29Material = { ...m0, normaOy: _nomalumOy ? null : malumOy, normaJami: _nomalumJami ? null : malumJami,
      ...(_nomalumOy ? { normaMalumOy: malumOy } : {}), ...(_nomalumJami ? { normaMalumJami: malumJami } : {}) };
    m.togridan = togridanOl(m.kalit);
    if (k.buyurtmachi) m.buyurtmachi = buyurtmachiOl(m.kalit);
    const b = m.balans;
    const faol = !!m.togridan || !!m.buyurtmachi || m.ishlar.length > 0 || m.faktMalumJami != null || Math.abs(m.faktJami ?? 0) > EPS || (m.kirimJami ?? 0) > EPS || Math.abs(b?.oxiri ?? 0) > EPS || (b?.kochKirim ?? 0) > EPS || (b?.kochChiqim ?? 0) > EPS;
    if (!faol) continue;
    m.narx = _narxH > 0 ? r6(_narxS / _narxH) : null;
    m.narxlarFarqli = _narxlar.size > 1;
    if (m.faktOy != null && m.normaOy != null) {
      const farq = yig(m.faktOy, -m.normaOy);
      // Tuzatish oyi: norma manfiy, shu oyda chiqim yozuvi yo'q — farq oldingi davrlarniki (boshidan beri farqda hisoblangan).
      if (m.normaOy < -EPS && !skl.get(m.kalit)?.chiqimOylari.has(davr)) m.tuzatishOy = farq; else m.farqOy = farq;
    }
    if (m.faktJami != null && m.normaJami != null) m.farqJami = yig(m.faktJami, -m.normaJami);
    m.farqSummaOy = m.farqOy == null || m.narx == null ? null : yaxlit2(kopN(m.farqOy, m.narx, 2));
    m.farqSummaJami = m.farqJami == null || m.narx == null ? null : yaxlit2(kopN(m.farqJami, m.narx, 2));
    const nomi = `${m.nom} (${m.birlik ?? '—'})`, kalit = m.kalit;
    if (m.faktJami == null && m.faktMalumJami == null && malumJami > EPS) {
      const kirim = (m.kirimJami ?? 0) > EPS ? ` (на объект поступило ${fmt(m.kirimJami!)})` : '';
      diqqat.push({ tur: 'SKLAD_KIRITILMAGAN', nom: nomi, kalit, sabab: `по норме израсходовано ${normaMatni(m.normaJami, malumJami)}, списание со склада не внесено${kirim} — фактический расход неизвестен` });
    } else if (m.farqJami != null && m.farqJami > EPS) {
      if (m.normaJami! <= EPS) diqqat.push({ tur: 'ASOSSIZ_CHIQIM', nom: nomi, kalit, sabab: `со склада списано ${fmt(m.faktJami!)}, а работ с этим материалом по утверждённым Ф-2 нет — где использован?`, summa: m.farqSummaJami });
      else diqqat.push({ tur: 'PERERASXOD', nom: nomi, kalit, sabab: `перерасход ${fmt(m.farqJami)} (${fmt(m.farqJami / m.normaJami! * 100)} %) сверх нормы`, summa: m.farqSummaJami });
    }
    if (m.togridan && m.togridan.jami !== 0) togridanDiqqat(nomi, m.togridan, (m.farqJami ?? 0) < -EPS ? '; экономия по материалу не окончательная' : '', kalit);
    if (m.faktJami != null && m.chiqimsizOylar?.length) {
      const shuOy = m.chiqimsizOylar.includes(davr), tejaldi = (m.farqJami ?? 0) < -EPS;
      if (shuOy || tejaldi) {
        const shu = shuOy ? `за ${oyMatni(davr)} по норме израсходовано ${normaMatni(m.normaOy, malumOy)}, списание со склада не внесено; ` : '';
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
      if (m.narx == null || m.normaJami == null) ns = null; else if (ns != null) ns = qoshA(ns, m.normaJami * m.narx);
    }
    g.farqSummaJami = fs == null ? null : yaxlit2(fs);
    g.normaSummaJami = ns == null ? null : yaxlit2(ns);
    if (g.farqSummaJami == null) farqJamiSum = null; else if (farqJamiSum != null) farqJamiSum = qoshA(farqJamiSum, g.farqSummaJami);
  }
  // Tartib: eng katta pul ta'siri birinchi.
  diqqat.sort((a, b) => Math.abs(b.summa ?? 0) - Math.abs(a.summa ?? 0));
  return {
    davr, guruhlar: guruhlar.filter((g) => g.materiallar.length), smetadaYoq, diqqat, ...(k.togridan === null ? { togridanOqilmagan: true as const } : {}), ...(k.buyurtmachi === null ? { buyurtmachiOqilmagan: true as const } : {}),
    jami: {
      farqSummaJami: farqJamiSum == null ? null : yaxlit2(farqJamiSum), tejashSumma: yaxlit2(tejash), ortiqchaSumma: yaxlit2(ortiqcha),
      tejashOy: yaxlit2(tejashOy), ortiqchaOy: yaxlit2(ortiqchaOy),
    },
  };
}

/** «10» yoki qisman noma'lum bo'lsa «10 + неизвестная часть». */
const normaMatni = (x: number | null, malum: number) => (x == null ? `${fmt(malum)} + неизвестная часть` : fmt(x));
function fmt(x: number): string {
  return x.toLocaleString('ru-RU', { maximumFractionDigits: 3 });
}
