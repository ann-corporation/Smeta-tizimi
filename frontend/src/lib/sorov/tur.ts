/**
 * sorov/tur.ts - «So'rov paketi» (WP-18: H-01, H-02, H-03, H-05, H-06, H-08) turlari.
 * Nazorat/audit organi so'ragan hujjat bandlari: band -> kerakli hujjat -> bor/yo'q -> kimdan -> muddat -> fayl.
 * Pul YO'Q. Hujjat baytlari bu yerda saqlanmaydi: fayl `hujjatId` orqali mavjud hujjat reestriga (t2_document_registry/Disk) havola.
 */
export const TOMONLAR = ['biz', 'buyurtmachi', 'buxgalteriya', 'pudratchi', 'loyihachi', 'boshqa'] as const;
export type Tomon = (typeof TOMONLAR)[number];

export const TOMON_NOMI: Readonly<Record<Tomon, string>> = {
  biz: 'Biz (o‘z hujjatimiz)', buyurtmachi: 'Buyurtmachi', buxgalteriya: 'Buxgalteriya', pudratchi: 'Pudratchi', loyihachi: 'Loyihachi', boshqa: 'Boshqa tomon',
};
/** Rasmiy (tashqi) hujjatlar ruscha (egasi qoidasi): eksportdagi tomon nomi. */
export const TOMON_NOMI_RU: Readonly<Record<Tomon, string>> = {
  biz: 'Наша организация', buyurtmachi: 'Заказчик', buxgalteriya: 'Бухгалтерия', pudratchi: 'Подрядчик', loyihachi: 'Проектировщик', boshqa: 'Другая сторона',
};

/** Bandga qo'yilgan fayl. Bir faylning ko'p versiyasi: bir `zanjir` ichida faqat BITTASI `amaldagi`; eskisi arxivda, hech narsa o'chmaydi. */
export type SorovFayl = {
  id: string;
  nom: string;
  /** sha256 (hex) - takror fayl shu bilan aniqlanadi. */
  xesh: string;
  hajm: number | null;
  qoshildi: string;
  /** Zanjir kaliti: normallangan fayl nomi (kengaytmasiz, versiya belgisiz). */
  zanjir: string;
  versiya: number;
  amaldagi: boolean;
  /** Mavjud hujjat reestridagi yozuv (t2_document_registry.id); yuklanmagan (faqat qoralama) bo'lsa null. */
  hujjatId: number | null;
};

/** Mavjud hujjat reestri/Diskdagi hujjatga havola (yangi fayl yuklamasdan «bor» deb belgilash). */
export type BogliqHujjat = { kalit: string; nom: string; hujjatId: number | null };

export type SorovBand = {
  id: string;
  tartib: number;
  nom: string;
  /** Kalit so'zlar (hujjat turi) - takliflash uchun. */
  tur: string;
  /** Kim beradi (majburiy: null = belgilanmagan, xato sifatida ko'rsatiladi). */
  masul: Tomon | null;
  masulNom: string;
  muddat: string | null;
  fayllar: SorovFayl[];
  bogliq: BogliqHujjat[];
  /** ICHKI izoh: hech qachon tashqi eksportga tushmaydi. */
  ichkiIzoh: string;
  /** Tashqi izoh: eksportga chiqadi (so'ragan tomon ko'radi). */
  tashqiIzoh: string;
};

/** Paketning bitta versiyasi. Bir so'rovda aynan BITTA `amaldagi`. */
export type SorovVersiya = { raqam: number; sana: string; amaldagi: boolean; sabab: string; bandlar: SorovBand[] };

export type SorovPaket = {
  sxema: 'sorov-v1';
  id: string;
  nom: string;
  /** So'ragan tomon (masalan, nazorat organi) - eksport shu tomonga. */
  soragan: string;
  sana: string;
  muddat: string | null;
  obyektId: number | null;
  /** ICHKI izoh (paket darajasi): tashqi eksportga tushmaydi. */
  ichkiIzoh: string;
  versiyalar: SorovVersiya[];
  yangilandi: string;
};

export type BandHolati = 'bor' | 'yoq';
