/** Darvoza jurnali turlari (server: 20270220100000_t2_darvoza_v1, 20270303201000_t2_darvoza_sozlama_qabul_v1). null — noma'lum, 0 emas. */
export const YOZUV_TURLARI = ['mashina_kirdi', 'mashina_chiqdi', 'mehmon_kirdi', 'mehmon_chiqdi', 'ishchi_sanoq', 'material_chiqdi', 'material_toxtatildi', 'aylanma', 'hodisa', 'tuzatish'] as const;
export type YozuvTuri = (typeof YOZUV_TURLARI)[number];

export type Huquq = { yoz: boolean; ruxsat: boolean; biriktir: boolean; kor: boolean };
export type DarvozaObyekt = { id: number; nom: string; loyiha: string | null; xavf: number | null; ichkarida: number | null; oxirgi: string | null; qorovulSoni: number | null };
export type Kutilgan = { manbaTur: 'yuk' | 'buyurtma' | 'kochirish' | 'ruxsat'; manbaId: number; tur: 'mashina' | 'mehmon'; nom: string | null; qayerdan: string | null; raqam: string | null; yolda: boolean; sana: string | null; keldiSoni: number };
export type ChiqishHujjat = { manbaTur: 'ruxsat' | 'kochirish'; manbaId: number; nom: string | null; kim: string | null; raqam: string | null; amalGacha: string | null; bergan: string | null };
export type Ichkarida = { operationId: string; tur: 'mashina_kirdi' | 'mehmon_kirdi'; raqam: string | null; ism: string | null; matn: string | null; vaqt: string };
export type DvYozuv = {
  id: number | null; operationId: string; tur: YozuvTuri; vaqt: string; yaratildi: string | null; raqam: string | null; ism: string | null; soni: number | null; matn: string | null;
  manbaTur: string | null; foto: boolean; kim: string | null; meniki: boolean; bogOperationId: string | null; tuzatildi: string | null;
  /** Faqat telefonda turibdi (hali yuborilmagan). */
  telefonda?: boolean;
};
/** Hududni aylanib chiqish tartibi: daqiqa (Toshkent kuni boshidan). `oxiri` < `boshi` — yarim tundan o'tadi; teng — sutka bo'yi. */
export type AylanmaSozlama = { faol: boolean; boshi: number; oxiri: number; oraliq: number };
export type DarvozaHolat = {
  /** null — server hali sozlamani bilmaydi (eski baza yoki eski saqlangan ko'rinish): avvalgi qoida amal qiladi. */
  aylanma?: (AylanmaSozlama & { kim: string | null }) | null;
  huquq: Huquq; kun: string; bugun: string; obyekt: { id: number; nom: string; loyiha: string | null; shartnoma: string | null };
  kutilayotgan: Kutilgan[]; chiqish: ChiqishHujjat[]; ichkarida: Ichkarida[]; sanoq: { tabel: number | null; soni: number | null; vaqt: string | null };
  aylanmalar: string[]; yozuvlar: DvYozuv[]; qorovullar: Array<{ id: number; ism: string | null; bor: boolean }> | null;
};
/** Darvozadan kirgan, ombor qabulini kutayotgan mashina (t2_dv_qabul_v1). Miqdori noma'lum bo'lsa null. Narx yo'q. */
export type DarvozaKirgan = {
  id: number; operationId: string; obyektId: number; obyekt: string; vaqt: string; raqam: string | null; matn: string | null; foto: boolean; kim: string | null; manbaTur: string | null;
  /** kochirish — hujjat zaxiraga allaqachon yozgan, qayta kirim qilinmaydi; chiqib_ketdi — qabul qilinmasdan ketgan. */
  holat: 'kutmoqda' | 'qabul_qilindi' | 'chiqib_ketdi' | 'kochirish'; chiqdi: string | null; qabulSoni: number;
  /** Shu mashinaning navbatdagi kirimi uchun operation_id: ikki odam yoki qayta bosish ikkinchi kirim yozmaydi. */
  keyingiOp: string | null;
  yetkazuvchi: string | null; buyurtma: { id: number; holat: string } | null;
  xarid: { id: number; zayavkaId: number; nomi: string; birligi: string; miqdor: number; yetkazuvchi: string } | null;
  qatorlar: Array<{ nom: string; birlik: string | null; miqdor: number | null }>;
};
export type IshchiMen = {
  bugun: string; ism: string; lavozim: string | null; obyektlar: Array<{ id: number; nom: string }>;
  tabel: Record<string, string> | null; davomat: Array<{ kun: number; soat: number | null; sabab: string | null }> | null;
  instruktaj: { sana: string; tur: string | null; keyingi: string | null } | null;
  siz: Array<{ kod: string | null; nom: string | null; berildi: string | null; keyingi: string | null }>;
  guvohnomalar: Array<{ tur: string; amalGacha: string | null }>;
};
/** Xavf xabari holati (t2_hse_xabar): yangi - hali ko'rilmagan; korildi; bartaraf - izoh bilan yopildi; hodisa - hodisa jurnaliga yozildi. */
export const XAVF_HOLATLARI = ['yangi', 'korildi', 'bartaraf', 'hodisa'] as const;
export type XavfHolati = (typeof XAVF_HOLATLARI)[number];
export const KUN_XABAR_HOLATLARI = ['yangi', 'tuzatildi', 'togri'] as const;
export type IshchiXabarlari = {
  xavf: Array<{ operationId: string; vaqt: string; matn: string; obyekt: string | null; holat: XavfHolati; kim: string | null; izoh: string | null }>;
  kunlar: Array<{ operationId: string; sana: string; matn: string; holat: (typeof KUN_XABAR_HOLATLARI)[number]; javob: string | null; kim: string | null }>;
};
/** Ishchi «bu kun noto'g'ri» degan xabar (tabel yurituvchi ko'radi). soat/belgi: hozir nima yozilgan, null - yozuv yo'q. */
export type KunXabari = { id: number; kadrId: number; ism: string | null; sana: string; matn: string; soat: number | null; belgi: string | null };
/** Navbatga yoziladigan darvoza yozuvi (serverga shu kalitlar bilan ketadi). */
export type YangiYozuv = { tur: YozuvTuri; raqam?: string; ism?: string; matn?: string; soni?: number; manba_tur?: string; manba_id?: number; bog_operation_id?: string };
