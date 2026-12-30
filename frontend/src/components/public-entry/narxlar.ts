/**
 * Ochiq saytdagi «Narxlar» bo'limining YAGONA manbai (sotuvga tayyorlash, 2026-12-13).
 *
 * ✅ EGASI TASDIQLADI (2026-12-14): saytda JORIY tarif ko'rsatiladi. Raqamlar 2026-12-13 dagi JONLI tarifdan olingan
 * (t2_token_sozlama: token_som = 100, royxat_bonus_token = 1000, foyda 30%; t2_token_narx formulasi; t2_token_paket).
 * Ilovadagi tarif («Tokenlar va obuna») o'zgarsa yoki egasi saytda boshqa narx ko'rsatmoqchi bo'lsa — SHU FAYLNI yangilang.
 * Model (egasi 2026-12-18, 05.12 dagi «obuna yo'q» qarori bekor): bepul boshlash + ixtiyoriy oylik/yillik reja (5 soat/hafta chegarasi) + qo'shimcha token.
 * Reja narxi/chegarasi BU YERDA YO'Q (pultda o'zgaradi). Hujjat va paket narxlari QQS siz (pul qoidasi: QQS faqat alohida yorliq bilan).
 * Har matn [o'zbek lotin, rus, ingliz] — public-entry `local()` shakli (o'zbek kirill avtomatik).
 */
import type { EntryCopy } from './product-scope';

/** 1 token narxi, so'm (jonli: t2_token_sozlama.token_som). Egasi tasdiqlagan (2026-12-14). */
export const TOKEN_SOM = 100;
/** Ro'yxatdan o'tganda beriladigan bepul tokenlar (jonli: royxat_bonus_token; ilovada SINOV_TOKEN). Egasi tasdiqlagan (2026-12-14). */
export const BONUS_TOKEN = 1000;

export type HujjatNarx = { nom: EntryCopy; som: number; izoh: EntryCopy; dan?: true };

/** Hujjat narxi namunalari, so'm, QQS siz (jonli formula: (asos + qism x stavka) x 1.30). Egasi tasdiqlagan (2026-12-14). */
export const HUJJAT_NARXLARI: readonly HujjatNarx[] = [
  { nom: ['F-2 akti', 'Акт Ф-2', 'F-2 act'], som: 29_900, izoh: ['43 qatorli akt (≈200 hisoblangan katak)', 'акт на 43 строки (≈200 расчётных ячеек)', 'a 43-line act (≈200 calculated cells)'] },
  { nom: ['F-3 va boshqa hujjatlar', 'Ф-3 и другие документы', 'F-3 and other documents'], som: 14_950, izoh: ['≈200 hisoblangan katakli hujjat', 'документ на ≈200 расчётных ячеек', 'a document with ≈200 calculated cells'] },
];

/** Bepul amallar (jonli: ko'rish, kiritish, F-2 qoralama 0 token; bir xil hujjatni qayta yuklash bepul; xato bo'lsa token qaytadi).
 *  Smeta importi BEPUL: ilova smeta_import uchun token yechmaydi; egasi saytda ham bepul deb ko'rsatishni tanladi (2026-12-14). */
export const BEPUL: readonly EntryCopy[] = [
  ['Ro‘yxatdan o‘tish, ko‘rish va tahrirlash', 'Регистрация, просмотр и редактирование', 'Sign-up, viewing and editing'],
  ['Excel smetani yuklash (import)', 'Загрузка сметы из Excel (импорт)', 'Uploading your Excel estimate (import)'],
  ['Fakt kiritish va F-2 qoralamasi', 'Ввод факта и черновик Ф-2', 'Entering progress and F-2 drafts'],
  ['Bir xil hujjatni qayta yuklash; xato bo‘lsa token qaytadi', 'Повторная загрузка того же документа; при ошибке токены возвращаются', 'Re-downloading the same document; tokens come back on errors'],
];

/** Token paketlari (jonli: t2_token_paket). Egasi tasdiqlagan (2026-12-14). */
export const TOKEN_PAKETLARI: readonly { token: number; som: number; bonus?: number }[] = [
  { token: 500, som: 50_000 },
  { token: 1_100, som: 100_000, bonus: 10 },
  { token: 3_450, som: 300_000, bonus: 15 },
  { token: 12_000, som: 1_000_000, bonus: 20 },
];

export const sonFormat = (n: number) => new Intl.NumberFormat('ru-RU').format(n);
/** Bonus necha o'rtacha F-2 ga yetadi (butun son, pastga). */
export const bonusF2Soni = () => Math.floor((BONUS_TOKEN * TOKEN_SOM) / HUJJAT_NARXLARI[0].som);

const b = sonFormat(BONUS_TOKEN), bs = sonFormat(BONUS_TOKEN * TOKEN_SOM);
export const narxCopy = {
  eyebrow: ['Narxlar', 'Цены', 'Pricing'] as EntryCopy,
  title: ['Bepul boshlang. Keyin reja yoki token bilan.', 'Начните бесплатно. Дальше — тариф или токены.', 'Start free. Then a plan or tokens.'] as EntryCopy,
  /** Reja modeli so'z bilan (raqamsiz: reja narxi va chegarasini egasi pultda o'zgartiradi, ilovadagi «Obuna» bo'limida ko'rsatiladi). */
  reja: [
    'Xohlasangiz oylik yoki yillik reja olasiz: shaxsiy yoki kompaniya uchun. Rejada 5 soatlik va haftalik foydalanish chegarasi bor. Chegaradan oshganda, ruxsat bersangiz, token balansingizdan sarflanadi; qo‘shimcha tokenlarni alohida sotib olasiz. Reja o‘zi uzaytirilmaydi: tugash sanasida to‘xtaydi. Reja narxlari ilovadagi «Obuna» bo‘limida QQS bilan ko‘rsatiladi. Sinov rejimida reja so‘rov bilan beriladi: administrator tasdiqlagach yoqiladi; onlayn to‘lov hozircha yo‘q.',
    'При желании можно взять месячный или годовой тариф: личный или для компании. В тарифе есть лимит на 5 часов и на неделю. Если лимит исчерпан, с вашего разрешения токены списываются с баланса; дополнительные токены покупаются отдельно. Тариф не продлевается сам: он заканчивается в дату окончания. Цены тарифов с НДС показаны в приложении, в разделе «Подписка». В тестовом режиме тариф выдаётся по заявке: после подтверждения администратором; онлайн-оплаты пока нет.',
    'If you like, take a monthly or yearly plan, personal or for a company. A plan has a 5-hour and a weekly usage limit. When the limit runs out, tokens are taken from your balance if you allow it; extra tokens are bought separately. A plan does not renew by itself: it ends on its end date. Plan prices, including VAT, are shown in the app under “Subscription”. In trial mode a plan is given on request: it starts once an administrator confirms; there is no online payment yet.',
  ] as EntryCopy,
  note: [
    `Ro‘yxatdan o‘tib, telefoningizni tasdiqlasangiz ${b} token (≈ ${bs} so‘m) sovg‘a: 43 qatorli F-2 dan ${bonusF2Soni()} tasini Excelda olishga yetadi. Karta kerak emas.`,
    `Зарегистрируйтесь и подтвердите телефон: ${b} токенов в подарок (≈ ${bs} сум), хватит на ${bonusF2Soni()} акта Ф-2 по 43 строки в Excel. Карта не нужна.`,
    `Sign up and confirm your phone to get ${b} free tokens (≈ ${bs} UZS), enough to download ${bonusF2Soni()} F-2 acts of 43 lines each in Excel. No card needed.`,
  ] as EntryCopy,
  bepulSarlavha: ['Bepul', 'Бесплатно', 'Free'] as EntryCopy,
  hujjatSarlavha: ['Hujjat narxi (taxminan)', 'Цена документа (примерно)', 'Document price (approx.)'] as EntryCopy,
  som: ['so‘m', 'сум', 'UZS'] as EntryCopy,
  dan: ['dan', 'от', 'from'] as EntryCopy,
  token: ['token', 'токенов', 'tokens'] as EntryCopy,
  qqs: ['Narxlar QQS siz. Narx hujjat hajmiga qarab oshadi: eng kam narx tugma yonida, aniq sarf hujjat olingach ko‘rinadi.', 'Цены без НДС. Цена растёт с объёмом документа: минимальная указана у кнопки, точный расход виден после получения документа.', 'Prices exclude VAT. The price grows with document size: the minimum is shown next to the button, the exact charge after you get the document.'] as EntryCopy,
  paketSarlavha: ['Token paketlari', 'Пакеты токенов', 'Token packs'] as EntryCopy,
  paketIzoh: [`1 token = ${sonFormat(TOKEN_SOM)} so‘m.`, `1 токен = ${sonFormat(TOKEN_SOM)} сум.`, `1 token = ${sonFormat(TOKEN_SOM)} UZS.`] as EntryCopy,
};
