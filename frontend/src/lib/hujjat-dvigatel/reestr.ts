/**
 * hujjat-dvigatel/reestr.ts — hujjat turlari reestri (V3 «yagona hujjat dvigateli» poydevori).
 *
 * YANGI hujjat turi qo'shish = shu yerga BITTA yozuv (+ eksportyor kodi). Taqdim resursi, token narxi kaliti,
 * eksportdan oldingi tekshiruv va imzo tomonlari boshqa joyda qayta yozilmaydi — shu reestrdan olinadi.
 * Guard testlar (reestr.test.ts): har taqdim resursining reestrda turi bor; har eksportyorli turda tekshiruv bor;
 * kodda ishlatilgan har token kaliti (hujjatTokenBilan parametri) shu yerda ro'yxatdan o'tgan.
 */
import type { HujjatKalit, HujjatTuri, TekshiruvQadam } from './turlar';

/** Ish jurnali turlari bir xil tuzilgan: manba — fakt/tabel/ombor/laboratoriya + odam tasdig'i; taqdim yo'q; token kaliti hali yo'q. */
function ishJurnali(kalit: HujjatKalit, nom: string, nomRu: string, modul: string, funksiya: string): HujjatTuri {
  return {
    kalit, nom, nomRu, holat: 'ishlaydi',
    eksport: { modul, izoh: funksiya + ': titul + raqamlangan jadval + imzolar; manba — t2_aosr_jurnal_ol_v1 va mavjud o‘qishlar' },
    majburiy: [
      { kalit: 'obyekt', nom: 'Obyekt', manba: 'obyekt' },
      { kalit: 'yozuvlar', nom: 'Kunlik yozuvlar (fakt, laboratoriya, ombordan taklif)', manba: 'fakt' },
      { kalit: 'masul', nom: 'Mas’ul shaxs tasdig‘i', manba: 'qolda' },
    ],
    tekshiruv: ['fakt'],
    bosqichlar: ['qoralama', 'tekshiruv', 'arxiv'],
    imzo: { tayyorlaydi: 'pudratchi', tasdiqlaydi: [] },
    taqdim: null,
    tokenKalit: null,
    tokenYoq: 'Yuklab olish narxi kaliti hali belgilanmagan (egasi qarori) — jurnal ekranda ko‘rinadi, yuklab olish o‘chiq.',
  };
}
/**
 * Eksportdan oldingi tekshiruv qadamlari («Tayyorgarlik» jadvali ustunlari). TARTIB muhim: UI ustunlari shu tartibda.
 * Hech biri hujjatni bloklamaydi — faqat ✓ / ✗ / ⚠ holat (tayyorgarlikHisobla — lib/f2-oylik-paket/shartnoma.ts).
 */
export const TAYYORGARLIK_QADAMLARI = [
  { kalit: 'fakt', nom: 'Fakt kiritilgan', daraja: 'obyekt', hujjat: null },
  { kalit: 'f2', nom: 'F2 holati', daraja: 'obyekt', hujjat: 'f2' },
  { kalit: 'forma3', nom: 'Forma-3', daraja: 'shartnoma', hujjat: 'forma3' },
  { kalit: 'nakopitelniy', nom: 'Nakopitelniy', daraja: 'obyekt', hujjat: 'nakopitelniy' },
  { kalit: 'm29', nom: 'M-29', daraja: 'obyekt', hujjat: 'm29' },
  { kalit: 'ostatka', nom: 'Ostatka', daraja: 'obyekt', hujjat: 'ostatka' },
  { kalit: 'slichitelniy', nom: 'Slichitelniy', daraja: 'obyekt', hujjat: 'slichitelniy' },
  { kalit: 'summa', nom: 'Summa / narx', daraja: 'obyekt', hujjat: null },
] as const satisfies readonly TekshiruvQadam[];

export type TekshiruvKalit = (typeof TAYYORGARLIK_QADAMLARI)[number]['kalit'];

const IMZO_KUZATUV = ['texnadzor', 'buyurtmachi'] as const;

export const HUJJAT_TURLARI = {
  f2: {
    kalit: 'f2', nom: 'Forma-2 (bajarilgan ishlar akti)', nomRu: 'Форма № 02', holat: 'ishlaydi',
    eksport: { modul: 'lib/f2-akt-hujjat.ts', izoh: 'F2 akt xlsx (hujjat-yozuvchi)' },
    majburiy: [
      { kalit: 'obyekt', nom: 'Obyekt', manba: 'obyekt' },
      { kalit: 'shartnoma', nom: 'Shartnoma', manba: 'shartnoma' },
      { kalit: 'oy', nom: 'Hisobot oyi', manba: 'qolda' },
      { kalit: 'qatorlar', nom: 'Bajarilgan ish qatorlari (hajm)', manba: 'fakt' },
      { kalit: 'summa', nom: 'Summa (QQS bilan / ustamali)', manba: 'hisob-yadro' },
    ],
    tekshiruv: ['fakt', 'f2', 'summa'],
    bosqichlar: ['qoralama', 'tekshiruv', 'yuborildi', 'qaror', 'arxiv'],
    imzo: { tayyorlaydi: 'pudratchi', tasdiqlaydi: ['buyurtmachi'] },
    taqdim: { resurs: 'f2', manbaJadval: 't2_akt', qabulRollar: ['zakazchik', 'texnadzor'] },
    tokenKalit: 'F2',
  },
  forma3: {
    kalit: 'forma3', nom: 'Forma-3 (schet-faktura / to\'lov spravkasi)', nomRu: 'Форма № 3', holat: 'ishlaydi',
    eksport: { modul: 'lib/oylik-hujjat/forma3-shartnoma.ts', izoh: 'Shartnoma darajasida bitta F3' },
    majburiy: [
      { kalit: 'shartnoma', nom: 'Shartnoma', manba: 'shartnoma' },
      { kalit: 'f2', nom: 'Tasdiqlangan F2 lar', manba: 'f2' },
      { kalit: 'summa', nom: 'Summa va QQS', manba: 'hisob-yadro' },
    ],
    tekshiruv: ['f2', 'forma3', 'summa'],
    bosqichlar: ['qoralama', 'tekshiruv', 'yuborildi', 'qaror', 'arxiv'],
    imzo: { tayyorlaydi: 'pudratchi', tasdiqlaydi: ['buyurtmachi'] },
    taqdim: { resurs: 'hujjat', manbaJadval: null },
    tokenKalit: 'F3',
  },
  aosr: {
    kalit: 'aosr', nom: 'АОСР (yashirin ishlar dalolatnomasi)', nomRu: 'АОСР (акт освидетельствования скрытых работ)', holat: 'ishlaydi',
    eksport: { modul: 'lib/aosr-export.ts', izoh: 'АОСР xlsx; qoralama lib/aosr-qoralama.ts' },
    majburiy: [
      { kalit: 'obyekt', nom: 'Obyekt', manba: 'obyekt' },
      { kalit: 'ish', nom: 'Yashirin ish nomi', manba: 'qolda' },
      { kalit: 'materiallar', nom: 'Materiallar va sertifikatlar', manba: 'qolda' },
      { kalit: 'texnadzor', nom: 'Texnik nazorat vakili', manba: 'tomon' },
    ],
    tekshiruv: ['fakt'],
    bosqichlar: ['qoralama', 'tekshiruv', 'yuborildi', 'qaror', 'arxiv'],
    imzo: { tayyorlaydi: 'pudratchi', tasdiqlaydi: IMZO_KUZATUV },
    taqdim: { resurs: 'aosr', manbaJadval: 't2_aosr', qabulRollar: ['zakazchik', 'texnadzor', 'loyihachi'] },
    tokenKalit: 'AOSR',
  },
  m29: {
    kalit: 'm29', nom: 'M-29 (material sarfi hisoboti)', nomRu: 'М-29', holat: 'ishlaydi',
    eksport: { modul: 'lib/oylik-hujjat/m29.ts', izoh: 'Oylik M-29' },
    majburiy: [
      { kalit: 'obyekt', nom: 'Obyekt', manba: 'obyekt' },
      { kalit: 'oy', nom: 'Hisobot oyi', manba: 'qolda' },
      { kalit: 'sarf', nom: 'Material sarfi', manba: 'fakt' },
    ],
    tekshiruv: ['m29'],
    bosqichlar: ['qoralama', 'tekshiruv', 'arxiv'],
    imzo: { tayyorlaydi: 'pudratchi', tasdiqlaydi: [] },
    taqdim: { resurs: 'hujjat', manbaJadval: null },
    tokenKalit: 'M-29',
  },
  nakopitelniy: {
    kalit: 'nakopitelniy', nom: 'Nakopitelniy vedomost', nomRu: 'Накопительная ведомость', holat: 'ishlaydi',
    eksport: { modul: 'lib/oylik-hujjat/nakopitelniy.ts', izoh: 'Faqat TASDIQLANGAN F2 lardan' },
    majburiy: [
      { kalit: 'obyekt', nom: 'Obyekt', manba: 'obyekt' },
      { kalit: 'f2', nom: 'Tasdiqlangan F2 lar', manba: 'f2' },
    ],
    tekshiruv: ['f2', 'nakopitelniy'],
    bosqichlar: ['qoralama', 'tekshiruv', 'yuborildi', 'qaror', 'arxiv'],
    imzo: { tayyorlaydi: 'pudratchi', tasdiqlaydi: ['buyurtmachi'] },
    taqdim: { resurs: 'hujjat', manbaJadval: null },
    tokenKalit: 'NAKOPITELNIY',
  },
  ostatka: {
    kalit: 'ostatka', nom: 'Ostatka vedomosti', nomRu: 'Ведомость остатка', holat: 'ishlaydi',
    eksport: { modul: 'lib/oylik-hujjat/ostatka-slichitelniy.ts', izoh: 'Qolgan hajm' },
    majburiy: [
      { kalit: 'obyekt', nom: 'Obyekt', manba: 'obyekt' },
      { kalit: 'smeta', nom: 'Smeta hajmi', manba: 'smeta' },
      { kalit: 'f2', nom: 'F2 bajarilgan hajm', manba: 'f2' },
    ],
    tekshiruv: ['ostatka'],
    bosqichlar: ['qoralama', 'tekshiruv', 'arxiv'],
    imzo: { tayyorlaydi: 'pudratchi', tasdiqlaydi: [] },
    taqdim: { resurs: 'hujjat', manbaJadval: null },
    tokenKalit: 'OSTATKA',
  },
  slichitelniy: {
    kalit: 'slichitelniy', nom: 'Slichitelniy vedomost', nomRu: 'Сличительная ведомость', holat: 'ishlaydi',
    eksport: { modul: 'lib/oylik-hujjat/ostatka-slichitelniy.ts', izoh: 'Smeta va fakt solishtirish' },
    majburiy: [
      { kalit: 'obyekt', nom: 'Obyekt', manba: 'obyekt' },
      { kalit: 'smeta', nom: 'Smeta qatorlari', manba: 'smeta' },
      { kalit: 'fakt', nom: 'Fakt hajmi', manba: 'fakt' },
    ],
    tekshiruv: ['slichitelniy'],
    bosqichlar: ['qoralama', 'tekshiruv', 'arxiv'],
    imzo: { tayyorlaydi: 'pudratchi', tasdiqlaydi: [] },
    taqdim: { resurs: 'hujjat', manbaJadval: null },
    tokenKalit: 'SLICHITELNIY',
  },
  loyiha_smeta_fakt: {
    kalit: 'loyiha_smeta_fakt', nom: 'Loyiha–smeta–fakt solishtirma vedomosti', nomRu: 'Ведомость сопоставления проекта, сметы и факта', holat: 'ishlaydi',
    eksport: { modul: 'lib/loyiha-smeta/solishtirma-export.ts', izoh: 'Loyiha miqdori, smeta va fakt farqlari, pul ta\'siri (hisob-yadro), qarorlar' },
    majburiy: [
      { kalit: 'obyekt', nom: 'Obyekt', manba: 'obyekt' },
      { kalit: 'smeta', nom: 'Smeta qatorlari (joriy versiya)', manba: 'smeta' },
      { kalit: 'fakt', nom: 'Fakt hajmi', manba: 'fakt' },
      { kalit: 'summa', nom: 'Summa (QQS bilan / ustamali)', manba: 'hisob-yadro' },
    ],
    tekshiruv: ['fakt', 'summa'],
    bosqichlar: ['qoralama', 'tekshiruv', 'arxiv'],
    imzo: { tayyorlaydi: 'pudratchi', tasdiqlaydi: [] },
    taqdim: { resurs: 'hujjat', manbaJadval: null },
    tokenKalit: 'LOYIHA_SMETA_FAKT',
  },
  lab_protokol: {
    kalit: 'lab_protokol', nom: 'Laboratoriya sinov protokoli', nomRu: 'Протокол лабораторных испытаний', holat: 'ishlaydi',
    eksport: { modul: 'lib/hujjat-aylanish/shablon.ts', izoh: 'ShNK 3.01.01-22 bo\'yicha dalil; to\'liqlik — toliqlik.ts' },
    majburiy: [
      { kalit: 'obyekt', nom: 'Obyekt', manba: 'obyekt' },
      { kalit: 'laboratoriya', nom: 'Laboratoriya', manba: 'laboratoriya' },
      { kalit: 'sinovTuri', nom: 'Sinov turi', manba: 'laboratoriya' },
      { kalit: 'normativ', nom: 'Normativ', manba: 'qolda' },
      { kalit: 'korsatkichlar', nom: 'Ko\'rsatkichlar va natijalar', manba: 'laboratoriya' },
    ],
    tekshiruv: ['fakt'],
    bosqichlar: ['qoralama', 'tekshiruv', 'yuborildi', 'qaror', 'arxiv'],
    imzo: { tayyorlaydi: 'laboratoriya', tasdiqlaydi: ['texnadzor'] },
    taqdim: { resurs: 'hujjat', manbaJadval: null },
    tokenKalit: null, tokenYoq: 'Shablon hujjatlari hozircha tokensiz (egasi qarori kerak)',
  },
  akt_osvidetelstvovaniya: {
    kalit: 'akt_osvidetelstvovaniya', nom: 'Dalolatnoma (guvohlik)', nomRu: 'Акт освидетельствования', holat: 'ishlaydi',
    eksport: { modul: 'lib/hujjat-aylanish/shablon.ts', izoh: 'Mas\'ul konstruksiya / bajarilgan ish' },
    majburiy: [
      { kalit: 'obyekt', nom: 'Obyekt', manba: 'obyekt' },
      { kalit: 'ishNomi', nom: 'Ish nomi', manba: 'qolda' },
      { kalit: 'ishTavsifi', nom: 'Ish tavsifi', manba: 'qolda' },
    ],
    tekshiruv: ['fakt'],
    bosqichlar: ['qoralama', 'tekshiruv', 'yuborildi', 'qaror', 'arxiv'],
    imzo: { tayyorlaydi: 'pudratchi', tasdiqlaydi: IMZO_KUZATUV },
    taqdim: { resurs: 'hujjat', manbaJadval: null },
    tokenKalit: null, tokenYoq: 'Shablon hujjatlari hozircha tokensiz (egasi qarori kerak)',
  },
  predpisaniya: {
    kalit: 'predpisaniya', nom: 'Predpisaniya (texnik nazorat)', nomRu: 'Предписание технического надзора', holat: 'ishlaydi',
    eksport: { modul: 'lib/hujjat-aylanish/shablon.ts', izoh: 'Muddat va nuqsonlar ro\'yxati' },
    majburiy: [
      { kalit: 'obyekt', nom: 'Obyekt', manba: 'obyekt' },
      { kalit: 'muddat', nom: 'Bartaraf etish muddati', manba: 'qolda' },
      { kalit: 'nuqsonlar', nom: 'Nuqsonlar', manba: 'qolda' },
    ],
    tekshiruv: ['fakt'],
    bosqichlar: ['qoralama', 'tekshiruv', 'yuborildi', 'qaror', 'arxiv'],
    imzo: { tayyorlaydi: 'texnadzor', tasdiqlaydi: ['pudratchi'] },
    taqdim: { resurs: 'hujjat', manbaJadval: null },
    tokenKalit: null, tokenYoq: 'Shablon hujjatlari hozircha tokensiz (egasi qarori kerak)',
  },
  soprovod_xat: {
    kalit: 'soprovod_xat', nom: 'Kuzatuv xati', nomRu: 'Сопроводительное письмо', holat: 'ishlaydi',
    eksport: { modul: 'lib/hujjat-aylanish/shablon.ts', izoh: 'Ilovalar ro\'yxati bilan' },
    majburiy: [
      { kalit: 'qabulQiluvchi', nom: 'Qabul qiluvchi', manba: 'tomon' },
      { kalit: 'yuboruvchi', nom: 'Yuboruvchi', manba: 'kompaniya' },
      { kalit: 'ilovalar', nom: 'Ilovalar', manba: 'qolda' },
    ],
    tekshiruv: ['fakt'],
    bosqichlar: ['qoralama', 'tekshiruv', 'arxiv'],
    imzo: { tayyorlaydi: 'pudratchi', tasdiqlaydi: [] },
    taqdim: null,
    tokenKalit: null, tokenYoq: 'Shablon hujjatlari hozircha tokensiz (egasi qarori kerak)',
  },
  yakuniy_qabul: {
    kalit: 'yakuniy_qabul', nom: 'Yakuniy qabul dalolatnomasi', nomRu: 'Акт приёмки законченного строительством объекта', holat: 'ishlaydi',
    eksport: { modul: 'lib/hujjat-aylanish/shablon.ts', izoh: 'KS-11 turidagi akt: komissiya, qaror, qolgan nuqsonlar' },
    majburiy: [
      { kalit: 'obyekt', nom: 'Obyekt', manba: 'obyekt' },
      { kalit: 'komissiya', nom: 'Qabul komissiyasi', manba: 'qolda' },
      { kalit: 'nuqsonlar', nom: 'Qolgan nuqsonlar', manba: 'qolda' },
    ],
    tekshiruv: ['fakt'],
    bosqichlar: ['qoralama', 'tekshiruv', 'yuborildi', 'qaror', 'arxiv'],
    imzo: { tayyorlaydi: 'pudratchi', tasdiqlaydi: ['texnadzor', 'buyurtmachi'] },
    taqdim: { resurs: 'hujjat', manbaJadval: null },
    tokenKalit: 'YAKUNIY_QABUL',
  },
  zayavka: {
    kalit: 'zayavka', nom: 'Material zayavkasi', nomRu: 'Заявка на материалы', holat: 'ishlaydi',
    eksport: { modul: 'lib/ombor-hujjat/eksport.ts', izoh: 'ombordaHujjatXlsx(zayavkaModeli): zayavka kartasidagi material, miqdor, kerak sana; manba zayavka_navbatim_v1 (mavjud o\'quvchi)' },
    majburiy: [
      { kalit: 'obyekt', nom: 'Obyekt', manba: 'obyekt' },
      { kalit: 'material', nom: 'Material va miqdor', manba: 'taminot' },
      { kalit: 'yetkazuvchi', nom: 'Yetkazuvchi', manba: 'tomon' },
    ],
    tekshiruv: ['fakt'],
    bosqichlar: ['qoralama', 'arxiv'], // taqdim resursi (t2_tomon_resurs) paydo bo'lgach yuborildi/qaror qo'shiladi
    imzo: { tayyorlaydi: 'pudratchi', tasdiqlaydi: ['yetkazuvchi'] },
    taqdim: null,
    tokenKalit: null, tokenYoq: 'Token narxi kaliti (ZAYAVKA) hali belgilanmagan — narx egasi qarori; yuklab olish o\'chirilgan, ekranda ko\'rinish ishlaydi',
  },
  sub_akt: {
    kalit: 'sub_akt', nom: 'Subpudratchi akti (bajarilgan ish)', nomRu: 'Акт выполненных работ субподрядчика', holat: 'ishlaydi',
    eksport: { modul: 'lib/subpudratchi/eksport.ts', izoh: 'Subpudratchi akti xlsx (kelishilgan narx, QQS siz / QQS bilan)' },
    majburiy: [
      { kalit: 'obyekt', nom: 'Obyekt (bosh pudratchi)', manba: 'obyekt' },
      { kalit: 'oy', nom: 'Hisobot oyi', manba: 'qolda' },
      { kalit: 'qatorlar', nom: 'Bajarilgan hajm (topshirilgan qatorlar)', manba: 'fakt' },
      { kalit: 'summa', nom: 'Summa (kelishilgan narx, QQS siz / QQS bilan)', manba: 'hisob-yadro' },
    ],
    tekshiruv: ['fakt', 'summa'],
    bosqichlar: ['qoralama', 'tekshiruv', 'yuborildi', 'qaror', 'arxiv'],
    imzo: { tayyorlaydi: 'subpudratchi', tasdiqlaydi: ['pudratchi'] },
    taqdim: { resurs: 'sub_akt', manbaJadval: 't2_sub_akt' },
    tokenKalit: 'SUB_AKT',
  },
  nuqson_dalolatnoma: {
    kalit: 'nuqson_dalolatnoma', nom: 'Nuqson dalolatnomasi', nomRu: 'Дефектный акт', holat: 'ishlaydi',
    eksport: { modul: 'lib/hujjat-aylanish/shablon.ts', izoh: 'Nuqsonlar, joyi, muddati; qabul va kafolat davri' },
    majburiy: [
      { kalit: 'obyekt', nom: 'Obyekt', manba: 'obyekt' },
      { kalit: 'pudratchi', nom: 'Pudratchi', manba: 'tomon' },
      { kalit: 'nuqsonlar', nom: 'Nuqsonlar', manba: 'qolda' },
      { kalit: 'muddat', nom: 'Bartaraf etish muddati', manba: 'qolda' },
    ],
    tekshiruv: ['fakt'],
    bosqichlar: ['qoralama', 'tekshiruv', 'yuborildi', 'qaror', 'arxiv'],
    imzo: { tayyorlaydi: 'texnadzor', tasdiqlaydi: ['pudratchi', 'buyurtmachi'] },
    taqdim: { resurs: 'hujjat', manbaJadval: null },
    tokenKalit: 'DEFEKT_VEDOMOST',
  },
  namuna_akti: {
    kalit: 'namuna_akti', nom: 'Beton namunalarini olish akti', nomRu: 'Акт отбора образцов бетона', holat: 'ishlaydi',
    eksport: { modul: 'lib/hujjat-aylanish/shablon.ts', izoh: 'Seriyalar, konstruksiya, sinf; laboratoriyaga topshirish' },
    majburiy: [
      { kalit: 'obyekt', nom: 'Obyekt', manba: 'obyekt' },
      { kalit: 'laboratoriya', nom: 'Laboratoriya', manba: 'laboratoriya' },
      { kalit: 'konstruksiya', nom: 'Konstruksiya', manba: 'qolda' },
      { kalit: 'marka', nom: 'Beton sinfi', manba: 'qolda' },
      { kalit: 'namunalar', nom: 'Namuna seriyalari', manba: 'qolda' },
    ],
    tekshiruv: ['fakt'],
    bosqichlar: ['qoralama', 'tekshiruv', 'yuborildi', 'qaror', 'arxiv'],
    imzo: { tayyorlaydi: 'pudratchi', tasdiqlaydi: ['texnadzor', 'laboratoriya'] },
    taqdim: { resurs: 'hujjat', manbaJadval: null },
    tokenKalit: 'NAMUNA_AKTI',
  },
  taklif_solishtirma: {
    kalit: 'taklif_solishtirma', nom: 'Takliflar solishtirma jadvali (tender)', nomRu: 'Сравнительная таблица предложений', holat: 'ishlaydi',
    eksport: { modul: 'lib/hujjat-aylanish/shablon.ts', izoh: 'Kiritilgan summalar (QQS siz), minimaldan chetlanish %, g‘olib' },
    majburiy: [
      { kalit: 'mavzu', nom: 'Xarid predmeti', manba: 'qolda' },
      { kalit: 'takliflar', nom: 'Takliflar (kamida 2 ta)', manba: 'qolda' },
      { kalit: 'golib', nom: 'G‘olib', manba: 'qolda' },
    ],
    tekshiruv: ['summa'],
    bosqichlar: ['qoralama', 'tekshiruv', 'arxiv'],
    // Buyurtmachining ichki hujjati (tender komissiyasi): qarshi tomonga yuborilmaydi, tasdiq — ichki (rahbar imzosi hujjatda).
    imzo: { tayyorlaydi: 'buyurtmachi', tasdiqlaydi: [] },
    taqdim: null,
    tokenKalit: 'TAKLIF_SOLISHTIRMA',
  },
  akt_sverka: {
    kalit: 'akt_sverka', nom: 'Akt-sverka (o\'zaro hisob-kitob)', nomRu: 'Акт сверки взаимных расчётов', holat: 'ishlaydi',
    eksport: { modul: 'lib/buxgalteriya/eksport.ts', izoh: 'aktSverkaHujjat (kontragent bo\'yicha, 1C shakli) va sverkaTomonHujjat (ikki tomon hisobi); manba RPC bux_kontragent_v1, bux_sverka_v1' },
    majburiy: [
      { kalit: 'kompaniya', nom: 'Kompaniya', manba: 'kompaniya' },
      { kalit: 'kontragent', nom: 'Kontragent', manba: 'tomon' },
      { kalit: 'davr', nom: 'Davr (dan–gacha)', manba: 'qolda' },
      { kalit: 'hujjatlar', nom: 'Davr hujjatlari va ochilish saldosi', manba: 'buxgalteriya' },
      { kalit: 'summa', nom: 'Saldo (QQS bilan)', manba: 'hisob-yadro' },
    ],
    tekshiruv: ['summa'],
    bosqichlar: ['qoralama', 'tekshiruv', 'arxiv'],
    imzo: { tayyorlaydi: 'pudratchi', tasdiqlaydi: [] },
    taqdim: null,
    tokenKalit: 'AKT_SVERKI',
  },
  naryad: {
    kalit: 'naryad', nom: 'Naryad-topshiriq (brigada)', nomRu: 'Наряд-задание бригаде', holat: 'ishlaydi',
    eksport: { modul: 'lib/naryad/hujjat.ts', izoh: 'naryadHujjat: brigada hajmi va rastsenkasi, smeta mehnati bilan tejash/ortiqcha; manba RPC naryad_ol_v1 (bitta)' },
    majburiy: [
      { kalit: 'obyekt', nom: 'Obyekt', manba: 'obyekt' },
      { kalit: 'brigada', nom: 'Usta / brigada', manba: 'naryad' },
      { kalit: 'qatorlar', nom: 'Smeta qatorlari va brigada hajmi', manba: 'smeta' },
      { kalit: 'summa', nom: 'Summa (QQS siz, to\'g\'ri xarajat)', manba: 'hisob-yadro' },
    ],
    tekshiruv: ['fakt', 'summa'],
    bosqichlar: ['qoralama', 'tekshiruv', 'arxiv'],
    imzo: { tayyorlaydi: 'pudratchi', tasdiqlaydi: [] },
    taqdim: null,
    tokenKalit: 'NARYAD',
  },
  ish_haqi_vedomost: {
    kalit: 'ish_haqi_vedomost', nom: 'Ish haqi hisoblash vedomosti', nomRu: 'Ведомость начисления заработной платы', holat: 'ishlaydi',
    eksport: { modul: 'lib/hr/eksport.ts', izoh: 'ishHaqiVedomosti: oylik qoralama (tabel + KPI F-2 + premiya - jarima - NDFL/INPS); manba RPC hr_kpi_v1' },
    majburiy: [
      { kalit: 'kompaniya', nom: 'Kompaniya', manba: 'kompaniya' },
      { kalit: 'oy', nom: 'Hisobot oyi', manba: 'qolda' },
      { kalit: 'xodimlar', nom: 'Xodimlar, tabel va KPI', manba: 'kadr' },
      { kalit: 'summa', nom: 'Hisoblangan va to\'lanadigan', manba: 'hisob-yadro' },
    ],
    tekshiruv: ['summa'],
    bosqichlar: ['qoralama', 'tekshiruv', 'arxiv'],
    imzo: { tayyorlaydi: 'pudratchi', tasdiqlaydi: [] },
    taqdim: null,
    tokenKalit: 'ISH_HAQI_VEDOMOST',
  },
  shartnoma: {
    kalit: 'shartnoma', nom: 'Shartnoma va ilovalari (2 va 3 tomonli shablonlar)', nomRu: 'Договор, доп. соглашение, соглашение о расторжении, акт приёмки, претензия', holat: 'ishlaydi',
    eksport: { modul: 'lib/shartnoma-shablon/hujjat.ts', izoh: 'hujjatXlsx: 14 shartnoma turi (lib/shartnoma-shablon/katalog.ts), tomonlar — shartnoma liniyasi + kompaniya profili + kontragentlar; pul hisoblanmaydi' },
    majburiy: [
      { kalit: 'shartnoma', nom: 'Shartnoma (raqam, sana, predmet)', manba: 'shartnoma' },
      { kalit: 'tomonlar', nom: 'Tomonlar rekvizitlari va imzolovchilar', manba: 'tomon' },
      { kalit: 'kompaniya', nom: 'O‘z kompaniyamiz rekvizitlari', manba: 'kompaniya' },
      { kalit: 'shartlar', nom: 'Variantlar va muddatlar', manba: 'qolda' },
    ],
    tekshiruv: ['summa'],
    bosqichlar: ['qoralama', 'tekshiruv', 'arxiv'],
    imzo: { tayyorlaydi: 'pudratchi', tasdiqlaydi: ['buyurtmachi'] },
    taqdim: null,
    tokenKalit: null, tokenYoq: 'Shartnoma hujjatlari uchun token kaliti yo‘q (t2_token_narx_tolovchi da qator yo‘q) — egasi tasdiqlashi kerak: SHARTNOMA, SHARTNOMA_DS, SHARTNOMA_BEKOR, SHARTNOMA_QABUL_AKT, PRETENZIYA',
  },
  /* ── Yuk tashish reysi (yuk-taksi): bitta reys modelidan (t2_yb_hujjat_ol_v1) butun zanjir; imzo — mavjud qadam/tasdiqlar, yangi e-imzo yo'q. ── */
  yuk_zayavka: {
    kalit: 'yuk_zayavka', nom: 'Tashish zayavkasi', nomRu: 'Заявка на перевозку груза', holat: 'ishlaydi',
    eksport: { modul: 'lib/yuk-tashish/hujjat-eksport.ts', izoh: 'Договор-заявка: yuk, marshrut, mashina, haydovchi, narx (hisob-yadro QQS)' },
    majburiy: [
      { kalit: 'yuk', nom: 'Yuk, marshrut, muddat', manba: 'yuk_reys' },
      { kalit: 'buyurtmachi', nom: 'Yuk egasi', manba: 'kompaniya' },
      { kalit: 'narx', nom: 'Kelishilgan narx', manba: 'hisob-yadro' },
    ],
    tekshiruv: ['summa'],
    bosqichlar: ['qoralama', 'tekshiruv', 'arxiv'],
    imzo: { tayyorlaydi: 'buyurtmachi', tasdiqlaydi: ['tashuvchi'] },
    taqdim: null,
    tokenKalit: null, tokenYoq: 'Yuk tashish hujjatlari uchun token narxi belgilanmagan (egasi qarori kerak)',
  },
  yuk_shartnoma: {
    kalit: 'yuk_shartnoma', nom: 'Tashish shartnomasi (2/3 tomon)', nomRu: 'Договор перевозки груза', holat: 'ishlaydi',
    eksport: { modul: 'lib/yuk-tashish/hujjat-eksport.ts', izoh: 'Ikki tomon (egasi–haydovchi / egasi–firma) yoki uch tomon (+haydovchi / +yetkazuvchi)' },
    majburiy: [
      { kalit: 'tomonlar', nom: 'Tomonlar rekvizitlari', manba: 'kompaniya' },
      { kalit: 'yuk', nom: 'Yuk va marshrut', manba: 'yuk_reys' },
      { kalit: 'narx', nom: 'Narx va to‘lov shakli', manba: 'hisob-yadro' },
    ],
    tekshiruv: ['summa'],
    bosqichlar: ['qoralama', 'tekshiruv', 'arxiv'],
    imzo: { tayyorlaydi: 'buyurtmachi', tasdiqlaydi: ['tashuvchi'] },
    taqdim: null,
    tokenKalit: null, tokenYoq: 'Yuk tashish hujjatlari uchun token narxi belgilanmagan (egasi qarori kerak)',
  },
  yuk_ishonchnoma: {
    kalit: 'yuk_ishonchnoma', nom: 'Ishonchnoma (yukni olish)', nomRu: 'Доверенность на получение ТМЦ', holat: 'ishlaydi',
    eksport: { modul: 'lib/yuk-tashish/hujjat-eksport.ts', izoh: 'Yuk boshqa jo‘natuvchidan olinganda; pasport — qog‘ozda' },
    majburiy: [
      { kalit: 'buyurtmachi', nom: 'Ishonch beruvchi tashkilot', manba: 'kompaniya' },
      { kalit: 'haydovchi', nom: 'Haydovchi', manba: 'yuk_reys' },
      { kalit: 'pasport', nom: 'Pasport ma\'lumoti', manba: 'qolda' },
    ],
    tekshiruv: ['fakt'],
    bosqichlar: ['qoralama', 'tekshiruv', 'arxiv'],
    imzo: { tayyorlaydi: 'buyurtmachi', tasdiqlaydi: ['haydovchi'] },
    taqdim: null,
    tokenKalit: null, tokenYoq: 'Yuk tashish hujjatlari uchun token narxi belgilanmagan (egasi qarori kerak)',
  },
  yuk_ttn: {
    kalit: 'yuk_ttn', nom: 'Tovar-transport yuk xati (TTN)', nomRu: 'Товарно-транспортная накладная', holat: 'ishlaydi',
    eksport: { modul: 'lib/yuk-tashish/hujjat-eksport.ts', izoh: 'Yuklash/yetkazish qadamlari, qabul qiluvchi ismi va imzosi (ekranda)' },
    majburiy: [
      { kalit: 'mashina', nom: 'Mashina va haydovchi', manba: 'yuk_reys' },
      { kalit: 'yuk', nom: 'Yuk va miqdor', manba: 'yuk_reys' },
      { kalit: 'qabul', nom: 'Qabul qiluvchi', manba: 'yuk_reys' },
    ],
    tekshiruv: ['fakt'],
    bosqichlar: ['qoralama', 'tekshiruv', 'arxiv'],
    imzo: { tayyorlaydi: 'tashuvchi', tasdiqlaydi: ['yetkazuvchi', 'haydovchi', 'yuk_oluvchi'] },
    taqdim: null,
    tokenKalit: null, tokenYoq: 'Yuk tashish hujjatlari uchun token narxi belgilanmagan (egasi qarori kerak)',
  },
  yuk_putevoy: {
    kalit: 'yuk_putevoy', nom: 'Yo‘l varag‘i (yuk mashinasi)', nomRu: 'Путевой лист грузового автомобиля', holat: 'ishlaydi',
    eksport: { modul: 'lib/yuk-tashish/hujjat-eksport.ts', izoh: 'Tayinlash va «Keldim» qadamidan; spidometr va ko‘riklar — qog‘ozda' },
    majburiy: [
      { kalit: 'mashina', nom: 'Mashina', manba: 'yuk_reys' },
      { kalit: 'haydovchi', nom: 'Haydovchi va guvohnoma', manba: 'yuk_reys' },
      { kalit: 'odometr', nom: 'Spidometr ko‘rsatkichi', manba: 'qolda' },
    ],
    tekshiruv: ['fakt'],
    bosqichlar: ['qoralama', 'tekshiruv', 'arxiv'],
    imzo: { tayyorlaydi: 'tashuvchi', tasdiqlaydi: ['haydovchi'] },
    taqdim: null,
    tokenKalit: null, tokenYoq: 'Yuk tashish hujjatlari uchun token narxi belgilanmagan (egasi qarori kerak)',
  },
  yuk_akt: {
    kalit: 'yuk_akt', nom: 'Tashish xizmati akti', nomRu: 'Акт оказанных услуг (перевозка)', holat: 'ishlaydi',
    eksport: { modul: 'lib/yuk-tashish/hujjat-eksport.ts', izoh: 'Yetkazilgandan keyin; yuk egasi tasdig‘i = mavjud yakuniy tasdiq' },
    majburiy: [
      { kalit: 'tomonlar', nom: 'Tomonlar', manba: 'kompaniya' },
      { kalit: 'summa', nom: 'Summa (QQS siz / QQS / jami)', manba: 'hisob-yadro' },
    ],
    tekshiruv: ['summa'],
    bosqichlar: ['qoralama', 'tekshiruv', 'arxiv'],
    imzo: { tayyorlaydi: 'tashuvchi', tasdiqlaydi: ['buyurtmachi'] },
    taqdim: null,
    tokenKalit: null, tokenYoq: 'Yuk tashish hujjatlari uchun token narxi belgilanmagan (egasi qarori kerak)',
  },
  yuk_sverka: {
    kalit: 'yuk_sverka', nom: 'Reyslar sverkasi (davr)', nomRu: 'Акт сверки рейсов', holat: 'ishlaydi',
    eksport: { modul: 'lib/yuk-tashish/hujjat-eksport.ts', izoh: 'Davr bo‘yicha yetkazilgan reyslar; narxi noma\'lum reys bo‘lsa jami noma\'lum' },
    majburiy: [
      { kalit: 'davr', nom: 'Davr', manba: 'qolda' },
      { kalit: 'reyslar', nom: 'Reyslar', manba: 'yuk_reys' },
      { kalit: 'summa', nom: 'Jami', manba: 'hisob-yadro' },
    ],
    tekshiruv: ['summa'],
    bosqichlar: ['qoralama', 'tekshiruv', 'arxiv'],
    imzo: { tayyorlaydi: 'tashuvchi', tasdiqlaydi: ['buyurtmachi'] },
    taqdim: null,
    tokenKalit: null, tokenYoq: 'Yuk tashish hujjatlari uchun token narxi belgilanmagan (egasi qarori kerak)',
  },
  m4: {
    kalit: 'm4', nom: 'Prixod orderi (М-4)', nomRu: 'Приходный ордер (форма М-4)', holat: 'ishlaydi',
    eksport: { modul: 'lib/ombor-hujjat/eksport.ts', izoh: 'ombordaHujjatXlsx(m4Modeli): bir sana va yetkazuvchining kirim yozuvlari (t2_sklad_harakat), narx QQS siz; mavjud o\'quvchi sbOqi t2_sklad_harakat' },
    majburiy: [
      { kalit: 'obyekt', nom: 'Obyekt', manba: 'obyekt' },
      { kalit: 'yetkazuvchi', nom: 'Yetkazuvchi', manba: 'ombor' },
      { kalit: 'material', nom: 'Material, miqdor, birlik', manba: 'ombor' },
      { kalit: 'summa', nom: 'Narx va summa (QQS siz / QQS bilan)', manba: 'hisob-yadro' },
    ],
    tekshiruv: ['fakt', 'summa'],
    bosqichlar: ['qoralama', 'tekshiruv', 'arxiv'],
    imzo: { tayyorlaydi: 'pudratchi', tasdiqlaydi: [] },
    taqdim: null,
    tokenKalit: null, tokenYoq: 'Token narxi kaliti (M-4) hali belgilanmagan — narx egasi qarori; yuklab olish o\'chirilgan, ekranda ko\'rinish ishlaydi',
  },
  m11: {
    kalit: 'm11', nom: 'Talabnoma-yuk xati (М-11)', nomRu: 'Требование-накладная (форма М-11)', holat: 'ishlaydi',
    eksport: { modul: 'lib/ombor-hujjat/eksport.ts', izoh: 'ombordaHujjatXlsx(chiqimModeli m11): ishga/brigadaga/prorabga berilgan chiqim yozuvi (t2_sklad_harakat rasxod)' },
    majburiy: [
      { kalit: 'obyekt', nom: 'Obyekt', manba: 'obyekt' },
      { kalit: 'qabul', nom: 'Qabul qiluvchi va maqsad', manba: 'ombor' },
      { kalit: 'material', nom: 'Material, miqdor, birlik', manba: 'ombor' },
      { kalit: 'summa', nom: 'Narx va summa (QQS siz / QQS bilan)', manba: 'hisob-yadro' },
    ],
    tekshiruv: ['fakt', 'summa'],
    bosqichlar: ['qoralama', 'tekshiruv', 'arxiv'],
    imzo: { tayyorlaydi: 'pudratchi', tasdiqlaydi: [] },
    taqdim: null,
    tokenKalit: null, tokenYoq: 'Token narxi kaliti (M-11) hali belgilanmagan — narx egasi qarori; yuklab olish o\'chirilgan, ekranda ko\'rinish ishlaydi',
  },
  m15: {
    kalit: 'm15', nom: 'Tashqariga berish yuk xati (М-15)', nomRu: 'Накладная на отпуск материалов на сторону (форма М-15)', holat: 'ishlaydi',
    eksport: { modul: 'lib/ombor-hujjat/eksport.ts', izoh: 'ombordaHujjatXlsx(chiqimModeli m15): subpudratchi/boshqa shaxsga berilgan chiqim yozuvi (t2_sklad_harakat rasxod)' },
    majburiy: [
      { kalit: 'obyekt', nom: 'Obyekt', manba: 'obyekt' },
      { kalit: 'qabul', nom: 'Qabul qiluvchi (uchinchi shaxs)', manba: 'ombor' },
      { kalit: 'material', nom: 'Material, miqdor, birlik', manba: 'ombor' },
      { kalit: 'summa', nom: 'Narx va summa (QQS siz / QQS bilan)', manba: 'hisob-yadro' },
    ],
    tekshiruv: ['fakt', 'summa'],
    bosqichlar: ['qoralama', 'tekshiruv', 'arxiv'],
    imzo: { tayyorlaydi: 'pudratchi', tasdiqlaydi: ['subpudratchi'] },
    taqdim: null,
    tokenKalit: null, tokenYoq: 'Token narxi kaliti (M-15) hali belgilanmagan — narx egasi qarori; yuklab olish o\'chirilgan, ekranda ko\'rinish ishlaydi',
  },
  spisaniya_akti: {
    kalit: 'spisaniya_akti', nom: 'Materiallarni hisobdan chiqarish akti', nomRu: 'Акт на списание материалов', holat: 'ishlaydi',
    eksport: { modul: 'lib/ombor-hujjat/eksport.ts', izoh: 'ombordaHujjatXlsx(spisaniyaAktiModeli): spisaniya (M-29) yozuvi — mjshHolatOl; narx yozuvda yo\'q, summa noma\'lum (bo\'sh)' },
    majburiy: [
      { kalit: 'obyekt', nom: 'Obyekt', manba: 'obyekt' },
      { kalit: 'davr', nom: 'M-29 davri', manba: 'ombor' },
      { kalit: 'material', nom: 'Materiallar va miqdor', manba: 'ombor' },
    ],
    tekshiruv: ['fakt'],
    bosqichlar: ['qoralama', 'tekshiruv', 'arxiv'],
    imzo: { tayyorlaydi: 'pudratchi', tasdiqlaydi: [] },
    taqdim: null,
    tokenKalit: null, tokenYoq: 'Token narxi kaliti (SPISANIYA_AKTI) hali belgilanmagan — narx egasi qarori; yuklab olish o\'chirilgan, ekranda ko\'rinish ishlaydi',
  },
  kunlik_hisobot: {
    kalit: 'kunlik_hisobot', nom: 'Buyurtmachiga kunlik hisobot', nomRu: 'Ежедневный отчёт о ходе строительства', holat: 'ishlaydi',
    eksport: { modul: 'lib/quruvchi/kunlik-hisobot.ts', izoh: 'kunlikHisobotHujjat: fakt hajmi, odamlar (obyekt tabeli), texnika, to\'xtalish, talabnomalar; raqam va sana saqlangan yozuvdan; manba RPC maydon_ol_v1 (hisobot)' },
    majburiy: [
      { kalit: 'obyekt', nom: 'Obyekt', manba: 'obyekt' },
      { kalit: 'sana', nom: 'Hisobot kuni', manba: 'qolda' },
      { kalit: 'odamlar', nom: 'Obyekt tabeli (kim, qancha soat)', manba: 'kadr' },
      { kalit: 'ishlar', nom: 'Kun fakti (hajm)', manba: 'fakt' },
    ],
    tekshiruv: ['fakt'],
    bosqichlar: ['qoralama', 'tekshiruv', 'arxiv'],
    imzo: { tayyorlaydi: 'pudratchi', tasdiqlaydi: [] },
    taqdim: null,
    tokenKalit: null, tokenYoq: 'Kunlik hisobot uchun token narxi kaliti yo\'q (egasi qarori kerak) — yuklab olish o\'chiq, hujjat ekranda ko\'rinadi',
  },
  kalendar_reja: {
    kalit: 'kalendar_reja', nom: 'Kalendar reja (ish ishlab chiqarish grafigi)', nomRu: 'Календарный план производства работ', holat: 'ishlaydi',
    eksport: { modul: 'lib/kalendar-reja/eksport.ts', izoh: 'kalendarRejaHujjat: smeta razdellari + t2_grafik_sozlama + fakt (t2_grafik_reja_v1), CPM lib/kalendar-reja/tarmoq.ts' },
    majburiy: [
      { kalit: 'obyekt', nom: 'Obyekt', manba: 'obyekt' },
      { kalit: 'ishlar', nom: 'Ishlar va mehnat (chel-soat)', manba: 'smeta' },
      { kalit: 'boshlanish', nom: 'Boshlanish sanasi', manba: 'shartnoma' },
      { kalit: 'bajarilish', nom: 'Bajarilish', manba: 'fakt' },
    ],
    tekshiruv: ['fakt'],
    bosqichlar: ['qoralama', 'tekshiruv', 'arxiv'],
    imzo: { tayyorlaydi: 'pudratchi', tasdiqlaydi: [] },
    taqdim: null,
    tokenKalit: null, tokenYoq: 'Token kaliti egasi qarorini kutmoqda (taklif: KALENDAR_REJA) — yuklab olish o‘chirilgan',
  },
  tolov_topshiriqnoma: {
    kalit: 'tolov_topshiriqnoma', nom: 'To\u2018lov topshiriqnomasi', nomRu: 'Платёжное поручение', holat: 'ishlaydi',
    eksport: { modul: 'lib/hujjat-boshqa/tolov-topshiriq.ts', izoh: 'Yozilgan to\u2018lovdan (buxTolovOl): rekvizit — kompaniya profili va kontragent reestri; QQS — hisob-yadro' },
    majburiy: [
      { kalit: 'tolov', nom: 'To\u2018lov yozuvi (raqam, sana, summa)', manba: 'buxgalteriya' },
      { kalit: 'tolovchi', nom: 'To\u2018lovchi rekvizitlari', manba: 'kompaniya' },
      { kalit: 'oluvchi', nom: 'Oluvchi rekvizitlari', manba: 'tomon' },
      { kalit: 'summa', nom: 'Summa (QQS ajratilgan)', manba: 'hisob-yadro' },
    ],
    tekshiruv: ['summa'],
    bosqichlar: ['qoralama', 'tekshiruv', 'arxiv'],
    imzo: { tayyorlaydi: 'pudratchi', tasdiqlaydi: [] },
    taqdim: null,
    tokenKalit: null, tokenYoq: 'Token narxi kaliti belgilanmagan (kerak: TOLOV_TOPSHIRIQ) — egasi qarori kerak',
  },
  shartnoma_ds: {
    kalit: 'shartnoma_ds', nom: 'Qo\u2018shimcha kelishuv (DS) — qo\u2018shimcha ish', nomRu: 'Дополнительное соглашение', holat: 'ishlaydi',
    eksport: { modul: 'lib/hujjat-boshqa/dop-kelishuv.ts', izoh: 'Tasdiqlangan qo\u2018shimcha ish yozuvidan (smeta o\u2018zgarish qatlami); summa ustamasiz, QQS — hisob-yadro. Bir nechta ish va ularning ro\u2018yxati (korrektirovka paketi): lib/hujjat-boshqa/korrektirovka.ts, pul server yadrosidan' },
    majburiy: [
      { kalit: 'shartnoma', nom: 'Asosiy shartnoma (raqam, sana)', manba: 'shartnoma' },
      { kalit: 'qatorlar', nom: 'Qo\u2018shimcha ish (nom, hajm)', manba: 'smeta' },
      { kalit: 'summa', nom: 'Summa va QQS', manba: 'hisob-yadro' },
    ],
    tekshiruv: ['summa'],
    bosqichlar: ['qoralama', 'tekshiruv', 'arxiv'],
    imzo: { tayyorlaydi: 'pudratchi', tasdiqlaydi: ['buyurtmachi'] },
    taqdim: null,
    tokenKalit: null, tokenYoq: 'Token narxi kaliti belgilanmagan (kerak: DOP_KELISHUV) — egasi qarori kerak',
  },
  zamena_akti: {
    kalit: 'zamena_akti', nom: 'Zamena akti (material / ish)', nomRu: 'Акт замены материала (работы)', holat: 'ishlaydi',
    eksport: { modul: 'lib/hujjat-boshqa/zamena-akti.ts', izoh: 'Zamena yozuvidan: bo\u2018ldi / bo\u2018ldi-yangi, miqdor va narx farqi (hisob-yadro ayirma2)' },
    majburiy: [
      { kalit: 'qatorlar', nom: 'Asl va zamena pozitsiyasi', manba: 'smeta' },
      { kalit: 'shartnoma', nom: 'Asosiy shartnoma (raqam, sana)', manba: 'shartnoma' },
      { kalit: 'summa', nom: 'Narx farqi', manba: 'hisob-yadro' },
    ],
    tekshiruv: ['summa'],
    bosqichlar: ['qoralama', 'tekshiruv', 'arxiv'],
    imzo: { tayyorlaydi: 'pudratchi', tasdiqlaydi: ['buyurtmachi', 'texnadzor'] },
    taqdim: null,
    tokenKalit: null, tokenYoq: 'Token narxi kaliti belgilanmagan (kerak: ZAMENA_AKT) — egasi qarori kerak',
  },
  bajarilmadi_akti: {
    kalit: 'bajarilmadi_akti', nom: 'Bajarilmaganlik akti (talab asosi)', nomRu: 'Акт о невыполнении работ', holat: 'ishlaydi',
    eksport: { modul: 'lib/hujjat-boshqa/bajarilmadi-akti.ts', izoh: '«Bajarilmadi» yozuvidan: smeta / fakt / bajarilmagan hajm, sabab; qiymat — o\u2018zgarish qatlami, QQS — hisob-yadro' },
    majburiy: [
      { kalit: 'qatorlar', nom: 'Bajarilmagan ish va hajm', manba: 'fakt' },
      { kalit: 'shartnoma', nom: 'Shartnoma (raqam, sana)', manba: 'shartnoma' },
      { kalit: 'summa', nom: 'Bajarilmagan qiymat', manba: 'hisob-yadro' },
    ],
    tekshiruv: ['fakt', 'summa'],
    bosqichlar: ['qoralama', 'tekshiruv', 'arxiv'],
    imzo: { tayyorlaydi: 'pudratchi', tasdiqlaydi: ['buyurtmachi', 'texnadzor'] },
    taqdim: null,
    tokenKalit: 'BAJARILMADI',
  },
  esm7: {
    kalit: 'esm7', nom: 'Mashina ishlari spravkasi (ESM-7)', nomRu: 'Справка о работах машин и механизмов (ЭСМ-7)', holat: 'ishlaydi',
    eksport: { modul: 'lib/hujjat-boshqa/esm7.ts', izoh: 'Texnika ijarasi: kunlik soat jurnali + oylik akt; summa = stavka x miqdor (hisob-yadro)' },
    majburiy: [
      { kalit: 'mashina', nom: 'Mashina va ijara yozuvi', manba: 'qolda' },
      { kalit: 'soatlar', nom: 'Kunlik soatlar (imzolangan)', manba: 'fakt' },
      { kalit: 'summa', nom: 'Summa (stavka x miqdor, QQS)', manba: 'hisob-yadro' },
    ],
    tekshiruv: ['summa'],
    bosqichlar: ['qoralama', 'tekshiruv', 'arxiv'],
    imzo: { tayyorlaydi: 'yetkazuvchi', tasdiqlaydi: ['pudratchi'] },
    taqdim: null,
    tokenKalit: null, tokenYoq: 'Token narxi kaliti belgilanmagan (kerak: ESM7) — egasi qarori kerak',
  },
  sotuv_akt: {
    kalit: 'sotuv_akt', nom: 'Qabul-topshirish akti (sotuv)', nomRu: 'Акт приёма-передачи (продажа)', holat: 'ishlaydi',
    eksport: { modul: 'lib/hujjat-boshqa/sotuv-akt.ts', izoh: 'Sotuv bitimi kartasidan: tomonlar, birlik, narx / to\u2018langan / qoldiq (hisob-yadro)' },
    majburiy: [
      { kalit: 'bitim', nom: 'Bitim, shartnoma va topshirish sanasi', manba: 'qolda' },
      { kalit: 'tomon', nom: 'Sotuvchi (profil) va xaridor (mijoz)', manba: 'kompaniya' },
      { kalit: 'summa', nom: 'Narx, to\u2018langan, qoldiq', manba: 'hisob-yadro' },
    ],
    tekshiruv: ['summa'],
    bosqichlar: ['qoralama', 'tekshiruv', 'arxiv'],
    imzo: { tayyorlaydi: 'pudratchi', tasdiqlaydi: [] },
    taqdim: null,
    tokenKalit: null, tokenYoq: 'Token narxi kaliti belgilanmagan (kerak: SOTUV_AKT) — egasi qarori kerak',
  },
  buyurtma: {
    kalit: 'buyurtma', nom: 'Yetkazuvchiga buyurtma', nomRu: 'Заказ поставщику', holat: 'ishlaydi',
    eksport: { modul: 'lib/ombor-hujjat/eksport.ts', izoh: 'ombordaHujjatXlsx(buyurtmaModeli): tasdiqlangan zayavka + «Sotib oldim» (yetkazuvchi, narx); manba zayavka_navbatim_v1 (mavjud o\'quvchi)' },
    majburiy: [
      { kalit: 'obyekt', nom: 'Obyekt (yetkazish manzili)', manba: 'obyekt' },
      { kalit: 'yetkazuvchi', nom: 'Yetkazuvchi', manba: 'taminot' },
      { kalit: 'material', nom: 'Material va miqdor', manba: 'taminot' },
      { kalit: 'summa', nom: 'Narx va summa (QQS siz / QQS bilan)', manba: 'hisob-yadro' },
    ],
    tekshiruv: ['summa'],
    bosqichlar: ['qoralama', 'tekshiruv', 'arxiv'],
    imzo: { tayyorlaydi: 'pudratchi', tasdiqlaydi: ['yetkazuvchi'] },
    taqdim: null,
    tokenKalit: null, tokenYoq: 'Token narxi kaliti (BUYURTMA) hali belgilanmagan — narx egasi qarori; yuklab olish o\'chirilgan, ekranda ko\'rinish ishlaydi',
  },
  /* ISH JURNALLARI (20270222180000): ma'lumot tizimdan to'ladi; yuklab olish (xlsx/PDF) — token kaliti egasi belgilamaguncha o'chiq.
     Maxsus jurnallar ustunlari — lib/jurnallar/turlar.ts (shakl: aniqlashtirish kerak). */
  ish_jurnali: ishJurnali('ish_jurnali', 'Umumiy ish jurnali', 'Общий журнал работ', 'lib/ish-jurnali/hujjat.ts', 'jurnalYoz'),
  jurnal_beton: ishJurnali('jurnal_beton', 'Beton ishlari jurnali', 'Журнал бетонных работ', 'lib/jurnallar/hujjat.ts', 'maxsusJurnalYoz'),
  jurnal_beton_parvarish: ishJurnali('jurnal_beton_parvarish', 'Betonni parvarishlash jurnali', 'Журнал ухода за бетоном', 'lib/jurnallar/hujjat.ts', 'maxsusJurnalYoz'),
  jurnal_payvand: ishJurnali('jurnal_payvand', 'Payvandlash ishlari jurnali', 'Журнал сварочных работ', 'lib/jurnallar/hujjat.ts', 'maxsusJurnalYoz'),
  jurnal_montaj: ishJurnali('jurnal_montaj', 'Konstruksiyalarni montaj qilish jurnali', 'Журнал монтажа строительных конструкций', 'lib/jurnallar/hujjat.ts', 'maxsusJurnalYoz'),
  jurnal_qoziq: ishJurnali('jurnal_qoziq', 'Qoziq ishlari jurnali', 'Журнал свайных работ', 'lib/jurnallar/hujjat.ts', 'maxsusJurnalYoz'),
  jurnal_antikorroziya: ishJurnali('jurnal_antikorroziya', 'Antikorroziya himoyasi jurnali', 'Журнал антикоррозионных работ', 'lib/jurnallar/hujjat.ts', 'maxsusJurnalYoz'),
  /* SIFAT va GEODEZIYA (20270212014200): raqam va sana yozuvdan; shakl — ekranda rasmiy (ruscha) ko'rinish. Yuklab olish (xlsx) — token kaliti
     belgilanmaguncha o'chiq (sababi UI da ko'rinadi). */
  kirish_nazorat_jurnal: {
    kalit: 'kirish_nazorat_jurnal', nom: 'Materiallarni kirish nazorati jurnali', nomRu: 'Журнал входного контроля материалов', holat: 'ishlaydi',
    eksport: { modul: 'lib/quruvchi/sifat-hujjat.ts', izoh: 'kirishJurnalHujjat: ombor kirimi + kirish nazorati yozuvi (sifat hujjati, ko‘rik natijasi, tekshirgan); manba RPC sklad_kirish_nazorat_royxat_v1' },
    majburiy: [
      { kalit: 'obyekt', nom: 'Obyekt', manba: 'obyekt' },
      { kalit: 'kirimlar', nom: 'Ombor kirimlari (sana, material, miqdor, yetkazuvchi)', manba: 'fakt' },
      { kalit: 'sertifikat', nom: 'Sifat hujjati (sertifikat / pasport)', manba: 'qolda' },
      { kalit: 'natija', nom: 'Ko‘rik natijasi va tekshirgan', manba: 'qolda' },
    ],
    tekshiruv: ['fakt'],
    bosqichlar: ['qoralama', 'tekshiruv', 'arxiv'],
    imzo: { tayyorlaydi: 'pudratchi', tasdiqlaydi: [] },
    taqdim: null,
    tokenKalit: null,
    tokenYoq: 'Yuklab olish narxi kaliti hali belgilanmagan (egasi qarori) — jurnal ekranda ko‘rinadi, yuklab olish o‘chiq.',
  },
  ijro_sxema: {
    kalit: 'ijro_sxema', nom: 'Ijro sxemasi', nomRu: 'Исполнительная схема', holat: 'ishlaydi',
    eksport: { modul: 'lib/quruvchi/sifat-hujjat.ts', izoh: 'ijroSxemaHujjat: varaq, kim chizdi/tekshirdi, chetlanishlar jadvali (loyiha / haqiqiy / dopusk); manba RPC aosr_ijro_royxat_v1' },
    majburiy: [
      { kalit: 'obyekt', nom: 'Obyekt', manba: 'obyekt' },
      { kalit: 'ish', nom: 'Ish yoki АОСР', manba: 'smeta' },
      { kalit: 'chizdi', nom: 'Kim chizdi', manba: 'qolda' },
      { kalit: 'chetlanishlar', nom: 'Chetlanishlar (loyiha / haqiqiy / dopusk)', manba: 'qolda' },
    ],
    tekshiruv: ['fakt'],
    bosqichlar: ['qoralama', 'tekshiruv', 'arxiv'],
    imzo: { tayyorlaydi: 'pudratchi', tasdiqlaydi: [] },
    taqdim: null,
    tokenKalit: null,
    tokenYoq: 'Yuklab olish narxi kaliti hali belgilanmagan (egasi qarori) — sxema fayli va jadval ekranda ko‘rinadi, yuklab olish o‘chiq.',
  },
  geodezik_akt: {
    kalit: 'geodezik_akt', nom: 'Geodezik akt (razbivka, reper, ijro s‘yomkasi)', nomRu: 'Акт разбивки осей / передачи реперов / исполнительной съёмки', holat: 'ishlaydi',
    eksport: { modul: 'lib/quruvchi/sifat-hujjat.ts', izoh: 'geodezAktHujjat: nuqtalar jadvali, asbob va qiyoslash muddati, imzochilar (imzochilar ma’lumotnomasidan); manba RPC aosr_ijro_royxat_v1' },
    majburiy: [
      { kalit: 'obyekt', nom: 'Obyekt', manba: 'obyekt' },
      { kalit: 'nuqtalar', nom: 'Nuqtalar (loyiha / haqiqiy koordinatalar)', manba: 'qolda' },
      { kalit: 'asbob', nom: 'Asbob va qiyoslash muddati', manba: 'qolda' },
      { kalit: 'imzochilar', nom: 'Imzochilar', manba: 'tomon' },
    ],
    tekshiruv: ['fakt'],
    bosqichlar: ['qoralama', 'tekshiruv', 'arxiv'],
    imzo: { tayyorlaydi: 'pudratchi', tasdiqlaydi: [] },
    taqdim: null,
    tokenKalit: null,
    tokenYoq: 'Yuklab olish narxi kaliti hali belgilanmagan (egasi qarori) — akt ekranda ko‘rinadi, yuklab olish o‘chiq.',
  },
} as const satisfies Record<HujjatKalit, HujjatTuri>;

export const HUJJAT_KALITLARI = Object.keys(HUJJAT_TURLARI) as HujjatKalit[];

export function hujjatTuri(kalit: HujjatKalit): HujjatTuri { return HUJJAT_TURLARI[kalit]; }

/**
 * Hujjat TURLARIga tegishli token narxi kalitlari (HUJJAT_TURLARI[*].tokenKalit). Hujjat bo'lmagan hisobot/paket/ma'lumotnomalar
 * (hujjatTokenBilan({ hujjat: 'XXX' })) ro'yxatga YOZILMAYDI: reestr.test.ts ularni kod ichidan avtomatik yig'adi,
 * shuning uchun yangi eksport kaliti qo'shish boshqa PR larni yiqitmaydi.
 */
export function royxatdagiTokenKalitlari(): Set<string> {
  const s = new Set<string>();
  for (const t of Object.values(HUJJAT_TURLARI) as readonly HujjatTuri[]) if (t.tokenKalit) s.add(t.tokenKalit);
  return s;
}

/** Taqdim resursi → manba jadvali (faqat manba jadvali bor turlar: F2 → t2_akt, АОСР → t2_aosr). */
export const TAQDIM_MANBA_JADVAL = {
  f2: HUJJAT_TURLARI.f2.taqdim.manbaJadval,
  aosr: HUJJAT_TURLARI.aosr.taqdim.manbaJadval,
} as const;

/** Resurs (f2 / aosr) ni qabul qila oladigan tomon rollari — reestrdan; reestrda ko'rsatilmasa null (filtr yo'q). */
export function taqdimQabulRollari(resurs: string): readonly string[] | null {
  for (const k of HUJJAT_KALITLARI) { const q = (HUJJAT_TURLARI[k] as HujjatTuri).taqdim; if (q?.resurs === resurs && q.qabulRollar) return q.qabulRollar; }
  return null;
}

/** Reestrdagi turga taqdim resursi bo'yicha qaytadi (resurs bir nechta turga umumiy bo'lishi mumkin — masalan «hujjat»). */
export function taqdimResursiTurlari(resurs: string): HujjatKalit[] {
  return HUJJAT_KALITLARI.filter((k) => (HUJJAT_TURLARI[k] as HujjatTuri).taqdim?.resurs === resurs);
}
