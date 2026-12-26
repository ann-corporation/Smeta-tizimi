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
};

const HUJJAT = { sahifa: 'taqdimlar', nom: 'Qabul navbati' };
const REMARK = { sahifa: 'murojaatlar', nom: 'Remark va murojaatlar' };
const CHIZMA = { sahifa: 'chizmalar', nom: 'Chizmalar' };

export const TOMON_PROFILLARI_KORINISH: readonly TomonProfili[] = [
  { kod: 'buyurtmachi', nom: 'Buyurtmachi', yonalish: 'buyurtmachi', yonalishlar: ['buyurtmachi', 'investor'],
    asboblar: ['disk', 'aylanish', 'foto', 'paket', 'smeta-fakt', 'nakop', 'svod', 'pul', 'rahbar', 'sverka', 'kontragent', 'ai-f2'],
    havolalar: [{ sahifa: 'zakazchik', nom: 'Buyurtmachi kabineti' }, HUJJAT, CHIZMA, REMARK],
    tez: [{ sahifa: 'taqdimlar', nom: 'Aktlar' }, { sahifa: 'zakazchik', nom: 'To‘lovlar' }, CHIZMA] },
  { kod: 'texnadzor', nom: 'Texnik nazorat', yonalish: 'texnadzor', yonalishlar: ['texnadzor', 'mualliflik_nazorati', 'inspeksiya'],
    asboblar: ['aosr', 'maydon', 'foto', 'disk', 'aylanish', 'paket', 'nakop', 'smeta-fakt', 'ai-aosr'],
    havolalar: [{ sahifa: 'taqdimlar', nom: 'Imzo va qabul navbati' }, { sahifa: 'murojaatlar', nom: 'Predpisaniyalar' }, { sahifa: 'nazorat', nom: 'Tekshiruvlar' }, CHIZMA],
    tez: [{ sahifa: 'nazorat', nom: 'Tekshiruvlar' }, { sahifa: 'murojaatlar', nom: 'Predpisaniyalar' }, { sahifa: 'taqdimlar', nom: 'Imzo va qabul navbati' }] },
  { kod: 'loyihachi', nom: 'Loyihachi', yonalish: 'loyihachi', yonalishlar: ['loyihachi', 'ekspertiza'],
    asboblar: ['disk', 'aylanish', 'foto', 'aosr', 'maydon', 'versiya', 'smeta-fakt', 'kontragent'], havolalar: [CHIZMA, HUJJAT, REMARK] },
  { kod: 'laboratoriya', nom: 'Laboratoriya', yonalish: 'laboratoriya', yonalishlar: ['laboratoriya'],
    asboblar: ['aosr', 'foto', 'disk', 'aylanish', 'kontragent'], havolalar: [{ sahifa: 'laboratoriya', nom: 'Sinov so‘rovlari' }, HUJJAT] },
  { kod: 'yetkazuvchi', nom: 'Yetkazib beruvchi', yonalish: 'yetkazuvchi', yonalishlar: ['yetkazuvchi'],
    asboblar: ['taminot', 'ombor', 'transport', 'sverka', 'pul', 'kontragent', 'aylanish', 'disk'], havolalar: [HUJJAT] },
  { kod: 'subpudratchi', nom: 'Subpudratchi', yonalish: 'subpudratchi', yonalishlar: ['subpudratchi', 'brigada'],
    asboblar: ['taklif-ishlar', 'fakt', 'foto', 'naryad', 'maydon', 'f2', 'nakop', 'aosr', 'tabel', 'xodim', 'disk', 'aylanish', 'sub-ajratish', 'subchilar'], havolalar: [HUJJAT, REMARK] },
  { kod: 'logistika', nom: 'Logistika', yonalish: 'tashuvchi', yonalishlar: ['tashuvchi', 'haydovchi', 'texnika_ijarachi'],
    asboblar: ['transport', 'ombor', 'sverka', 'kontragent', 'aylanish', 'disk'], havolalar: [HUJJAT] },
  { kod: 'bosh-pudratchi', nom: 'Bosh pudratchi', yonalish: 'bosh_pudratchi', yonalishlar: ['bosh_pudratchi'],
    asboblar: ['smeta-studiya', 'smeta-fakt', 'fakt', 'f2', 'aosr', 'maydon', 'pul', 'svod', 'ombor', 'taminot', 'rahbar', 'disk', 'sub-ajratish', 'subchilar', 'taklif-ishlar'], havolalar: [HUJJAT] },
];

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
const NAZORAT_TOMON: ReadonlySet<string> = new Set(['buyurtmachi', 'texnadzor']);

/** Ish joyi FAQAT buyurtmachi / texnik nazorat tomoni (pudratchi va boshqa turi yo'q). */
export const faqatBuyurtmachiYokiNazorat = (ps: readonly TomonProfili[]): boolean => ps.length > 0 && ps.every((p) => NAZORAT_TOMON.has(p.kod));

/** O'z obyekti yo'q buyurtmachi/nazorat ish joyi: obyektga bog'liq asboblar umuman taklif qilinmaydi (ruxsat o'zgarmaydi). */
export function ozObyektsizKatalog(katalog: readonly KorinadiGuruh[]): KorinadiGuruh[] {
  return katalog.map((g) => ({ ...g, asboblar: g.asboblar.filter((a) => !OZ_OBYEKT_ASBOBLARI.has(a.kod)) })).filter((g) => g.asboblar.length > 0);
}

/** Katalogni qayta tartiblaydi: «sizning» guruhi + qolganlari. Kartalar soni o'zgarmaydi. */
export function ishingizBirinchi(katalog: readonly KorinadiGuruh[], ps: readonly TomonProfili[]): KorinadiGuruh[] {
  const kodlar = [...new Set(ps.flatMap((p) => p.asboblar))];
  const hammasi = new Map<string, KorinadiAsbob>(katalog.flatMap((g) => g.asboblar.map((a) => [a.kod, a] as const)));
  const sizning = kodlar.flatMap((k) => { const a = hammasi.get(k); return a ? [a] : []; });
  if (sizning.length === 0) return [...katalog];
  const olingan = new Set(sizning.map((a) => a.kod));
  return [{ kod: 'sizning', nom: 'Sizning ishingiz', ikon: 'HardHat', rang: 'accent', asboblar: sizning },
    ...katalog.map((g) => ({ ...g, asboblar: g.asboblar.filter((a) => !olingan.has(a.kod)) })).filter((g) => g.asboblar.length > 0)];
}
