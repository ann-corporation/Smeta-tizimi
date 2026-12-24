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
};

const HUJJAT = { sahifa: 'taqdimlar', nom: 'Qabul navbati' };
const REMARK = { sahifa: 'murojaatlar', nom: 'Remark va murojaatlar' };
const CHIZMA = { sahifa: 'chizmalar', nom: 'Chizmalar' };

export const TOMON_PROFILLARI_KORINISH: readonly TomonProfili[] = [
  { kod: 'buyurtmachi', nom: 'Buyurtmachi', yonalish: 'buyurtmachi', yonalishlar: ['buyurtmachi', 'investor'],
    asboblar: ['disk', 'aylanish', 'foto', 'paket', 'smeta-fakt', 'nakop', 'svod', 'pul', 'rahbar', 'sverka', 'kontragent', 'ai-f2'],
    havolalar: [{ sahifa: 'zakazchik', nom: 'Buyurtmachi kabineti' }, HUJJAT, CHIZMA, REMARK] },
  { kod: 'texnadzor', nom: 'Texnik nazorat', yonalish: 'texnadzor', yonalishlar: ['texnadzor', 'mualliflik_nazorati', 'inspeksiya'],
    asboblar: ['aosr', 'maydon', 'foto', 'disk', 'aylanish', 'paket', 'nakop', 'smeta-fakt', 'ai-aosr'],
    havolalar: [{ sahifa: 'taqdimlar', nom: 'Imzo va qabul navbati' }, { sahifa: 'murojaatlar', nom: 'Predpisaniyalar' }, { sahifa: 'nazorat', nom: 'Tekshiruvlar' }, CHIZMA] },
  { kod: 'loyihachi', nom: 'Loyihachi', yonalish: 'loyihachi', yonalishlar: ['loyihachi', 'ekspertiza'],
    asboblar: ['disk', 'aylanish', 'foto', 'aosr', 'maydon', 'versiya', 'smeta-fakt', 'kontragent'], havolalar: [CHIZMA, HUJJAT, REMARK] },
  { kod: 'laboratoriya', nom: 'Laboratoriya', yonalish: 'laboratoriya', yonalishlar: ['laboratoriya'],
    asboblar: ['aosr', 'foto', 'disk', 'aylanish', 'kontragent'], havolalar: [{ sahifa: 'laboratoriya', nom: 'Sinov so‘rovlari' }, HUJJAT] },
  { kod: 'yetkazuvchi', nom: 'Yetkazib beruvchi', yonalish: 'yetkazuvchi', yonalishlar: ['yetkazuvchi'],
    asboblar: ['taminot', 'ombor', 'transport', 'sverka', 'pul', 'kontragent', 'aylanish', 'disk'], havolalar: [HUJJAT] },
  { kod: 'subpudratchi', nom: 'Subpudratchi', yonalish: 'subpudratchi', yonalishlar: ['subpudratchi', 'brigada'],
    asboblar: ['fakt', 'foto', 'naryad', 'maydon', 'f2', 'nakop', 'aosr', 'tabel', 'xodim', 'disk', 'aylanish'], havolalar: [HUJJAT, REMARK] },
  { kod: 'logistika', nom: 'Logistika', yonalish: 'tashuvchi', yonalishlar: ['tashuvchi', 'haydovchi', 'texnika_ijarachi'],
    asboblar: ['transport', 'ombor', 'sverka', 'kontragent', 'aylanish', 'disk'], havolalar: [HUJJAT] },
  { kod: 'bosh-pudratchi', nom: 'Bosh pudratchi', yonalish: 'bosh_pudratchi', yonalishlar: ['bosh_pudratchi'],
    asboblar: ['smeta-studiya', 'smeta-fakt', 'fakt', 'f2', 'aosr', 'maydon', 'pul', 'svod', 'ombor', 'taminot', 'rahbar', 'disk'], havolalar: [HUJJAT] },
];

/** Kompaniya yo'nalishlariga mos profillar (bir nechta bo'lsa — birlashma, birinchi tur ustun). */
export function profillar(yonalishlar: readonly string[]): TomonProfili[] {
  const n: TomonProfili[] = [];
  for (const y of yonalishlar) { const p = TOMON_PROFILLARI_KORINISH.find((x) => x.yonalishlar.includes(y)); if (p && !n.includes(p)) n.push(p); }
  return n;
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
