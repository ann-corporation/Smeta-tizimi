/**
 * Begona smetani tekshirish (BEGONA_SMETA_V1) — turlar.
 * Foydalanuvchi o'zga tuzgan smetani (Excel: LRV / RS / ABC) obyektga import qilmasdan yuklaydi; tizim uni FAQAT o'qiydi
 * va katalog bilan solishtiradi. Hech narsa yozilmaydi, hech narsa taxmin qilinmaydi: solishtirib bo'lmagan qator
 * «solishtirilmadi» deb sanaladi (jim «yaxshi» emas). Noma'lum = null (0 emas). Pul QQS siz.
 */

/** Topilma turlari. `ustama` — faqat fayldan o'qilgan foiz, baho emas. */
export type TopilmaTuri = 'norma' | 'narx' | 'arifmetika' | 'takror' | 'ustama';

export type TopilmaKichik =
  | 'norma_kod_yoq' | 'norma_nom' | 'norma_birlik' | 'norma_sarf' | 'norma_koef'
  | 'narx_yuqori' | 'narx_past' | 'narx_topilmadi'
  | 'ar_qator' | 'ar_ish' | 'ar_jami' | 'ar_formula'
  | 'takror'
  | 'ustama';

export const TUR_TARTIBI: readonly TopilmaTuri[] = ['norma', 'narx', 'arifmetika', 'takror', 'ustama'];

/** Fayldagi bitta topilma: har doim varaq + qator + ikkala qiymat bilan. */
export interface Topilma {
  id: string;
  tur: TopilmaTuri;
  kichik: TopilmaKichik;
  /** Fayldagi varaq nomi (asl) va 1-asosli qator raqami. */
  varaq: string;
  qator: number;
  kod: string | null;
  nom: string;
  /**
   * Fayldagi qiymat va u solishtirilgan qiymat. Matn TIL-NEYTRAL (son, birlik, shifr, `«varaq»!qator`): so'z yo'q —
   * interfeysda ham, ruscha Excel hisobotda ham bir xil ko'rinadi. Izoh — turi (`kichik`) bo'yicha UI/Excel'da.
   */
  fayl: string;
  solishtirilgan: string;
  /** Koeffitsient (fayl / katalog) — narx, sarf va birlik miqyosi uchun; «farq», «xato» emas. */
  koef: number | null;
  /** Pul ahamiyati, so'm, QQS siz, musbat. null — hisoblab bo'lmadi (noma'lum, 0 emas) yoki pulga aloqasi yo'q. */
  pul: number | null;
  /** Bir xil topilmalar guruhlangan bo'lsa: nechta qator (default 1) va ularning joyi (varaq, qator), ko'pi bilan `JOY_CHEGARA`. */
  soni?: number;
  joylar?: Array<[string, number]>;
}

export const JOY_CHEGARA = 200;

/** Resurs qatori (fayldan, narx va sarf solishtirishi uchun). */
export interface ResFakt {
  varaq: string;
  qator: number;
  kod: string | null;
  nom: string;
  birlik: string | null;
  /** Birlik ish hajmiga sarf (normaBirlikka). */
  norma: number | null;
  hajm: number | null;
  narx: number | null;
  summa: number | null;
  guruh: string | null;
  /** Shu resurs tegishli ish qatori (varaqdagi 1-asosli) — LRV da; ведомость da null. */
  ishQator: number | null;
}

export interface IshFakt {
  varaq: string;
  qator: number;
  /** Fayldagi shifr, asl matn. */
  shifr: string | null;
  /** Kanonik norma kodi (`ishKodKalit`); shifr norma kodiga o'xshamasa null. */
  kod: string | null;
  nom: string;
  birlik: string | null;
  hajm: number | null;
  narx: number | null;
  summa: number | null;
  bolim: string;
  resurslar: ResFakt[];
}

export interface VaraqXulosa {
  nom: string;
  rol: string;
  ishlar: number;
  resurslar: number;
  /** Tekshiruvga olinmadi: 'dublikat' (ishchi nusxa / hajm vedomosti), 'bosh' (bo'sh), 'boshqa' (ish/resurs varag'i emas). */
  otkazildi: 'dublikat' | 'bosh' | 'boshqa' | null;
}

/** Katalogsiz (faqat fayl ichidagi) faktlar: worker'da hisoblanadi, JSON ga aylanadi. */
export interface FaylFaktlari {
  fayl: string;
  varaqlar: VaraqXulosa[];
  ishlar: IshFakt[];
  /** Narx tekshiruvi manbai: LRV ishlari ostidagi resurslar, bo'lmasa RES/ведомость. */
  resurslar: ResFakt[];
  resManba: 'lrv' | 'vedomost' | 'yoq';
  arifmetika: Topilma[];
  /** Qatorlar soni arifmetik tekshirilgan / farq. */
  arifmetikaSanoq: { qatorJami: number; ishJami: number; jamiJami: number; formulaJami: number; jamiIsbotlanmadi: number; yaxlitlash: number };
  takror: Topilma[];
  ustama: Topilma[];
  ogohlar: string[];
  /** Har varaqning birinchi qatorlaridagi matn (unvon, davr, hudud) — davr/hududni fayldan aniqlash uchun. Cheklangan hajm. */
  matn: string;
}

/** Solishtirish sanog'i: «solishtirildi X / Y». Solishtirilmagan qator hech qachon «mos» emas. */
export interface Qamrov {
  jami: number;
  solishtirildi: number;
  /** Solishtirilmaganlar sabab bo'yicha. */
  sabablar: Record<string, number>;
}

export interface NormaNatija {
  topilmalar: Topilma[];
  ish: Qamrov;
  /** Ish nomi shifridagi norma nomi bilan solishtirildi. */
  nom: Qamrov;
  birlik: Qamrov;
  sarf: Qamrov;
  /** Katalogdagi norma ishlari soni va tuzilmagan xato (yuklanmadi). */
  xato: string | null;
}

export interface NarxNatija {
  topilmalar: Topilma[];
  qamrov: Qamrov;
  /** Fayl narxi katalogdan yuqori / past: jami pul (QQS siz), faqat miqdori ma'lum qatorlar. */
  yuqoriJami: number;
  pastJami: number;
  yuqoriSoni: number;
  pastSoni: number;
  /** Miqdori noma'lum bo'lgani uchun pulga qo'shilmagan farqli qatorlar. */
  pulsiz: number;
  davr: { yil: number; chorak: number } | null;
  hudud: string | null;
  chegaraFoiz: number;
}
