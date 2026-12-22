/**
 * O'lchov birliklari YAGONA lug'ati (oilalar bo'yicha). Kod o'zgarmaydi/o'chirilmaydi, faqat qo'shiladi.
 * Eski kodlar (bozor: dona, kg, tonna, m, m2, m3, litr, qop, komplekt, soat, smena, kun, reys) shu yerda o'z kodi bilan turadi.
 *
 * O'GIRISH faqat aniq (ta'rif bo'yicha) nisbat bo'lganda: oila ichida `nisbat` = [surat, maxraj] — asos birlikdagi miqdor.
 * Nisbati yo'q birlik (dona, qop, smena, kun, reys …) hech qachon o'girilmaydi — natija null (o'ylab topilmaydi).
 * Smeta birliklari («100М3», «1000 шт», «ТЫС.ШТ» …) uchun `lib/ish-kartasi/birlik.ts` (birlikTahlil/birlikAylantir) o'z joyida qoladi;
 * bu lug'at u bilan mos: bir xil asos (М3/М2/М/Т/КГ) bir xil nisbatlar (test tekshiradi).
 */
import { qidir, type Til3 } from '../variant/turi';

export type BirlikOila = 'uzunlik' | 'maydon' | 'hajm' | 'massa' | 'son' | 'vaqt' | 'mehnat' | 'transport' | 'quvvat' | 'qadoq';

export const BIRLIK_OILALAR: ReadonlyArray<{ kod: BirlikOila; asos: string } & Til3> = [
  { kod: 'uzunlik', asos: 'm', uz: 'Uzunlik', ru: 'Длина', en: 'Length' },
  { kod: 'maydon', asos: 'm2', uz: 'Yuza', ru: 'Площадь', en: 'Area' },
  { kod: 'hajm', asos: 'm3', uz: 'Hajm', ru: 'Объём', en: 'Volume' },
  { kod: 'massa', asos: 'kg', uz: 'Massa (og‘irlik)', ru: 'Масса', en: 'Mass' },
  { kod: 'son', asos: 'dona', uz: 'Dona va to‘plam', ru: 'Штуки и комплекты', en: 'Pieces and sets' },
  { kod: 'qadoq', asos: 'qop', uz: 'Qadoq va o‘ram', ru: 'Упаковка', en: 'Packaging' },
  { kod: 'vaqt', asos: 'soat', uz: 'Vaqt', ru: 'Время', en: 'Time' },
  { kod: 'mehnat', asos: 'odam_soat', uz: 'Mehnat va mashina vaqti', ru: 'Трудозатраты и машинное время', en: 'Labour and machine time' },
  { kod: 'transport', asos: 'reys', uz: 'Tashish', ru: 'Перевозки', en: 'Haulage' },
  { kod: 'quvvat', asos: 'kvt', uz: 'Energiya va quvvat', ru: 'Энергия и мощность', en: 'Energy and power' },
];

export type BirlikYozuv = Til3 & {
  kod: string; oila: BirlikOila;
  /** Qisqa belgi: uz (lotin), ru (smeta/hujjat), en. */
  belgi: { uz: string; ru: string; en: string };
  /** Oila asos birligidagi miqdor = surat/maxraj; faqat aniq bo'lsa. */
  nisbat?: readonly [number, number];
  sin?: string;
};

/** [kod, oila, uz, ru, en, belgiUz, belgiRu, belgiEn, nisbat?, sin?] */
type Q = [string, BirlikOila, string, string, string, string, string, string, [number, number]?, string?];

const Q_LIST: Q[] = [
  // uzunlik (asos: m)
  ['mm', 'uzunlik', 'Millimetr', 'Миллиметр', 'Millimetre', 'mm', 'мм', 'mm', [1, 1000]],
  ['sm', 'uzunlik', 'Santimetr', 'Сантиметр', 'Centimetre', 'sm', 'см', 'cm', [1, 100]],
  ['dm', 'uzunlik', 'Detsimetr', 'Дециметр', 'Decimetre', 'dm', 'дм', 'dm', [1, 10]],
  ['m', 'uzunlik', 'Metr', 'Метр', 'Metre', 'm', 'м', 'm', [1, 1], 'pogon metr pm'],
  ['km', 'uzunlik', 'Kilometr', 'Километр', 'Kilometre', 'km', 'км', 'km', [1000, 1]],
  ['pm', 'uzunlik', 'Pog‘on metr', 'Погонный метр', 'Linear metre', 'p.m.', 'п.м.', 'lm', [1, 1], 'pogonniy'],
  // maydon (asos: m2)
  ['sm2', 'maydon', 'Kvadrat santimetr', 'Квадратный сантиметр', 'Square centimetre', 'sm²', 'см²', 'cm²', [1, 10000]],
  ['dm2', 'maydon', 'Kvadrat detsimetr', 'Квадратный дециметр', 'Square decimetre', 'dm²', 'дм²', 'dm²', [1, 100]],
  ['m2', 'maydon', 'Kvadrat metr', 'Квадратный метр', 'Square metre', 'm²', 'м²', 'm²', [1, 1], 'kv m kvadrat'],
  ['sotix', 'maydon', 'Sotix', 'Сотка', 'Sotka (100 m²)', 'sotix', 'сот.', 'sotka', [100, 1], 'sotka'],
  ['ga', 'maydon', 'Gektar', 'Гектар', 'Hectare', 'ga', 'га', 'ha', [10000, 1]],
  ['km2', 'maydon', 'Kvadrat kilometr', 'Квадратный километр', 'Square kilometre', 'km²', 'км²', 'km²', [1000000, 1]],
  // hajm (asos: m3)
  ['sm3', 'hajm', 'Kub santimetr', 'Кубический сантиметр', 'Cubic centimetre', 'sm³', 'см³', 'cm³', [1, 1000000]],
  ['ml', 'hajm', 'Millilitr', 'Миллилитр', 'Millilitre', 'ml', 'мл', 'ml', [1, 1000000]],
  ['litr', 'hajm', 'Litr', 'Литр', 'Litre', 'l', 'л', 'l', [1, 1000]],
  ['m3', 'hajm', 'Kub metr', 'Кубический метр', 'Cubic metre', 'm³', 'м³', 'm³', [1, 1], 'kub kubometr'],
  // massa (asos: kg)
  ['g', 'massa', 'Gramm', 'Грамм', 'Gram', 'g', 'г', 'g', [1, 1000]],
  ['kg', 'massa', 'Kilogramm', 'Килограмм', 'Kilogram', 'kg', 'кг', 'kg', [1, 1], 'kilo'],
  ['sentner', 'massa', 'Sentner (100 kg)', 'Центнер (100 кг)', 'Quintal (100 kg)', 'ts', 'ц', 'q', [100, 1]],
  ['tonna', 'massa', 'Tonna', 'Тонна', 'Tonne', 't', 'т', 't', [1000, 1], 'tn'],
  // son va to'plam
  ['dona', 'son', 'Dona', 'Штука', 'Piece', 'dona', 'шт', 'pcs', undefined, 'sht'],
  ['juft', 'son', 'Juft', 'Пара', 'Pair', 'juft', 'пара', 'pair'],
  ['komplekt', 'son', 'Komplekt', 'Комплект', 'Set', 'kompl.', 'компл.', 'set', undefined, 'kompl'],
  ['uzel', 'son', 'Uzel (tugun)', 'Узел', 'Unit assembly', 'uzel', 'узел', 'unit'],
  ['tizim', 'son', 'Tizim', 'Система', 'System', 'tizim', 'сист.', 'system'],
  ['punkt', 'son', 'Nuqta (punkt)', 'Точка', 'Point', 'nuqta', 'точка', 'point'],
  ['shartli_birlik', 'son', 'Shartli birlik', 'Условная единица', 'Conditional unit', 'sh.b.', 'усл. ед.', 'c.u.'],
  ['ming_dona', 'son', 'Ming dona', 'Тысяча штук', 'Thousand pieces', 'ming dona', 'тыс. шт', 'k pcs', [1000, 1]],
  ['yuz_dona', 'son', 'Yuz dona', 'Сто штук', 'Hundred pieces', '100 dona', '100 шт', '100 pcs', [100, 1]],
  ['kvartira', 'son', 'Xonadon (kvartira)', 'Квартира', 'Apartment', 'xonadon', 'кв.', 'apt'],
  ['obyekt', 'son', 'Obyekt', 'Объект', 'Facility', 'obyekt', 'объект', 'facility'],
  // qadoq va o'ram
  ['qop', 'qadoq', 'Qop', 'Мешок', 'Bag', 'qop', 'меш.', 'bag', undefined, 'meshok'],
  ['quti', 'qadoq', 'Quti (korobka)', 'Коробка', 'Box', 'quti', 'кор.', 'box'],
  ['paket', 'qadoq', 'Paket (pachka)', 'Пачка (пакет)', 'Pack', 'paket', 'пач.', 'pack'],
  ['rulon', 'qadoq', 'Rulon', 'Рулон', 'Roll', 'rulon', 'рулон', 'roll'],
  ['list', 'qadoq', 'List', 'Лист', 'Sheet', 'list', 'лист', 'sheet'],
  ['bochka', 'qadoq', 'Bochka', 'Бочка', 'Barrel', 'bochka', 'бочка', 'drum'],
  ['bidon', 'qadoq', 'Bidon (kanistra)', 'Канистра', 'Jerry can', 'bidon', 'кан.', 'can'],
  ['banka', 'qadoq', 'Banka (chelak)', 'Банка (ведро)', 'Tin / bucket', 'banka', 'банка', 'tin'],
  ['ballon', 'qadoq', 'Ballon (gaz, bo‘yoq)', 'Баллон', 'Cylinder', 'ballon', 'балл.', 'cyl'],
  ['patron', 'qadoq', 'Patron (montaj ko‘pigi, silikon)', 'Туба / картридж', 'Cartridge', 'patron', 'карт.', 'cart'],
  ['palet', 'qadoq', 'Poddon (palet)', 'Поддон', 'Pallet', 'poddon', 'под.', 'pallet'],
  ['bigbag', 'qadoq', 'Big-bag (yumshoq konteyner)', 'Биг-бэг', 'Big bag', 'big-bag', 'биг-бэг', 'big bag'],
  ['konteyner', 'qadoq', 'Konteyner', 'Контейнер', 'Container', 'konteyner', 'конт.', 'container'],
  ['bobina', 'qadoq', 'G‘altak (kabel, sim)', 'Барабан (катушка)', 'Drum / reel', 'g‘altak', 'бар.', 'reel'],
  ['boglam', 'qadoq', 'To‘plam (bog‘lam)', 'Связка', 'Bundle', 'bog‘lam', 'связка', 'bundle'],
  // vaqt (asos: soat)
  ['daqiqa', 'vaqt', 'Daqiqa', 'Минута', 'Minute', 'daq', 'мин', 'min', [1, 60]],
  ['soat', 'vaqt', 'Soat', 'Час', 'Hour', 'soat', 'ч', 'h', [1, 1]],
  ['smena', 'vaqt', 'Smena', 'Смена', 'Shift', 'smena', 'смена', 'shift'],
  ['kun', 'vaqt', 'Kun', 'День (сутки)', 'Day', 'kun', 'сут.', 'day'],
  ['hafta', 'vaqt', 'Hafta', 'Неделя', 'Week', 'hafta', 'нед.', 'wk'],
  ['oy', 'vaqt', 'Oy', 'Месяц', 'Month', 'oy', 'мес.', 'mo'],
  ['yil', 'vaqt', 'Yil', 'Год', 'Year', 'yil', 'год', 'yr'],
  // mehnat va mashina vaqti
  ['odam_soat', 'mehnat', 'Odam-soat', 'Человеко-час', 'Man-hour', 'odam-soat', 'чел-ч', 'man-h', undefined, 'chel ch'],
  ['odam_kun', 'mehnat', 'Odam-kun', 'Человеко-день', 'Man-day', 'odam-kun', 'чел-дн', 'man-day'],
  ['mashina_soat', 'mehnat', 'Mashina-soat', 'Машино-час', 'Machine-hour', 'mashina-soat', 'маш-ч', 'mach-h', undefined, 'mash ch'],
  ['mashina_smena', 'mehnat', 'Mashina-smena', 'Машино-смена', 'Machine-shift', 'mashina-smena', 'маш-смена', 'mach-shift'],
  ['mashina_kun', 'mehnat', 'Mashina-kun', 'Машино-день', 'Machine-day', 'mashina-kun', 'маш-дн', 'mach-day'],
  ['motosoat', 'mehnat', 'Motosoat', 'Моточас', 'Engine-hour', 'motosoat', 'мото-ч', 'eng-h'],
  // tashish
  ['reys', 'transport', 'Reys', 'Рейс', 'Trip', 'reys', 'рейс', 'trip'],
  ['tonna_km', 'transport', 'Tonna-kilometr', 'Тонно-километр', 'Tonne-kilometre', 't·km', 'т·км', 't·km', undefined, 'tkm'],
  ['yuk_tonna', 'transport', 'Tashilgan tonna', 'Тонна перевезённого груза', 'Tonne hauled', 't', 'т', 't'],
  ['avtomobil_kun', 'transport', 'Avtomobil-kun', 'Автомобиле-день', 'Vehicle-day', 'avto-kun', 'авто-дн', 'veh-day'],
  // energiya va quvvat
  ['vt', 'quvvat', 'Vatt', 'Ватт', 'Watt', 'Vt', 'Вт', 'W', [1, 1000]],
  ['kvt', 'quvvat', 'Kilovatt', 'Киловатт', 'Kilowatt', 'kVt', 'кВт', 'kW', [1, 1]],
  ['mvt', 'quvvat', 'Megavatt', 'Мегаватт', 'Megawatt', 'MVt', 'МВт', 'MW', [1000, 1]],
  ['kvt_soat', 'quvvat', 'Kilovatt-soat', 'Киловатт-час', 'Kilowatt-hour', 'kVt·soat', 'кВт·ч', 'kWh'],
  ['gkal', 'quvvat', 'Gigakaloriya', 'Гигакалория', 'Gigacalorie', 'Gkal', 'Гкал', 'Gcal'],
  ['kvt_ot_kuchi', 'quvvat', 'Ot kuchi', 'Лошадиная сила', 'Horsepower', 'o.k.', 'л.с.', 'hp'],
];

export const BIRLIKLAR: readonly BirlikYozuv[] = Q_LIST.map(([kod, oila, uz, ru, en, bu, br, be, nisbat, sin]) => ({
  kod, oila, uz, ru, en, belgi: { uz: bu, ru: br, en: be }, nisbat, sin,
}));

/** Eskidan saqlangan kodlar (bozor.BIRLIKLAR) — hammasi lug'atda bor bo'lishi shart (test). */
export const ESKI_BIRLIK_KODLARI: readonly string[] = ['dona', 'kg', 'tonna', 'm', 'm2', 'm3', 'litr', 'qop', 'komplekt', 'soat', 'smena', 'kun', 'reys'];

/** Ish kartasi amaliy birliklari (kirill; migratsiya CHECK) → kod. */
export const AMALIY_KOD: Readonly<Record<string, string>> = { 'м': 'm', 'м²': 'm2', 'м³': 'm3', 'шт': 'dona', 'комплект': 'komplekt', 'т': 'tonna', 'кг': 'kg' };

const KOD_XARITA = new Map(BIRLIKLAR.map((b) => [b.kod, b]));
export const birlikTopish = (kod: string | null | undefined): BirlikYozuv | null => (kod ? KOD_XARITA.get(kod) ?? null : null);
export const birlikQidir = (q: string): BirlikYozuv[] => qidir(BIRLIKLAR, q);

/** Birlik belgisi (qisqa) tanlangan tilda; noma'lum kod — kodning o'zi. */
export function birlikBelgisi(kod: string, til: 'uz' | 'ru' | 'en' = 'uz'): string {
  return KOD_XARITA.get(kod)?.belgi[til] ?? kod;
}

/**
 * Aniq o'girish: faqat bir oilada va ikkala birlikda `nisbat` bor bo'lsa. Aks holda null (0 emas).
 * `qiymat × (dan.surat/dan.maxraj) ÷ (ga.surat/ga.maxraj)` butun sonlar bilan hisoblanadi.
 */
export function birlikOgir(qiymat: number | null | undefined, dan: string, ga: string): number | null {
  if (qiymat == null || !Number.isFinite(qiymat)) return null;
  if (dan === ga) return KOD_XARITA.has(dan) ? qiymat : null;
  const a = KOD_XARITA.get(dan); const b = KOD_XARITA.get(ga);
  if (!a?.nisbat || !b?.nisbat || a.oila !== b.oila) return null;
  const [as, am] = a.nisbat; const [bs, bm] = b.nisbat;
  return (qiymat * as * bm) / (am * bs);
}
