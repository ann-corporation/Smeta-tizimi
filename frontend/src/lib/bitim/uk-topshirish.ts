/**
 * uk-topshirish.ts — UK (boshqaruv kompaniyasi) ga topshirish, nuqson ro'yxati va bank kafolati / sug'urta polisi: TOZA mantiq (UI yorliqlari, holat qoidalari).
 * Migratsiya 20270212004985_t2_bitim_kafolat_topshirish_v1. Pul hisobi YO'Q: summa serverdan qanday kelsa, shunday ko'rsatiladi (SummaJuft — kategoriya summasi uchun;
 * bu yerdagi summa — kafolat/sug'urta hujjatidagi qiymat, ustama qo'llanmaydi).
 */
import type { TomonRol } from './bitim';

export type TopshirishHolat = 'qoralama' | 'yuborildi' | 'qabul' | 'rad';
export type BandGuruh = 'kalit' | 'hujjat' | 'hisoblagich';
export type BandHolat = 'kutilmoqda' | 'topshirildi' | 'yoq';
export type NuqsonHolat = 'ochiq' | 'jarayonda' | 'bartaraf' | 'tasdiqlandi' | 'bekor';
export type Taraf = 'buyurtmachi' | 'ijrochi' | 'nazoratchi';

export type Band = { id: number; guruh: BandGuruh; nom: string; qiymat: string | null; izoh: string | null; holat: BandHolat };
export type Nuqson = {
  id: number; sarlavha: string; tavsif: string | null; joy: string | null; muddat: string; masul_tomon: Taraf; masul_nom: string | null;
  bildirgan_tomon: Taraf; bildirgan_nom: string; holat: NuqsonHolat; izoh: string | null; versiya: number; yaratildi: string; kechikkan: boolean;
  bitim_id?: number; bitim_nom?: string;
};
export type TopshirishTomon = { rol: Taraf; nom: string | null; holat: 'faol' | 'kutilmoqda' | 'chiqgan' };
export type Topshirish = {
  id: number; bitim_id: number; obyekt_id: number | null; obyekt_nom: string | null; sana: string; kafolat_oy: number; kafolat_tugash: string | null;
  holat: TopshirishHolat; izoh: string | null; qaror_izoh: string | null; qaror_nom: string | null; qaror_usul: 'hisob' | 'havola' | null; qaror_vaqti: string | null;
  versiya: number; kafolat_davomida: boolean; bandlar: Band[]; nuqsonlar: Nuqson[]; tomonlar: TopshirishTomon[];
};
export type TopshirishKorinish = { mening_tomonim: Taraf; topshirish: Topshirish | null };

export const TOPSHIRISH_NOMI: Record<TopshirishHolat, string> = { qoralama: 'Qoralama', yuborildi: 'UK qabulini kutmoqda', qabul: 'UK qabul qildi', rad: 'UK rad etdi' };
export const GURUH_NOMI: Record<BandGuruh, string> = { kalit: 'Kalitlar', hujjat: 'Hujjatlar', hisoblagich: 'Hisoblagichlar' };
export const BAND_HOLAT_NOMI: Record<BandHolat, string> = { kutilmoqda: 'Kutilmoqda', topshirildi: 'Topshirildi', yoq: 'Yoʻq' };
export const NUQSON_HOLAT_NOMI: Record<NuqsonHolat, string> = { ochiq: 'Ochiq', jarayonda: 'Jarayonda', bartaraf: 'Bartaraf etildi', tasdiqlandi: 'Tasdiqlandi', bekor: 'Bekor qilindi' };
/** Tomon yorliqlari: topshirish bitimida 'buyurtmachi' oʻrni = topshiruvchi (quruvchi), 'ijrochi' = UK, 'nazoratchi' = buyurtmachi vakili. */
export const TARAF_NOMI: Record<Taraf, string> = { buyurtmachi: 'Quruvchi (topshiruvchi)', ijrochi: 'UK', nazoratchi: 'Buyurtmachi' };
export const BANDLAR_TARTIBI: readonly BandGuruh[] = ['kalit', 'hujjat', 'hisoblagich'];

/** Rolni tomon qatoriga (vakil buyurtmachi tomonida ishlaydi). */
export const tarafga = (r: TomonRol): Taraf => (r === 'vakil' ? 'nazoratchi' : r);

/** Chek-list guruhlari bo'yicha (bo'sh guruh tushmaydi). */
export function bandGuruhlari(b: readonly Band[]): { guruh: BandGuruh; bandlar: Band[] }[] {
  return BANDLAR_TARTIBI.map((guruh) => ({ guruh, bandlar: b.filter((x) => x.guruh === guruh) })).filter((g) => g.bandlar.length > 0);
}

/** Chek-list bajarilganligi: 'yoq' ham yopilgan band (topshirilmaydi, lekin hal qilingan); faqat 'kutilmoqda' ochiq. */
export function chekListTayyor(b: readonly Band[]): { jami: number; ochiq: number } {
  return { jami: b.length, ochiq: b.filter((x) => x.holat === 'kutilmoqda').length };
}

/** Dalolatnomada shu tomon qanday amal qila oladi (baza ham tekshiradi — bu tugma ko'rsatish qoidasi). */
export function topshirishAmallari(t: Pick<Topshirish, 'holat'>, taraf: Taraf): { yuborish: boolean; qabul: boolean; rad: boolean; bandTahrir: boolean; bandQosh: boolean } {
  const ochiq = t.holat !== 'qabul';
  return {
    yuborish: taraf === 'buyurtmachi' && (t.holat === 'qoralama' || t.holat === 'rad'),
    qabul: taraf === 'ijrochi' && t.holat === 'yuborildi',
    rad: taraf === 'ijrochi' && t.holat === 'yuborildi',
    bandTahrir: ochiq && (taraf === 'buyurtmachi' || taraf === 'ijrochi'),
    bandQosh: ochiq && taraf === 'buyurtmachi',
  };
}

/** Nuqsonda shu tomon qaysi holatga o'tkaza oladi (qoida bazadagi `_t2_nuqson_otish_ichki_v1` bilan bir xil; vakil yo'q bo'lsa topshiruvchi buyurtmachi nomidan). */
export function nuqsonOtishlari(n: Pick<Nuqson, 'holat' | 'masul_tomon' | 'bildirgan_tomon'>, taraf: Taraf, buyurtmachiVakilYoq: boolean): NuqsonHolat[] {
  const mos = (kerak: Taraf) => taraf === kerak || (kerak === 'nazoratchi' && taraf === 'buyurtmachi' && buyurtmachiVakilYoq);
  const r: NuqsonHolat[] = [];
  if (n.holat === 'ochiq' && mos(n.masul_tomon)) r.push('jarayonda');
  if ((n.holat === 'ochiq' || n.holat === 'jarayonda') && mos(n.masul_tomon)) r.push('bartaraf');
  if (n.holat === 'bartaraf' && mos(n.bildirgan_tomon)) r.push('tasdiqlandi', 'ochiq');
  if ((n.holat === 'ochiq' || n.holat === 'jarayonda') && mos(n.bildirgan_tomon)) r.push('bekor');
  return r;
}

/** Nuqson muddatiga qolgan kun (manfiy — kechikkan). Sana YYYY-MM-DD; `bugun` sinov uchun. */
export function qolganKun(muddat: string, bugun: Date = new Date()): number {
  const a = Date.parse(muddat.slice(0, 10) + 'T00:00:00Z');
  const b = Date.parse(bugun.toISOString().slice(0, 10) + 'T00:00:00Z');
  return Math.round((a - b) / 86400000);
}

/* ───── Bank kafolati va sug'urta polisi ───── */
export type KafolatTuri = 'avans' | 'bajarish' | 'kafolat_muddati' | 'cmr' | 'qurilish_xavfi' | 'javobgarlik';
export type KafolatSinf = 'kafolat' | 'sugurta';
export type KafolatHolat = 'amal' | 'yaqin' | 'tugagan' | 'yopilgan' | 'bekor';
export type Kafolat = {
  id: number; turi: KafolatTuri; sinf: KafolatSinf; emitent_nom: string; raqam: string; summa: string | number | null; summa_yashirin?: boolean;
  shartnoma_id: number | null; shartnoma_raqam: string | null; obyekt_id: number | null; obyekt_nom: string | null; predmet: string | null;
  muddat_boshi: string | null; muddat_tugash: string; holat: 'faol' | 'yopilgan' | 'bekor'; izoh: string | null; versiya: number; holat_hosila: KafolatHolat; qolgan_kun: number;
};
export const KAFOLAT_TUR_NOMI: Record<KafolatTuri, string> = {
  avans: 'Avans kafolati', bajarish: 'Bajarish kafolati', kafolat_muddati: 'Kafolat muddati kafolati',
  cmr: 'CMR sugʻurtasi', qurilish_xavfi: 'Qurilish xavfi sugʻurtasi', javobgarlik: 'Javobgarlik sugʻurtasi',
};
export const KAFOLAT_HOLAT_NOMI: Record<KafolatHolat, string> = { amal: 'Amalda', yaqin: 'Muddati yaqin', tugagan: 'Muddati tugagan', yopilgan: 'Yopilgan', bekor: 'Bekor qilingan' };
export const KAFOLAT_TURLARI: Record<KafolatSinf, readonly KafolatTuri[]> = {
  kafolat: ['avans', 'bajarish', 'kafolat_muddati'], sugurta: ['cmr', 'qurilish_xavfi', 'javobgarlik'],
};
export const sinfiga = (tur: KafolatTuri): KafolatSinf => (KAFOLAT_TURLARI.kafolat.includes(tur) ? 'kafolat' : 'sugurta');
/** Emitent yorlig'i: kafolatda bank, sug'urtada sug'urtalovchi. */
export const EMITENT_YORLIQ: Record<KafolatSinf, string> = { kafolat: 'Bank', sugurta: 'Sugʻurtalovchi' };
/** Summa yorlig'i: kafolat summasi / sug'urta summasi. */
export const SUMMA_YORLIQ: Record<KafolatSinf, string> = { kafolat: 'Kafolat summasi', sugurta: 'Sugʻurta summasi' };
