/**
 * lib/hse/katalog.ts — mehnat muhofazasi tanlov ro'yxatlari (sof ma'lumot). KODLAR migratsiya 20270212014300 bilan BIR XIL
 * (`_t2_hse_*_v1` funksiyalari; katalog.test.ts SQL faylini o'qib solishtiradi).
 * Ruscha nomlar — rasmiy hujjat uchun; o'zbekcha `t()` kaliti; inglizcha — qidiruv uchun.
 *
 * DIQQAT (mutaxassis tekshiradi): СИЗ kiyish muddatlari — qurilish kasblari uchun keng tarqalgan namunaviy me'yorlar (oy);
 * korxona o'z me'yorlari (kasb bo'yicha) bilan almashtirishi mumkin — har berishda muddat o'zgartiriladi. `null` — «до износа» (sana yo'q).
 * Ish turi bo'yicha talab qilinadigan guvohnomalar va xavfsizlik choralari — tavsiya ro'yxati; naryadni beruvchi to'ldiradi va tahrirlaydi.
 */
import type { TanlovBandi as TanlovElement, TanlovGuruhi as TanlovGuruh, TanlovManba } from '../tanlov/manba';

export type IshTuri =
  | 'balandlik' | 'olovli' | 'qazish' | 'yuk_kotarish' | 'yopiq_joy' | 'elektr' | 'lep_zona' | 'gaz_xavfli' | 'demontaj' | 'bosim_sinov' | 'boshqa';
export type GuvohnomaTuri =
  | 'mm_bilim' | 'tibbiy' | 'elektr_guruh' | 'balandlik' | 'yongin_minimum' | 'yopiq_makon' | 'stropalchi' | 'kran_operator' | 'payvandchi'
  | 'gaz_kesuvchi' | 'ekskavator' | 'traktor' | 'haydovchi' | 'bosim_idish' | 'birinchi_yordam' | 'havoza';
export type HodisaTuri = 'baxtsiz' | 'yaqin_xavf' | 'mikrotravma';
export type Ogirlik = 'yengil' | 'ogir' | 'olim' | 'guruhli';

type Nom = { uz: string; ru: string; en: string };
export type Chora = { kod: string; uz: string; ru: string };
export type IshTuriTavsif = Nom & { kod: IshTuri; xavf: string; talab: readonly (readonly string[])[]; choralar: readonly Chora[] };

const MAQSADLI: Chora = { kod: 'maqsadli', uz: 'Brigadaga maqsadli instruktaj o‘tkazildi', ru: 'Членам бригады проведён целевой инструктаж' };
const ASOS: readonly (readonly string[])[] = [['tibbiy'], ['mm_bilim']];

export const ISH_TURLARI: readonly IshTuriTavsif[] = [
  { kod: 'balandlik', uz: 'Balandlikda ishlar', ru: 'Работы на высоте', en: 'Work at height', xavf: 'Падение работника с высоты; падение предметов и инструмента',
    talab: [...ASOS, ['balandlik']], choralar: [
      { kod: 'tosiq', uz: 'To‘siqlar va saqlovchi tizimlar o‘rnatilgan', ru: 'Установлены ограждения и страховочные системы' },
      { kod: 'anker', uz: 'Anker nuqtalari tekshirilgan', ru: 'Анкерные устройства проверены' },
      { kod: 'privyaz', uz: 'Saqlovchi kamarlar ko‘zdan kechirilgan', ru: 'Страховочные привязи осмотрены перед выдачей' },
      { kod: 'zona', uz: 'Pastdagi xavfli zona to‘silgan', ru: 'Опасная зона под местом работ ограждена' },
      { kod: 'havoza', uz: 'Havoza / so‘ri dalolatnoma bilan qabul qilingan', ru: 'Леса / подмости приняты по акту' },
      { kod: 'obhavo', uz: 'Ob-havo (shamol, muz) tekshirilgan', ru: 'Проверены метеоусловия (ветер, гололёд)' }, MAQSADLI] },
  { kod: 'olovli', uz: 'Olovli ishlar (payvandlash, kesish)', ru: 'Огневые работы', en: 'Hot work (welding, cutting)', xavf: 'Пожар, взрыв, ожоги, искры и брызги металла',
    talab: [...ASOS, ['yongin_minimum'], ['payvandchi', 'gaz_kesuvchi']], choralar: [
      { kod: 'yonuvchi', uz: 'Yonuvchi materiallar olib tashlangan / yopilgan', ru: 'Горючие материалы удалены или защищены' },
      { kod: 'ochirish', uz: 'Birlamchi o‘t o‘chirish vositalari joyida', ru: 'Первичные средства пожаротушения на месте' },
      { kod: 'ekran', uz: 'Uchqundan himoya ekranlari qo‘yilgan', ru: 'Установлены экраны от искр' },
      { kod: 'havo', uz: 'Zarurat bo‘lsa havo muhiti tahlil qilingan', ru: 'При необходимости выполнен анализ воздушной среды' },
      { kod: 'kuzatuvchi', uz: 'Kuzatuvchi tayinlangan', ru: 'Назначен наблюдающий' },
      { kod: 'yerga', uz: 'Payvand uskunasi yerga ulangan', ru: 'Сварочное оборудование заземлено' },
      { kod: 'keyin', uz: 'Ishdan keyin joy ko‘zdan kechiriladi', ru: 'Место работ осматривается после окончания' }, MAQSADLI] },
  { kod: 'qazish', uz: 'Qazish ishlari (transheya, kotlovan)', ru: 'Земляные работы', en: 'Excavation', xavf: 'Обрушение грунта, повреждение подземных коммуникаций, падение в выемку',
    talab: ASOS, choralar: [
      { kod: 'kommunikatsiya', uz: 'Yer osti kommunikatsiyalari egalari bilan aniqlangan', ru: 'Подземные коммуникации уточнены с их владельцами' },
      { kod: 'qiyalik', uz: 'Qiyaliklar / devor mahkamlash loyiha bo‘yicha', ru: 'Откосы или крепление стенок выполнены по проекту' },
      { kod: 'tosiq', uz: 'Chuqurlik to‘silgan va yoritilgan', ru: 'Выемка ограждена и освещена' },
      { kod: 'narvon', uz: 'Tushish uchun narvonlar bor', ru: 'Установлены лестницы для спуска' },
      { kod: 'texnika', uz: 'Texnika va tuproq uyumi qulash prizmasidan tashqarida', ru: 'Техника и отвал грунта вне призмы обрушения' }, MAQSADLI] },
  { kod: 'yuk_kotarish', uz: 'Yuk ko‘tarish ishlari (kran)', ru: 'Работы грузоподъёмными кранами', en: 'Lifting operations (crane)', xavf: 'Падение груза, опрокидывание крана, касание ЛЭП',
    talab: [...ASOS, ['stropalchi', 'kran_operator']], choralar: [
      { kod: 'ppr', uz: 'PPR / texnologik karta ish joyida', ru: 'ППР / технологическая карта на месте работ' },
      { kod: 'kran', uz: 'Kran va olinadigan moslamalar ko‘rikdan o‘tgan', ru: 'Кран и съёмные грузозахватные приспособления осмотрены' },
      { kod: 'zona', uz: 'Kran ishlash zonasi to‘silgan', ru: 'Опасная зона работы крана ограждена' },
      { kod: 'sxema', uz: 'Stropovka sxemalari osilgan', ru: 'Схемы строповки вывешены' },
      { kod: 'signal', uz: 'Signalchi tayinlangan', ru: 'Назначен сигнальщик' },
      { kod: 'lep', uz: 'LEPgacha masofa tekshirilgan', ru: 'Проверено расстояние до линий электропередачи' }, MAQSADLI] },
  { kod: 'yopiq_joy', uz: 'Yopiq (berk) makonda ishlar', ru: 'Работы в замкнутых пространствах', en: 'Confined space work', xavf: 'Удушье, отравление, взрыв газовоздушной смеси',
    talab: [...ASOS, ['yopiq_makon']], choralar: [
      { kod: 'havo', uz: 'Boshlashdan oldin havo muhiti tahlil qilingan', ru: 'Перед началом выполнен анализ воздушной среды' },
      { kod: 'shamollatish', uz: 'Shamollatish ta’minlangan', ru: 'Обеспечена вентиляция' },
      { kod: 'ochirish', uz: 'Kommunikatsiyalar o‘chirilgan / zaglushka qo‘yilgan', ru: 'Коммуникации отключены, установлены заглушки' },
      { kod: 'arqon', uz: 'Saqlovchi kamar va qutqaruv arqoni', ru: 'Страховочная привязь и спасательная верёвка' },
      { kod: 'kuzatuvchi', uz: 'Tashqarida kuzatuvchi bor', ru: 'Снаружи находится наблюдающий' },
      { kod: 'qutqaruv', uz: 'Qutqaruv va aloqa vositalari tayyor', ru: 'Средства спасения и связи подготовлены' }, MAQSADLI] },
  { kod: 'elektr', uz: 'Elektr qurilmalarida ishlar', ru: 'Работы в электроустановках', en: 'Electrical work', xavf: 'Поражение электрическим током, электрическая дуга',
    talab: [...ASOS, ['elektr_guruh:2']], choralar: [
      { kod: 'ochirish', uz: 'Kuchlanish o‘chirilgan, xato yoqishdan himoya', ru: 'Выполнены отключения и приняты меры против ошибочного включения' },
      { kod: 'tekshirish', uz: 'Kuchlanish yo‘qligi tekshirilgan', ru: 'Проверено отсутствие напряжения' },
      { kod: 'yerga', uz: 'Yerga ulash o‘rnatilgan', ru: 'Установлено заземление' },
      { kod: 'plakat', uz: 'Ogohlantiruvchi plakatlar osilgan', ru: 'Вывешены плакаты безопасности' },
      { kod: 'dielektrik', uz: 'Dielektrik himoya vositalari sinov muddati ichida', ru: 'Диэлектрические средства защиты в сроке испытаний' }, MAQSADLI] },
  { kod: 'lep_zona', uz: 'LEP va kommunikatsiya muhofaza zonasida ishlar', ru: 'Работы в охранной зоне ЛЭП и коммуникаций', en: 'Work in power-line protection zone', xavf: 'Поражение током при приближении к ЛЭП, повреждение коммуникаций',
    talab: [...ASOS, ['elektr_guruh:2']], choralar: [
      { kod: 'ruxsat', uz: 'Tarmoq egasining ruxsati olingan', ru: 'Получено разрешение владельца сети' },
      { kod: 'masofa', uz: 'Xavfsiz masofa belgilangan', ru: 'Обозначено безопасное расстояние' },
      { kod: 'kuzatuvchi', uz: 'Kuzatuvchi tayinlangan', ru: 'Назначен наблюдающий' }, MAQSADLI] },
  { kod: 'gaz_xavfli', uz: 'Gaz xavfli ishlar', ru: 'Газоопасные работы', en: 'Gas-hazardous work', xavf: 'Отравление, взрыв, пожар',
    talab: ASOS, choralar: [
      { kod: 'havo', uz: 'Havo muhiti tahlil qilingan', ru: 'Выполнен анализ воздушной среды' },
      { kod: 'ochirish', uz: 'Gaz quvuri o‘chirilgan / zaglushka', ru: 'Газопровод отключён, установлены заглушки' },
      { kod: 'protivogaz', uz: 'Izolyatsiyalovchi nafas vositalari tayyor', ru: 'Подготовлены изолирующие СИЗОД' }, MAQSADLI] },
  { kod: 'demontaj', uz: 'Demontaj (buzish) ishlari', ru: 'Демонтажные работы', en: 'Demolition', xavf: 'Обрушение конструкций, падение элементов',
    talab: ASOS, choralar: [
      { kod: 'ketma', uz: 'Demontaj ketma-ketligi PPRda belgilangan', ru: 'Последовательность демонтажа определена в ППР' },
      { kod: 'ochirish', uz: 'Elektr, gaz, suv o‘chirilgan', ru: 'Отключены электроэнергия, газ, вода' },
      { kod: 'zona', uz: 'Xavfli zona to‘silgan', ru: 'Опасная зона ограждена' }, MAQSADLI] },
  { kod: 'bosim_sinov', uz: 'Bosim ostida sinov (gidro / pnevmo)', ru: 'Испытания под давлением', en: 'Pressure testing', xavf: 'Разрыв трубопровода или сосуда, травмы струёй',
    talab: ASOS, choralar: [
      { kod: 'zona', uz: 'Sinov zonasi to‘silgan', ru: 'Зона испытаний ограждена' },
      { kod: 'manometr', uz: 'Manometrlar tekshiruv muddatida', ru: 'Манометры в сроке поверки' },
      { kod: 'yoq', uz: 'Bosim ostida tuzatish ishlari qilinmaydi', ru: 'Исправления под давлением не производятся' }, MAQSADLI] },
  { kod: 'boshqa', uz: 'Boshqa xavfli ish', ru: 'Иные работы повышенной опасности', en: 'Other high-risk work', xavf: '', talab: ASOS, choralar: [MAQSADLI] },
];
export const ISH_TURI = (k: string | null | undefined): IshTuriTavsif | undefined => ISH_TURLARI.find((x) => x.kod === k);

export type GuvohnomaTavsif = Nom & { kod: GuvohnomaTuri; muddatMajburiy: boolean; guruhli?: boolean };
export const GUVOHNOMA_TURLARI: readonly GuvohnomaTavsif[] = [
  { kod: 'mm_bilim', uz: 'Mehnat muhofazasi bo‘yicha bilim tekshiruvi', ru: 'Проверка знаний требований охраны труда', en: 'Safety knowledge check', muddatMajburiy: true },
  { kod: 'tibbiy', uz: 'Tibbiy ko‘rik (davriy)', ru: 'Медицинский осмотр (периодический)', en: 'Medical examination', muddatMajburiy: true },
  { kod: 'elektr_guruh', uz: 'Elektr xavfsizligi guruhi', ru: 'Группа по электробезопасности', en: 'Electrical safety group', muddatMajburiy: true, guruhli: true },
  { kod: 'balandlik', uz: 'Balandlikda ishlashga ruxsat', ru: 'Допуск к работам на высоте', en: 'Work at height permit', muddatMajburiy: false },
  { kod: 'yongin_minimum', uz: 'Yong‘in-texnik minimum', ru: 'Пожарно-технический минимум', en: 'Fire safety minimum', muddatMajburiy: false },
  { kod: 'yopiq_makon', uz: 'Yopiq makonda ishlashga ruxsat', ru: 'Допуск к работам в замкнутых пространствах', en: 'Confined space permit', muddatMajburiy: false },
  { kod: 'stropalchi', uz: 'Stropalchi guvohnomasi', ru: 'Удостоверение стропальщика', en: 'Slinger certificate', muddatMajburiy: false },
  { kod: 'kran_operator', uz: 'Kran mashinisti guvohnomasi', ru: 'Удостоверение машиниста крана', en: 'Crane operator licence', muddatMajburiy: false },
  { kod: 'payvandchi', uz: 'Payvandchi attestatsiyasi', ru: 'Аттестация сварщика', en: 'Welder qualification', muddatMajburiy: false },
  { kod: 'gaz_kesuvchi', uz: 'Gaz bilan kesuvchi guvohnomasi', ru: 'Удостоверение газорезчика', en: 'Gas cutter certificate', muddatMajburiy: false },
  { kod: 'ekskavator', uz: 'Ekskavator mashinisti guvohnomasi', ru: 'Удостоверение машиниста экскаватора', en: 'Excavator operator licence', muddatMajburiy: false },
  { kod: 'traktor', uz: 'Traktorchi-mashinist guvohnomasi', ru: 'Удостоверение тракториста-машиниста', en: 'Tractor operator licence', muddatMajburiy: false },
  { kod: 'haydovchi', uz: 'Haydovchilik guvohnomasi', ru: 'Водительское удостоверение', en: 'Driving licence', muddatMajburiy: false },
  { kod: 'bosim_idish', uz: 'Bosim ostidagi idishlar bo‘yicha guvohnoma', ru: 'Удостоверение по обслуживанию сосудов под давлением', en: 'Pressure vessel certificate', muddatMajburiy: false },
  { kod: 'birinchi_yordam', uz: 'Birinchi yordam ko‘rsatish o‘qitilgan', ru: 'Обучение оказанию первой помощи', en: 'First aid training', muddatMajburiy: false },
  { kod: 'havoza', uz: 'Havoza yig‘uvchi guvohnomasi', ru: 'Удостоверение монтажника лесов', en: 'Scaffolder certificate', muddatMajburiy: false },
];
export const GUVOHNOMA = (k: string | null | undefined): GuvohnomaTavsif | undefined => GUVOHNOMA_TURLARI.find((x) => x.kod === k);

export type SizGuruh = 'bosh' | 'yuz' | 'nafas' | 'eshitish' | 'tana' | 'oyoq' | 'qol' | 'balandlik' | 'boshqa';
export type SizTavsif = Nom & { kod: string; guruh: SizGuruh; muddatOy: number | null; birlik: 'dona' | 'juft' | 'komplekt'; dejur?: boolean };
export const SIZ_KATALOG: readonly SizTavsif[] = [
  { kod: 'kaska', guruh: 'bosh', uz: 'Himoya kaskasi', ru: 'Каска защитная', en: 'Safety helmet', muddatOy: null, birlik: 'dona' },
  { kod: 'podshlemnik', guruh: 'bosh', uz: 'Kaska ostiga isitilgan qalpoq', ru: 'Подшлемник утеплённый', en: 'Helmet liner', muddatOy: 24, birlik: 'dona' },
  { kod: 'kozoynak', guruh: 'yuz', uz: 'Himoya ko‘zoynagi', ru: 'Очки защитные', en: 'Safety glasses', muddatOy: null, birlik: 'dona' },
  { kod: 'shchitok', guruh: 'yuz', uz: 'Yuz himoya shchitogi', ru: 'Щиток защитный лицевой', en: 'Face shield', muddatOy: null, birlik: 'dona' },
  { kod: 'payvand_niqob', guruh: 'yuz', uz: 'Payvandchi niqobi', ru: 'Щиток (маска) сварщика', en: 'Welding mask', muddatOy: null, birlik: 'dona' },
  { kod: 'respirator', guruh: 'nafas', uz: 'Respirator (filtrlovchi)', ru: 'Респиратор фильтрующий', en: 'Respirator', muddatOy: null, birlik: 'dona' },
  { kod: 'protivogaz', guruh: 'nafas', uz: 'Protivogaz / izolyatsiyalovchi vosita', ru: 'Противогаз / СИЗОД изолирующее', en: 'Gas mask', muddatOy: null, birlik: 'dona', dejur: true },
  { kod: 'naushnik', guruh: 'eshitish', uz: 'Shovqinga qarshi quloqchin', ru: 'Наушники противошумные', en: 'Ear muffs', muddatOy: null, birlik: 'dona' },
  { kod: 'quloq_tiqin', guruh: 'eshitish', uz: 'Shovqinga qarshi tiqinlar', ru: 'Вкладыши противошумные', en: 'Ear plugs', muddatOy: null, birlik: 'juft' },
  { kod: 'kostyum_ip', guruh: 'tana', uz: 'Ish kostyumi (umumiy ifloslanishdan)', ru: 'Костюм для защиты от общих производственных загрязнений', en: 'Work suit', muddatOy: 12, birlik: 'komplekt' },
  { kod: 'kostyum_payvand', guruh: 'tana', uz: 'Payvandchi kostyumi', ru: 'Костюм сварщика', en: 'Welder suit', muddatOy: 12, birlik: 'komplekt' },
  { kod: 'kostyum_qishki', guruh: 'tana', uz: 'Isitilgan qishki kostyum', ru: 'Костюм на утепляющей прокладке', en: 'Insulated winter suit', muddatOy: 24, birlik: 'komplekt' },
  { kod: 'jilet_signal', guruh: 'tana', uz: 'Signal jileti', ru: 'Жилет сигнальный повышенной видимости', en: 'Hi-vis vest', muddatOy: 12, birlik: 'dona' },
  { kod: 'plash', guruh: 'tana', uz: 'Suv o‘tkazmaydigan plash', ru: 'Плащ непромокаемый', en: 'Rain coat', muddatOy: null, birlik: 'dona', dejur: true },
  { kod: 'etik_charm', guruh: 'oyoq', uz: 'Himoya tumshug‘li charm botinka', ru: 'Ботинки кожаные с защитным подноском', en: 'Safety boots', muddatOy: 12, birlik: 'juft' },
  { kod: 'etik_rezina', guruh: 'oyoq', uz: 'Rezina etik', ru: 'Сапоги резиновые', en: 'Rubber boots', muddatOy: 12, birlik: 'juft' },
  { kod: 'etik_qishki', guruh: 'oyoq', uz: 'Isitilgan qishki botinka', ru: 'Ботинки утеплённые', en: 'Insulated boots', muddatOy: 24, birlik: 'juft' },
  { kod: 'qolqop_kombi', guruh: 'qol', uz: 'Kombinatsiyalangan qo‘lqop (rukavitsa)', ru: 'Рукавицы комбинированные', en: 'Combined mittens', muddatOy: 1, birlik: 'juft' },
  { kod: 'qolqop_polimer', guruh: 'qol', uz: 'Polimer qoplamali qo‘lqop', ru: 'Перчатки с полимерным покрытием', en: 'Coated gloves', muddatOy: 1, birlik: 'juft' },
  { kod: 'qolqop_payvand', guruh: 'qol', uz: 'Payvandchi qo‘lqopi (kragi)', ru: 'Краги сварщика', en: 'Welding gauntlets', muddatOy: 2, birlik: 'juft' },
  { kod: 'qolqop_dielektrik', guruh: 'qol', uz: 'Dielektrik qo‘lqop', ru: 'Перчатки диэлектрические', en: 'Dielectric gloves', muddatOy: null, birlik: 'juft', dejur: true },
  { kod: 'bot_dielektrik', guruh: 'oyoq', uz: 'Dielektrik bot', ru: 'Боты диэлектрические', en: 'Dielectric overshoes', muddatOy: null, birlik: 'juft', dejur: true },
  { kod: 'privyaz', guruh: 'balandlik', uz: 'Saqlovchi kamar (privyaz)', ru: 'Привязь страховочная', en: 'Safety harness', muddatOy: null, birlik: 'dona' },
  { kod: 'strop_amort', guruh: 'balandlik', uz: 'Amortizatorli saqlovchi strop', ru: 'Строп страховочный с амортизатором', en: 'Lanyard with absorber', muddatOy: null, birlik: 'dona' },
  { kod: 'tizzalik', guruh: 'boshqa', uz: 'Tizzalik', ru: 'Наколенники', en: 'Knee pads', muddatOy: null, birlik: 'juft' },
  { kod: 'boshqa', guruh: 'boshqa', uz: 'Boshqa (nomini yozing)', ru: 'Иное СИЗ', en: 'Other PPE', muddatOy: null, birlik: 'dona' },
];
export const SIZ = (k: string | null | undefined): SizTavsif | undefined => SIZ_KATALOG.find((x) => x.kod === k);

export const HODISA_TURI_NOMI: Record<HodisaTuri, Nom> = {
  baxtsiz: { uz: 'Baxtsiz hodisa', ru: 'Несчастный случай на производстве', en: 'Work accident' },
  yaqin_xavf: { uz: 'Xavfli holat (jarohatsiz)', ru: 'Опасное происшествие без пострадавших', en: 'Near miss' },
  mikrotravma: { uz: 'Mikrojarohat', ru: 'Микротравма', en: 'Microtrauma' },
};
export const OGIRLIK_NOMI: Record<Ogirlik, Nom> = {
  yengil: { uz: 'Yengil', ru: 'Лёгкий', en: 'Minor' }, ogir: { uz: 'Og‘ir', ru: 'Тяжёлый', en: 'Severe' },
  olim: { uz: 'O‘lim bilan', ru: 'Со смертельным исходом', en: 'Fatal' }, guruhli: { uz: 'Guruhli', ru: 'Групповой', en: 'Group' },
};
/** Hodisa turi (вид происшествия). */
export const HODISA_VIDLARI: ReadonlyArray<Nom & { kod: string }> = [
  { kod: 'yiqilish_balandlik', uz: 'Balandlikdan yiqilish', ru: 'Падение пострадавшего с высоты', en: 'Fall from height' },
  { kod: 'yiqilish_tekis', uz: 'Tekislikda yiqilish, sirpanish', ru: 'Падение на поверхности одного уровня', en: 'Slip or trip' },
  { kod: 'buyum_tushishi', uz: 'Buyum, yuk tushishi', ru: 'Падение предметов, груза', en: 'Falling object' },
  { kod: 'konstruksiya_qulashi', uz: 'Konstruksiya qulashi', ru: 'Обрушение конструкций', en: 'Structural collapse' },
  { kod: 'tuproq_qulashi', uz: 'Tuproq qulashi', ru: 'Обрушение грунта', en: 'Soil collapse' },
  { kod: 'mexanizm', uz: 'Harakatlanuvchi mexanizm qismlari', ru: 'Воздействие движущихся частей машин и механизмов', en: 'Moving machinery' },
  { kod: 'transport', uz: 'Transport hodisasi', ru: 'Транспортное происшествие', en: 'Vehicle incident' },
  { kod: 'elektr', uz: 'Elektr toki urishi', ru: 'Воздействие электрического тока', en: 'Electric shock' },
  { kod: 'harorat', uz: 'Yuqori / past harorat, kuyish', ru: 'Воздействие экстремальных температур, ожог', en: 'Burn / temperature' },
  { kod: 'kimyoviy', uz: 'Zararli moddalar ta’siri', ru: 'Воздействие вредных веществ', en: 'Hazardous substances' },
  { kod: 'yongin_portlash', uz: 'Yong‘in, portlash', ru: 'Пожар, взрыв', en: 'Fire, explosion' },
  { kod: 'zorriqish', uz: 'Jismoniy zo‘riqish', ru: 'Физические перегрузки', en: 'Physical overload' },
  { kod: 'boshqa', uz: 'Boshqa', ru: 'Иное', en: 'Other' },
];
export type SababGuruh = 'texnik' | 'tashkiliy' | 'shaxsiy' | 'tashqi';
/** Hodisa sabablari (N-1 bo'yicha guruhlab: texnik, tashkiliy, shaxsiy, tashqi). */
export const SABABLAR: ReadonlyArray<Nom & { kod: string; guruh: SababGuruh }> = [
  { kod: 'nosoz_uskuna', guruh: 'texnik', uz: 'Uskuna, mashina nosozligi', ru: 'Неудовлетворительное техническое состояние машин и оборудования', en: 'Faulty equipment' },
  { kod: 'konstruktiv', guruh: 'texnik', uz: 'Konstruktiv kamchilik', ru: 'Конструктивные недостатки, несовершенство оборудования', en: 'Design defect' },
  { kod: 'ish_joyi', guruh: 'texnik', uz: 'Ish joyi qoniqarsiz holatda', ru: 'Неудовлетворительное содержание и организация рабочего места', en: 'Poor workplace' },
  { kod: 'tashkil_etish', guruh: 'tashkiliy', uz: 'Ishni tashkil etish qoniqarsiz', ru: 'Неудовлетворительная организация производства работ', en: 'Poor work organisation' },
  { kod: 'oqitish_yoq', guruh: 'tashkiliy', uz: 'Xavfsiz usullarga o‘qitilmagan', ru: 'Недостатки в обучении безопасным приёмам труда', en: 'No training' },
  { kod: 'instruktaj_yoq', guruh: 'tashkiliy', uz: 'Instruktaj o‘tkazilmagan', ru: 'Непроведение инструктажа по охране труда', en: 'No briefing' },
  { kod: 'siz_berilmagan', guruh: 'tashkiliy', uz: 'SIZ berilmagan', ru: 'Необеспечение средствами индивидуальной защиты', en: 'PPE not issued' },
  { kod: 'siz_ishlatilmadi', guruh: 'shaxsiy', uz: 'SIZ ishlatilmagan', ru: 'Неприменение средств индивидуальной защиты', en: 'PPE not used' },
  { kod: 'texnologiya', guruh: 'tashkiliy', uz: 'Texnologik jarayon buzilgan', ru: 'Нарушение технологического процесса', en: 'Process violation' },
  { kod: 'nazorat', guruh: 'tashkiliy', uz: 'Nazorat yetarli emas', ru: 'Недостаточный контроль за производством работ', en: 'Insufficient supervision' },
  { kod: 'ppr_yoq', guruh: 'tashkiliy', uz: 'PPR / texnologik karta yo‘q', ru: 'Отсутствие ППР, технологических карт', en: 'No method statement' },
  { kod: 'naryad_yoq', guruh: 'tashkiliy', uz: 'Naryad-dopusksiz ish', ru: 'Производство работ без наряда-допуска', en: 'No work permit' },
  { kod: 'intizom', guruh: 'shaxsiy', uz: 'Mehnat intizomi buzilgan', ru: 'Нарушение трудовой и производственной дисциплины', en: 'Discipline breach' },
  { kod: 'mast', guruh: 'shaxsiy', uz: 'Mast holatda bo‘lgan', ru: 'Нахождение в состоянии опьянения', en: 'Intoxication' },
  { kod: 'xavfli_harakat', guruh: 'shaxsiy', uz: 'Xavfsizlik talablarini buzgan harakat', ru: 'Нарушение требований безопасности пострадавшим', en: 'Unsafe act' },
  { kod: 'tibbiy_yoq', guruh: 'tashkiliy', uz: 'Tibbiy ko‘riksiz ishga qo‘yilgan', ru: 'Допуск к работе без медицинского осмотра', en: 'No medical check' },
  { kod: 'ob_havo', guruh: 'tashqi', uz: 'Noqulay ob-havo', ru: 'Неблагоприятные метеоусловия', en: 'Bad weather' },
  { kod: 'boshqa', guruh: 'tashqi', uz: 'Boshqa sabab', ru: 'Иная причина', en: 'Other' },
];

/* ───── TanlovQidiruv uchun ro'yxatlar ───── */
export const ISH_TURI_GURUH: readonly TanlovGuruh[] = [{ kod: 'ish', uz: 'Xavfli ishlar', ru: 'Работы повышенной опасности', en: 'High-risk work' }];
export const ISH_TURI_TANLOV: readonly TanlovElement[] = ISH_TURLARI.map((x) => ({ kod: x.kod, uz: x.uz, ru: x.ru, en: x.en, guruh: 'ish' }));
export const GUVOHNOMA_GURUH: readonly TanlovGuruh[] = [{ kod: 'g', uz: 'Guvohnoma va attestatsiyalar', ru: 'Удостоверения и аттестации', en: 'Certificates' }];
export const GUVOHNOMA_TANLOV: readonly TanlovElement[] = GUVOHNOMA_TURLARI.map((x) => ({ kod: x.kod, uz: x.uz, ru: x.ru, en: x.en, guruh: 'g' }));
const SIZ_GURUH_NOMI: Record<SizGuruh, Nom> = {
  bosh: { uz: 'Bosh', ru: 'Голова', en: 'Head' }, yuz: { uz: 'Ko‘z va yuz', ru: 'Глаза и лицо', en: 'Eyes and face' },
  nafas: { uz: 'Nafas organlari', ru: 'Органы дыхания', en: 'Respiratory' }, eshitish: { uz: 'Eshitish', ru: 'Органы слуха', en: 'Hearing' },
  tana: { uz: 'Kiyim', ru: 'Спецодежда', en: 'Clothing' }, oyoq: { uz: 'Poyabzal', ru: 'Спецобувь', en: 'Footwear' }, qol: { uz: 'Qo‘l', ru: 'Руки', en: 'Hands' },
  balandlik: { uz: 'Balandlikdan yiqilishdan', ru: 'От падения с высоты', en: 'Fall protection' }, boshqa: { uz: 'Boshqa', ru: 'Иное', en: 'Other' },
};
export const SIZ_GURUHLAR: readonly TanlovGuruh[] = (Object.keys(SIZ_GURUH_NOMI) as SizGuruh[]).map((k) => ({ kod: k, ...SIZ_GURUH_NOMI[k] }));
export const SIZ_TANLOV: readonly TanlovElement[] = SIZ_KATALOG.map((x) => ({ kod: x.kod, uz: x.uz, ru: x.ru, en: x.en, guruh: x.guruh }));
export const HODISA_VID_GURUH: readonly TanlovGuruh[] = [{ kod: 'v', uz: 'Hodisa turi', ru: 'Вид происшествия', en: 'Event type' }];
export const HODISA_VID_TANLOV: readonly TanlovElement[] = HODISA_VIDLARI.map((x) => ({ kod: x.kod, uz: x.uz, ru: x.ru, en: x.en, guruh: 'v' }));
export const SABAB_GURUHLAR: readonly TanlovGuruh[] = [
  { kod: 'texnik', uz: 'Texnik sabablar', ru: 'Технические причины', en: 'Technical' }, { kod: 'tashkiliy', uz: 'Tashkiliy sabablar', ru: 'Организационные причины', en: 'Organisational' },
  { kod: 'shaxsiy', uz: 'Shaxsiy sabablar', ru: 'Личностные причины', en: 'Personal' }, { kod: 'tashqi', uz: 'Tashqi va boshqa', ru: 'Внешние и иные', en: 'External' },
];
export const SABAB_TANLOV: readonly TanlovElement[] = SABABLAR.map((x) => ({ kod: x.kod, uz: x.uz, ru: x.ru, en: x.en, guruh: x.guruh }));

/** Talab yozuvi 'tur' yoki 'tur:N' -> { tur, minGuruh }. */
export function talabOqi(s: string): { tur: string; minGuruh: number | null } {
  const [tur, n] = s.split(':');
  const g = n != null && /^\d$/.test(n) ? Number(n) : null;
  return { tur, minGuruh: g };
}

/** Yagona tanlov (umumiy/ui/Tanlov.tsx) uchun manba: qiymat doim reestr kodi (erkin matn yo'q). */
const manba = (royxat: readonly TanlovElement[], guruhlar: readonly TanlovGuruh[]): TanlovManba => ({
  royxat, guruhlar, kodHal: (q) => (q && royxat.some((x) => x.kod === q) ? q : null),
});
export const ISH_TURI_MANBA = manba(ISH_TURI_TANLOV, ISH_TURI_GURUH);
export const GUVOHNOMA_MANBA = manba(GUVOHNOMA_TANLOV, GUVOHNOMA_GURUH);
export const SIZ_MANBA = manba(SIZ_TANLOV, SIZ_GURUHLAR);
export const HODISA_VID_MANBA = manba(HODISA_VID_TANLOV, HODISA_VID_GURUH);
export const SABAB_MANBA = manba(SABAB_TANLOV, SABAB_GURUHLAR);
