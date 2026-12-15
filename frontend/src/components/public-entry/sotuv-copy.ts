/**
 * Ochiq saytning sotuv matni (reklama uchun tayyorlash): hero sarlavha, 3 foyda, «kimlar uchun» va pastki qism (footer).
 * Har matn [o'zbek lotin, rus, ingliz] — public-entry `local()` shakli (o'zbek kirill avtomatik).
 * Statik /ru sahifasi (scripts/sayt-yigish.mjs) ham SHU fayldan oladi — landing va /ru bir xil bo'lib qoladi.
 */
export type SotuvMatn = readonly [string, string, string];

export const sotuvCopy = {
  headline: ['Smetani daqiqalarda ishga tushiring.', 'Запустите смету за минуты.', 'Get your estimate running in minutes.'] as SotuvMatn,
  benefits: [
    { title: ['Smeta importi — daqiqalarda', 'Импорт сметы — за минуты', 'Estimate import in minutes'] as SotuvMatn,
      detail: ['Excel smetangizni yuklang — tizim bo‘lim, ish va resurslarni o‘zi taniydi.', 'Загрузите смету из Excel — система сама распознает разделы, работы и ресурсы.', 'Upload your Excel estimate — the system recognises sections, works and resources itself.'] as SotuvMatn },
    { title: ['F-2 — bir bosishda', 'Ф-2 — в один клик', 'F-2 in one click'] as SotuvMatn,
      detail: ['Bajarilgan ishlar aktini fakt asosida tayyorlang; har raqamning manbasi ko‘rinadi.', 'Готовьте акт выполненных работ по факту; у каждого числа виден источник.', 'Prepare the completion act from progress data; every number shows its source.'] as SotuvMatn },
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
