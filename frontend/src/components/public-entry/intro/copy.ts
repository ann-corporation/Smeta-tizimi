import type { EntryCopy } from '../product-scope';
import { BONUS_TOKEN, sonFormat } from '../narxlar';

/**
 * Public intro story copy (uz · ru · en). Uzbek Cyrillic is produced by t() transliteration at render time.
 * Every figure on the intro is an explicitly labelled SAMPLE ("namuna"), never customer data.
 */
export const introCopy = {
  accent: ['Smetadan to‘lovgacha — bitta tirik zanjir.', 'От сметы до оплаты — одна живая цепочка.', 'From estimate to payment — one living chain.'],
  lead: ['Excel’dagi smetangizni yuklang yoki ishni so‘z bilan yozing. QURAI uni tuzilgan, tekshiriladigan hujjatga aylantiradi: fakt, F2, nakopitelniy, F3 va to‘lov bir-biriga bog‘lanadi — har raqamning manbasi ko‘rinib turadi.', 'Загрузите смету из Excel или опишите работу словами. QURAI превратит её в структурированный проверяемый документ: факт, Ф2, накопительная, Ф3 и оплата связаны между собой — у каждого числа виден источник.', 'Upload your Excel estimate or describe the work in words. QURAI turns it into a structured, verifiable document: progress, F2, cumulative, F3 and payment stay linked — every number shows its source.'],
  free: [`Bepul: ${sonFormat(BONUS_TOKEN)} token`, `Бесплатно: ${sonFormat(BONUS_TOKEN)} токенов`, `Free: ${sonFormat(BONUS_TOKEN)} tokens`],
  scrollHint: ['Pastga aylantiring — Excel jonlanadi', 'Прокрутите — Excel оживёт', 'Scroll — watch the Excel come alive'],
  sample: ['namuna', 'пример', 'sample'],
  viewExcel: ['Excel fayl', 'Файл Excel', 'Excel file'],
  viewLive: ['Tirik smeta', 'Живая смета', 'Living estimate'],
  viewSwitch: ['Ko‘rinishni almashtirish', 'Переключить вид', 'Switch view'],
  sheetName: ['smeta_02-01_fundament.xlsx', 'smeta_02-01_fundament.xlsx', 'smeta_02-01_foundation.xlsx'],
  sheetTitle: ['Lokal resurs vedomosti № 02-01 · Fundament', 'Локальная ресурсная ведомость № 02-01 · Фундамент', 'Local resource statement No. 02-01 · Foundation'],
  stage1: ['Siz yuborgan Excel: aralash qatorlar, birlashgan kataklar, #REF!', 'Ваш Excel: вперемешку строки, объединённые ячейки, #REF!', 'Your Excel: mixed rows, merged cells, #REF!'],
  stage2: ['Tizim tuzilmani taniydi: bo‘lim → ish → resurs', 'Система распознаёт структуру: раздел → работа → ресурс', 'Structure recognised: section → work → resource'],
  stage3: ['Natija: kategoriyalari, bajarilishi va ogohlantirishlari bor tirik hujjat', 'Итог: живой документ с категориями, выполнением и предупреждениями', 'Result: a living document with categories, progress and warnings'],
  works: ['ish', 'работ', 'works'],
  sections: ['bo‘lim', 'раздела', 'sections'],
  warning: ['ogohlantirish', 'предупреждение', 'warning'],
  noSource: ['manba yo‘q — 0 emas', 'нет источника — не 0', 'no source — not 0'],
  done: ['Bajarildi', 'Выполнено', 'Completed'],
  legend: ['ЧЕЛ — mehnat · МАШ — texnika · МАТ — material · ОБ — uskuna', 'ЧЕЛ — труд · МАШ — машины · МАТ — материалы · ОБ — оборудование', 'ЧЕЛ — labour · МАШ — machinery · МАТ — materials · ОБ — equipment'],

  chainEyebrow: ['Bitta qator hikoyasi', 'История одной строки', 'The story of one line'],
  chainTitle: ['Bitta hajm butun zanjirdan o‘tadi.', 'Один объём проходит всю цепочку.', 'One quantity travels the whole chain.'],
  chainNote: ['«Lentali temirbeton fundament, 120 m³» smetadan to‘lovgacha qanday yo‘l bosishini kuzating. Har bosqich oldingisidan oladi — qayta kiritish yo‘q.', 'Проследите, как «ленточный ж/б фундамент, 120 м³» проходит путь от сметы до оплаты. Каждый этап берёт данные из предыдущего — без повторного ввода.', 'Follow “strip RC foundation, 120 m³” from estimate to payment. Each stage takes its data from the previous one — nothing is typed twice.'],
  rowName: ['Lentali temirbeton fundament', 'Ленточный ж/б фундамент', 'Strip RC foundation'],
  approved: ['TASDIQLANGAN', 'УТВЕРЖДЁН', 'APPROVED'],
  frozen: ['Muzlatildi: tarix qayta hisoblanmaydi', 'Заморожен: история не пересчитывается', 'Frozen: history is never recalculated'],
  withMarkup: ['ustamali', 'с начислениями', 'with markup'],
  withoutMarkup: ['ustamasiz', 'без начислений', 'without markup'],
  paid: ['To‘langan', 'Оплачено', 'Paid'],
  due: ['Qoldiq', 'Остаток', 'Outstanding'],
  octDays: ['Oktyabr · 8 ish kuni', 'Октябрь · 8 рабочих дней', 'October · 8 working days'],
  prevActs: ['Avvalgi aktlar', 'Предыдущие акты', 'Previous acts'],
  thisAct: ['Shu akt', 'Этот акт', 'This act'],
  invoice: ['Hisob-faktura', 'Счёт-фактура', 'Invoice'],
  ofEstimate: ['smetadan', 'от сметы', 'of estimate'],
  sum: ['so‘m', 'сум', 'UZS'],
  approvalPath: ['Qoralama → Yuborilgan → Tekshirilgan → Tasdiqlangan', 'Черновик → Отправлен → Проверен → Утверждён', 'Draft → Submitted → Checked → Approved'],
  statusDraft: ['Qoralama', 'Черновик', 'Draft'],
  statusSent: ['Yuborilgan', 'Отправлен', 'Submitted'],
  statusChecked: ['Tekshirilgan', 'Проверен', 'Checked'],
  statusApproved: ['Tasdiqlangan', 'Утверждён', 'Approved'],

  f2Eyebrow: ['F2 anatomiyasi', 'Анатомия Ф2', 'Anatomy of an F2'],
  f2Title: ['Bir qarashda tushunarli F2.', 'Ф2, понятная с первого взгляда.', 'An F2 you understand at a glance.'],
  f2Note: ['Har F2 qatori smetaga nisbatan o‘lchanadi: avval qancha tasdiqlangan, shu aktda qancha, qancha qoldi. Smetadan oshgan hajm darhol ajralib turadi.', 'Каждая строка Ф2 измеряется относительно сметы: сколько принято ранее, сколько в этом акте, сколько осталось. Превышение сметы сразу видно.', 'Every F2 line is measured against the estimate: what was certified before, what this act adds, what remains. Anything over the estimate stands out immediately.'],
  colCode: ['Shifr', 'Шифр', 'Code'],
  colWork: ['Ish nomi', 'Наименование', 'Work'],
  colEstimate: ['Smeta', 'Смета', 'Estimate'],
  colPrev: ['Avval', 'Ранее', 'Before'],
  colAct: ['Shu akt', 'Этот акт', 'This act'],
  colLeft: ['Qoldiq', 'Остаток', 'Remaining'],
  colSum: ['Summa', 'Сумма', 'Amount'],
  overLimit: ['Smetadan oshdi', 'Превышение сметы', 'Over the estimate'],
  rebar: ['Armatura o‘rnatish', 'Установка арматуры', 'Rebar installation'],
  a1: ['100% chizig‘i — smeta hajmi. Hammasi shunga nisbatan o‘lchanadi.', 'Линия 100% — объём сметы. Всё измеряется относительно неё.', 'The 100% line is the estimate quantity. Everything is measured against it.'],
  a2: ['Avvalgi tasdiqlangan aktlar — muzlagan tarix, o‘zgarmaydi.', 'Ранее утверждённые акты — замороженная история, не меняется.', 'Previously approved acts are frozen history; they never change.'],
  a3: ['Shu akt hajmi faktning qoldig‘idan tayyorlanadi.', 'Объём этого акта готовится из остатка факта.', 'This act’s quantity is prepared from the remaining progress.'],
  a4: ['Smetadan oshgan hajm qizil bilan belgilanadi — tekshiruvchi uni o‘tkazib yubormaydi.', 'Превышение сметы подсвечено красным — проверяющий его не пропустит.', 'Quantities above the estimate are flagged red so reviewers cannot miss them.'],
  a5: ['Har summa ikki ko‘rinishda: ustamasiz va ustamali.', 'Каждая сумма в двух видах: без начислений и с начислениями.', 'Every amount in two forms: without and with markup.'],

  aiEyebrow: ['Smeta qayerdan keladi?', 'Откуда берётся смета?', 'Where does the estimate come from?'],
  aiTitle: ['Excel’dan import yoki oddiy so‘z bilan.', 'Импорт из Excel или простыми словами.', 'Import from Excel or plain words.'],
  aiNote: ['Mavjud LRV/RES faylingizni yuklang — tuzilma tahlil qilinadi. Yoki «Smetachi» AI’ga ishni yozing: u normani katalogdan topadi, siz tekshirib qabul qilasiz.', 'Загрузите готовый файл ЛРВ/РЕС — структура будет разобрана. Или опишите работу AI «Сметчику»: он найдёт норму в каталоге, вы проверите и примете.', 'Upload your existing LRV/RES file and its structure is parsed. Or tell the “Smetachi” AI about the work: it finds the norm in the catalogue; you review and accept.'],
  aiPrompt: ['«Fundament ostiga 10 sm beton tayyorlov, 28,8 m³»', '«Бетонная подготовка под фундамент 10 см, 28,8 м³»', '“10 cm concrete blinding under the foundation, 28.8 m³”'],
  aiFound: ['Norma topildi', 'Норма найдена', 'Norm found'],

  rolesEyebrow: ['Har kimga o‘z ekrani', 'Каждому — свой экран', 'A screen for every role'],
  workspaces: ['Ish joylarim: kompaniyalar orasida bir bosishda o‘ting, jamoani havola orqali taklif qiling.', 'Мои рабочие места: переключайтесь между компаниями в один клик, приглашайте команду по ссылке.', 'My workspaces: switch companies in one click and invite your team with a link.'],
  languages: ['4 til: o‘zbek (lotin va kirill), rus, ingliz.', '4 языка: узбекский (латиница и кириллица), русский, английский.', '4 languages: Uzbek (Latin and Cyrillic), Russian, English.'],

  trustEyebrow: ['Ishonch qoidalari', 'Правила доверия', 'Trust rules'],
  trustTitle: ['Raqamlar sizni aldamaydi.', 'Числа вас не обманут.', 'Numbers that don’t lie to you.'],
  tEstimatePrice: ['Smeta narxi', 'Сметная цена', 'Estimate price'],
  tF2Price: ['F2 narxi', 'Цена Ф2', 'F2 price'],
  tBuyPrice: ['Xarid narxi', 'Цена закупки', 'Purchase price'],
  tAugust: ['Avgust F2', 'Ф2 август', 'August F2'],
  tNewPrice: ['Yangi smeta narxi', 'Новая сметная цена', 'New estimate price'],
  tUnchanged: ['o‘zgarmaydi', 'не меняется', 'unchanged'],
  tTrace: ['F2 · oktyabr → 14-qator → fakt 12.10 → smeta 02-01', 'Ф2 · октябрь → строка 14 → факт 12.10 → смета 02-01', 'F2 · October → line 14 → progress 12.10 → estimate 02-01'],

  screensEyebrow: ['Ichkarida', 'Внутри', 'Inside'],

  tourLabel: ['QURAI ichidan jonli sayohat: haqiqiy ekranlar', 'Живой тур по QURAI: реальные экраны', 'A live tour of QURAI: real screens'],
  tourRole: ['ekranlar sayohati', 'тур по экранам', 'screen tour'],
  tourLive: ['jonli tizim', 'живая система', 'live system'],
  tourFlow: ['Smetadan tomonlargacha zanjir', 'Цепочка от сметы до сторон', 'Chain from estimate to parties'],
  tourPause: ['Sayohatni to‘xtatish', 'Остановить тур', 'Pause the tour'],
  tourPlay: ['Sayohatni davom ettirish', 'Продолжить тур', 'Resume the tour'],

  netEyebrow: ['Tomonlar tarmog‘i', 'Сеть сторон', 'The party network'],
  netTitle: ['Obyektdagi har bir tomon — bitta tarmoqda.', 'Все стороны объекта — в одной сети.', 'Every party on site — in one network.'],
  netNote: ['Buyurtmachi, texnadzor, loyihachi, laboratoriya, yetkazuvchi va subpudratchi bir obyektda ishlaydi: hujjat kimdan kimga o‘tgani, kim imzolagani va nima kutilayotgani suhbatday ko‘rinib turadi.', 'Заказчик, технадзор, проектировщик, лаборатория, поставщик и субподрядчик работают в одном объекте: кто кому передал документ, кто подписал и чего ждут — видно как в переписке.', 'Client, technical supervisor, designer, lab, supplier and subcontractor work in one project: who handed which document to whom, who signed and what is pending reads like a conversation.'],
  netHub: ['Bosh pudratchi', 'Генподрядчик', 'General contractor'],
  netAria: ['Tomonlar tarmog‘i: bosh pudratchi markazda, atrofida buyurtmachi, texnadzor, loyihachi, laboratoriya, yetkazuvchi, subpudratchi, bank, sug‘urta, inspeksiya va ekspertiza; ular o‘rtasida F-2, AOSR, to‘lov va boshqa hujjatlar harakatlanadi.', 'Сеть сторон: генподрядчик в центре, вокруг заказчик, технадзор, проектировщик, лаборатория, поставщик, субподрядчик, банк, страховая, инспекция и экспертиза; между ними движутся Ф-2, АОСР, платежи и другие документы.', 'Party network: the general contractor in the centre, surrounded by client, technical supervisor, designer, lab, supplier, subcontractor, bank, insurer, inspectorate and expert review; F-2, AOSR, payments and other documents move between them.'],


  stickyStart: ['Bepul boshlash', 'Начать бесплатно', 'Start free'],
} satisfies Record<string, EntryCopy>;

export type IntroKey = keyof typeof introCopy;
