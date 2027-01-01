/**
 * Tomon profili — FAQAT ko'rinish tartibi: «Sizning ishingiz» birinchi, qolgani «Boshqa asboblar» ostida yig'iq.
 * Hech narsa o'chmaydi, ruxsat o'zgarmaydi (asbob ko'rinishini avvalgidek asbobKatalogi hal qiladi). Kalit — kompaniya faoliyat yo'nalishi.
 */
import type { KorinadiAsbob, KorinadiGuruh } from '../asbobKatalog';

export type TomonProfili = {
  kod: string; nom: string;
  /** Kompaniya turini bir bosishda saqlash uchun yo'nalish kaliti. */
  yonalish: string;
  yonalishlar: readonly string[];
  asboblar: readonly string[];
  /** Katalogda kartasi yo'q sahifalar (mavjud sahifa kaliti; ko'rinmaydigan bo'lsa chiqmaydi). */
  havolalar: readonly { sahifa: string; nom: string }[];
  /** Bosh «Tez amallar» (berilmasa — havolalarning birinchi uchtasi). */
  tez?: readonly { sahifa: string; nom: string }[];
  /** Shu tomon uchun asbob nomi (sahifa o'sha, ko'rinishi boshqa): bank kartasida «Buyurtmachi kabineti» yozilmaydi. */
  nomlar?: Readonly<Record<string, string>>;
};

const HUJJAT = { sahifa: 'taqdimlar', nom: 'Qabul navbati' };
const REMARK = { sahifa: 'murojaatlar', nom: 'Remark va murojaatlar' };
const CHIZMA = { sahifa: 'chizmalar', nom: 'Chizmalar' };

export const TOMON_PROFILLARI_KORINISH: readonly TomonProfili[] = [
  { kod: 'buyurtmachi', nom: 'Buyurtmachi', yonalish: 'buyurtmachi', yonalishlar: ['buyurtmachi'],
    asboblar: ['zakazchik', 'qabul', 'chizma', 'murojaat', 'disk', 'aylanish', 'foto', 'kontragent', 'svod', 'pul'],
    havolalar: [{ sahifa: 'zakazchik', nom: 'Buyurtmachi kabineti' }, HUJJAT, CHIZMA, REMARK],
    tez: [{ sahifa: 'taqdimlar', nom: 'Aktlar' }, { sahifa: 'zakazchik', nom: 'To‘lovlar' }, CHIZMA] },
  /* Bank, investor, sug'urta faqat ko'radi: birinchi ishi - ochilgan obyektlar. Kabinet kartasi ham shu sahifaga o'tkazadi (ZakazchikKabinet). */
  { kod: 'moliyachi', nom: 'Bank va investor', yonalish: 'bank', yonalishlar: ['bank', 'investor', 'sugurta'],
    asboblar: ['zakazchik', 'kontragent', 'murojaat', 'disk', 'aylanish', 'bitimlar'], nomlar: { zakazchik: 'Sizga ochilgan obyektlar' },
    havolalar: [{ sahifa: 'zakazchik', nom: 'Sizga ochilgan obyektlar' }, { sahifa: 'murojaatlar', nom: 'Savol va murojaatlar' }] },
  { kod: 'texnadzor', nom: 'Texnik nazorat', yonalish: 'texnadzor', yonalishlar: ['texnadzor', 'mualliflik_nazorati', 'inspeksiya'],
    asboblar: ['aosr', 'maydon', 'nazorat', 'qabul', 'murojaat', 'foto', 'disk', 'aylanish', 'chizma', 'smeta-fakt'],
    havolalar: [{ sahifa: 'taqdimlar', nom: 'Imzo va qabul navbati' }, { sahifa: 'murojaatlar', nom: 'Predpisaniyalar' }, { sahifa: 'nazorat', nom: 'Tekshiruvlar' }, CHIZMA],
    tez: [{ sahifa: 'nazorat', nom: 'Tekshiruvlar' }, { sahifa: 'murojaatlar', nom: 'Predpisaniyalar' }, { sahifa: 'taqdimlar', nom: 'Imzo va qabul navbati' }] },
  { kod: 'loyihachi', nom: 'Loyihachi', yonalish: 'loyihachi', yonalishlar: ['loyihachi', 'ekspertiza'],
    asboblar: ['loyihachi', 'chizma', 'qabul', 'murojaat', 'disk', 'aylanish', 'versiya', 'foto', 'aosr', 'kontragent'], havolalar: [CHIZMA, HUJJAT, REMARK] },
  { kod: 'laboratoriya', nom: 'Laboratoriya', yonalish: 'laboratoriya', yonalishlar: ['laboratoriya'],
    asboblar: ['laboratoriya', 'murojaat', 'aosr', 'foto', 'disk', 'aylanish', 'kontragent'], havolalar: [{ sahifa: 'laboratoriya', nom: 'Sinov so‘rovlari' }] },
  { kod: 'yetkazuvchi', nom: 'Yetkazib beruvchi', yonalish: 'yetkazuvchi', yonalishlar: ['yetkazuvchi'],
    asboblar: ['yetkazuvchi', 'taminot', 'ombor', 'transport', 'qabul', 'sverka', 'kontragent', 'aylanish', 'disk'], havolalar: [HUJJAT] },
  { kod: 'subpudratchi', nom: 'Subpudratchi', yonalish: 'subpudratchi', yonalishlar: ['subpudratchi', 'brigada'],
    asboblar: ['subpudrat', 'fakt', 'foto', 'f2', 'naryad', 'maydon', 'aosr', 'qabul', 'murojaat', 'disk'], havolalar: [HUJJAT, REMARK] },
  { kod: 'logistika', nom: 'Logistika', yonalish: 'tashuvchi', yonalishlar: ['tashuvchi', 'haydovchi', 'texnika_ijarachi'],
    asboblar: ['transport', 'ombor', 'qabul', 'sverka', 'kontragent', 'aylanish', 'disk'], havolalar: [HUJJAT] },
  { kod: 'bosh-pudratchi', nom: 'Bosh pudratchi', yonalish: 'bosh_pudratchi', yonalishlar: ['bosh_pudratchi'],
    asboblar: ['smeta-studiya', 'smeta-fakt', 'fakt', 'f2', 'aosr', 'maydon', 'pul', 'svod', 'ombor', 'taminot', 'rahbar', 'disk', 'sub-ajratish', 'subchilar', 'subpudrat'], havolalar: [HUJJAT] },
];

/** O'z obyekti yo'q subpudratchi: obyektsiz ishlaydigan asboblar birinchi (profil ro'yxati o'rniga; qolganlari «Boshqa asboblar»da). */
export const SUB_OBYEKTSIZ_ASBOBLARI: readonly string[] = ['subpudrat', 'qabul', 'murojaat', 'tabel', 'xodim', 'ishhaqi', 'disk', 'aylanish', 'foto', 'kontragent'];

/** Kompaniya «Mavqe»si tomon yo'nalishiga. «Pudratchi» va bo'sh mavqe — yo'nalish bermaydi (tartib faoliyatdan). */
export const mavqeYonalishi = (mavqe: string | null | undefined): string | null => {
  const m = mavqe?.trim().toLowerCase();
  if (!m) return null;
  if (m === 'zakazchik' || m === 'buyurtmachi') return 'buyurtmachi';
  return ['loyihachi', 'laboratoriya', 'texnadzor', 'yetkazuvchi', 'subpudratchi', 'bank', 'investor', 'sugurta'].includes(m) ? m : null;
};

/** Kompaniya yo'nalishlariga mos profillar (bir nechta bo'lsa — birlashma, birinchi tur ustun). */
export function profillar(yonalishlar: readonly string[]): TomonProfili[] {
  const n: TomonProfili[] = [];
  for (const y of yonalishlar) { const p = TOMON_PROFILLARI_KORINISH.find((x) => x.yonalishlar.includes(y)); if (p && !n.includes(p)) n.push(p); }
  return n;
}

/** Bosh «Tez amallar»: pudratchi/subpudratchi yoki turi belgilanmagan — null (odatdagi Fakt/F-2); boshqa tomon — o'z ishlari. */
export function tezAmallar(ps: readonly TomonProfili[]): readonly { sahifa: string; nom: string }[] | null {
  if (ps.length === 0 || ps.some((p) => p.kod === 'bosh-pudratchi' || p.kod === 'subpudratchi')) return null;
  return ps[0].tez ?? ps[0].havolalar.slice(0, 3);
}

/** Faqat faol kompaniyaning O'Z obyektlarini o'qiydigan asboblar: o'z obyekti yo'q ish joyida bo'sh yoki buzuq ochiladi
 *  (ulashilgan obyekt kabinet, qabul navbati va obyekt sahifasi orqali ko'riladi). */
export const OZ_OBYEKT_ASBOBLARI: ReadonlySet<string> = new Set([
  'sub-ajratish', 'smeta-fakt', 'zamena', 'versiya', 'fakt', 'maydon', 'darvoza', 'foto', 'f2', 'aosr', 'nakop', 'paket', 'naryad', 'rahbar', 'pul', 'svod', 'sverka', 'qarzdor', 'f3', 'm29', 'ai-f2', 'ai-aosr', 'ai-kunlik',
]);
const NAZORAT_TOMON: ReadonlySet<string> = new Set(['buyurtmachi', 'texnadzor', 'moliyachi']);

/** Ish joyi FAQAT buyurtmachi / texnik nazorat / bank-investor tomoni (pudratchi va boshqa turi yo'q). */
export const faqatBuyurtmachiYokiNazorat = (ps: readonly TomonProfili[]): boolean => ps.length > 0 && ps.every((p) => NAZORAT_TOMON.has(p.kod));

/** Texnik nazorat ulashilgan obyektda ishlaydi: AOSR, Qurilish maydoni va Foto-dalil o'z obyekti bo'lmasa ham qoladi. */
const NAZORATDA_QOLADI: ReadonlySet<string> = new Set(['aosr', 'maydon', 'foto']);
export const ozObyektsizYashirin = (kod: string, ps: readonly TomonProfili[] = []): boolean =>
  OZ_OBYEKT_ASBOBLARI.has(kod) && !(NAZORATDA_QOLADI.has(kod) && ps.some((p) => p.kod === 'texnadzor'));

/** O'z obyekti yo'q buyurtmachi/nazorat ish joyi: obyektga bog'liq asboblar umuman taklif qilinmaydi (ruxsat o'zgarmaydi). */
export function ozObyektsizKatalog(katalog: readonly KorinadiGuruh[], ps: readonly TomonProfili[] = []): KorinadiGuruh[] {
  return katalog.map((g) => ({ ...g, asboblar: g.asboblar.filter((a) => !ozObyektsizYashirin(a.kod, ps)) })).filter((g) => g.asboblar.length > 0);
}

/** Tomonning o'z nomi bo'lsa shu (bir nechta tomon bo'lsa - umumiy nom). */
export const asbobNomi = (kod: string, ps: readonly TomonProfili[]): string | undefined => (ps.length === 1 ? ps[0].nomlar?.[kod] : undefined);

/** Katalogni qayta tartiblaydi: «sizning» guruhi + qolganlari. Kartalar soni o'zgarmaydi. */
export function ishingizBirinchi(katalog: readonly KorinadiGuruh[], ps: readonly TomonProfili[]): KorinadiGuruh[] {
  const kodlar = [...new Set(ps.flatMap((p) => p.asboblar))];
  const hammasi = new Map<string, KorinadiAsbob>(katalog.flatMap((g) => g.asboblar.map((a) => [a.kod, { ...a, nom: asbobNomi(a.kod, ps) ?? a.nom }] as const)));
  const sizning = kodlar.flatMap((k) => { const a = hammasi.get(k); return a ? [a] : []; });
  if (sizning.length === 0) return [...katalog];
  const olingan = new Set(sizning.map((a) => a.kod));
  return [{ kod: 'sizning', nom: 'Sizning ishingiz', ikon: 'HardHat', rang: 'accent', asboblar: sizning },
    ...katalog.map((g) => ({ ...g, asboblar: g.asboblar.filter((a) => !olingan.has(a.kod)) })).filter((g) => g.asboblar.length > 0)];
}
