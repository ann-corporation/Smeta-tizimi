/**
 * «Счёт на оплату» va «Товарная накладная» shakllarining RASMIY matni. Rasmiy hujjat ruscha yoziladi va interfeys tiliga
 * tarjima qilinmaydi (qorovul.test.ts: «rasmiy hujjat generatorlari (lib/*-export) hisobga olinmaydi»).
 */
export const RH = {
  namuna: 'ОБРАЗЕЦ (намуна)',
  hisob: 'Счёт на оплату',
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
  neUkazano: 'не указано',
  itogoBez: 'Итого без НДС:',
  nds: 'НДС',
  vsegoS: 'Всего с НДС:',
  dostavka: 'Доставка (отдельно):',
  sum: 'сум',
  uslovia: 'Условия оплаты:',
  imzoHisob: ['Руководитель (подпись)', 'Главный бухгалтер (подпись)'],
  imzoYuk: ['Отпустил (Ф.И.О., подпись)', 'Получил (Ф.И.О., подпись)'],
} as const;
