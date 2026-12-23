/**
 * TA'MINOT NAZORATI — tur, chegara va kalitlar. HISOB SERVERDA (20270219120000_t2_taminot_nazorat_v1; o'qish: api/t2-taminot-xulosa.ts): brauzerda ikkinchi hisob yo'q.
 * Serverdagi hisobning etaloni — etalon.ts (faqat test uchun, sahifaga kirmaydi).
 * Qoidalar va chegaralar: docs/TAMINOT_NAZORAT.md. Narx faqat t2_narx_kuzatuv dan (kuzatuv.ts), QQS siz. Narxi yo'q kirim — «noma'lum» (0 emas).
 * Turli birlik hech qachon qo'shilmaydi: guruh kaliti = nomKaliti + birlik kodi. Pul amallari faqat hisob-yadro orqali.
 */
import { nomKaliti, birlikKaliti } from '../ombor-moslash/moslash';
import { birlikNormal } from '../ombor-import/birlik';

/** Chegaralar (hujjatda ham shu). */
export const QOIDA = {
  /** Xulosa uchun kamida shuncha narxli kirim; medianaga tayanish uchun — `minMediana`. */
  minKirim: 2, minMediana: 3,
  /** Shundan boshlab «kuzatuv» (shu oydagi boshqa ta'minotchilarga nisbatan). */
  kuzatuvFoiz: 5,
  /** Shundan boshlab «shubhali» (shu oydagi boshqalarga nisbatan); medianadan sezilarli og'ish ham shu. */
  shubhaFoiz: 15,
  /** Solishtirishga boshqa ta'minotchi bo'lmaganda «shubhali» uchun medianadan og'ish. */
  yolgizShubhaFoiz: 30,
  /** Bozor bilan birga ko'tarilgan: kamida shuncha ta'minotchi va har birida kamida shuncha o'sish. */
  bozorTaminotchi: 2, bozorFoiz: 5,
  /** Narx medianadan shuncha barobar katta bo'lsa — yozishda xato bo'lishi ham mumkin. */
  xatoBarobar: 5,
  /** «Qancha ortiqcha to'landi» uchun kamida shuncha solishtirilgan kirim (N). */
  minSolishtirish: 5,
  /** Ta'minotchi xulosasi uchun kamida shuncha solishtirilgan kirim. */
  minTaminotchi: 3,
  /** Ta'minotchi «muntazam qimmat»: o'rtacha farq kamida shuncha va solishtirilganlarning yarmidan ko'pi qimmat. */
  muntazamFoiz: 10,
} as const;

export type Kirim = {
  id: number; sana: string; nomi: string; birligi: string; miqdor: number | null; narx: number | null;
  taminotchi: string | null; obyektId: number | null; hujjat: string | null;
  /** 'nomalum' — narxning QQS holati yozilmagan. */
  nds?: 'siz' | 'nomalum'; ishonch?: 'tasdiqlangan' | 'kuzatilgan' | 'taxminiy';
};
export type SmetaNarx = { obyektId: number; narx: number };
export type SmetaNarxlar = Readonly<Record<string, readonly SmetaNarx[]>>;

export type Daraja = 'normal' | 'kuzatuv' | 'shubhali' | 'kam';
export type SababKod = 'KAM' | 'OY_BOSHQA' | 'MEDIANA' | 'MEDIANA_YOLGIZ' | 'OLDINGI_KIRIM' | 'BOZOR' | 'BOSHQALAR_HAM' | 'OLDINGI' | 'SMETA' | 'XATO' | 'ODATDA';
export type Sabab = { kod: SababKod; foiz?: number; narx?: number; soni?: number; nom?: string };
export type Xulosa = { daraja: Daraja; sabablar: Sabab[] };

/** Kirim + shu oyda BOSHQA ta'minotchilar bergan narx medianasi (bo'lmasa null). */
export type SolishKirim = Kirim & { asos: number | null; ortiqcha: number | null };
export type OyNuqta = { oy: string; min: number; max: number; mediana: number; soni: number; taminotchi: Record<string, number> };
export type Tarqoqlik = { oy: string; tur: 'taminotchi' | 'obyekt'; arzon: string; arzonNarx: number; qimmat: string; qimmatNarx: number; foiz: number };
export type Material = {
  kalit: string; nomi: string; birligi: string; kirimlar: SolishKirim[]; kirimSoni: number; narxliSoni: number;
  taminotchilar: { kalit: string; nom: string; soni: number }[];
  oxirgi: SolishKirim | null; min: number | null; mediana: number | null; max: number | null;
  smeta: number | null; smetaFarq: number | null; summa: number | null; ortiqcha: number | null; solishtirilgan: number;
  /** Tartiblash uchun: xavf ostidagi pul (taxmin); hisoblab bo'lmasa null. */
  xavf: number | null; xulosa: Xulosa; oylik: OyNuqta[]; tarqoqlik: Tarqoqlik[];
};
export type TaminotchiXulosa = { daraja: Daraja; kod: 'SOLISHTIRIB_BOLMAYDI' | 'MUNTAZAM_QIMMAT' | 'BIROZ_QIMMAT' | 'ODATDA' | 'ARZON' };
export type Taminotchi = {
  kalit: string; nom: string; kirimSoni: number; summa: number | null; ulush: number | null; solishtirilgan: number; qimmatSoni: number;
  ortachaFarq: number | null; ortiqcha: number | null; yagona: { kalit: string; nomi: string; birligi: string }[]; trend: number | null; xulosa: TaminotchiXulosa;
};
export type Nazorat = {
  materiallar: Material[]; taminotchilar: Taminotchi[]; kirimSoni: number; narxliSoni: number;
  /** Nomi yoki birligi yo'qligi uchun guruhga kirmagan kirimlar. */
  tashlangan: number;
  ortiqcha: { summa: number | null; solishtirilgan: number; kerak: number };
  jamiSumma: number | null;
};

export const taminotchiKaliti = (nom: string | null | undefined): string | null => (nom ? nomKaliti(nom) || null : null);
/** Material kaliti; tanilmagan birlik ham boshqa birlik bilan aralashmaydi (`?` + o'z yozuvi). Nom yoki birlik bo'sh — null. */
export function materialKaliti(nomi: string | null | undefined, birligi: string | null | undefined): string | null {
  const n = nomi ? nomKaliti(nomi) : '';
  const b = birlikNormal(birligi) ?? (birligi?.trim() ? `?${birlikKaliti(birligi)}` : '');
  return n && b && b !== '?' ? `${n}|${b}` : null;
}

export function guruhla<T>(xs: readonly T[], f: (x: T) => string | null): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of xs) { const k = f(x); if (k == null) continue; const a = m.get(k); if (a) a.push(x); else m.set(k, [x]); }
  return m;
}
export const narxlar = (xs: readonly { narx: number | null }[]): number[] => xs.flatMap((x) => (x.narx == null ? [] : [x.narx]));

/** Etalon hisob eski nomi bilan: faqat testlar uchun. Ilova kodi import qilmaydi (etalon.test.ts). */
export { nazoratHisobla } from './etalon';
