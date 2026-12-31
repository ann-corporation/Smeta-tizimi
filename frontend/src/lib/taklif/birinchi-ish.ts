/**
 * TAKLIF QILINGAN ODAMNING BIRINCHI ISHI: lavozim → bir gapda vazifa va birinchi ochiladigan sahifa (Sahifa.kalit).
 * Taklif sahifasi (qabul qilishdan oldin) va Bosh'dagi «Birinchi kun» kartasi shu bitta ro'yxatdan o'qiydi. Ruxsat bu yerda hal qilinmaydi:
 * sahifa ko'rinmasa karta uni taklif qilmaydi (sahifaKalitKorinadi). Matnlar t() kaliti.
 */
export type BirinchiIsh = {
  /** Taklif sahifasida ham, kartada ham: bu yerda nima qilasiz. */
  vazifa: string;
  /** Birinchi ish: sahifa kaliti, tugma matni, ixtiyoriy qidiruv (?b=sklad). */
  ish: { sahifa: string; tugma: string; qidiruv?: string };
  /** Shu ish uchun obyekt bo'lishi shart. */
  obyektKerak: boolean;
};

export const BIRINCHI_ISHLAR: Readonly<Record<string, BirinchiIsh>> = {
  prorab: { vazifa: 'Har kuni bajarilgan ishni yozasiz. Yozgan hajmingiz F-2 ga o‘tadi.', ish: { sahifa: 'fakt', tugma: 'Bajarilgan ishni yozish' }, obyektKerak: true },
  pto: { vazifa: 'Smeta, bajarilgan ish va F-2 ni yuritasiz.', ish: { sahifa: 'f2-tayyorlash', tugma: 'F-2 tayyorlash' }, obyektKerak: true },
  smetachi: { vazifa: 'Smeta tuzasiz va narxlaysiz.', ish: { sahifa: 'smeta-studio', tugma: 'Smeta tuzish' }, obyektKerak: false },
  bugalter: { vazifa: 'To‘lov, xarajat va shartnoma hisobini yuritasiz.', ish: { sahifa: 'moliya', tugma: 'To‘lovlarni ochish' }, obyektKerak: false },
  omborchi: { vazifa: 'Kelgan materialni qabul qilasiz va obyektga berasiz.', ish: { sahifa: 'logistika', tugma: 'Omborni ochish', qidiruv: '?b=sklad' }, obyektKerak: false },
  taminotchi: { vazifa: 'Obyektlar so‘ragan materialni topib, yetkazasiz.', ish: { sahifa: 'logistika', tugma: 'So‘rovlarni ochish', qidiruv: '?b=zayavka' }, obyektKerak: false },
  buyurtmachi: { vazifa: 'Obyektlar qanday ketayotganini va F-2 larni ko‘rasiz.', ish: { sahifa: 'obyektlar', tugma: 'Obyektlarni ko‘rish' }, obyektKerak: true },
  pudratchi: { vazifa: 'Obyektlar, smeta va hujjatlarni ko‘rasiz.', ish: { sahifa: 'obyektlar', tugma: 'Obyektlarni ko‘rish' }, obyektKerak: true },
  kuzatuvchi: { vazifa: 'Obyektlar, smeta va hujjatlarni ko‘rasiz.', ish: { sahifa: 'obyektlar', tugma: 'Obyektlarni ko‘rish' }, obyektKerak: true },
  rahbar: { vazifa: 'Hamma obyekt va pul holatini ko‘rasiz.', ish: { sahifa: 'dashboard', tugma: 'Umumiy holatni ko‘rish' }, obyektKerak: true },
  inspektor: { vazifa: 'Ishni joyida tekshirasiz, АОСР va F-2 bo‘yicha qaror berasiz.', ish: { sahifa: 'nazorat', tugma: 'Tekshiruvni boshlash' }, obyektKerak: true },
  usta: { vazifa: 'Bugun bajargan ishingizni telefondan yozasiz.', ish: { sahifa: 'bugun', tugma: 'Bugungi ishimni yozish' }, obyektKerak: true },
  brigadir: { vazifa: 'Brigadangiz bajargan ishni telefondan yozasiz.', ish: { sahifa: 'bugun', tugma: 'Bugungi ishimni yozish' }, obyektKerak: true },
  loyihachi: { vazifa: 'Chizmalarni yuklaysiz va savollarga javob berasiz.', ish: { sahifa: 'loyihachi', tugma: 'Chizmalarni ochish' }, obyektKerak: false },
  laborant: { vazifa: 'Sinov so‘rovlarini olib, protokol yozasiz.', ish: { sahifa: 'laboratoriya', tugma: 'Sinov so‘rovlarini ochish' }, obyektKerak: false },
  kadr: { vazifa: 'Xodimlar, davomat va hujjatlarini yuritasiz.', ish: { sahifa: 'hr', tugma: 'Xodimlarni ochish' }, obyektKerak: false },
  mexanik: { vazifa: 'Texnika, yoqilg‘i va ta’mirni yuritasiz.', ish: { sahifa: 'erp', tugma: 'Texnikani ochish' }, obyektKerak: false },
  sifat: { vazifa: 'Ish sifatini tekshirasiz va kamchilikni yozasiz.', ish: { sahifa: 'nazorat', tugma: 'Tekshiruvni boshlash' }, obyektKerak: true },
};

/** Hamkor kompaniya taklifi (/kompaniya-taklif): qabul qilgan tomon nima qiladi. Kalit — aloqa roli (taklif-rollari.ts). */
export const TOMON_VAZIFASI: Readonly<Record<string, string>> = {
  zakazchik: 'Obyekt qanday ketayotganini ko‘rasiz, F-2 va hujjatlar qaroringizga keladi.',
  texnadzor: 'F-2 va АОСР sizga keladi, ishni tekshirib qaror berasiz.',
  subpudratchi: 'Sizga berilgan ishni ko‘rasiz, bajarganingizni yozasiz va akt yuborasiz.',
  loyihachi: 'Chizmalarni yuklaysiz va savollarga javob berasiz.',
  laboratoriya: 'Sinov so‘rovlarini olib, protokol yozasiz.',
};
