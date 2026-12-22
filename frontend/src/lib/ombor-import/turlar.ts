/**
 * Ombor kirimini import qilish sifati (WP-08, faqat KIRIM tomoni). Sof turlar: DB/tarmoq yo'q.
 * Qoida: narxsiz/obyektsiz qator tashlanmaydi va 0 bilan to'ldirilmaydi — sababi bilan navbatga tushadi.
 */
import type { LugatSinonim } from '../ombor-moslash/lugat';

/** Import fayli (1C jurnali) qatori — xom, tekshirilmagan. `null` = noma'lum (0 emas). */
export type ImportQator = {
  hujjat_raqam: string | null; qator_no: number | null; sana: string | null;
  nomi: string | null; birligi: string | null; miqdor: number | null; narx: number | null;
  obyekt: string | null; kontragent: string | null; stir: string | null;
  /** 1C da hujjat provodka qilinganmi (null = noma'lum). */
  provodka?: boolean | null;
};

export type NavbatSabab =
  | 'NARX_YOQ' | 'OBYEKT_YOQ'
  | 'KONTRAGENT_YOQ' | 'KONTRAGENT_NOMALUM' | 'KONTRAGENT_NOANIQ' | 'STIR_NIZO' | 'STIR_XATO'
  | 'BIRLIK_NOMALUM' | 'BIRLIK_NIZO'
  | 'EHTIMOLIY_TAKROR';

export type RadSabab = 'NOM_YOQ' | 'MIQDOR_YOQ' | 'SANA_YOQ' | 'MIQDOR_MANFIY';

/** yoziladi — bazaga yoziladi (narx/obyekt bo'lmasa ham, null bilan); kutish — yechilmaguncha yozilmaydi; takror — kalit bazada bor; rad — yozib bo'lmaydi (ko'rsatiladi). */
export type QatorHolat = 'yoziladi' | 'kutish' | 'takror' | 'rad';

export type KalitTuri = 'hujjat' | 'zaif';
export type QatorNatija = {
  indeks: number; qator: ImportQator; kalit: string | null; kalit_turi: KalitTuri | null;
  holat: QatorHolat; sabablar: NavbatSabab[]; rad_sabab: RadSabab | null;
  /** Asosiy birlikdagi miqdor (aylantirib bo'lsa), aks holda null. */
  asosiy_birlik: string | null; asosiy_miqdor: number | null;
  /** Topilgan kontragent (kanonik nom) yoki null. */
  kontragent_nomi: string | null;
};

export type KontragentYozuv = { id?: number | string; nomi: string; stir: string | null };

/** Material nomi kaliti → asosiy birlik (lug'at yozuvi) va aniq ma'lum aylantirishlar (diametr → kg/m, rulon → m2 kabi — faqat kiritilgan bo'lsa). */
export type BirlikLugati = {
  asosiy: Readonly<Record<string, string>>;
  aylantirish: readonly { material_kalit: string; dan: string; ga: string; koef: number }[];
};

export type TahlilKontekst = {
  /** Bazada mavjud import kalitlari (qayta import qator qo'shmasin). */
  mavjud_kalitlar: ReadonlySet<string>;
  kontragentlar: readonly KontragentYozuv[];
  sinonimlar: readonly LugatSinonim[];
  birlik_lugati?: BirlikLugati;
<<<<<<< HEAD
=======
  /** false — yetkazuvchi ro'yxati o'qilmagan: yetkazuvchi tekshiruvi o'tkazilmaydi (qator shu sababdan kutishga tushmaydi). */
  kontragent_tekshir?: boolean;
>>>>>>> origin/main
};

export type BirlikNizo = { material: string; birliklar: string[]; asosiy: string; sabab: 'OILA_BOSHQA' | 'KOEF_YOQ'; qatorlar: number[] };
export type EhtimoliyTakrorGuruh = { kalit: string; indekslar: number[] };

export type ImportReja = {
  qatorlar: QatorNatija[];
  jami: number; yoziladi: number; kutish: number; takror: number; rad: number;
  birlik_nizolari: BirlikNizo[];
  ehtimoliy_takrorlar: EhtimoliyTakrorGuruh[];
};

export type SifatHisobot = {
  /** Yoziladigan + kutayotgan qatorlar (takror va rad hisobga kirmaydi). */
  asos: number;
  narxsiz: number; obyektsiz: number; ikkalasi_yoq: number; kamida_biri: number;
  narxsiz_ulush: number; obyektsiz_ulush: number; kamida_biri_ulush: number;
  chegara: number; maqsadda: boolean;
  navbat_sabab_soni: Partial<Record<NavbatSabab, number>>;
};

export type HarakatBalans = { nomi: string | null; birligi: string | null; operatsiya: 'prixod' | 'rasxod'; miqdor: number | null };
export type BalansQator = { kalit: string; nomi: string; birligi: string; kirim: number; chiqim: number; qoldiq: number };
export type HisobotlanganQoldiq = { nomi: string; birligi: string; qoldiq: number };
export type BalansNomoslik = { kalit: string; nomi: string; birligi: string; hisoblangan: number; korsatilgan: number | null; farq: number | null; sabab: 'FARQ' | 'MANFIY' | 'KORSATILMAGAN' };
export type BalansNatija = { qatorlar: BalansQator[]; nomosliklar: BalansNomoslik[]; birlik_nizolari: BirlikNizo[]; mos: boolean };

export type Hujjat = { raqam: string; sana: string | null; provodka: boolean | null };
export type EskirganHujjat = { raqam: string; sana: string; kun: number };
export type EskirishSignali = {
  bugun: string; kun_chegarasi: number;
  oxirgi_yozuv_sana: string | null; oxirgi_yozuv_kun: number | null; oxirgi_yozuv_eskirgan: boolean;
  provodkasiz_eski: EskirganHujjat[]; signal: boolean;
};

export type KontragentTakrorTuri = 'STIR_BIR_NECHA_NOM' | 'NOM_BIR_NECHA_STIR' | 'STIR_XATO';
export type KontragentTakror = { tur: KontragentTakrorTuri; kalit: string; nomlar: string[]; idlar: (number | string)[] };
