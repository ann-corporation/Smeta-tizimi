/**
 * jurnallar/turlar.ts — maxsus jurnallarning YAGONA ta'rifi: tur → ustunlar. Bitta jadval (t2_aosr_jurnal_yozuv), bitta shakl, bitta chop etish.
 *
 * SHAKL: ANIQLASHTIRISH KERAK (hamma tur uchun). Ustunlar to'plami MDH amaliyotida keng ishlatiladigan maketga ko'ra olingan;
 * O'zbekistonda bugun majburiy bo'lgan rasmiy blank (me'yor raqami va grafalar) repoda yo'q va bu yerda TAXMIN QILINMAYDI —
 * egasi/PTO tasdiqlagach ustunlar shu faylda o'zgartiriladi (baza o'zgarmaydi: qiymatlar jsonb).
 *
 * Kirish nazorati jurnali bu ro'yxatda YO'Q: u ombor kirimi ustidan yuritiladi (t2_sklad_kirish_nazorat) — ikkinchi nusxa yo'q.
 */
export const JURNAL_TURLARI = ['beton', 'beton_parvarish', 'payvand', 'montaj', 'qoziq', 'antikor'] as const;
export type JurnalTuri = (typeof JURNAL_TURLARI)[number];

export type UstunTur = 'matn' | 'son' | 'sana' | 'tanlov';
export type JurnalUstun = {
  /** qiymatlar jsonb kaliti. */
  k: string;
  /** Ekrandagi nom (o'zbek lotin, t() bilan). */
  uz: string;
  /** Rasmiy hujjatdagi grafa (ruscha). */
  ru: string;
  tur: UstunTur;
  /** Excel ustun kengligi. */
  w: number;
  /** Faqat tanlov: hujjatga yoziladigan qiymatlar (ruscha). */
  variantlar?: readonly string[];
};
export type JurnalTarifi = {
  tur: JurnalTuri;
  uz: string;
  ru: string;
  /** Hujjat dvigateli kaliti (lib/hujjat-dvigatel). */
  dvigatel: 'jurnal_beton' | 'jurnal_beton_parvarish' | 'jurnal_payvand' | 'jurnal_montaj' | 'jurnal_qoziq' | 'jurnal_antikorroziya';
  /** Kamida shu maydon to'ldirilmasa yozuv saqlanmaydi (qaysi ish/element ekani). */
  asosiy: string;
  ustunlar: readonly JurnalUstun[];
};

const u = (k: string, uz: string, ru: string, w: number, tur: UstunTur = 'matn', variantlar?: readonly string[]): JurnalUstun => ({ k, uz, ru, w, tur, variantlar });
const SMENA = u('smena', 'Smena', 'Смена', 8, 'tanlov', ['1', '2', '3']);
const MASUL = u('masul', 'Mas’ul (F.I.O.)', 'Ответственный (Ф.И.О.)', 18);
const IZOH = u('izoh', 'Izoh', 'Примечание', 18);

export const TARIFLAR: Record<JurnalTuri, JurnalTarifi> = {
  beton: {
    tur: 'beton', uz: 'Beton ishlari', ru: 'ЖУРНАЛ БЕТОННЫХ РАБОТ', dvigatel: 'jurnal_beton', asosiy: 'konstruksiya',
    ustunlar: [
      SMENA,
      u('konstruksiya', 'Konstruksiya va joyi', 'Наименование и местоположение конструкции', 30),
      u('marka', 'Beton klassi (markasi)', 'Класс (марка) бетона', 10),
      u('yetkazuvchi', 'Yetkazib beruvchi', 'Поставщик бетонной смеси', 18),
      u('pasport', 'Pasport / nakladnoy №', '№ паспорта (накладной)', 14),
      u('hajm', 'Hajmi, m³', 'Объём бетона, м³', 10, 'son'),
      u('osadka', 'Konus cho‘kishi, sm', 'Осадка конуса, см', 9, 'son'),
      u('havo_t', 'Havo harorati, °C', 'Температура воздуха, °C', 10),
      u('aralashma_t', 'Aralashma harorati, °C', 'Температура смеси, °C', 10),
      u('zichlash', 'Zichlash usuli', 'Способ уплотнения', 14),
      u('namuna', 'Nazorat namunalari №', '№ контрольных образцов', 12),
      u('protokol', 'Laboratoriya protokoli', 'Протокол лаборатории', 14),
      u('mustahkamlik', 'Sinov natijasi (mustahkamlik)', 'Результат испытаний (прочность)', 14),
      u('yechish_sana', 'Qolip yechilgan sana', 'Дата распалубливания', 11, 'sana'),
      MASUL, IZOH,
    ],
  },
  beton_parvarish: {
    tur: 'beton_parvarish', uz: 'Betonni parvarishlash (qishki betonlash)', ru: 'ЖУРНАЛ УХОДА ЗА БЕТОНОМ (ЗИМНЕГО БЕТОНИРОВАНИЯ)', dvigatel: 'jurnal_beton_parvarish', asosiy: 'konstruksiya',
    ustunlar: [
      u('vaqt', 'O‘lchov vaqti', 'Время замера', 9),
      u('konstruksiya', 'Konstruksiya va joyi', 'Наименование и местоположение конструкции', 30),
      u('hajm', 'Hajmi, m³', 'Объём бетона, м³', 10, 'son'),
      u('betonlash_sana', 'Beton quyilgan sana', 'Дата бетонирования', 11, 'sana'),
      u('usul', 'Parvarishlash usuli', 'Способ выдерживания (ухода)', 22, 'tanlov', ['Термос', 'Электропрогрев', 'Тепляк (укрытие с обогревом)', 'Противоморозные добавки', 'Укрытие и полив']),
      u('havo_t', 'Havo harorati, °C', 'Температура наружного воздуха, °C', 12),
      u('beton_t', 'Beton harorati, °C', 'Температура бетона, °C', 12),
      u('tadbir', 'Bajarilgan tadbir', 'Мероприятия по уходу', 26),
      u('mustahkamlik', 'Mustahkamlik, %', 'Прочность, % от проектной', 11),
      MASUL, IZOH,
    ],
  },
  payvand: {
    tur: 'payvand', uz: 'Payvandlash ishlari', ru: 'ЖУРНАЛ СВАРОЧНЫХ РАБОТ', dvigatel: 'jurnal_payvand', asosiy: 'element',
    ustunlar: [
      u('element', 'Birikma va elementlar', 'Наименование соединяемых элементов, место (оси, отметка)', 30),
      u('birikma', 'Birikma turi', 'Тип соединения', 12),
      u('polat', 'Po‘lat markasi', 'Марка стали', 11),
      u('elektrod', 'Elektrod (sim) markasi', 'Марка электродов (проволоки)', 13),
      u('elektrod_partiya', 'Elektrod partiyasi / sertifikat', '№ партии и сертификата электродов', 14),
      u('payvandchi', 'Payvandchi (F.I.O.)', 'Фамилия, инициалы сварщика', 18),
      u('guvohnoma', 'Guvohnoma / tamg‘a №', '№ удостоверения (клеймо)', 12),
      u('chok', 'Chok uzunligi, m', 'Длина шва, м', 9, 'son'),
      u('sharoit', 'Ob-havo sharoiti', 'Атмосферные условия', 14),
      u('korik', 'Tashqi ko‘rik natijasi', 'Результат внешнего осмотра', 14),
      u('protokol', 'Nazorat usuli va protokoli', 'Метод контроля, № заключения', 16),
      MASUL,
    ],
  },
  montaj: {
    tur: 'montaj', uz: 'Konstruksiyalarni montaj qilish', ru: 'ЖУРНАЛ МОНТАЖА СТРОИТЕЛЬНЫХ КОНСТРУКЦИЙ', dvigatel: 'jurnal_montaj', asosiy: 'element',
    ustunlar: [
      SMENA,
      u('element', 'Konstruksiya va markasi', 'Наименование и марка конструкции', 30),
      u('soni', 'Soni, dona', 'Количество, шт.', 9, 'son'),
      u('massa', 'Massasi, t', 'Масса, т', 9, 'son'),
      u('pasport', 'Pasport №', '№ паспорта изготовителя', 13),
      u('joy', 'O‘rnatilgan joyi (o‘q, belgi)', 'Место установки (оси, отметка)', 18),
      u('ulash', 'Ulash usuli', 'Способ соединения (монтажные узлы)', 14),
      u('chetlanish', 'Loyihadan chetlanish', 'Отклонения от проекта', 14),
      u('qabul', 'Qabul natijasi', 'Результат приёмки', 14),
      u('brigada', 'Brigada', 'Бригада (звено)', 16),
      MASUL,
    ],
  },
  qoziq: {
    tur: 'qoziq', uz: 'Qoziq ishlari', ru: 'ЖУРНАЛ СВАЙНЫХ РАБОТ', dvigatel: 'jurnal_qoziq', asosiy: 'qoziq_raqam',
    ustunlar: [
      u('qoziq_raqam', 'Qoziq № (maydondagi)', '№ сваи по плану свайного поля', 16),
      u('marka', 'Qoziq markasi', 'Марка сваи', 14),
      u('uzunlik', 'Uzunligi, m', 'Длина, м', 9, 'son'),
      u('uskuna', 'Bolg‘a / uskuna', 'Тип молота (установки)', 16),
      u('belgi_loyiha', 'Uchi belgisi (loyiha)', 'Отметка острия проектная', 12),
      u('belgi_fakt', 'Uchi belgisi (haqiqiy)', 'Отметка острия фактическая', 12),
      u('chuqurlik', 'Cho‘kish chuqurligi, m', 'Глубина погружения, м', 11, 'son'),
      u('zarba', 'Zarbalar soni (zalog)', 'Число ударов в залоге', 11, 'son'),
      u('otkaz', 'Otkaz, mm', 'Отказ от одного удара, мм', 9, 'son'),
      u('plan_chetlanish', 'Planda chetlanish, mm', 'Отклонение в плане, мм', 11),
      MASUL, IZOH,
    ],
  },
  antikor: {
    tur: 'antikor', uz: 'Antikorroziya himoyasi', ru: 'ЖУРНАЛ ПРОИЗВОДСТВА АНТИКОРРОЗИОННЫХ РАБОТ', dvigatel: 'jurnal_antikorroziya', asosiy: 'konstruksiya',
    ustunlar: [
      u('konstruksiya', 'Konstruksiya va joyi', 'Защищаемая конструкция, место', 30),
      u('maydon', 'Maydoni, m²', 'Площадь, м²', 10, 'son'),
      u('sirt', 'Sirtni tayyorlash', 'Подготовка поверхности', 18),
      u('material', 'Material (qoplama)', 'Материал покрытия', 20),
      u('pasport', 'Sifat pasporti / partiya', '№ паспорта, партии материала', 14),
      u('qatlam', 'Qatlamlar soni', 'Количество слоёв', 9, 'son'),
      u('qalinlik', 'Qalinligi, mkm', 'Толщина покрытия, мкм', 10, 'son'),
      u('havo_t', 'Havo harorati, °C', 'Температура воздуха, °C', 10),
      u('namlik', 'Namlik, %', 'Относительная влажность, %', 10),
      u('usul', 'Qoplash usuli', 'Способ нанесения', 14),
      u('nazorat', 'Nazorat natijasi', 'Результат контроля', 14),
      MASUL,
    ],
  },
};

export const jurnalTuriMi = (x: unknown): x is JurnalTuri => typeof x === 'string' && (JURNAL_TURLARI as readonly string[]).includes(x);
/** qiymatlar: faqat shu turning ustunlari; bo'sh qiymat tushirib qoldiriladi; son ustuni — son (noto'g'ri bo'lsa matn o'zi qoladi, 0 qilinmaydi). */
export function qiymatlarTozala(tur: JurnalTuri, xom: Record<string, unknown>): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const c of TARIFLAR[tur].ustunlar) {
    const v = xom[c.k];
    if (typeof v === 'number' && Number.isFinite(v)) { out[c.k] = v; continue; }
    if (typeof v !== 'string' || !v.trim()) continue;
    const s = v.trim().slice(0, 500);
    const n = c.tur === 'son' ? Number(s.replace(',', '.').replace(/\s/g, '')) : NaN;
    out[c.k] = c.tur === 'son' && Number.isFinite(n) ? n : s;
  }
  return out;
}
