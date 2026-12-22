/**
 * shartnoma-shablon/turlar.ts — shartnoma shablonlari kutubxonasining tiplari (sof, tarmoq yo'q).
 *
 * Tomon modeli: har shartnoma turi 2 tomonli va (mantiqiy bo'lsa) 3 tomonli SXEMA larga ega. Sxema — rollar, kim imzolaydi,
 * kim kimga to'laydi. Variantlar (avans, ushlab qolish, penya, narx turi, to'lov muddati) FAQAT matn va so'raladigan maydonlarni
 * o'zgartiradi — hech qanday pul hisoblamaydi (summa shartnoma yozuvidan qanday kiritilgan bo'lsa shunday ko'rsatiladi).
 */

/** Hujjat turi: shartnoma o'zi va unga ilova qilinadigan qog'ozlar. */
export type HujjatTur = 'shartnoma' | 'ds' | 'bekor' | 'qabul' | 'pretenziya';

export type ShartnomaTurKalit =
  | 'bosh_pudrat' | 'subpudrat' | 'yetkazib_berish' | 'xizmat' | 'texnika_ekipaj' | 'texnika_ekipajsiz' | 'brigada'
  | 'loyihalash' | 'texnik_nazorat' | 'laboratoriya' | 'saqlash' | 'ijara' | 'agentlik' | 'komissiya';

export type RolKalit =
  | 'buyurtmachi' | 'pudratchi' | 'bosh_pudratchi' | 'subpudratchi' | 'injiniring' | 'xaridor' | 'yetkazuvchi' | 'tashuvchi'
  | 'ijrochi' | 'ijaraga_beruvchi' | 'ijarachi' | 'texnadzor' | 'laboratoriya' | 'loyihachi' | 'saqlovchi' | 'topshiruvchi'
  | 'principal' | 'agent' | 'komitent' | 'komissioner';

/** Rol nomining rus kelishiklari (shartnoma matni uchun): bosh, qaratqich, jo'nalish, tushum, vosita. */
export type RolShakl = { im: string; rod: string; dat: string; vin: string; tv: string };

export type Tolov = { kim: RolKalit; kimga: RolKalit; izoh: string };

export type Sxema = {
  kalit: string;
  tomonSoni: 2 | 3;
  /** Foydalanuvchiga ko'rinadigan nom (o'zbek lotin; UI da t() bilan). */
  nom: string;
  rollar: readonly RolKalit[];
  /** Kim imzolaydi (tartib — imzo bloki tartibi). */
  imzolaydi: readonly RolKalit[];
  /** Kim kimga to'laydi (faqat yo'nalish; summa hisoblanmaydi). */
  tolovlar: readonly Tolov[];
};

/** Variant guruhlari. Har tur faqat o'ziga tegishli guruh va qiymatlarni oladi. */
export type VariantGuruh = 'narx' | 'avans' | 'tolov' | 'ushlab' | 'jarima' | 'tashuv';
export type VariantTanlov = Partial<Record<VariantGuruh, string>>;
export type VariantQiymat = { kalit: string; nom: string; /** Shu qiymat tanlansa qo'shimcha so'raladigan maydonlar. */ maydonlar?: readonly string[] };
export type VariantTavsif = { guruh: VariantGuruh; nom: string; qiymatlar: readonly VariantQiymat[] };

/** So'raladigan maydon (hujjat matni uchun). `manba` — avtomatik qayerdan to'ladi. */
export type MaydonManba = 'shartnoma' | 'bugun' | 'qolda' | 'ds';
export type Maydon = { kalit: string; nom: string; tur?: 'matn' | 'sana' | 'son' | 'kop'; manba?: MaydonManba; /** Bo'sh qoldirilsa ham hujjat to'liq hisoblanadi. */ ixtiyoriy?: boolean };

/** Tomon rekvizitlari — har biri manbasi bilan (bir marta kiritish qoidasi). */
export type RekvizitKalit = 'nom' | 'inn' | 'manzil' | 'bank' | 'hisobRaqam' | 'mfo' | 'oked' | 'telefon' | 'rahbar' | 'lavozim' | 'asos';
export type RekvizitManba = 'hujjat' | 'shartnoma_tomoni' | 'kompaniya_profili' | 'kontragent' | 'sukut';
export type Rq = { v: string | null; m: RekvizitManba | null };
export type TomonRekvizit = Record<RekvizitKalit, Rq>;

export type Yetishmaydi = { nom: string; sabab: string };

/** Hujjatning tuzilgan modeli: ekrandagi ko'rinish va .xlsx bir xil modeldan chiqadi. */
export type HujjatBolim = { nom: string; bandlar: readonly string[] };
export type HujjatImzo = { rol: string; nom: string | null; rahbar: string | null; lavozim: string | null; rekvizit: ReadonlyArray<readonly [string, string | null]> };
export type HujjatModeli = {
  tur: HujjatTur;
  sarlavha: string;
  ostSarlavha: readonly string[];
  /** Shahar va sana qatori. */
  joySana: string;
  kirish: string;
  bolimlar: readonly HujjatBolim[];
  imzolar: readonly HujjatImzo[];
  yetishmaydi: readonly Yetishmaydi[];
  faylNomi: string;
};
