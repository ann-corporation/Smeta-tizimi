/**
 * shartnoma-shablon/katalog.ts — shartnoma turlari katalogi: 14 tur, har biri 2 tomonli va mantiqiy bo'lsa 3 tomonli sxema bilan.
 *
 * Matn RUS tilida (rasmiy hujjat qoidasi). Bu YURIDIK MASLAHAT EMAS: namunaviy shakl; normalar bo'lim/bob nomi bilan keltiriladi,
 * modda raqamlari ataylab yozilmagan (repoda tasdiqlangan manba yo'q) — har tur uchun `yurist` ro'yxatida nima tekshirilishi aytilgan.
 * Variantlar faqat matnni va so'raladigan maydonlarni o'zgartiradi; pul hisoblanmaydi.
 */
import type { Maydon, RolKalit, RolShakl, ShartnomaTurKalit, Sxema, VariantGuruh, VariantTanlov, VariantTavsif } from './turlar';

/** Rol nomlari: o'zbekcha (UI) va ruscha kelishiklar (matn). */
export const ROLLAR: Record<RolKalit, { nom: string; ru: RolShakl; /** Shartnoma liniyasidagi erkin matnli rol bilan moslash uchun kalit so'zlar. */ soz: readonly string[] }> = {
  buyurtmachi: { nom: 'Buyurtmachi', ru: { im: 'Заказчик', rod: 'Заказчика', dat: 'Заказчику', vin: 'Заказчика', tv: 'Заказчиком' }, soz: ['buyurtmachi', 'zakazchik', 'заказчик', 'буюртмачи', 'investor'] },
  pudratchi: { nom: 'Pudratchi', ru: { im: 'Подрядчик', rod: 'Подрядчика', dat: 'Подрядчику', vin: 'Подрядчика', tv: 'Подрядчиком' }, soz: ['pudratchi', 'podryadchik', 'подрядчик', 'пудратчи', 'brigada', 'usta'] },
  bosh_pudratchi: { nom: 'Bosh pudratchi', ru: { im: 'Генподрядчик', rod: 'Генподрядчика', dat: 'Генподрядчику', vin: 'Генподрядчика', tv: 'Генподрядчиком' }, soz: ['bosh pudratchi', 'genpodryadchik', 'генподрядчик', 'бош пудратчи', 'pudratchi'] },
  subpudratchi: { nom: 'Subpudratchi', ru: { im: 'Субподрядчик', rod: 'Субподрядчика', dat: 'Субподрядчику', vin: 'Субподрядчика', tv: 'Субподрядчиком' }, soz: ['subpudratchi', 'subpodryadchik', 'субподрядчик', 'субпудратчи'] },
  injiniring: { nom: 'Injiniring kompaniyasi (texnik buyurtmachi)', ru: { im: 'Инжиниринговая компания', rod: 'Инжиниринговой компании', dat: 'Инжиниринговой компании', vin: 'Инжиниринговую компанию', tv: 'Инжиниринговой компанией' }, soz: ['injiniring', 'инжиниринг', 'texnik buyurtmachi', 'direksiya', 'дирекция', 'yagona buyurtmachi'] },
  xaridor: { nom: 'Xaridor', ru: { im: 'Покупатель', rod: 'Покупателя', dat: 'Покупателю', vin: 'Покупателя', tv: 'Покупателем' }, soz: ['xaridor', 'покупатель', 'buyurtmachi', 'pudratchi', 'заказчик'] },
  yetkazuvchi: { nom: 'Yetkazib beruvchi', ru: { im: 'Поставщик', rod: 'Поставщика', dat: 'Поставщику', vin: 'Поставщика', tv: 'Поставщиком' }, soz: ['yetkazib beruvchi', 'yetkazuvchi', 'поставщик', 'етказиб', 'postavshik'] },
  tashuvchi: { nom: 'Tashuvchi', ru: { im: 'Перевозчик', rod: 'Перевозчика', dat: 'Перевозчику', vin: 'Перевозчика', tv: 'Перевозчиком' }, soz: ['tashuvchi', 'перевозчик', 'logistika', 'transport', 'ташувчи'] },
  ijrochi: { nom: 'Ijrochi', ru: { im: 'Исполнитель', rod: 'Исполнителя', dat: 'Исполнителю', vin: 'Исполнителя', tv: 'Исполнителем' }, soz: ['ijrochi', 'исполнитель', 'xizmat', 'ижрочи'] },
  ijaraga_beruvchi: { nom: 'Ijaraga beruvchi', ru: { im: 'Арендодатель', rod: 'Арендодателя', dat: 'Арендодателю', vin: 'Арендодателя', tv: 'Арендодателем' }, soz: ['ijaraga beruvchi', 'арендодатель', 'texnika egasi'] },
  ijarachi: { nom: 'Ijarachi', ru: { im: 'Арендатор', rod: 'Арендатора', dat: 'Арендатору', vin: 'Арендатора', tv: 'Арендатором' }, soz: ['ijarachi', 'арендатор', 'pudratchi'] },
  texnadzor: { nom: 'Texnik nazorat', ru: { im: 'Технадзор', rod: 'Технадзора', dat: 'Технадзору', vin: 'Технадзор', tv: 'Технадзором' }, soz: ['texnik nazorat', 'texnadzor', 'технадзор', 'технический надзор', 'nazorat'] },
  laboratoriya: { nom: 'Laboratoriya', ru: { im: 'Лаборатория', rod: 'Лаборатории', dat: 'Лаборатории', vin: 'Лабораторию', tv: 'Лабораторией' }, soz: ['laboratoriya', 'лаборатория', 'lab'] },
  loyihachi: { nom: 'Loyihachi', ru: { im: 'Проектировщик', rod: 'Проектировщика', dat: 'Проектировщику', vin: 'Проектировщика', tv: 'Проектировщиком' }, soz: ['loyihachi', 'проектировщик', 'loyiha', 'лойиҳачи'] },
  saqlovchi: { nom: 'Saqlovchi', ru: { im: 'Хранитель', rod: 'Хранителя', dat: 'Хранителю', vin: 'Хранителя', tv: 'Хранителем' }, soz: ['saqlovchi', 'хранитель', 'ombor'] },
  topshiruvchi: { nom: 'Saqlashga topshiruvchi', ru: { im: 'Поклажедатель', rod: 'Поклажедателя', dat: 'Поклажедателю', vin: 'Поклажедателя', tv: 'Поклажедателем' }, soz: ['topshiruvchi', 'поклажедатель'] },
  principal: { nom: 'Principal', ru: { im: 'Принципал', rod: 'Принципала', dat: 'Принципалу', vin: 'Принципала', tv: 'Принципалом' }, soz: ['principal', 'принципал'] },
  agent: { nom: 'Agent', ru: { im: 'Агент', rod: 'Агента', dat: 'Агенту', vin: 'Агента', tv: 'Агентом' }, soz: ['agent', 'агент'] },
  komitent: { nom: 'Komitent', ru: { im: 'Комитент', rod: 'Комитента', dat: 'Комитенту', vin: 'Комитента', tv: 'Комитентом' }, soz: ['komitent', 'комитент'] },
  komissioner: { nom: 'Komissioner', ru: { im: 'Комиссионер', rod: 'Комиссионера', dat: 'Комиссионеру', vin: 'Комиссионера', tv: 'Комиссионером' }, soz: ['komissioner', 'комиссионер'] },
};

/* ───────────── Variantlar (faqat matn + so'raladigan maydon; pul hisoblanmaydi) ───────────── */

const NARX = {
  qatiy: { kalit: 'qatiy', nom: 'Qat’iy narx' },
  smeta: { kalit: 'smeta', nom: 'Smeta bo‘yicha (hajm aktlar bo‘yicha aniqlanadi)', maydonlar: ['smetaAsos'] },
  birlik: { kalit: 'birlik', nom: 'Birlik narxi / tarif bo‘yicha', maydonlar: ['birlikNarx'] },
  foiz: { kalit: 'foiz', nom: 'Mukofot — bitim summasidan foiz', maydonlar: ['mukofotFoiz'] },
} as const;
const TOLOV = {
  akt: { kalit: 'akt', nom: 'Akt imzolangandan keyin N bank kunida', maydonlar: ['tolovKun'] },
  oylik: { kalit: 'oylik', nom: 'Har oy, keyingi oyning N-sanasigacha', maydonlar: ['tolovKun'] },
  oldindan: { kalit: 'oldindan', nom: '100% oldindan to‘lov', maydonlar: ['tolovKun'] },
} as const;

function vt(guruh: VariantGuruh, nom: string, qiymatlar: VariantTavsif['qiymatlar']): VariantTavsif { return { guruh, nom, qiymatlar }; }
const AVANS = vt('avans', 'Avans', [{ kalit: 'yoq', nom: 'Avanssiz' }, { kalit: 'bor', nom: 'Avans bilan', maydonlar: ['avansFoiz', 'avansKun'] }]);
const USHLAB = vt('ushlab', 'Kafolat uchun ushlab qolish', [{ kalit: 'yoq', nom: 'Ushlab qolinmaydi' }, { kalit: 'bor', nom: 'Har aktdan foiz ushlab qolinadi', maydonlar: ['ushlabFoiz'] }]);
const JARIMA = vt('jarima', 'Javobgarlik', [{ kalit: 'qonun', nom: 'Qonunchilik bo‘yicha (alohida penya yo‘q)' }, { kalit: 'penya', nom: 'Kechiktirilgan har kun uchun penya', maydonlar: ['penyaFoiz', 'penyaMaks'] }]);
const narxV = (...q: Array<keyof typeof NARX>) => vt('narx', 'Narx', q.map((k) => NARX[k]));
const tolovV = (...q: Array<keyof typeof TOLOV>) => vt('tolov', 'To‘lov muddati', q.map((k) => TOLOV[k]));
const TASHUV = vt('tashuv', 'Tashish haqini kim to‘laydi', [{ kalit: 'xaridor', nom: 'Xaridor tashuvchiga to‘laydi' }, { kalit: 'yetkazuvchi', nom: 'Yetkazib beruvchi tashuvchiga to‘laydi (narx ichida)' }]);

/** Variantlar so'raydigan maydonlar — nomi va turi. */
export const VARIANT_MAYDONLARI: Record<string, Maydon> = {
  smetaAsos: { kalit: 'smetaAsos', nom: 'Smeta (nomi, raqami) — shartnoma ilovasi' },
  birlikNarx: { kalit: 'birlikNarx', nom: 'Birlik narxi / tarif (matn, masalan «… so‘m 1 mashina-soat uchun, QQS siz»)' },
  mukofotFoiz: { kalit: 'mukofotFoiz', nom: 'Mukofot foizi (%)', tur: 'son' },
  tolovKun: { kalit: 'tolovKun', nom: 'To‘lov muddati (kun / sana)', tur: 'son' },
  avansFoiz: { kalit: 'avansFoiz', nom: 'Avans foizi (%)', tur: 'son' },
  avansKun: { kalit: 'avansKun', nom: 'Avans muddati (bank kuni)', tur: 'son' },
  ushlabFoiz: { kalit: 'ushlabFoiz', nom: 'Ushlab qolish foizi (%)', tur: 'son' },
  penyaFoiz: { kalit: 'penyaFoiz', nom: 'Penya foizi (har kun uchun, %)', tur: 'son' },
  penyaMaks: { kalit: 'penyaMaks', nom: 'Penya yuqori chegarasi (%)', tur: 'son' },
};

/* ───────────── Umumiy maydonlar ───────────── */

export const UMUMIY_MAYDONLAR: readonly Maydon[] = [
  { kalit: 'raqam', nom: 'Shartnoma raqami', manba: 'shartnoma' },
  { kalit: 'sana', nom: 'Shartnoma sanasi', tur: 'sana', manba: 'shartnoma' },
  { kalit: 'shahar', nom: 'Tuzilgan joy (shahar)' },
  { kalit: 'predmet', nom: 'Shartnoma predmeti (nima bajariladi / beriladi)', tur: 'kop', manba: 'shartnoma' },
  { kalit: 'boshlanish', nom: 'Boshlanish sanasi', tur: 'sana' },
  { kalit: 'tugash', nom: 'Tugash sanasi', tur: 'sana' },
];

/* ───────────── Matn yordamchisi ───────────── */

/** Matn yasovchiga beriladigan yordamchi: `m` — maydon (yo'q bo'lsa chiziq va «yetishmaydi»), `r` — rol shakli. */
export type Y = {
  m: (kalit: string) => string;
  /** Ixtiyoriy maydon: bo'lsa qiymat, bo'lmasa null (yetishmaydi ro'yxatiga kirmaydi). */
  ixt: (kalit: string) => string | null;
  r: (rol: RolKalit) => RolShakl;
  sxema: Sxema;
  v: VariantTanlov;
};

export type ShartnomaTuri = {
  kalit: ShartnomaTurKalit;
  nom: string;
  nomRu: string;
  /** Shartnoma liniyasidagi «Turi (erkin)» matnidan taxmin qilish uchun kalit so'zlar. */
  soz: readonly string[];
  sxemalar: readonly Sxema[];
  /** 2 tomonli sxemada: kim to'laydi, kim oladi, kim bajaradi, kim qabul qiladi. */
  tolovchi: RolKalit; oluvchi: RolKalit; ijrochi: RolKalit; qabulQiluvchi: RolKalit;
  variantlar: readonly VariantTavsif[];
  maydonlar: readonly Maydon[];
  qabulAktNomi: string;
  normalar: readonly string[];
  yurist: readonly string[];
  predmet: (y: Y) => string[];
  majburiyat: (y: Y) => ReadonlyArray<readonly [RolKalit, readonly string[]]>;
  qabul: (y: Y) => string[];
  kafolat?: (y: Y) => string[];
  /** 3 tomonli sxemaning maxsus shartlari (sxema kalitiga qarab). */
  uchTomon?: (y: Y) => string[];
};

const ikki = (a: RolKalit, b: RolKalit, kim: RolKalit, kimga: RolKalit, izoh = 'shartnoma bahosi'): Sxema => ({
  kalit: '2', tomonSoni: 2, nom: 'Ikki tomonli', rollar: [a, b], imzolaydi: [a, b], tolovlar: [{ kim, kimga, izoh }],
});

export const UMUMIY_NORMALAR: readonly string[] = [
  'Гражданский кодекс Республики Узбекистан — общие положения об обязательствах и договорах',
  'Закон Республики Узбекистан «О договорно-правовой базе деятельности хозяйствующих субъектов»',
  'Налоговый кодекс Республики Узбекистан — НДС и электронные счета-фактуры',
];
export const UMUMIY_YURIST: readonly string[] = [
  'Shartnoma turi va bob/modda havolalari amaldagi tahrir bo‘yicha (modda raqamlari ataylab yozilmagan)',
  'Penya va jarima chegaralari «Xo‘jalik yurituvchi subyektlar faoliyatining shartnomaviy-huquqiy bazasi to‘g‘risida»gi qonunga mosligi',
  'Imzolovchining vakolati (ustav / ishonchnoma) va muhr talabi',
  'Davlat buyurtmachisi bo‘lsa: davlat tilidagi matn, xarid tartibi va g‘aznachilik ro‘yxati talablari',
  'Nizolar sudi (iqtisodiy sud, hudud) va da’vo tartibi muddati',
  'QQS bandi: tomonlarning QQS to‘lovchi maqomi va ESF tartibi',
];

const KAFOLAT_QURILISH = (y: Y): string[] => [
  `${y.r('pudratchi').im} гарантирует качество выполненных работ в течение ${y.m('kafolatOy')} месяцев с даты подписания акта приёмки законченного строительством объекта.`,
  `Недостатки, выявленные в гарантийный срок, устраняются ${y.r('pudratchi').tv} за свой счёт в срок, согласованный сторонами в акте о недостатках.`,
];

const QURILISH_MAYDON: readonly Maydon[] = [
  { kalit: 'obyektManzil', nom: 'Obyekt nomi va manzili', manba: 'shartnoma' },
  { kalit: 'kafolatOy', nom: 'Kafolat muddati (oy)', tur: 'son' },
];

export const SHARTNOMA_TURLARI: Record<ShartnomaTurKalit, ShartnomaTuri> = {
  bosh_pudrat: {
    kalit: 'bosh_pudrat', nom: 'Bosh pudrat (qurilish pudrati)', nomRu: 'ДОГОВОР ПОДРЯДА НА СТРОИТЕЛЬСТВО', soz: ['bosh shartnoma', 'pudrat', 'qurilish', 'генподряд', 'подряд'],
    sxemalar: [
      ikki('buyurtmachi', 'pudratchi', 'buyurtmachi', 'pudratchi'),
      { kalit: '3_injiniring', tomonSoni: 3, nom: 'Buyurtmachi – injiniring kompaniyasi – pudratchi (to‘lov buyurtmachidan to‘g‘ridan-to‘g‘ri)', rollar: ['buyurtmachi', 'injiniring', 'pudratchi'], imzolaydi: ['buyurtmachi', 'injiniring', 'pudratchi'],
        tolovlar: [{ kim: 'buyurtmachi', kimga: 'pudratchi', izoh: 'injiniring kompaniyasi tasdiqlagan aktlar bo‘yicha' }, { kim: 'buyurtmachi', kimga: 'injiniring', izoh: 'texnik buyurtmachi xizmati (alohida shartnoma bo‘yicha)' }] },
    ],
    tolovchi: 'buyurtmachi', oluvchi: 'pudratchi', ijrochi: 'pudratchi', qabulQiluvchi: 'buyurtmachi',
    variantlar: [narxV('qatiy', 'smeta'), AVANS, tolovV('akt', 'oylik'), USHLAB, JARIMA],
    maydonlar: QURILISH_MAYDON,
    qabulAktNomi: 'АКТ ПРИЁМКИ ВЫПОЛНЕННЫХ РАБОТ',
    normalar: ['ГК РУз, глава «Подряд», параграф «Строительный подряд»', 'Градостроительный кодекс Республики Узбекистан', 'ШНК по организации строительного производства (редакцию проверить)'],
    yurist: ['Ruxsatnoma (qurilish ruxsati) va ekspertiza xulosasi havolasi', 'Ikki va uch tomonli sxemada injiniring kompaniyasi vakolatlari'],
    predmet: (y) => [
      `${y.r('pudratchi').im} обязуется по заданию ${y.r('buyurtmachi').rod} выполнить работы: ${y.m('predmet')} на объекте: ${y.m('obyektManzil')}, в соответствии с проектно-сметной документацией, а ${y.r('buyurtmachi').im} обязуется принять результат работ и оплатить его.`,
      'Объёмы и виды работ определяются проектно-сметной документацией, являющейся неотъемлемой частью настоящего договора.',
    ],
    majburiyat: (y) => [
      ['pudratchi', ['выполнить работы качественно, в сроки и в соответствии с проектом и действующими строительными нормами;', 'вести исполнительную документацию и общий журнал работ, предъявлять скрытые работы к освидетельствованию до их закрытия;', 'обеспечить соблюдение требований охраны труда, пожарной и экологической безопасности на объекте;', `ежемесячно предоставлять ${y.r('buyurtmachi').dat} акты выполненных работ (Форма № 2) и справку о стоимости (Форма № 3).`]],
      ['buyurtmachi', ['передать строительную площадку и проектно-сметную документацию в согласованный срок;', 'осуществлять технический надзор за строительством;', 'принять и оплатить выполненные работы в порядке, предусмотренном договором.']],
    ],
    qabul: (y) => [
      `Приёмка выполненных работ производится ежемесячно по актам выполненных работ (Форма № 2), подписанным ${y.r('pudratchi').tv} и ${y.r('buyurtmachi').tv}${y.sxema.rollar.includes('injiniring') ? ` и согласованным ${y.r('injiniring').tv}` : ''}.`,
      `${y.r('buyurtmachi').im} в течение 5 рабочих дней подписывает акт либо направляет мотивированный отказ с перечнем замечаний.`,
      'Приёмка законченного строительством объекта оформляется актом приёмочной комиссии.',
    ],
    kafolat: KAFOLAT_QURILISH,
    uchTomon: (y) => [
      `${y.r('injiniring').im} действует от имени и по поручению ${y.r('buyurtmachi').rod}: осуществляет технический надзор, проверяет и согласовывает акты выполненных работ, ведёт приёмку скрытых работ.`,
      `Оплата выполненных работ производится ${y.r('buyurtmachi').tv} непосредственно на расчётный счёт ${y.r('pudratchi').rod} на основании актов, согласованных ${y.r('injiniring').tv}.`,
      `${y.r('injiniring').im} не несёт обязательств по оплате работ ${y.r('pudratchi').rod}; вознаграждение ${y.r('injiniring').rod} определяется отдельным договором с ${y.r('buyurtmachi').tv}.`,
    ],
  },

  subpudrat: {
    kalit: 'subpudrat', nom: 'Subpudrat', nomRu: 'ДОГОВОР СУБПОДРЯДА', soz: ['subpudrat', 'субподряд'],
    sxemalar: [
      ikki('bosh_pudratchi', 'subpudratchi', 'bosh_pudratchi', 'subpudratchi'),
      { kalit: '3_togridan', tomonSoni: 3, nom: 'Buyurtmachi – bosh pudratchi – subpudratchi (buyurtmachi subpudratchiga to‘g‘ridan-to‘g‘ri to‘laydi)', rollar: ['buyurtmachi', 'bosh_pudratchi', 'subpudratchi'], imzolaydi: ['buyurtmachi', 'bosh_pudratchi', 'subpudratchi'],
        tolovlar: [{ kim: 'buyurtmachi', kimga: 'subpudratchi', izoh: 'bosh pudratchi oldidagi qarz hisobiga, bosh pudratchi tasdiqlagan akt bo‘yicha' }] },
    ],
    tolovchi: 'bosh_pudratchi', oluvchi: 'subpudratchi', ijrochi: 'subpudratchi', qabulQiluvchi: 'bosh_pudratchi',
    variantlar: [narxV('qatiy', 'smeta'), AVANS, tolovV('akt', 'oylik'), USHLAB, JARIMA],
    maydonlar: [...QURILISH_MAYDON, { kalit: 'boshShartnoma', nom: 'Bosh pudrat shartnomasi (raqam, sana)' }],
    qabulAktNomi: 'АКТ ПРИЁМКИ ВЫПОЛНЕННЫХ РАБОТ',
    normalar: ['ГК РУз, глава «Подряд», параграф «Строительный подряд» (генеральный подрядчик и субподрядчик)'],
    yurist: ['Uch tomonli sxemada to‘g‘ridan-to‘g‘ri to‘lov o‘zaro hisob (zachyot) sifatida rasmiylashtirilishi va buxgalteriya tartibi', 'Subpudratchini jalb qilishga buyurtmachi roziligi talab qilinadimi'],
    predmet: (y) => [
      `${y.r('subpudratchi').im} обязуется выполнить по заданию ${y.r('bosh_pudratchi').rod} работы: ${y.m('predmet')} на объекте: ${y.m('obyektManzil')}, выполняемые ${y.r('bosh_pudratchi').tv} по договору ${y.m('boshShartnoma')}, а ${y.r('bosh_pudratchi').im} обязуется принять и оплатить их.`,
    ],
    majburiyat: (y) => [
      ['subpudratchi', ['выполнить работы в соответствии с проектом, нормами и графиком производства работ Генподрядчика;', 'предъявлять скрытые работы к освидетельствованию и передавать исполнительную документацию;', `ежемесячно предоставлять ${y.r('bosh_pudratchi').dat} акты выполненных работ.`]],
      ['bosh_pudratchi', ['обеспечить фронт работ и доступ на объект;', 'координировать работы субподрядчика с другими участниками строительства;', 'принять и оплатить выполненные работы.']],
    ],
    qabul: (y) => [
      `Приёмка работ производится по актам, подписанным ${y.r('subpudratchi').tv} и ${y.r('bosh_pudratchi').tv}${y.sxema.tomonSoni === 3 ? ` и согласованным ${y.r('buyurtmachi').tv}` : ''}.`,
      `${y.r('bosh_pudratchi').im} в течение 5 рабочих дней подписывает акт либо направляет мотивированный отказ.`,
    ],
    kafolat: (y) => [
      `${y.r('subpudratchi').im} гарантирует качество выполненных работ в течение ${y.m('kafolatOy')} месяцев с даты приёмки объекта ${y.r('bosh_pudratchi').tv}.`,
      `Недостатки, выявленные в гарантийный срок, устраняются ${y.r('subpudratchi').tv} за свой счёт.`,
    ],
    uchTomon: (y) => [
      `Оплата работ ${y.r('subpudratchi').rod} производится ${y.r('buyurtmachi').tv} непосредственно на расчётный счёт ${y.r('subpudratchi').rod} в счёт исполнения обязательств ${y.r('buyurtmachi').rod} перед ${y.r('bosh_pudratchi').tv} по договору ${y.m('boshShartnoma')}.`,
      `Основанием оплаты является акт выполненных работ, подписанный ${y.r('bosh_pudratchi').tv} и ${y.r('subpudratchi').tv}, и письменное распоряжение ${y.r('bosh_pudratchi').rod} об оплате.`,
      `Суммы, перечисленные ${y.r('buyurtmachi').tv} ${y.r('subpudratchi').dat}, засчитываются в расчёты ${y.r('buyurtmachi').rod} с ${y.r('bosh_pudratchi').tv} и одновременно в расчёты ${y.r('bosh_pudratchi').rod} с ${y.r('subpudratchi').tv}; стороны ежеквартально подписывают акт сверки.`,
      `${y.r('buyurtmachi').im} не принимает на себя обязательств ${y.r('bosh_pudratchi').rod} по качеству и срокам работ ${y.r('subpudratchi').rod}.`,
    ],
  },

  yetkazib_berish: {
    kalit: 'yetkazib_berish', nom: 'Yetkazib berish (material, tovar)', nomRu: 'ДОГОВОР ПОСТАВКИ', soz: ['yetkazib berish', 'postavka', 'поставка', 'material', 'ta’minot'],
    sxemalar: [
      ikki('xaridor', 'yetkazuvchi', 'xaridor', 'yetkazuvchi', 'tovar qiymati'),
      { kalit: '3_tashuvchi', tomonSoni: 3, nom: 'Xaridor – yetkazib beruvchi – tashuvchi', rollar: ['xaridor', 'yetkazuvchi', 'tashuvchi'], imzolaydi: ['xaridor', 'yetkazuvchi', 'tashuvchi'],
        tolovlar: [{ kim: 'xaridor', kimga: 'yetkazuvchi', izoh: 'tovar qiymati' }, { kim: 'xaridor', kimga: 'tashuvchi', izoh: 'tashish haqi (variant bo‘yicha)' }] },
    ],
    tolovchi: 'xaridor', oluvchi: 'yetkazuvchi', ijrochi: 'yetkazuvchi', qabulQiluvchi: 'xaridor',
    variantlar: [narxV('qatiy', 'birlik'), tolovV('oldindan', 'akt'), JARIMA, TASHUV],
    maydonlar: [
      { kalit: 'tovar', nom: 'Tovar (nomi, miqdori) — spetsifikatsiya bo‘yicha', tur: 'kop' },
      { kalit: 'yetkazishJoyi', nom: 'Yetkazish joyi (manzil)' },
    ],
    qabulAktNomi: 'АКТ ПРИЁМА-ПЕРЕДАЧИ ТОВАРА',
    normalar: ['ГК РУз, глава «Купля-продажа», параграф «Поставка товаров»', 'ГК РУз, глава «Перевозка» (для трёхстороннего варианта)'],
    yurist: ['Mulk huquqi va tasodifiy nobud bo‘lish xavfi qachon o‘tishi (yetkazish sharti)', 'Sifat sertifikati / muvofiqlik talablari', 'Uch tomonli variantda tashuvchi javobgarligi va yuk hujjatlari (yo‘l varaqasi, TTN)'],
    predmet: (y) => [
      `${y.r('yetkazuvchi').im} обязуется передать в собственность ${y.r('xaridor').rod} товар: ${y.m('tovar')} (наименование, количество и характеристики — в Спецификации, являющейся приложением к договору), а ${y.r('xaridor').im} обязуется принять и оплатить товар.`,
      `Место поставки: ${y.m('yetkazishJoyi')}.`,
    ],
    majburiyat: (y) => [
      ['yetkazuvchi', ['поставить товар надлежащего качества, в количестве и в сроки, согласованные сторонами;', 'передать вместе с товаром сертификаты (паспорта) качества и товаросопроводительные документы;', 'выписать электронную счёт-фактуру в установленном порядке.']],
      ['xaridor', ['обеспечить приёмку товара в месте поставки;', 'оплатить товар в порядке, предусмотренном договором.']],
    ],
    qabul: (y) => [
      `Приёмка товара по количеству и качеству производится ${y.r('xaridor').tv} в месте поставки с оформлением акта приёма-передачи (товарной накладной).`,
      `О несоответствии товара по количеству или качеству ${y.r('xaridor').im} уведомляет ${y.r('yetkazuvchi').vin} в течение 3 рабочих дней с даты приёмки.`,
    ],
    uchTomon: (y) => [
      `${y.r('tashuvchi').im} обязуется принять товар у ${y.r('yetkazuvchi').rod} и доставить его в место поставки, передав ${y.r('xaridor').dat} вместе с товаросопроводительными документами.`,
      y.v.tashuv === 'yetkazuvchi'
        ? `Стоимость перевозки включена в цену товара и оплачивается ${y.r('yetkazuvchi').tv} ${y.r('tashuvchi').dat}.`
        : `Стоимость перевозки оплачивается ${y.r('xaridor').tv} непосредственно ${y.r('tashuvchi').dat} на основании акта оказанных услуг перевозки.`,
      `Риск случайной гибели или повреждения товара в пути несёт ${y.r('tashuvchi').im} с момента принятия товара до его передачи ${y.r('xaridor').dat}.`,
    ],
  },

  xizmat: {
    kalit: 'xizmat', nom: 'Xizmat ko‘rsatish', nomRu: 'ДОГОВОР ВОЗМЕЗДНОГО ОКАЗАНИЯ УСЛУГ', soz: ['xizmat', 'услуг'],
    sxemalar: [ikki('buyurtmachi', 'ijrochi', 'buyurtmachi', 'ijrochi', 'xizmat haqi')],
    tolovchi: 'buyurtmachi', oluvchi: 'ijrochi', ijrochi: 'ijrochi', qabulQiluvchi: 'buyurtmachi',
    variantlar: [narxV('qatiy', 'birlik'), AVANS, tolovV('akt', 'oylik', 'oldindan'), JARIMA],
    maydonlar: [],
    qabulAktNomi: 'АКТ ОКАЗАННЫХ УСЛУГ',
    normalar: ['ГК РУз, глава «Возмездное оказание услуг»'],
    yurist: ['Xizmat turi litsenziya talab qiladimi'],
    predmet: (y) => [`${y.r('ijrochi').im} обязуется по заданию ${y.r('buyurtmachi').rod} оказать услуги: ${y.m('predmet')}, а ${y.r('buyurtmachi').im} обязуется оплатить эти услуги.`],
    majburiyat: (y) => [
      ['ijrochi', ['оказать услуги качественно и в срок лично или с привлечением третьих лиц с согласия Заказчика;', `по окончании периода предоставлять ${y.r('buyurtmachi').dat} акт оказанных услуг.`]],
      ['buyurtmachi', ['предоставить информацию и доступ, необходимые для оказания услуг;', 'принять и оплатить оказанные услуги.']],
    ],
    qabul: (y) => [`Факт оказания услуг подтверждается актом оказанных услуг, подписанным сторонами. ${y.r('buyurtmachi').im} подписывает акт в течение 5 рабочих дней либо направляет мотивированный отказ.`],
  },

  texnika_ekipaj: {
    kalit: 'texnika_ekipaj', nom: 'Texnika ijarasi — operator (ekipaj) bilan', nomRu: 'ДОГОВОР АРЕНДЫ СПЕЦТЕХНИКИ С ЭКИПАЖЕМ', soz: ['ekipaj', 'operator bilan', 'с экипажем', 'texnika xizmati'],
    sxemalar: [ikki('ijaraga_beruvchi', 'ijarachi', 'ijarachi', 'ijaraga_beruvchi', 'ijara haqi')],
    tolovchi: 'ijarachi', oluvchi: 'ijaraga_beruvchi', ijrochi: 'ijaraga_beruvchi', qabulQiluvchi: 'ijarachi',
    variantlar: [narxV('birlik', 'qatiy'), AVANS, tolovV('oylik', 'oldindan', 'akt'), JARIMA],
    maydonlar: [{ kalit: 'texnika', nom: 'Texnika (marka, davlat raqami)', tur: 'kop' }, { kalit: 'ishJoyi', nom: 'Ish joyi (obyekt)' }],
    qabulAktNomi: 'АКТ ПРИЁМА-ПЕРЕДАЧИ ТЕХНИКИ',
    normalar: ['ГК РУз, глава «Аренда», параграф «Аренда транспортных средств» (с предоставлением услуг по управлению и технической эксплуатации)'],
    yurist: ['Operator mehnat munosabatlari ijaraga beruvchida qolishi', 'Sug‘urta (OSAGO / KASKO) va YTH javobgarligi', 'Mashina-soat hisobi asosi (yo‘l varaqasi)'],
    predmet: (y) => [`${y.r('ijaraga_beruvchi').im} предоставляет ${y.r('ijarachi').dat} за плату во временное пользование технику: ${y.m('texnika')} с экипажем (машинистом) и оказывает своими силами услуги по её управлению и технической эксплуатации на объекте: ${y.m('ishJoyi')}.`],
    majburiyat: (y) => [
      ['ijaraga_beruvchi', ['предоставить технику в исправном состоянии с документами и квалифицированным экипажем;', 'нести расходы на содержание техники, оплату труда экипажа и страхование;', 'вести учёт отработанного времени в путевых листах.']],
      ['ijarachi', ['обеспечить фронт работ и подъезд к месту работ;', 'подписывать путевые листы и акты об отработанном времени;', `своевременно вносить арендную плату ${y.r('ijaraga_beruvchi').dat}.`]],
    ],
    qabul: () => ['Передача техники в аренду и её возврат оформляются актами приёма-передачи. Объём услуг за период подтверждается актом на основании подписанных путевых листов.'],
  },

  texnika_ekipajsiz: {
    kalit: 'texnika_ekipajsiz', nom: 'Texnika ijarasi — operatorsiz', nomRu: 'ДОГОВОР АРЕНДЫ СПЕЦТЕХНИКИ БЕЗ ЭКИПАЖА', soz: ['ijara (texnika)', 'operatorsiz', 'без экипажа', 'texnika ijara'],
    sxemalar: [ikki('ijaraga_beruvchi', 'ijarachi', 'ijarachi', 'ijaraga_beruvchi', 'ijara haqi')],
    tolovchi: 'ijarachi', oluvchi: 'ijaraga_beruvchi', ijrochi: 'ijaraga_beruvchi', qabulQiluvchi: 'ijarachi',
    variantlar: [narxV('birlik', 'qatiy'), AVANS, tolovV('oylik', 'oldindan'), JARIMA],
    maydonlar: [{ kalit: 'texnika', nom: 'Texnika (marka, davlat raqami)', tur: 'kop' }, { kalit: 'ishJoyi', nom: 'Foydalanish joyi (obyekt)' }],
    qabulAktNomi: 'АКТ ПРИЁМА-ПЕРЕДАЧИ ТЕХНИКИ',
    normalar: ['ГК РУз, глава «Аренда», параграф «Аренда транспортных средств» (без предоставления услуг по управлению)'],
    yurist: ['Texnikani boshqarish huquqiga ega xodim (guvohnoma) ijarachida bo‘lishi', 'Kapital va joriy ta’mir kimning hisobidan', 'Sug‘urta va uchinchi shaxslar oldida javobgarlik'],
    predmet: (y) => [`${y.r('ijaraga_beruvchi').im} предоставляет ${y.r('ijarachi').dat} за плату во временное владение и пользование технику: ${y.m('texnika')} без экипажа для использования на объекте: ${y.m('ishJoyi')}.`],
    majburiyat: (y) => [
      ['ijaraga_beruvchi', ['передать технику в исправном состоянии с технической документацией;', 'производить капитальный ремонт техники за свой счёт.']],
      ['ijarachi', ['управлять и эксплуатировать технику своими силами (допущенным персоналом);', 'поддерживать технику в исправном состоянии, производить текущий ремонт;', `вернуть технику в том состоянии, в котором она была получена, с учётом нормального износа, и вносить арендную плату ${y.r('ijaraga_beruvchi').dat}.`]],
    ],
    qabul: () => ['Передача техники и её возврат оформляются актами приёма-передачи с указанием технического состояния, комплектности и показаний счётчика моточасов.'],
  },

  brigada: {
    kalit: 'brigada', nom: 'Brigada (mehnat brigadasi bilan pudrat)', nomRu: 'ДОГОВОР ПОДРЯДА НА ВЫПОЛНЕНИЕ РАБОТ (БРИГАДНЫЙ ПОДРЯД)', soz: ['brigada', 'usta', 'бригад', 'naryad'],
    sxemalar: [ikki('buyurtmachi', 'pudratchi', 'buyurtmachi', 'pudratchi', 'bajarilgan ish haqi (naryad bo‘yicha)')],
    tolovchi: 'buyurtmachi', oluvchi: 'pudratchi', ijrochi: 'pudratchi', qabulQiluvchi: 'buyurtmachi',
    variantlar: [narxV('birlik', 'qatiy', 'smeta'), AVANS, tolovV('akt'), USHLAB, JARIMA],
    maydonlar: [{ kalit: 'obyektManzil', nom: 'Obyekt nomi va manzili', manba: 'shartnoma' }, { kalit: 'kafolatOy', nom: 'Kafolat muddati (oy)', tur: 'son' }],
    qabulAktNomi: 'АКТ ПРИЁМКИ ВЫПОЛНЕННЫХ РАБОТ',
    normalar: ['ГК РУз, глава «Подряд» (общие положения)', 'Трудовой кодекс Республики Узбекистан — разграничение с трудовым договором (проверить)'],
    yurist: ['Brigada yuridik shaxsmi, YaTTmi yoki jismoniy shaxslar — shartnoma shakli va soliq (daromad solig‘i, ijtimoiy soliq) tartibi', 'Fuqarolik-huquqiy shartnoma mehnat shartnomasi deb qayta tasniflanish xavfi', 'Mehnat muhofazasi bo‘yicha javobgarlik'],
    predmet: (y) => [`${y.r('pudratchi').im} (бригада) обязуется выполнить собственными силами работы: ${y.m('predmet')} на объекте: ${y.m('obyektManzil')}, по нарядам-заданиям ${y.r('buyurtmachi').rod}, а ${y.r('buyurtmachi').im} обязуется принять и оплатить выполненные работы.`],
    majburiyat: (y) => [
      ['pudratchi', ['выполнять работы по нарядам-заданиям, в соответствии с технологией и указаниями производителя работ;', 'соблюдать требования охраны труда и правила нахождения на объекте;', 'бережно относиться к переданным материалам и инструменту, отчитываться за их расход.']],
      ['buyurtmachi', ['обеспечить материалами, инструментом и фронт работ;', 'провести инструктаж по охране труда;', `принимать работы по нарядам и производить оплату ${y.r('pudratchi').dat}.`]],
    ],
    qabul: (y) => [`Выполненные работы принимаются по закрытым нарядам-заданиям и акту приёмки выполненных работ, подписанным ${y.r('buyurtmachi').tv} и ${y.r('pudratchi').tv}.`],
    kafolat: KAFOLAT_QURILISH,
  },

  loyihalash: {
    kalit: 'loyihalash', nom: 'Loyihalash', nomRu: 'ДОГОВОР НА ВЫПОЛНЕНИЕ ПРОЕКТНЫХ РАБОТ', soz: ['loyiha ishlari', 'loyihalash', 'проект'],
    sxemalar: [ikki('buyurtmachi', 'loyihachi', 'buyurtmachi', 'loyihachi', 'loyiha ishlari bahosi')],
    tolovchi: 'buyurtmachi', oluvchi: 'loyihachi', ijrochi: 'loyihachi', qabulQiluvchi: 'buyurtmachi',
    variantlar: [narxV('qatiy', 'smeta'), AVANS, tolovV('akt'), JARIMA],
    maydonlar: [{ kalit: 'obyektManzil', nom: 'Obyekt nomi va manzili', manba: 'shartnoma' }, { kalit: 'topshiriq', nom: 'Loyihalash topshirig‘i (raqam, sana)' }, { kalit: 'bosqich', nom: 'Loyiha bosqichi (P / RD)' }],
    qabulAktNomi: 'АКТ СДАЧИ-ПРИЁМКИ ПРОЕКТНОЙ ДОКУМЕНТАЦИИ',
    normalar: ['ГК РУз, глава «Подряд», параграф «Подряд на выполнение проектных и изыскательских работ»', 'Градостроительный кодекс Республики Узбекистан (экспертиза проектной документации)'],
    yurist: ['Mualliflik huquqi va loyihadan foydalanish huquqi', 'Ekspertiza izohlarini tuzatish muddati va bepulligi', 'Loyihachining mualliflik nazorati alohida shartnomami'],
    predmet: (y) => [`${y.r('loyihachi').im} обязуется по заданию на проектирование ${y.m('topshiriq')} разработать проектную документацию: ${y.m('predmet')} (стадия: ${y.m('bosqich')}) для объекта: ${y.m('obyektManzil')}, а ${y.r('buyurtmachi').im} обязуется принять и оплатить её.`],
    majburiyat: (y) => [
      ['loyihachi', ['разработать документацию в соответствии с заданием, нормами и исходными данными;', 'сопровождать документацию при экспертизе и безвозмездно устранять замечания экспертизы, относящиеся к её недостаткам;', `передать ${y.r('buyurtmachi').dat} документацию в согласованном количестве экземпляров и в электронном виде.`]],
      ['buyurtmachi', ['передать задание на проектирование и исходно-разрешительную документацию;', 'принять и оплатить выполненные работы.']],
    ],
    qabul: (y) => [`Передача документации оформляется актом сдачи-приёмки, подписанным сторонами. ${y.r('buyurtmachi').im} в течение 10 рабочих дней подписывает акт либо направляет мотивированные замечания.`],
  },

  texnik_nazorat: {
    kalit: 'texnik_nazorat', nom: 'Texnik nazorat', nomRu: 'ДОГОВОР НА ОКАЗАНИЕ УСЛУГ ТЕХНИЧЕСКОГО НАДЗОРА', soz: ['texnik nazorat', 'texnadzor', 'технадзор'],
    sxemalar: [
      ikki('buyurtmachi', 'texnadzor', 'buyurtmachi', 'texnadzor', 'nazorat xizmati haqi'),
      { kalit: '3_pudratchi', tomonSoni: 3, nom: 'Buyurtmachi – texnik nazorat – pudratchi', rollar: ['buyurtmachi', 'texnadzor', 'pudratchi'], imzolaydi: ['buyurtmachi', 'texnadzor', 'pudratchi'],
        tolovlar: [{ kim: 'buyurtmachi', kimga: 'texnadzor', izoh: 'nazorat xizmati haqi' }] },
    ],
    tolovchi: 'buyurtmachi', oluvchi: 'texnadzor', ijrochi: 'texnadzor', qabulQiluvchi: 'buyurtmachi',
    variantlar: [narxV('qatiy', 'birlik'), tolovV('oylik', 'akt'), JARIMA],
    maydonlar: [{ kalit: 'obyektManzil', nom: 'Obyekt nomi va manzili', manba: 'shartnoma' }, { kalit: 'pudratShartnoma', nom: 'Pudrat shartnomasi (raqam, sana)' }],
    qabulAktNomi: 'АКТ ОКАЗАННЫХ УСЛУГ',
    normalar: ['ГК РУз, глава «Возмездное оказание услуг»', 'Градостроительный кодекс Республики Узбекистан (технический надзор заказчика)', 'ШНК по организации строительного производства (редакцию проверить)'],
    yurist: ['Texnik nazorat mutaxassislarining attestatsiyasi talabi', 'Uch tomonli variantda nazoratchi ko‘rsatmalarining pudratchi uchun majburiyligi va ishni to‘xtatish huquqi'],
    predmet: (y) => [`${y.r('texnadzor').im} обязуется по заданию ${y.r('buyurtmachi').rod} оказать услуги технического надзора за строительством объекта: ${y.m('obyektManzil')}, выполняемым по договору подряда ${y.m('pudratShartnoma')}, а ${y.r('buyurtmachi').im} обязуется оплатить эти услуги.`],
    majburiyat: (y) => [
      ['texnadzor', ['контролировать соответствие объёмов, качества и сроков работ проекту, сметам и нормам;', 'участвовать в освидетельствовании скрытых работ и подписывать акты (АОСР);', 'проверять акты выполненных работ (Форма № 2) до их подписания Заказчиком;', `выдавать предписания и ежемесячно отчитываться ${y.r('buyurtmachi').dat}.`]],
      ['buyurtmachi', ['передать проектно-сметную документацию и договор подряда;', 'оплатить оказанные услуги.']],
    ],
    qabul: () => ['Оказание услуг за отчётный месяц подтверждается актом оказанных услуг и ежемесячным отчётом о техническом надзоре.'],
    uchTomon: (y) => [
      `${y.r('pudratchi').im} обязуется обеспечить представителям ${y.r('texnadzor').rod} беспрепятственный доступ на объект и ко всей исполнительной документации, предъявлять скрытые работы до их закрытия.`,
      `Предписания ${y.r('texnadzor').rod}, выданные в пределах полномочий, обязательны для ${y.r('pudratchi').rod}; при угрозе качеству или безопасности ${y.r('texnadzor').im} вправе приостановить соответствующие работы с немедленным уведомлением ${y.r('buyurtmachi').rod}.`,
      `Услуги ${y.r('texnadzor').rod} оплачивает ${y.r('buyurtmachi').im}; ${y.r('pudratchi').im} расходов по оплате технического надзора не несёт.`,
    ],
  },

  laboratoriya: {
    kalit: 'laboratoriya', nom: 'Laboratoriya sinovlari', nomRu: 'ДОГОВОР НА ПРОВЕДЕНИЕ ЛАБОРАТОРНЫХ ИСПЫТАНИЙ', soz: ['laboratoriya', 'лаборатор', 'sinov'],
    sxemalar: [
      ikki('buyurtmachi', 'laboratoriya', 'buyurtmachi', 'laboratoriya', 'sinov haqi'),
      { kalit: '3_pudratchi_tolaydi', tomonSoni: 3, nom: 'Buyurtmachi – pudratchi – laboratoriya (pudratchi to‘laydi, natija buyurtmachiga ham)', rollar: ['buyurtmachi', 'pudratchi', 'laboratoriya'], imzolaydi: ['buyurtmachi', 'pudratchi', 'laboratoriya'],
        tolovlar: [{ kim: 'pudratchi', kimga: 'laboratoriya', izoh: 'sinov haqi' }] },
    ],
    tolovchi: 'buyurtmachi', oluvchi: 'laboratoriya', ijrochi: 'laboratoriya', qabulQiluvchi: 'buyurtmachi',
    variantlar: [narxV('birlik', 'qatiy'), tolovV('akt', 'oldindan'), JARIMA],
    maydonlar: [{ kalit: 'obyektManzil', nom: 'Obyekt nomi va manzili', manba: 'shartnoma' }, { kalit: 'sinovlar', nom: 'Sinov turlari (beton, armatura, grunt…)', tur: 'kop' }, { kalit: 'attestat', nom: 'Laboratoriya akkreditatsiya attestati (raqam, muddat)' }],
    qabulAktNomi: 'АКТ ОКАЗАННЫХ УСЛУГ',
    normalar: ['ГК РУз, глава «Возмездное оказание услуг»', 'ШНК 3.01.01-22 и нормативные документы на методы испытаний', 'Требования к аккредитации испытательных лабораторий (проверить действующий порядок)'],
    yurist: ['Akkreditatsiya sohasi sinov turlarini qamrab olishi', 'Uch tomonli variantda natijaning buyurtmachi uchun yuridik kuchi va mustaqillik'],
    predmet: (y) => [`${y.r('laboratoriya').im} обязуется провести лабораторные испытания: ${y.m('sinovlar')} для объекта: ${y.m('obyektManzil')} и выдать протоколы испытаний, а ${y.sxema.tomonSoni === 3 ? y.r('pudratchi').im : y.r('buyurtmachi').im} обязуется оплатить эти услуги.`, `${y.r('laboratoriya').im} действует на основании аттестата аккредитации ${y.m('attestat')}.`],
    majburiyat: (y) => [
      ['laboratoriya', ['проводить отбор проб (образцов) и испытания по утверждённым методикам;', 'выдавать протоколы испытаний в согласованные сроки;', 'немедленно сообщать о несоответствии результатов требованиям нормативных документов.']],
      [y.sxema.tomonSoni === 3 ? 'pudratchi' : 'buyurtmachi', ['своевременно подавать заявки на испытания и обеспечивать доступ к местам отбора проб;', 'оплачивать оказанные услуги.']],
    ],
    qabul: () => ['Результатом услуг является протокол испытаний. Объём оказанных за период услуг подтверждается актом оказанных услуг с перечнем выданных протоколов.'],
    uchTomon: (y) => [
      `Протоколы испытаний выдаются одновременно ${y.r('pudratchi').dat} и ${y.r('buyurtmachi').dat} (его техническому надзору).`,
      `Услуги ${y.r('laboratoriya').rod} оплачивает ${y.r('pudratchi').im}; оплата не даёт ${y.r('pudratchi').dat} права влиять на результаты испытаний.`,
      `${y.r('buyurtmachi').im} вправе назначать контрольные испытания и присутствовать при отборе проб.`,
    ],
  },

  saqlash: {
    kalit: 'saqlash', nom: 'Saqlash (ombor)', nomRu: 'ДОГОВОР ХРАНЕНИЯ', soz: ['saqlash', 'ombor', 'хранени'],
    sxemalar: [ikki('topshiruvchi', 'saqlovchi', 'topshiruvchi', 'saqlovchi', 'saqlash haqi')],
    tolovchi: 'topshiruvchi', oluvchi: 'saqlovchi', ijrochi: 'saqlovchi', qabulQiluvchi: 'topshiruvchi',
    variantlar: [narxV('birlik', 'qatiy'), tolovV('oylik', 'oldindan'), JARIMA],
    maydonlar: [{ kalit: 'mulk', nom: 'Saqlanadigan mulk (nomi, miqdori)', tur: 'kop' }, { kalit: 'saqlashJoyi', nom: 'Saqlash joyi (manzil)' }],
    qabulAktNomi: 'АКТ ПРИЁМА-ПЕРЕДАЧИ ИМУЩЕСТВА НА ХРАНЕНИЕ',
    normalar: ['ГК РУз, глава «Хранение» (в том числе хранение на товарном складе)'],
    yurist: ['Yo‘qotish va shikastlanish uchun javobgarlik chegarasi', 'Ombor guvohnomasi / saqlash tilxati talabi'],
    predmet: (y) => [`${y.r('saqlovchi').im} обязуется хранить имущество, переданное ${y.r('topshiruvchi').tv}: ${y.m('mulk')}, по адресу: ${y.m('saqlashJoyi')}, и возвратить его в сохранности.`],
    majburiyat: (y) => [
      ['saqlovchi', ['обеспечить условия хранения, исключающие порчу и утрату имущества;', `выдавать имущество ${y.r('topshiruvchi').dat} по первому требованию;`, 'не пользоваться имуществом и не передавать его третьим лицам.']],
      ['topshiruvchi', ['передать имущество с документами, указывающими его свойства;', 'своевременно оплачивать хранение и забрать имущество по окончании срока.']],
    ],
    qabul: () => ['Приём имущества на хранение и его возврат оформляются актами приёма-передачи с указанием наименования, количества и состояния.'],
  },

  ijara: {
    kalit: 'ijara', nom: 'Ijara (bino, maydon, uskuna)', nomRu: 'ДОГОВОР АРЕНДЫ', soz: ['ijara', 'аренда'],
    sxemalar: [ikki('ijaraga_beruvchi', 'ijarachi', 'ijarachi', 'ijaraga_beruvchi', 'ijara haqi')],
    tolovchi: 'ijarachi', oluvchi: 'ijaraga_beruvchi', ijrochi: 'ijaraga_beruvchi', qabulQiluvchi: 'ijarachi',
    variantlar: [narxV('birlik', 'qatiy'), tolovV('oylik', 'oldindan'), JARIMA],
    maydonlar: [{ kalit: 'ijaraObyekt', nom: 'Ijara obyekti (bino / maydon, manzil, maydoni)', tur: 'kop' }, { kalit: 'maqsad', nom: 'Foydalanish maqsadi' }],
    qabulAktNomi: 'АКТ ПРИЁМА-ПЕРЕДАЧИ ИМУЩЕСТВА В АРЕНДУ',
    normalar: ['ГК РУз, глава «Аренда»'],
    yurist: ['Ko‘chmas mulk ijarasi davlat ro‘yxatidan o‘tkazilishi (muddatga qarab)', 'Ijaraga beruvchining mulk huquqi hujjati', 'Ijara haqini qayta ko‘rib chiqish tartibi'],
    predmet: (y) => [`${y.r('ijaraga_beruvchi').im} передаёт ${y.r('ijarachi').dat} за плату во временное владение и пользование: ${y.m('ijaraObyekt')} для использования в целях: ${y.m('maqsad')}.`],
    majburiyat: (y) => [
      ['ijaraga_beruvchi', ['передать имущество в состоянии, пригодном для использования по назначению;', 'производить капитальный ремонт, если иное не согласовано сторонами.']],
      ['ijarachi', ['использовать имущество по назначению и поддерживать его в исправном состоянии;', `своевременно вносить арендную плату ${y.r('ijaraga_beruvchi').dat};`, 'возвратить имущество по окончании срока аренды с учётом нормального износа.']],
    ],
    qabul: () => ['Передача имущества в аренду и его возврат оформляются актами приёма-передачи с указанием состояния имущества.'],
  },

  agentlik: {
    kalit: 'agentlik', nom: 'Agentlik', nomRu: 'АГЕНТСКИЙ ДОГОВОР', soz: ['agent', 'агент'],
    sxemalar: [ikki('principal', 'agent', 'principal', 'agent', 'agent mukofoti')],
    tolovchi: 'principal', oluvchi: 'agent', ijrochi: 'agent', qabulQiluvchi: 'principal',
    variantlar: [narxV('foiz', 'qatiy'), tolovV('akt'), JARIMA],
    maydonlar: [{ kalit: 'topshiriq', nom: 'Agent topshirig‘i (qanday amallar, qaysi hududda)', tur: 'kop' }],
    qabulAktNomi: 'ОТЧЁТ АГЕНТА',
    normalar: ['ГК РУз, главы «Поручение» и «Комиссия» (наличие отдельных норм об агентировании — проверить)'],
    yurist: ['Agent o‘z nomidanmi yoki principal nomidan ish yuritadi — ishonchnoma kerakmi', 'Agent hisobotini tasdiqlash muddati va e’tiroz tartibi', 'QQS: mukofotga QQS va ESF tartibi'],
    predmet: (y) => [`${y.r('agent').im} обязуется за вознаграждение совершать по поручению ${y.r('principal').rod} следующие действия: ${y.m('topshiriq')}, а ${y.r('principal').im} обязуется выплатить ${y.r('agent').dat} вознаграждение.`],
    majburiyat: (y) => [
      ['agent', ['исполнять поручение добросовестно и в интересах Принципала;', `предоставлять ${y.r('principal').dat} отчёт агента с приложением подтверждающих документов;`, 'передавать Принципалу всё полученное по сделкам.']],
      ['principal', ['выдать необходимые доверенности и документы;', 'рассмотреть отчёт агента и выплатить вознаграждение.']],
    ],
    qabul: (y) => [`${y.r('principal').im} в течение 5 рабочих дней рассматривает отчёт агента и подписывает его либо направляет возражения. Отчёт, по которому возражения не направлены, считается принятым.`],
  },

  komissiya: {
    kalit: 'komissiya', nom: 'Komissiya', nomRu: 'ДОГОВОР КОМИССИИ', soz: ['komissiya', 'комисси'],
    sxemalar: [ikki('komitent', 'komissioner', 'komitent', 'komissioner', 'komissiya mukofoti')],
    tolovchi: 'komitent', oluvchi: 'komissioner', ijrochi: 'komissioner', qabulQiluvchi: 'komitent',
    variantlar: [narxV('foiz', 'qatiy'), tolovV('akt'), JARIMA],
    maydonlar: [{ kalit: 'topshiriq', nom: 'Komissiya topshirig‘i (nimani sotish / sotib olish)', tur: 'kop' }],
    qabulAktNomi: 'ОТЧЁТ КОМИССИОНЕРА',
    normalar: ['ГК РУз, глава «Комиссия»'],
    yurist: ['Komissioner o‘z nomidan tuzgan bitimlar bo‘yicha javobgarlik (delkreder)', 'Mol-mulk komitent mulki bo‘lib qolishi va hisobini yuritish', 'QQS va ESF: komissiya bitimlarining soliq tartibi'],
    predmet: (y) => [`${y.r('komissioner').im} обязуется по поручению ${y.r('komitent').rod} за вознаграждение совершить от своего имени, но за счёт ${y.r('komitent').rod} сделки: ${y.m('topshiriq')}.`],
    majburiyat: (y) => [
      ['komissioner', ['совершать сделки на условиях, наиболее выгодных для Комитента;', `представлять ${y.r('komitent').dat} отчёт комиссионера и передавать всё исполненное по сделкам.`]],
      ['komitent', ['передать имущество и документы, необходимые для исполнения поручения;', 'принять отчёт и уплатить комиссионное вознаграждение.']],
    ],
    qabul: (y) => [`${y.r('komitent').im} рассматривает отчёт комиссионера в течение 5 рабочих дней и подписывает его либо направляет возражения.`],
  },
};

export const SHARTNOMA_TUR_KALITLARI = Object.keys(SHARTNOMA_TURLARI) as ShartnomaTurKalit[];

/** Sxemaga tegishli variant guruhlari («Tashish haqi» — faqat tashuvchi bor sxemada). */
export function amaldagiVariantlar(tur: ShartnomaTurKalit, sxema: Sxema): VariantTavsif[] {
  return SHARTNOMA_TURLARI[tur].variantlar.filter((g) => g.guruh !== 'tashuv' || sxema.rollar.includes('tashuvchi'));
}

/** Tanlangan qiymat (yo'q yoki noto'g'ri bo'lsa — guruhning birinchisi). */
export function variantQiymati(g: VariantTavsif, v: VariantTanlov): string {
  const k = v[g.guruh];
  return k && g.qiymatlar.some((q) => q.kalit === k) ? k : g.qiymatlar[0].kalit;
}

/** Shartnoma uchun so'raladigan barcha maydonlar (umumiy + tur + tanlangan variantlarniki), takrorsiz. */
export function soraladiganMaydonlar(tur: ShartnomaTurKalit, sxema: Sxema, v: VariantTanlov): Maydon[] {
  const t = SHARTNOMA_TURLARI[tur];
  const qosh = amaldagiVariantlar(tur, sxema).flatMap((g) => g.qiymatlar.find((q) => q.kalit === variantQiymati(g, v))?.maydonlar ?? []);
  const out: Maydon[] = [];
  const bor = new Set<string>();
  for (const m of [...UMUMIY_MAYDONLAR, ...t.maydonlar, ...qosh.map((k) => VARIANT_MAYDONLARI[k])]) if (m && !bor.has(m.kalit)) { bor.add(m.kalit); out.push(m); }
  return out;
}

/** Variantlarning sukut tanlovi: har guruhning birinchi qiymati. */
export function sukutVariant(tur: ShartnomaTurKalit): VariantTanlov {
  const v: VariantTanlov = {};
  for (const g of SHARTNOMA_TURLARI[tur].variantlar) v[g.guruh] = g.qiymatlar[0].kalit;
  return v;
}

/**
 * Shartnoma liniyasidagi erkin «Turi» matnidan katalog turini taxmin qiladi: ENG UZUN mos kalit so'z yutadi
 * («Subpudrat» → subpudrat, «pudrat» emas). Topilmasa null — foydalanuvchi o'zi tanlaydi.
 */
export function turTaxmin(matn: string | null | undefined): ShartnomaTurKalit | null {
  const s = (matn ?? '').trim().toLocaleLowerCase('ru');
  if (!s) return null;
  let eng: { k: ShartnomaTurKalit; n: number } | null = null;
  for (const k of SHARTNOMA_TUR_KALITLARI) {
    for (const w of SHARTNOMA_TURLARI[k].soz) {
      const lw = w.toLocaleLowerCase('ru');
      if (s.includes(lw) && (!eng || lw.length > eng.n)) eng = { k, n: lw.length };
    }
  }
  return eng?.k ?? null;
}
