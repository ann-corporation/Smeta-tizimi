/**
 * Rahbar ko'rinishlari uchun rasm modellari (docs/VIZUAL.md). Oddiy JSON shakl: sayt, Android va Windows bir xil modeldan chizadi.
 * Qoida: qiymatlar mavjud hisobdan tayyor keladi, bu yerda yangi pul formulasi yo'q. null — noma'lum: rasmda shtrixlangan bo'lak, hech qachon 0 emas.
 */
export type Son = number | null;

/** Rang vazifasi (token emas): a–d — bir-biridan farqlanadigan qismlar, qolgani — holat. Tokenga har platforma o'zi bog'laydi. */
export type VRang = 'a' | 'b' | 'c' | 'd' | 'yaxshi' | 'yomon' | 'neytral';

export type VQism = { id: string; nom: string; qiymat: Son; rang: VRang };

/** Bitta tasma: jami nimadan iborat. `nomalumBor` — yana hisobga kirmagan qism bor (oxirida shtrix). */
export type UlushModel = { tur: 'ulush'; nom: string; qismlar: VQism[]; nomalumBor: boolean };

/** Umumiy shkaladagi ustunlar: 0 dan o'ngga — plyus, chapga — minus. */
export type UstunModel = { tur: 'ustunlar'; nom: string; qatorlar: VQism[] };

/** Sharshara: `jami` ustuni 0 dan, `qadam` ustuni `dan` dan `gacha` gacha. Noma'lum jami — dan/gacha null. */
export type SharsharaQadam = { id: string; nom: string; turi: 'jami' | 'qadam'; qiymat: Son; dan: Son; gacha: Son; izoh?: string | null; yol?: string | null };
export type SharsharaModel = { tur: 'sharshara'; nom: string; qadamlar: SharsharaQadam[] };

/** Kechikish yo'li: o'ng chet — bugun, chapga — necha kun kechikkan. `kunlar` — shu odamdagi har ish. */
export type KechikishQator = { id: string; nom: string; engKun: number; kunlar: number[]; sanasiz: number };
export type KechikishModel = { tur: 'kechikish'; nom: string; shkala: number; qatorlar: KechikishQator[] };

/** Juft ustun: kutilgan va haqiqiy, ikkalasi bitta shkalada. */
export type JuftModel = { tur: 'juft'; asosNomi: string; haqiqiyNomi: string; asos: Son; haqiqiy: Son; birlik: string | null };

/** Oylar tasmasi: har oy bitta ustun, minus pastga. */
export type OylarModel = { tur: 'oylar'; nom: string; oylar: { oy: string; qiymat: Son }[] };

/** Kerak va kutilayotgan pul, bitta shkalada. */
export type QoplamaModel = { tur: 'qoplama'; kerak: VQism[]; kerakJami: Son; nomalumBor: boolean; borNomi: string; bor: Son; yetmaydi: Son };

export type VizualModel = UlushModel | UstunModel | SharsharaModel | KechikishModel | JuftModel | OylarModel | QoplamaModel;
