/**
 * Ishlar ro'yxati -> smeta qoralamasi (AI API'siz). Umumiy turlar: o'qish (oqish*.ts), normalash (moslash.ts) va ekran shu kontraktga tayanadi.
 * Modul hech qayerda pullik modelga murojaat qilmaydi: bir xil fayl doim bir xil natija beradi.
 */
import type { Birlik } from '../smeta-ai/protokol';
import type { AiIsh } from '../smeta-ai/worker';

export type RoyxatTuri = 'excel' | 'word' | 'pdf' | 'dxf' | 'matn';
/** Qator faylning qayerida turibdi (ekranda ko'rsatiladi, foydalanuvchi asl hujjat bilan solishtiradi). */
export type RoyxatManba = { fayl: string; tur: RoyxatTuri; varaq?: string; sahifa?: number; /** 1 dan boshlanadi: Excel qatori / jadval qatori / matn satri */ qator: number };

/** Qatorni o'qishda ko'rilgan shubha. NULL qiymat jimgina to'ldirilmaydi — shubha bilan foydalanuvchiga ko'rsatiladi. */
export type RoyxatOgohi = /** Sarlavha yoki izohda 100, «тыс.» … yoki tushunilmagan yozuv bor: hajm masshtabi noma'lum */ 'KOPAYTMA' | /** «Jami» va uning «shu jumladan» qismi: ikkalasi ham olinsa hajm ikki marta sanaladi */ 'ICHIDA' | 'HAJM_YOQ' | 'HAJM_NOANIQ' | 'BIRLIK_YOQ' | 'BIRLIK_NOMALUM' | 'NOM_QISQA' | 'KOP_QATORLI';

/**
 * Hajm haqidagi savol butun ustunga tegishli bo'lsa (qaysi ustun, «12.500» o'nlikmi, sarlavhadagi «100 м2», koeffitsient): bir xil savolli qatorlarga bitta javob.
 * `javoblar` har qatorda bir xil tartib va nomda, qiymati shu qatorniki. HAJM_NOANIQ bor-u bu yo'q bo'lsa, qatorning o'zida g'alati yozuv bor: alohida so'raladi.
 */
export type HajmSavoli = { tur: 'USTUN' | 'ONLIK' | 'MASSHTAB' | 'KOEF'; javoblar: Array<{ nom: string; hajm: string }> };

export type RoyxatIshi = {
  id: string;
  /** Hujjatdagi tartib raqami («3», «2.1»), bo'lsa. */
  raqam: string | null;
  /** Eng yaqin bo'lim sarlavhasi; hujjatda yo'q bo'lsa ''. */
  bolim: string;
  nom: string;
  /** Birlik hujjatda yozilganidek («100 м2», «м³», «dona»). */
  birlik: string | null;
  /** Shu birlikdagi miqdor, kanonik o'nlik matn («14.4»); aniqlanmasa null (0 emas). */
  hajm: string | null;
  /** Hujjatda yozilgan norma shifri, bo'lsa. */
  kod: string | null;
  izoh: string | null;
  manba: RoyxatManba;
  ogoh: RoyxatOgohi[];
  /** Hujjatdagi asl yozuv: hajm katagi (matnda butun satr), birlik katagi va hajm ustunining sarlavhasi. O'qilgan qiymat yonida ko'rsatiladi. */
  asl?: { hajm: string; birlik: string; ustun: string };
  hajmSavoli?: HajmSavoli;
  /** Shu qator yonidagi izoh, notanish ustun yozuvi («Согласовано: да, 30»), bo'lim yoki hujjat izohi («всего 6 таких колодцев»): o'qigich ma'nosini bilmaydi, hajmga ta'sir qiladimi — foydalanuvchi aytadi. */
  hajmIzohlari?: string[];
  /** Birga hal qilinadigan qatorlar (jami va qismlari, variantlar, takror): guruh belgisi. */
  ichidaGuruh?: string;
  /** `KOPAYTMA` manbasi: hujjatdagi yozuv va undagi koeffitsient (o'qilmasa null). */
  kopaytma?: { matn: string; koef: number | null };
  /** Foydalanuvchi tanlagan birlik; hujjatdagi `birlik` va masshtabi o'zgarmaydi. */
  birlikTanlangan?: Birlik;
  /** Shu ishning qalinlik qo'shimchasi hujjatda alohida qator: avtomatik qo'shilmaydi (qayta moslashda ham). */
  qoshimchaHujjatda?: true;
  /** Chizma elementidan olingan ish: norma shu ibora bilan qidiriladi, `nom` esa chizmadagi yozuv. Qator doim tasdiq so'raydi. */
  ibora?: string;
};

/** O'qilgan, lekin ish deb olinmagan satr: yashirilmaydi, sababi bilan sanaladi. */
export type OtkazilganSatr = { matn: string; sabab: 'SARLAVHA' | 'JAMI' | 'RESURS' | 'IZOH' | 'TANILMADI' | /** Chizmaning eski tahriri yoki takrori */ 'NUSXA' | /** Excel'da yashirilgan qator yoki ustun */ 'YASHIRIN'; manba: RoyxatManba; /** Ishga o'xshaydi (tanilmagan yoki ichida tushuntirilmagan soni bor): ochiq ko'rsatiladi, foydalanuvchi «ish» yoki «ish emas» deydi. */ oxshash?: true };
/** Ishlar ro'yxati bo'lmagan sahifa yoki jadval (chizma, tushuntirish xati): satrlari «ishga o'xshaydi» deb so'ralmaydi, sababi bilan sanaladi. */
export const oxshashsiz = (o: OtkazilganSatr): OtkazilganSatr => { const { oxshash: _, ...y } = o; return y; };
export type RoyxatXatosi = 'FAYL_TURI' | 'DXF_IKKILIK' | 'FAYL_KATTA' | 'FAYL_BUZUQ' | 'MATN_QATLAMI_YOQ' | 'JADVAL_TOPILMADI';
export type RoyxatNatija = { ishlar: RoyxatIshi[]; otkazilgan: OtkazilganSatr[]; /** Matn qatlami yo'q (skanerlangan) PDF sahifalari */ skanSahifalar: number[]; xato: RoyxatXatosi | null };

export type QatorHolati = 'TAYYOR' | 'TASDIQ' | 'NORMA_YOQ' | 'HAJM_YOQ';
/** Ko'rib chiqish jadvalining bitta qatori: hujjatdagi ish, unga tanlangan norma va (kerak bo'lsa) qalinlik qo'shimchasi. */
export type RoyxatQatori = {
  ish: RoyxatIshi;
  /** Asosiy norma: nomzodlar, tanlangan, hajm — Studio'dagi mavjud `AiIsh` shakli. */
  niyat: AiIsh;
  /** Normaning o'z qo'shimchalari («на каждые 5 мм изменения толщины»): alohida pozitsiya, koeffitsienti hisoblangan. */
  qoshimchalar: AiIsh[];
  /** Foydalanuvchi smetaga qo'shishdan chiqarib qo'ygan. */
  chiqarilgan: boolean;
  /** Norma ishonchli tanlanmagan yoki hujjatga zid: umumiy tasdiq tugmasi bunga tegmaydi, faqat alohida javob. */
  yakka?: true;
  /** Foydalanuvchi shu qatorning o'ziga «ha» degan (umumiy tugma emas): faqat shunday tanlov keyingi smetalarga o'rgatiladi. */
  yakkaTasdiq?: true;
  /** Hajm hujjatdagi yozuv bilan solishtirilgan: ustun bo'yicha birga, alohida yoki foydalanuvchi o'zi yozgan. Usiz qator smetaga o'tmaydi. */
  hajmTasdiq?: true;
  /** Ko'rilgan `hajmIzohlari`: hajmni o'zgartirmaydi yoki hajm qo'lda to'g'rilangan. Bittasi ko'rilmagan qator ham smetaga o'tmaydi. */
  izohTasdiq?: string[];
  /** Foydalanuvchi «bu izoh hajmni o'zgartiradi» degan: hajm shu qatorda alohida tekshiriladi. */
  izohShubha?: true;
  /** Jami va qismlaridan qaysi biri olinishi hal qilingan. */
  ichidaTasdiq?: true;
  /** Smetada yoki ro'yxatda xuddi shunday qator borligini ko'rib, qo'shishga ruxsat bergan. */
  takrorRuxsat?: true;
  /** Birlik hujjatda yo'q yoki tanilmadi: foydalanuvchi tanlamaguncha hajm hisoblanmaydi. */
  birlikNomalum?: true;
};
