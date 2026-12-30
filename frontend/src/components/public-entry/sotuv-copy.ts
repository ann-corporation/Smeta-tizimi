/**
 * Ochiq saytning sotuv matni (reklama uchun tayyorlash): hero sarlavha, 3 foyda, «kimlar uchun» va pastki qism (footer).
 * Har matn [o'zbek lotin, rus, ingliz] — public-entry `local()` shakli (o'zbek kirill avtomatik).
 * Statik /ru sahifasi (scripts/sayt-yigish.mjs) ham SHU fayldan oladi — landing va /ru bir xil bo'lib qoladi.
 */
export type SotuvMatn = readonly [string, string, string];

export const sotuvCopy = {
  /** Bosh va'da BITTA (2026-12-31): yangi odam birinchi ekranda nima olishini biladi — Excel smetadan F-2. */
  headline: ['Excel smetangizdan F-2 tayyorlang.', 'Готовьте Ф-2 из своей сметы в Excel.', 'Turn your Excel estimate into an F-2 act.'] as SotuvMatn,
  headlineIzoh: ['Smetani yuklang, hajmlarni kiriting, aktni oling.', 'Загрузите смету, введите объёмы, получите акт.', 'Upload the estimate, enter quantities, get the act.'] as SotuvMatn,
  benefits: [
    { title: ['Smeta importi — daqiqalarda', 'Импорт сметы — за минуты', 'Estimate import in minutes'] as SotuvMatn,
      detail: ['Excel smetangizni yuklang — tizim bo‘lim, ish va resurslarni o‘zi taniydi.', 'Загрузите смету из Excel — система сама распознает разделы, работы и ресурсы.', 'Upload your Excel estimate — the system recognises sections, works and resources itself.'] as SotuvMatn },
    { title: ['Hajmni yozing, F-2 hisoblanadi', 'Введите объём — Ф-2 посчитается', 'Enter quantities, the F-2 is calculated'] as SotuvMatn,
      detail: ['Resurslar, ustama va QQS smetangizdan olinadi; har raqamning manbasi ko‘rinadi.', 'Ресурсы, начисления и НДС берутся из вашей сметы; у каждого числа виден источник.', 'Resources, markups and VAT come from your estimate; every number shows its source.'] as SotuvMatn },
    { title: ['Hammasi — bitta suhbatda', 'Всё — в одном чате', 'Everything in one chat'] as SotuvMatn,
      detail: ['Smeta, fakt, ombor va hujjatlar bitta suhbat oynasida: yozing — tizim bajaradi.', 'Смета, факт, склад и документы в одном окне чата: напишите — система выполнит.', 'Estimate, progress, warehouse and documents in one chat: write it — the system does it.'] as SotuvMatn },
  ],
  audienceTitle: ['Kimlar uchun', 'Для кого', 'Who it is for'] as SotuvMatn,
  audience: [
    { title: ['PTO va smeta muhandislari', 'Инженеры ПТО и сметчики', 'PTO and estimating engineers'] as SotuvMatn,
      detail: ['Smeta, F-2 va nakopitelniy qo‘lda emas — tizimda.', 'Смета, Ф-2 и накопительная — не вручную, а в системе.', 'Estimate, F-2 and cumulative statements — in the system, not by hand.'] as SotuvMatn },
    { title: ['Pudratchi va kompaniya rahbarlari', 'Подрядчики и руководители компаний', 'Contractors and company owners'] as SotuvMatn,
      detail: ['Obyekt, foyda va to‘lovlar bitta ko‘rinishda.', 'Объект, прибыль и платежи — в одном обзоре.', 'Site, profit and payments in a single view.'] as SotuvMatn },
    { title: ['Prorablar va omborchilar', 'Прорабы и кладовщики', 'Site managers and storekeepers'] as SotuvMatn,
      detail: ['Fakt va ombor harakatini telefondan kiriting.', 'Вносите факт и движение склада с телефона.', 'Enter progress and warehouse movements from your phone.'] as SotuvMatn },
  ],
  footer: {
    contacts: ['Aloqa', 'Контакты', 'Contact'] as SotuvMatn,
    docs: ['Hujjatlar', 'Документы', 'Documents'] as SotuvMatn,
    oferta: ['Oferta', 'Оферта', 'Public offer'] as SotuvMatn,
    shartlar: ['Foydalanish shartlari', 'Условия использования', 'Terms of use'] as SotuvMatn,
    maxfiylik: ['Maxfiylik siyosati', 'Политика конфиденциальности', 'Privacy policy'] as SotuvMatn,
    narx: ['Narxlar', 'Цены', 'Pricing'] as SotuvMatn,
    demo: ['Demo so‘rash', 'Запросить демо', 'Request a demo'] as SotuvMatn,
  },
} as const;
