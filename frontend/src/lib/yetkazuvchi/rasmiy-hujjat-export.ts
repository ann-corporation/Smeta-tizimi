/**
 * «Счёт на оплату» va «Товарная накладная» shakllarining RASMIY matni. Rasmiy hujjat ruscha yoziladi va interfeys tiliga
 * tarjima qilinmaydi (qorovul.test.ts: «rasmiy hujjat generatorlari (lib/*-export) hisobga olinmaydi»).
 */
export const RH = {
  namuna: 'ОБРАЗЕЦ (намуна)',
  hisob: 'Счёт на оплату',
  hisobDastlabki: 'Предварительный счёт на оплату',
  yukxati: 'Товарная накладная',
  ot: 'от',
  bank: 'Банк получателя',
  mfo: 'МФО',
  raschet: 'Расчётный счёт',
  inn: 'ИНН (СТИР)',
  tel: 'тел.',
  postavshik: 'Поставщик:',
  pokupatel: 'Покупатель:',
  osnovanie: 'Основание:',
  zakaz: 'заказ №',
  otpravitel: 'Грузоотправитель:',
  poluchatel: 'Грузополучатель:',
  adres: 'Адрес доставки:',
  transport: 'Транспорт (гос. номер):',
  voditel: 'Водитель (Ф.И.О.):',
  ustun: ['№', 'Наименование', 'Ед.', 'Кол-во', 'Цена без НДС', 'Сумма без НДС'],
  ustunQqsli: ['№', 'Наименование', 'Ед.', 'Кол-во', 'Цена с НДС', 'Сумма с НДС'],
  neUkazano: 'не указано',
  itogoBez: 'Итого без НДС:',
  nds: 'НДС',
  vsegoS: 'Всего с НДС:',
  dostavka: 'Доставка (отдельно):',
  sum: 'сум',
  primechanie: 'Примечание:',
  uslovia: 'Условия оплаты:',
  imzoHisob: ['Руководитель (подпись)', 'Главный бухгалтер (подпись)'],
  imzoYuk: ['Отпустил (Ф.И.О., подпись)', 'Получил (Ф.И.О., подпись)'],
  sverka: 'Акт сверки взаимных расчётов',
  sverkaUstun: ['№', 'Дата', 'Документ', 'Принято с НДС', 'Доставка (отдельно)'],
  sverkaMejdu: 'Между:',
  sverkaI: 'и',
  sverkaNa: 'по состоянию на',
  itogoPrinyato: 'Итого принято с НДС:',
  oplacheno: 'Оплачено (по данным покупателя):',
  saldo: 'Задолженность покупателя:',
  imzoSverka: ['От поставщика (Ф.И.О., подпись)', 'От покупателя (Ф.И.О., подпись)'],
} as const;

/** Valyuta yozuvi: so'm — «сум», boshqasi — kodi; o'qilmagan bo'lsa bo'sh (taxmin qilinmaydi). */
export const rhValyuta = (v: string | null | undefined) => (!v ? '' : v === 'UZS' ? RH.sum : v);
