/**
 * hujjat-aylanish/toliqlik.ts — shablon to'liqligi tekshiruvi (sof funksiya, AI yo'q, tarmoq yo'q).
 * Majburiy maydon yetishmasa — nima va nega yetishmasligi qaytadi; hujjat o'zida «ПОЗИЦИИ, ТРЕБУЮЩИЕ ВНИМАНИЯ» sifatida chiqadi.
 * AI yordamchi (qoralama yozish) shu tekshiruvdan keyin ishlaydi: avval qoida, keyin ma'no (docs §6).
 */
export type ShablonTuri = 'lab_protokol' | 'akt_osvidetelstvovaniya' | 'predpisaniya' | 'soprovod_xat' | 'yakuniy_qabul'
  | 'nuqson_dalolatnoma' | 'namuna_akti' | 'taklif_solishtirma';
export const SHABLON_TURLARI: readonly ShablonTuri[] = ['lab_protokol', 'akt_osvidetelstvovaniya', 'predpisaniya', 'soprovod_xat', 'yakuniy_qabul', 'nuqson_dalolatnoma', 'namuna_akti', 'taklif_solishtirma'];

/** Shablon fayli berilganda token yechish kodi (meta.hujjat yorlig'i; narx `hujjat` toifasi bo'yicha — kod bo'yicha alohida qator shart emas). */
export const SHABLON_TOKEN_KODI: Readonly<Record<ShablonTuri, string>> = {
  lab_protokol: 'LAB_PROTOKOL', akt_osvidetelstvovaniya: 'AKT_OSVIDETELSTVOVANIYA', predpisaniya: 'PREDPISANIYA', soprovod_xat: 'SOPROVOD_XAT', yakuniy_qabul: 'YAKUNIY_QABUL',
  nuqson_dalolatnoma: 'DEFEKT_VEDOMOST', namuna_akti: 'NAMUNA_AKTI', taklif_solishtirma: 'TAKLIF_SOLISHTIRMA',
};

export type ShablonKirish = {
  obyekt?: string | null; raqam?: string | null; sana?: string | null;
  zakazchik?: string | null; pudratchi?: string | null; texnadzor?: string | null; tuzuvchi?: string | null; tekshiruvchi?: string | null;
  /** lab_protokol */
  laboratoriya?: string | null; sinovTuri?: string | null; konstruksiya?: string | null; marka?: string | null; normativ?: string | null;
  korsatkichlar?: ReadonlyArray<{ nom: string; birlik?: string | null; talab?: string | null; natija?: string | null; xulosa?: string | null }>;
  /** akt_osvidetelstvovaniya */
  ishNomi?: string | null; loyiha?: string | null; ishTavsifi?: string | null; materiallar?: string | null; chetlanishlar?: string | null; natijalar?: string | null;
  /** predpisaniya */
  muddat?: string | null;
  nuqsonlar?: ReadonlyArray<{ matn: string; joy?: string | null; muddat?: string | null }>;
  /** soprovod_xat */
  qabulQiluvchi?: string | null; yuboruvchi?: string | null; mavzu?: string | null; matn?: string | null;
  ilovalar?: ReadonlyArray<{ nom: string; varaqlar?: number | null; izoh?: string | null }>;
  /** yakuniy_qabul (KS-11 turidagi akt): shartnoma, muddatlar, ishtirokchilar, komissiya, qaror. Qolgan kamchiliklar — `nuqsonlar`. */
  shartnoma?: string | null; ishBoshlanishi?: string | null; ishTugashi?: string | null; loyihachi?: string | null; ekspluatatsiya?: string | null;
  komissiya?: ReadonlyArray<{ nom: string; lavozim?: string | null; tashkilot?: string | null }>;
  /** qabul — объект принят в эксплуатацию; qabul_emas — не принят. */
  qabulQarori?: 'qabul' | 'qabul_emas' | null;
  /** namuna_akti (бетон намуналарини олиш): yetkazuvchi (БСЗ), yotqizilgan hajm, namuna seriyalari. Marka/normativ/konstruksiya — lab_protokol bilan umumiy. */
  yetkazuvchi?: string | null; betonHajmi?: string | null;
  namunalar?: ReadonlyArray<{ seriya: string; soni?: number | null; joy?: string | null; izoh?: string | null }>;
  /** taklif_solishtirma (tender): xarid predmeti — mavzu; takliflar QQS siz summa bilan (kiritilgan qiymat, tizim hisoblamaydi); g'olib. */
  takliflar?: ReadonlyArray<{ ishtirokchi: string; summa?: number | null; muddat?: string | null; kafolat?: string | null; izoh?: string | null }>;
  golib?: string | null;
  /**
   * nuqson_dalolatnoma — ta'mirlash ishlari «ведомость дефектов» ko'rinishi (smeta ishlaridan). Berilsa (massiv, bo'sh ham) hujjat
   * shu jadval bilan chiqadi: konstruksiya/xona, aniqlangan nuqson, tavsiya etilgan ish, birlik, hajm, izoh. Narx YO'Q.
   * Noma'lum maydon — null (bo'sh katak), o'ylab topilmaydi.
   */
  defektQatorlar?: ReadonlyArray<{ nom?: string | null; nuqson?: string | null; tavsiya?: string | null; birlik?: string | null; hajm?: number | null; izoh?: string | null }>;
  /** Obyekt manzili (defekt akti sarlavhasi). */
  manzil?: string | null;
  /** Umumiy xulosa / qaror matni. */
  xulosa?: string | null;
};

export type Yetishmaydi = { nom: string; sabab: string };

const yoq = (v: unknown) => v == null || String(v).trim() === '';
type Qoida = { nom: string; sabab: string | ((k: ShablonKirish) => string); yetishmaydi: (k: ShablonKirish) => boolean };

const UMUMIY: Qoida[] = [
  { nom: 'Номер документа', sabab: 'не указан номер', yetishmaydi: (k) => yoq(k.raqam) },
  { nom: 'Дата', sabab: 'не указана дата', yetishmaydi: (k) => yoq(k.sana) },
  { nom: 'Объект', sabab: 'не указан объект', yetishmaydi: (k) => yoq(k.obyekt) },
];

/** Ta'mirlash defekt aktining qator darajasidagi tekshiruvi: qaysi pozitsiyada nima yo'qligi raqami bilan aytiladi. */
const poz = (k: ShablonKirish, yoqMi: (q: NonNullable<ShablonKirish['defektQatorlar']>[number]) => boolean) =>
  (k.defektQatorlar ?? []).map((q, i) => (yoqMi(q) ? String(i + 1) : '')).filter(Boolean).join(', ');
const borQator = (q: NonNullable<ShablonKirish['defektQatorlar']>[number]) => !yoq(q.nom) || !yoq(q.tavsiya);
const DEFEKT_QATOR_QOIDALARI: Qoida[] = [
  { nom: 'Описание дефектов по позициям', sabab: (k) => `не описан дефект в позициях: ${poz(k, (q) => borQator(q) && yoq(q.nuqson))}`, yetishmaydi: (k) => !!poz(k, (q) => borQator(q) && yoq(q.nuqson)) },
  { nom: 'Единица и объём по позициям', sabab: (k) => `не указаны ед. изм. или объём в позициях: ${poz(k, (q) => borQator(q) && (yoq(q.birlik) || q.hajm == null))}`, yetishmaydi: (k) => !!poz(k, (q) => borQator(q) && (yoq(q.birlik) || q.hajm == null)) },
  { nom: 'Комиссия', sabab: 'не указан ни один член комиссии', yetishmaydi: (k) => !!k.defektQatorlar && !(k.komissiya ?? []).some((q) => !yoq(q.nom)) },
];

/** Qaysi pozitsiyalarda nima yetishmaydi — UI «to'ldirilmagan» belgisi va hujjatdagi diqqat bloki uchun. */
export function defektQatorYetishmaydi(k: ShablonKirish): Array<{ tartib: number; nuqson: boolean; birlik: boolean; hajm: boolean }> {
  return (k.defektQatorlar ?? []).map((q, i) => ({ tartib: i + 1, nuqson: yoq(q.nuqson), birlik: yoq(q.birlik), hajm: q.hajm == null })).filter((x) => x.nuqson || x.birlik || x.hajm);
}

const QOIDALAR: Record<ShablonTuri, Qoida[]> = {
  lab_protokol: [
    ...UMUMIY,
    { nom: 'Лаборатория', sabab: 'не указана испытательная лаборатория', yetishmaydi: (k) => yoq(k.laboratoriya) },
    { nom: 'Вид испытания', sabab: 'не указан вид испытания', yetishmaydi: (k) => yoq(k.sinovTuri) },
    { nom: 'Нормативный документ', sabab: 'не указан НД, по которому проведено испытание', yetishmaydi: (k) => yoq(k.normativ) },
    { nom: 'Показатели испытания', sabab: 'нет ни одного показателя с результатом', yetishmaydi: (k) => !(k.korsatkichlar ?? []).some((q) => !yoq(q.nom) && !yoq(q.natija)) },
    { nom: 'Заключение', sabab: 'не указано заключение (соответствует / не соответствует)', yetishmaydi: (k) => yoq(k.xulosa) },
  ],
  akt_osvidetelstvovaniya: [
    ...UMUMIY,
    { nom: 'Предъявленные работы', sabab: 'не указано, что освидетельствуется', yetishmaydi: (k) => yoq(k.ishNomi) },
    { nom: 'Описание работ', sabab: 'нет описания выполненных работ', yetishmaydi: (k) => yoq(k.ishTavsifi) },
    { nom: 'Проектная документация', sabab: 'не указан шифр проекта / чертежи', yetishmaydi: (k) => yoq(k.loyiha) },
    { nom: 'Решение комиссии', sabab: 'не указано решение', yetishmaydi: (k) => yoq(k.xulosa) },
  ],
  predpisaniya: [
    ...UMUMIY,
    { nom: 'Подрядчик', sabab: 'не указан адресат предписания', yetishmaydi: (k) => yoq(k.pudratchi) },
    { nom: 'Срок устранения', sabab: 'не указан срок', yetishmaydi: (k) => yoq(k.muddat) && !((k.nuqsonlar ?? []).length > 0 && (k.nuqsonlar ?? []).every((q) => !yoq(q.muddat))) },
    { nom: 'Нарушения', sabab: 'не перечислено ни одного нарушения', yetishmaydi: (k) => !(k.nuqsonlar ?? []).some((q) => !yoq(q.matn)) },
    { nom: 'Основание', sabab: 'не указана норма (пункт ШНК/КМК)', yetishmaydi: (k) => yoq(k.normativ) },
  ],
  yakuniy_qabul: [
    ...UMUMIY,
    { nom: 'Заказчик', sabab: 'не указан заказчик', yetishmaydi: (k) => yoq(k.zakazchik) },
    { nom: 'Генподрядчик', sabab: 'не указан генподрядчик', yetishmaydi: (k) => yoq(k.pudratchi) },
    { nom: 'Договор', sabab: 'не указан договор подряда (номер, дата)', yetishmaydi: (k) => yoq(k.shartnoma) },
    { nom: 'Сроки строительства', sabab: 'не указаны даты начала и окончания работ', yetishmaydi: (k) => yoq(k.ishBoshlanishi) || yoq(k.ishTugashi) },
    { nom: 'Комиссия', sabab: 'не указан ни один член комиссии', yetishmaydi: (k) => !(k.komissiya ?? []).some((q) => !yoq(q.nom)) },
    { nom: 'Решение комиссии', sabab: 'не указано решение (принят / не принят в эксплуатацию)', yetishmaydi: (k) => k.qabulQarori !== 'qabul' && k.qabulQarori !== 'qabul_emas' },
    { nom: 'Перечень недоделок', sabab: 'объект не принят — не указаны причины и недоделки', yetishmaydi: (k) => k.qabulQarori === 'qabul_emas' && !(k.nuqsonlar ?? []).some((q) => !yoq(q.matn)) },
  ],
  nuqson_dalolatnoma: [
    ...UMUMIY,
    { nom: 'Подрядчик', sabab: 'не указан подрядчик, выполнивший работы', yetishmaydi: (k) => yoq(k.pudratchi) },
    { nom: 'Выявленные дефекты', sabab: 'не перечислено ни одного дефекта', yetishmaydi: (k) => (k.defektQatorlar ? !k.defektQatorlar.some((q) => !yoq(q.nuqson)) : !(k.nuqsonlar ?? []).some((q) => !yoq(q.matn))) },
    { nom: 'Срок устранения', sabab: 'не указан срок', yetishmaydi: (k) => !k.defektQatorlar && yoq(k.muddat) && !((k.nuqsonlar ?? []).length > 0 && (k.nuqsonlar ?? []).every((q) => !yoq(q.muddat))) },
    ...DEFEKT_QATOR_QOIDALARI,
  ],
  namuna_akti: [
    ...UMUMIY,
    { nom: 'Лаборатория', sabab: 'не указана лаборатория, принимающая образцы', yetishmaydi: (k) => yoq(k.laboratoriya) },
    { nom: 'Конструкция', sabab: 'не указано место укладки бетона (конструкция, оси, отметка)', yetishmaydi: (k) => yoq(k.konstruksiya) },
    { nom: 'Класс бетона', sabab: 'не указан класс (марка) бетона по проекту', yetishmaydi: (k) => yoq(k.marka) },
    { nom: 'Нормативный документ', sabab: 'не указан НД на отбор и испытание образцов', yetishmaydi: (k) => yoq(k.normativ) },
    { nom: 'Образцы', sabab: 'не указана ни одна серия образцов с количеством', yetishmaydi: (k) => !(k.namunalar ?? []).some((q) => !yoq(q.seriya) && (q.soni ?? 0) > 0) },
  ],
  taklif_solishtirma: [
    ...UMUMIY,
    { nom: 'Предмет закупки', sabab: 'не указан предмет закупки (работы, услуги, материалы)', yetishmaydi: (k) => yoq(k.mavzu) },
    { nom: 'Предложения', sabab: 'для сравнения нужно не менее двух предложений с суммой', yetishmaydi: (k) => (k.takliflar ?? []).filter((q) => !yoq(q.ishtirokchi) && q.summa != null && Number.isFinite(q.summa)).length < 2 },
    { nom: 'Победитель', sabab: 'не указан победитель', yetishmaydi: (k) => yoq(k.golib) },
    { nom: 'Победитель', sabab: 'победитель не из числа участников', yetishmaydi: (k) => !yoq(k.golib) && !(k.takliflar ?? []).some((q) => q.ishtirokchi.trim().toLowerCase() === k.golib!.trim().toLowerCase()) },
  ],
  soprovod_xat: [
    { nom: 'Номер документа', sabab: 'не указан номер', yetishmaydi: (k) => yoq(k.raqam) },
    { nom: 'Дата', sabab: 'не указана дата', yetishmaydi: (k) => yoq(k.sana) },
    { nom: 'Адресат', sabab: 'не указан получатель', yetishmaydi: (k) => yoq(k.qabulQiluvchi) },
    { nom: 'Тема', sabab: 'не указана тема', yetishmaydi: (k) => yoq(k.mavzu) },
    { nom: 'Приложения', sabab: 'не перечислены прилагаемые документы', yetishmaydi: (k) => !(k.ilovalar ?? []).some((q) => !yoq(q.nom)) },
  ],
};

export function shablonToliqligi(tur: ShablonTuri, k: ShablonKirish): Yetishmaydi[] {
  return QOIDALAR[tur].filter((q) => q.yetishmaydi(k)).map(({ nom, sabab }) => ({ nom, sabab: typeof sabab === 'function' ? sabab(k) : sabab }));
}
