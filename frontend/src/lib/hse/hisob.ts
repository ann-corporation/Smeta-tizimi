/**
 * lib/hse/hisob.ts — mehnat muhofazasi (охрана труда): instruktaj yozuvlari va takroriy instruktaj muddati (sof funksiyalar).
 *
 * Qoidalar:
 *  - Hech narsa o'ylab topilmaydi: instruktaj yozuvi yo'q odam — «ma'lumot yo'q» (qog'ozda o'tkazilgan bo'lishi mumkin), «muddati o'tgan» emas.
 *  - Takroriy instruktaj DAVRI (necha oy) — korxona qoidasi; repo'da tasdiqlangan norma yo'q, shuning uchun sukut qiymat YO'Q:
 *    davr kiritilmaguncha muddat hisoblanmaydi (holat `davr_yoq`).
 *  - Takroriy muddat boshi: oxirgi `birlamchi` yoki `takroriy` yozuv. `rejadan_tashqari` va `maqsadli` muddatni qayta boshlaydimi —
 *    tasdiqlangan manba yo'q, shuning uchun hisobga olinmaydi (hujjatda ko'rinadi, muddatga ta'sir qilmaydi).
 *  - Bekor qilingan (storno) yozuv hisobga olinmaydi.
 */

export type InstruktajTuri = 'kirish' | 'birlamchi' | 'takroriy' | 'rejadan_tashqari' | 'maqsadli';
export const INSTRUKTAJ_TURLARI: readonly InstruktajTuri[] = ['kirish', 'birlamchi', 'takroriy', 'rejadan_tashqari', 'maqsadli'];

/** Ekran nomlari (kalit t() orqali tarjima qilinadi). */
export const INSTRUKTAJ_NOMI: Record<InstruktajTuri, string> = {
  kirish: 'Kirish instruktaji',
  birlamchi: 'Ish joyida birlamchi',
  takroriy: 'Takroriy',
  rejadan_tashqari: 'Rejadan tashqari',
  maqsadli: 'Maqsadli',
};
/** Rasmiy hujjatdagi (ruscha) nomlari. */
export const INSTRUKTAJ_RU: Record<InstruktajTuri, string> = {
  kirish: 'Вводный',
  birlamchi: 'Первичный на рабочем месте',
  takroriy: 'Повторный',
  rejadan_tashqari: 'Внеплановый',
  maqsadli: 'Целевой',
};

export type Odam = { kadrId: number; ism: string; lavozim: string | null; dan: string | null; gacha: string | null };
export type Yozuv = {
  id: number; kadrId: number; obyektId: number; tur: InstruktajTuri; sana: string; instruktor: string; mavzu: string | null; bekor: boolean;
};

const ISO = /^\d{4}-\d{2}-\d{2}$/;
export const isoMi = (s: unknown): s is string => {
  if (typeof s !== 'string' || !ISO.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
};

/** YYYY-MM-DD ga oy qo'shadi; oy oxiri kesiladi (31 yan + 1 oy = 28/29 fev). Noto'g'ri kirishda null. */
export function oyQosh(iso: string, oy: number): string | null {
  if (!isoMi(iso) || !Number.isInteger(oy) || oy < 0 || oy > 120) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const jami = (y * 12 + (m - 1)) + oy;
  const yy = Math.floor(jami / 12), mm = (jami % 12) + 1;
  const oxir = new Date(Date.UTC(yy, mm, 0)).getUTCDate();
  const dd = Math.min(d, oxir);
  const s = `${String(yy).padStart(4, '0')}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
  return Number.isNaN(Date.parse(s)) ? null : s;
}
export function kunQosh(iso: string, kun: number): string | null {
  if (!isoMi(iso)) return null;
  const t = Date.parse(`${iso}T00:00:00Z`);
  if (Number.isNaN(t)) return null;
  return new Date(t + kun * 86400000).toISOString().slice(0, 10);
}

export type Holat = 'yoq' | 'davr_yoq' | 'otgan' | 'yaqin' | 'joyida';
export type OdamHolati = {
  holat: Holat;
  /** Muddat hisobining asosi bo'lgan oxirgi yozuv (birlamchi/takroriy). */
  asos: Yozuv | null;
  /** Keyingi takroriy instruktaj sanasi (faqat davr kiritilgan va asos bor bo'lsa). */
  keyingi: string | null;
  kirishBor: boolean;
  /** Oxirgi yozuv (har qanday tur) — ekranda «oxirgi instruktaj». */
  oxirgi: Yozuv | null;
};
export const YAQIN_KUN = 14;

const faol = (y: Yozuv) => !y.bekor && isoMi(y.sana);
const kattaSana = (a: Yozuv, b: Yozuv) => (a.sana === b.sana ? (a.id > b.id ? a : b) : a.sana > b.sana ? a : b);

export function odamHolati(kadrId: number, yozuvlar: readonly Yozuv[], bugun: string, davrOy: number | null): OdamHolati {
  const o = yozuvlar.filter((y) => y.kadrId === kadrId && faol(y));
  const eng = (arr: Yozuv[]) => (arr.length ? arr.reduce(kattaSana) : null);
  const asos = eng(o.filter((y) => y.tur === 'birlamchi' || y.tur === 'takroriy'));
  const base = { asos, kirishBor: o.some((y) => y.tur === 'kirish'), oxirgi: eng(o) };
  if (!asos) return { ...base, holat: 'yoq', keyingi: null };
  if (davrOy == null || !Number.isInteger(davrOy) || davrOy < 1) return { ...base, holat: 'davr_yoq', keyingi: null };
  const keyingi = oyQosh(asos.sana, davrOy);
  if (!keyingi) return { ...base, holat: 'davr_yoq', keyingi: null };
  if (keyingi < bugun) return { ...base, holat: 'otgan', keyingi };
  const yaqinChegara = kunQosh(bugun, YAQIN_KUN);
  return { ...base, holat: yaqinChegara && keyingi <= yaqinChegara ? 'yaqin' : 'joyida', keyingi };
}

/** Davr (dan..gacha, ikkalasi ham kiritilgan) bilan obyektga biriktirilgan davri kesishadimi. Sana yo'q chegara — ochiq. */
export function davrdaMi(o: Pick<Odam, 'dan' | 'gacha'>, dan: string, gacha: string): boolean {
  if (isoMi(o.dan) && o.dan > gacha) return false;
  if (isoMi(o.gacha) && o.gacha < dan) return false;
  return true;
}

/** Instruktaj kerak bo'lganlar: muddati o'tgan yoki 14 kun ichida tugaydigan. «Ma'lumot yo'q» alohida guruh. */
export function guruhlar(odamlar: readonly Odam[], yozuvlar: readonly Yozuv[], bugun: string, davrOy: number | null) {
  const qatorlar = odamlar.map((o) => ({ odam: o, h: odamHolati(o.kadrId, yozuvlar, bugun, davrOy) }));
  return {
    qatorlar,
    kerak: qatorlar.filter((q) => q.h.holat === 'otgan' || q.h.holat === 'yaqin'),
    malumotYoq: qatorlar.filter((q) => q.h.holat === 'yoq'),
    kirishYoq: qatorlar.filter((q) => !q.h.kirishBor),
  };
}

/** Davr maydoni: bo'sh yoki 1..60 butun son; boshqa narsa — null (kiritilmagan). */
export function davrOyOqi(v: unknown): number | null {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= 60 ? n : null;
}

const KALIT = 'hse-takroriy-davr:';
type Ombor = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
/** Davr hozircha brauzerda (kompaniya bo'yicha) saqlanadi — server darajasidagi sozlama egasi qarorini kutadi. */
export function davrOqiOmbor(ombor: Ombor | null | undefined, kompaniyaId: number): number | null {
  try { return davrOyOqi(ombor?.getItem(KALIT + kompaniyaId)); } catch { return null; }
}
export function davrYozOmbor(ombor: Ombor | null | undefined, kompaniyaId: number, oy: number | null): void {
  try { if (oy == null) ombor?.removeItem(KALIT + kompaniyaId); else ombor?.setItem(KALIT + kompaniyaId, String(oy)); } catch { /* xususiy rejim */ }
}
