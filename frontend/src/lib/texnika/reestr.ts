/**
 * Texnika va transport turlari YAGONA reestri. Kod o'zgarmaydi/o'chirilmaydi, faqat qo'shiladi.
 *
 * Server CHECK lari (o'zgartirilmaydi; kengaytirish uchun migratsiya kerak — docs/VARIANTLAR_KASB_TEXNIKA.md):
 *  - t2_tr_mashina.turi:  yuk, samosval, beton_mikser, kran, ekskavator, yuklagich, buldozer, avtobus, yengil, boshqa  (SERVER_TURLAR)
 *  - t2_yb_yuk.mashina_sinf: yengil, kichik, orta, katta, samosval, tent, ref  (YUK_SINFLARI)
 * Shu sabab har yozuvda `server` (saqlanadigan ota kod) va ixtiyoriy `sinf` bor: batafsil tur tanlanadi, bazaga ota kod yoziladi.
 * Atributlar mavjud kod ishlatganidek: `hisob` (yoqilg'i me'yori km yoki motosoat bo'yicha), `yoqilgi` (sukut turi), `yukT`/`yukM3` (nominal sig'im; tur nomida ko'rsatilgan).
 */
import { qidir, type Til3 } from '../variant/turi';

export type TexnikaGuruh = 'yer_ishlari' | 'kotarish' | 'beton' | 'yol' | 'transport' | 'kichik' | 'boshqa';
export const SERVER_TURLAR = ['yuk', 'samosval', 'beton_mikser', 'kran', 'ekskavator', 'yuklagich', 'buldozer', 'avtobus', 'yengil', 'boshqa'] as const;
export type ServerTur = typeof SERVER_TURLAR[number];
export const YUK_SINFLARI = ['yengil', 'kichik', 'orta', 'katta', 'samosval', 'tent', 'ref'] as const;
export type YukSinf = typeof YUK_SINFLARI[number];
export type Yoqilgi = 'dizel' | 'benzin' | 'metan' | 'propan' | 'elektr';

export const TEXNIKA_GURUHLAR: ReadonlyArray<{ kod: TexnikaGuruh } & Til3> = [
  { kod: 'yer_ishlari', uz: 'Yer ishlari texnikasi', ru: 'Землеройная техника', en: 'Earthmoving' },
  { kod: 'kotarish', uz: 'Yuk ko‘tarish texnikasi', ru: 'Подъёмная техника', en: 'Lifting' },
  { kod: 'beton', uz: 'Beton va qorishma texnikasi', ru: 'Бетонная техника', en: 'Concrete' },
  { kod: 'yol', uz: 'Yo‘l qurilish texnikasi', ru: 'Дорожная техника', en: 'Road building' },
  { kod: 'transport', uz: 'Transport vositalari', ru: 'Транспортные средства', en: 'Vehicles' },
  { kod: 'kichik', uz: 'Kichik mexanizatsiya', ru: 'Малая механизация', en: 'Small mechanisation' },
  { kod: 'boshqa', uz: 'Boshqa', ru: 'Прочее', en: 'Other' },
];

export type TexnikaYozuv = Til3 & {
  kod: string; guruh: TexnikaGuruh; server: ServerTur; sinf?: YukSinf;
  hisob: 'km' | 'soat'; yoqilgi: Yoqilgi; yukT?: number; yukM3?: number; sin?: string;
};

/** [kod, guruh, server, hisob, uz, ru, en, {sinf,yukT,yukM3,yoqilgi,sin}?] */
type X = { sinf?: YukSinf; yukT?: number; yukM3?: number; yoqilgi?: Yoqilgi; sin?: string };
type Q = [string, TexnikaGuruh, ServerTur, 'km' | 'soat', string, string, string, X?];

const YER: Q[] = [
  ['ekskavator', 'yer_ishlari', 'ekskavator', 'soat', 'Ekskavator', 'Экскаватор', 'Excavator'],
  ['ekskavator_gildirakli', 'yer_ishlari', 'ekskavator', 'soat', 'G‘ildirakli ekskavator', 'Колёсный экскаватор', 'Wheeled excavator'],
  ['ekskavator_zanjirli', 'yer_ishlari', 'ekskavator', 'soat', 'Zanjirli (gusenitsali) ekskavator', 'Гусеничный экскаватор', 'Crawler excavator'],
  ['mini_ekskavator', 'yer_ishlari', 'ekskavator', 'soat', 'Mini-ekskavator', 'Мини-экскаватор', 'Mini excavator'],
  ['ekskavator_yuklagich', 'yer_ishlari', 'ekskavator', 'soat', 'Ekskavator-yuklagich (JCB)', 'Экскаватор-погрузчик', 'Backhoe loader', { sin: 'jcb' }],
  ['draglayn', 'yer_ishlari', 'ekskavator', 'soat', 'Draglayn (uzun strelali ekskavator)', 'Драглайн', 'Dragline / long-reach excavator'],
  ['buldozer', 'yer_ishlari', 'buldozer', 'soat', 'Buldozer', 'Бульдозер', 'Bulldozer'],
  ['buldozer_yengil', 'yer_ishlari', 'buldozer', 'soat', 'Yengil buldozer', 'Бульдозер лёгкий', 'Light bulldozer'],
  ['buldozer_ogir', 'yer_ishlari', 'buldozer', 'soat', 'Og‘ir buldozer', 'Бульдозер тяжёлый', 'Heavy bulldozer'],
  ['greyder', 'yer_ishlari', 'boshqa', 'soat', 'Avtogreyder', 'Автогрейдер', 'Motor grader'],
  ['skreper', 'yer_ishlari', 'boshqa', 'soat', 'Skreper', 'Скрепер', 'Scraper'],
  ['yuklagich', 'yer_ishlari', 'yuklagich', 'soat', 'Yuklagich (pogruzchik)', 'Погрузчик', 'Wheel loader'],
  ['yuklagich_frontal', 'yer_ishlari', 'yuklagich', 'soat', 'Frontal g‘ildirakli yuklagich', 'Фронтальный погрузчик', 'Front-end loader'],
  ['mini_yuklagich', 'yer_ishlari', 'yuklagich', 'soat', 'Mini-yuklagich (Bobcat)', 'Мини-погрузчик (Bobcat)', 'Skid-steer loader', { sin: 'bobcat' }],
  ['traktor', 'yer_ishlari', 'boshqa', 'soat', 'Traktor', 'Трактор', 'Tractor'],
  ['traktor_gusenitsa', 'yer_ishlari', 'boshqa', 'soat', 'Gusenitsali traktor', 'Гусеничный трактор', 'Crawler tractor'],
  ['burgulash_qurilmasi', 'yer_ishlari', 'boshqa', 'soat', 'Burg‘ulash qurilmasi', 'Буровая установка', 'Drilling rig'],
  ['svay_urish', 'yer_ishlari', 'boshqa', 'soat', 'Svay urish qurilmasi (kopyor)', 'Копровая установка (сваебой)', 'Pile driver'],
  ['svay_burgulash', 'yer_ishlari', 'boshqa', 'soat', 'Burg‘ulab svay qurish qurilmasi', 'Буровая установка для свай', 'Bored pile rig'],
  ['vibropogruzhatel', 'yer_ishlari', 'boshqa', 'soat', 'Vibropogruzhatel (shpunt, svay)', 'Вибропогружатель', 'Vibratory hammer'],
  ['gidromolot', 'yer_ishlari', 'boshqa', 'soat', 'Gidromolot (ekskavatorga)', 'Гидромолот', 'Hydraulic breaker'],
  ['gruntni_zichlash', 'yer_ishlari', 'boshqa', 'soat', 'Grunt zichlash katogi (kulachokli)', 'Грунтовый каток (кулачковый)', 'Padfoot soil compactor'],
  ['trencher', 'yer_ishlari', 'boshqa', 'soat', 'Transheya qazuvchi (trencher)', 'Траншеекопатель', 'Trencher'],
  ['gidromonitor', 'yer_ishlari', 'boshqa', 'soat', 'Gidromonitor (suv bilan yuvish)', 'Гидромонитор', 'Hydromonitor'],
];

const KOTARISH: Q[] = [
  ['kran', 'kotarish', 'kran', 'soat', 'Kran', 'Кран', 'Crane'],
  ['avtokran_16', 'kotarish', 'kran', 'soat', 'Avtokran 16 t gacha', 'Автокран до 16 т', 'Truck crane up to 16 t', { yukT: 16 }],
  ['avtokran_25', 'kotarish', 'kran', 'soat', 'Avtokran 25 t', 'Автокран 25 т', 'Truck crane 25 t', { yukT: 25 }],
  ['avtokran_50', 'kotarish', 'kran', 'soat', 'Avtokran 50 t', 'Автокран 50 т', 'Truck crane 50 t', { yukT: 50 }],
  ['avtokran_100', 'kotarish', 'kran', 'soat', 'Avtokran 100 t va undan og‘ir', 'Автокран 100 т и выше', 'Truck crane 100 t and above', { yukT: 100 }],
  ['kran_gildirakli', 'kotarish', 'kran', 'soat', 'G‘ildirakli (pnevmog‘ildirak) kran', 'Пневмоколёсный кран', 'Wheeled crane'],
  ['kran_gusenitsali', 'kotarish', 'kran', 'soat', 'Gusenitsali kran', 'Гусеничный кран', 'Crawler crane'],
  ['kran_minorali', 'kotarish', 'kran', 'soat', 'Minorali (bashnya) kran', 'Башенный кран', 'Tower crane'],
  ['kran_portal', 'kotarish', 'kran', 'soat', 'Portal kran', 'Портальный кран', 'Portal / gantry crane'],
  ['kran_kozlovoy', 'kotarish', 'kran', 'soat', 'Ko‘prikli va kozlovoy kran', 'Козловой и мостовой кран', 'Overhead / gantry crane'],
  ['kran_manipulyator', 'kotarish', 'kran', 'soat', 'Kran-manipulyator (yuk mashinasida)', 'Кран-манипулятор', 'Loader crane truck'],
  ['telehandler', 'kotarish', 'yuklagich', 'soat', 'Teleskopik yuklagich', 'Телескопический погрузчик', 'Telehandler'],
  ['avtogidropodyomnik', 'kotarish', 'boshqa', 'soat', 'Avtogidropodyomnik (avtovyshka)', 'Автогидроподъёмник (автовышка)', 'Aerial platform truck'],
  ['qaychi_podyomnik', 'kotarish', 'boshqa', 'soat', 'Qaychi podyomnik', 'Ножничный подъёмник', 'Scissor lift'],
  ['bugin_podyomnik', 'kotarish', 'boshqa', 'soat', 'Bo‘g‘inli (strelali) podyomnik', 'Коленчатый подъёмник', 'Boom lift'],
  ['qurilish_lifti', 'kotarish', 'boshqa', 'soat', 'Qurilish lifti (yuk-yo‘lovchi)', 'Строительный подъёмник', 'Construction hoist'],
  ['yuk_lifti_mini', 'kotarish', 'boshqa', 'soat', 'Mini yuk lifti (machta)', 'Мачтовый подъёмник', 'Mast hoist'],
  ['forklift', 'kotarish', 'yuklagich', 'soat', 'Forklift (avtoyuklagich)', 'Вилочный погрузчик', 'Forklift'],
  ['tal', 'kotarish', 'boshqa', 'soat', 'Tal va lebyodka', 'Таль и лебёдка', 'Hoist and winch'],
  ['domkrat', 'kotarish', 'boshqa', 'soat', 'Gidravlik domkrat va ko‘targich', 'Гидравлический домкрат', 'Hydraulic jack'],
  ['ildirma_lyulka', 'kotarish', 'boshqa', 'soat', 'Osma lyulka (fasad ishlari)', 'Строительная люлька', 'Suspended access cradle'],
];

const BETON: Q[] = [
  ['beton_mikser', 'beton', 'beton_mikser', 'km', 'Avtobeton aralashtirgich (mikser)', 'Автобетоносмеситель', 'Concrete mixer truck', { yoqilgi: 'dizel' }],
  ['beton_mikser_6', 'beton', 'beton_mikser', 'km', 'Avtobeton aralashtirgich 6 m³ gacha', 'Автобетоносмеситель до 6 м³', 'Mixer truck up to 6 m3', { yukM3: 6 }],
  ['beton_mikser_9', 'beton', 'beton_mikser', 'km', 'Avtobeton aralashtirgich 7–9 m³', 'Автобетоносмеситель 7–9 м³', 'Mixer truck 7–9 m3', { yukM3: 9 }],
  ['beton_mikser_12', 'beton', 'beton_mikser', 'km', 'Avtobeton aralashtirgich 10–12 m³', 'Автобетоносмеситель 10–12 м³', 'Mixer truck 10–12 m3', { yukM3: 12 }],
  ['beton_nasos_avto', 'beton', 'boshqa', 'soat', 'Avtobetonnasos (strelali)', 'Автобетононасос (со стрелой)', 'Truck-mounted concrete pump'],
  ['beton_nasos_statsionar', 'beton', 'boshqa', 'soat', 'Statsionar beton nasos', 'Стационарный бетононасос', 'Stationary concrete pump'],
  ['beton_zavodi', 'beton', 'boshqa', 'soat', 'Beton zavodi (BSU)', 'Бетонный завод (БСУ)', 'Batching plant'],
  ['qorishma_zavodi', 'beton', 'boshqa', 'soat', 'Qorishma tuguni (RBU)', 'Растворный узел (РБУ)', 'Mortar plant'],
  ['beton_aralashtirgich', 'beton', 'boshqa', 'soat', 'Beton aralashtirgich (qurilish maydonida)', 'Бетоносмеситель', 'Site concrete mixer'],
  ['qorishma_nasosi', 'beton', 'boshqa', 'soat', 'Suvoq va qorishma nasosi (stansiya)', 'Штукатурная станция', 'Plastering machine'],
  ['beton_ukladchik', 'beton', 'boshqa', 'soat', 'Beton yotqizgich (slipform)', 'Бетоноукладчик', 'Slipform paver'],
  ['beton_kesuvchi', 'beton', 'boshqa', 'soat', 'Beton va asfalt kesuvchi (shov kesgich)', 'Нарезчик швов', 'Concrete saw'],
  ['beton_silliqlash', 'beton', 'boshqa', 'soat', 'Beton silliqlash mashinasi (vertolyot)', 'Затирочная машина', 'Power trowel'],
  ['beton_tashuvchi_bunker', 'beton', 'yuk', 'km', 'Beton bunker (badya) va kran bilan tashish', 'Бадья для бетона', 'Concrete skip'],
];

const YOL: Q[] = [
  ['asfalt_yotqizgich', 'yol', 'boshqa', 'soat', 'Asfalt yotqizgich (ukladchik)', 'Асфальтоукладчик', 'Asphalt paver'],
  ['katok_silliq', 'yol', 'boshqa', 'soat', 'Silliq barabanli katok', 'Каток гладковальцовый', 'Smooth drum roller'],
  ['katok_tebranma', 'yol', 'boshqa', 'soat', 'Tebranma katok', 'Каток вибрационный', 'Vibratory roller'],
  ['katok_pnevmo', 'yol', 'boshqa', 'soat', 'Pnevmog‘ildirakli katok', 'Каток пневмоколёсный', 'Pneumatic tyre roller'],
  ['katok_qolda', 'yol', 'boshqa', 'soat', 'Qo‘lda boshqariladigan kichik katok', 'Ручной каток', 'Walk-behind roller'],
  ['yol_frezasi', 'yol', 'boshqa', 'soat', 'Yo‘l frezasi (sovuq frezerlash)', 'Дорожная фреза', 'Cold planer'],
  ['bitum_purkagich', 'yol', 'boshqa', 'soat', 'Bitum purkagich (avtogudronator)', 'Автогудронатор', 'Bitumen sprayer'],
  ['shagal_sochgich', 'yol', 'boshqa', 'soat', 'Shag‘al sochgich', 'Щебнераспределитель', 'Chip spreader'],
  ['asfalt_zavodi', 'yol', 'boshqa', 'soat', 'Asfalt-beton zavodi (ABZ)', 'Асфальтобетонный завод (АБЗ)', 'Asphalt plant'],
  ['bitum_qozon', 'yol', 'boshqa', 'soat', 'Bitum eritgich qozon', 'Битумный котёл', 'Bitumen boiler'],
  ['yol_chiziq_mashina', 'yol', 'boshqa', 'soat', 'Yo‘l chiziqlari chizish mashinasi', 'Маркировочная машина', 'Road marking machine'],
  ['kochat_supurgich', 'yol', 'boshqa', 'soat', 'Ko‘cha supuruvchi mashina', 'Подметально-уборочная машина', 'Street sweeper'],
  ['suv_sepgich', 'yol', 'boshqa', 'soat', 'Suv sepish (polivomoyka) mashinasi', 'Поливомоечная машина', 'Water sprinkler truck'],
  ['qor_tozalagich', 'yol', 'boshqa', 'soat', 'Qor tozalash texnikasi', 'Снегоуборочная техника', 'Snow removal equipment'],
  ['shagal_maydalagich', 'yol', 'boshqa', 'soat', 'Shag‘al maydalash qurilmasi (drobilka)', 'Дробильная установка', 'Crushing plant'],
  ['elak_qurilma', 'yol', 'boshqa', 'soat', 'Elash (grohot) qurilmasi', 'Грохот', 'Screening plant'],
];

const TRANSPORT: Q[] = [
  ['yuk', 'transport', 'yuk', 'km', 'Yuk avtomobili', 'Грузовой автомобиль', 'Truck', { sinf: 'orta' }],
  ['yuk_pikap', 'transport', 'yuk', 'km', 'Pikap va kichik yuk (≈1 t gacha)', 'Пикап и малотоннажный (до ~1 т)', 'Pickup / small van (≈1 t)', { sinf: 'yengil', yukT: 1 }],
  ['yuk_gazel', 'transport', 'yuk', 'km', 'Yengil yuk (≈1,5 t, Gazel)', 'Малотоннажный грузовик (≈1,5 т)', 'Light truck (≈1.5 t)', { sinf: 'yengil', yukT: 1.5 }],
  ['yuk_3', 'transport', 'yuk', 'km', 'Kichik yuk mashinasi (≈3 t)', 'Грузовик (≈3 т)', 'Small truck (≈3 t)', { sinf: 'kichik', yukT: 3 }],
  ['yuk_5', 'transport', 'yuk', 'km', 'Bortli yuk avtomobili ≈5 t', 'Бортовой автомобиль ≈5 т', 'Flatbed truck ≈5 t', { sinf: 'kichik', yukT: 5 }],
  ['yuk_10', 'transport', 'yuk', 'km', 'Bortli yuk avtomobili ≈10 t', 'Бортовой автомобиль ≈10 т', 'Flatbed truck ≈10 t', { sinf: 'orta', yukT: 10 }],
  ['yuk_20', 'transport', 'yuk', 'km', 'Bortli yuk avtomobili ≈20 t (3 o‘qli)', 'Бортовой автомобиль ≈20 т (3-осный)', 'Flatbed truck ≈20 t (3-axle)', { sinf: 'katta', yukT: 20 }],
  ['samosval', 'transport', 'samosval', 'km', 'Samosval', 'Самосвал', 'Dump truck', { sinf: 'samosval' }],
  ['samosval_5', 'transport', 'samosval', 'km', 'Samosval ≈5 t', 'Самосвал ≈5 т', 'Dump truck ≈5 t', { sinf: 'samosval', yukT: 5 }],
  ['samosval_10', 'transport', 'samosval', 'km', 'Samosval ≈10 t', 'Самосвал ≈10 т', 'Dump truck ≈10 t', { sinf: 'samosval', yukT: 10 }],
  ['samosval_15', 'transport', 'samosval', 'km', 'Samosval ≈15 t', 'Самосвал ≈15 т', 'Dump truck ≈15 t', { sinf: 'samosval', yukT: 15 }],
  ['samosval_25', 'transport', 'samosval', 'km', 'Samosval ≈25 t (6×4)', 'Самосвал ≈25 т (6×4)', 'Dump truck ≈25 t (6x4)', { sinf: 'samosval', yukT: 25 }],
  ['samosval_40', 'transport', 'samosval', 'km', 'Karer samosvali ≈40 t va undan og‘ir', 'Карьерный самосвал ≈40 т и выше', 'Off-highway dump truck ≈40 t+', { sinf: 'samosval', yukT: 40 }],
  ['samosval_tirkama', 'transport', 'samosval', 'km', 'Samosval yarim tirkama (tyagach bilan)', 'Самосвальный полуприцеп с тягачом', 'Tipper semi-trailer', { sinf: 'samosval', yukT: 30 }],
  ['tent_fura', 'transport', 'yuk', 'km', 'Tentli fura (≈20 t)', 'Тентованная фура (≈20 т)', 'Curtain-side semi-trailer (≈20 t)', { sinf: 'tent', yukT: 20 }],
  ['tent_5', 'transport', 'yuk', 'km', 'Tentli yuk avtomobili ≈5 t', 'Тентованный грузовик ≈5 т', 'Tilt truck ≈5 t', { sinf: 'tent', yukT: 5 }],
  ['furgon', 'transport', 'yuk', 'km', 'Yopiq furgon', 'Фургон', 'Box van', { sinf: 'kichik' }],
  ['ref', 'transport', 'yuk', 'km', 'Refrijerator', 'Рефрижератор', 'Refrigerated truck', { sinf: 'ref' }],
  ['tsisterna', 'transport', 'yuk', 'km', 'Avtotsisterna (suv, yoqilg‘i)', 'Автоцистерна', 'Tanker truck'],
  ['sement_tashuvchi', 'transport', 'yuk', 'km', 'Sement tashuvchi (sementovoz)', 'Цементовоз', 'Cement bulk carrier', { sinf: 'katta' }],
  ['sochma_tashuvchi', 'transport', 'yuk', 'km', 'Sochma yuk tashuvchi (zernovoz, mel)', 'Самосвал-зерновоз / сыпучие грузы', 'Bulk carrier', { sinf: 'katta' }],
  ['trubovoz', 'transport', 'yuk', 'km', 'Quvur va uzun yuk tashuvchi (trubovoz)', 'Трубовоз', 'Pipe / long-load carrier', { sinf: 'katta' }],
  ['armatura_tashuvchi', 'transport', 'yuk', 'km', 'Armatura va prokat tashuvchi (≈12 m)', 'Длинномер (арматура, прокат)', 'Long-load truck (rebar, steel)', { sinf: 'katta' }],
  ['plita_tashuvchi', 'transport', 'yuk', 'km', 'Temirbeton plita tashuvchi (plitovoz)', 'Плитовоз', 'Slab carrier', { sinf: 'katta' }],
  ['panel_tashuvchi', 'transport', 'yuk', 'km', 'Panel va blok tashuvchi (panelevoz)', 'Панелевоз', 'Panel carrier', { sinf: 'katta' }],
  ['treyler_tral', 'transport', 'yuk', 'km', 'Treyler (tral, og‘ir texnika tashuvchi)', 'Трал (низкорамный трейлер)', 'Low-loader', { sinf: 'katta' }],
  ['konteyner_tashuvchi', 'transport', 'yuk', 'km', 'Konteyner tashuvchi', 'Контейнеровоз', 'Container carrier', { sinf: 'katta' }],
  ['evakuator', 'transport', 'yuk', 'km', 'Evakuator', 'Эвакуатор', 'Tow truck', { sinf: 'kichik' }],
  ['tirkama', 'transport', 'boshqa', 'km', 'Tirkama (pritsep)', 'Прицеп', 'Trailer'],
  ['traktor_tirkamali', 'transport', 'boshqa', 'soat', 'Traktor tirkamasi bilan', 'Трактор с прицепом', 'Tractor with trailer'],
  ['avtobus', 'transport', 'avtobus', 'km', 'Avtobus', 'Автобус', 'Bus'],
  ['mikroavtobus', 'transport', 'avtobus', 'km', 'Mikroavtobus (xodimlar tashish)', 'Микроавтобус', 'Minibus'],
  ['yengil', 'transport', 'yengil', 'km', 'Yengil avtomobil', 'Легковой автомобиль', 'Passenger car', { yoqilgi: 'benzin' }],
  ['yengil_suv', 'transport', 'yengil', 'km', 'Yo‘ltanlamas (SUV, UAZ)', 'Внедорожник (УАЗ)', 'SUV / 4x4'],
  ['yengil_elektr', 'transport', 'yengil', 'km', 'Elektromobil', 'Электромобиль', 'Electric car', { yoqilgi: 'elektr' }],
  ['yengil_metan', 'transport', 'yengil', 'km', 'Metanda yuruvchi avtomobil', 'Автомобиль на метане', 'CNG car', { yoqilgi: 'metan' }],
  ['yengil_propan', 'transport', 'yengil', 'km', 'Propanda yuruvchi avtomobil', 'Автомобиль на пропане', 'LPG car', { yoqilgi: 'propan' }],
  ['mototsikl', 'transport', 'boshqa', 'km', 'Mototsikl va skuter', 'Мотоцикл и скутер', 'Motorcycle'],
];

const KICHIK: Q[] = [
  ['kompressor', 'kichik', 'boshqa', 'soat', 'Kompressor', 'Компрессор', 'Compressor'],
  ['generator', 'kichik', 'boshqa', 'soat', 'Elektr generator (dizel/benzin)', 'Электростанция (генератор)', 'Generator'],
  ['payvand_agregat', 'kichik', 'boshqa', 'soat', 'Payvandlash agregati', 'Сварочный агрегат', 'Welding set'],
  ['payvand_apparat', 'kichik', 'boshqa', 'soat', 'Payvandlash apparati (invertor)', 'Сварочный аппарат (инвертор)', 'Welding machine'],
  ['vibrotrambovka', 'kichik', 'boshqa', 'soat', 'Vibrotrambovka (qurbaqa)', 'Вибротрамбовка', 'Rammer'],
  ['vibroplita', 'kichik', 'boshqa', 'soat', 'Vibroplita', 'Виброплита', 'Plate compactor'],
  ['chuqur_vibrator', 'kichik', 'boshqa', 'soat', 'Chuqur vibrator (beton uchun)', 'Глубинный вибратор', 'Poker vibrator'],
  ['yuza_vibrator', 'kichik', 'boshqa', 'soat', 'Yuza vibrator (reyka)', 'Поверхностный вибратор', 'Surface vibrator'],
  ['nasos_suv', 'kichik', 'boshqa', 'soat', 'Suv nasosi (motonasos)', 'Мотопомпа', 'Water pump'],
  ['nasos_drenaj', 'kichik', 'boshqa', 'soat', 'Drenaj (cho‘kuvchi) nasos', 'Дренажный насос', 'Submersible dewatering pump'],
  ['nasos_vakuum', 'kichik', 'boshqa', 'soat', 'Vakuum nasos (suv tushirish)', 'Вакуумная установка водопонижения', 'Wellpoint pump'],
  ['perforator', 'kichik', 'boshqa', 'soat', 'Perforator va urma burg‘i', 'Перфоратор', 'Rotary hammer'],
  ['olmos_burg', 'kichik', 'boshqa', 'soat', 'Olmos burg‘ulash qurilmasi (kern)', 'Установка алмазного бурения', 'Core drill'],
  ['devor_kesgich', 'kichik', 'boshqa', 'soat', 'Devor kesgich (shtrobo-rez)', 'Штроборез', 'Wall chaser'],
  ['bolgarka', 'kichik', 'boshqa', 'soat', 'Burchak silliqlash mashinasi (bolgarka)', 'УШМ (болгарка)', 'Angle grinder'],
  ['elektr_arra', 'kichik', 'boshqa', 'soat', 'Elektr arra (disk, zanjirli)', 'Электропила', 'Electric saw'],
  ['benzin_arra', 'kichik', 'boshqa', 'soat', 'Benzin arra (motopila)', 'Бензопила', 'Chainsaw'],
  ['boyoq_apparat', 'kichik', 'boshqa', 'soat', 'Bo‘yoq purkash apparati (airless)', 'Окрасочный аппарат', 'Airless sprayer'],
  ['suvoq_nasos', 'kichik', 'boshqa', 'soat', 'Suvoq purkash agregati', 'Штукатурный агрегат', 'Plaster spraying unit'],
  ['pol_silliqlash', 'kichik', 'boshqa', 'soat', 'Pol silliqlash mashinasi', 'Шлифовальная машина по бетону', 'Floor grinder'],
  ['issiq_havo_isitgich', 'kichik', 'boshqa', 'soat', 'Issiq havo isitgich (teplogenerator)', 'Тепловая пушка', 'Heat gun / space heater'],
  ['osma_yoritish', 'kichik', 'boshqa', 'soat', 'Yoritish minorasi', 'Осветительная мачта', 'Lighting tower'],
  ['yuvish_apparat', 'kichik', 'boshqa', 'soat', 'Yuqori bosimli yuvish apparati (karcher)', 'Мойка высокого давления', 'Pressure washer'],
  ['plitka_kesgich', 'kichik', 'boshqa', 'soat', 'Plitka kesgich (stanok)', 'Плиткорез', 'Tile cutter'],
  ['gaz_kesish', 'kichik', 'boshqa', 'soat', 'Gaz-kesish apparati', 'Газорезательный аппарат', 'Gas cutting set'],
  ['qol_aravasi', 'kichik', 'boshqa', 'soat', 'Qo‘l aravasi va kichik transport (tachka)', 'Строительная тачка', 'Wheelbarrow'],
];

const BOSHQA: Q[] = [
  ['boshqa', 'boshqa', 'boshqa', 'soat', 'Boshqa texnika', 'Прочее', 'Other equipment'],
];

const HAMMASI: Q[] = [...YER, ...KOTARISH, ...BETON, ...YOL, ...TRANSPORT, ...KICHIK, ...BOSHQA];

export const TEXNIKALAR: readonly TexnikaYozuv[] = HAMMASI.map(([kod, guruh, server, hisob, uz, ru, en, x]) => ({
  kod, guruh, server, hisob, uz, ru, en, yoqilgi: x?.yoqilgi ?? 'dizel', sinf: x?.sinf, yukT: x?.yukT, yukM3: x?.yukM3, sin: x?.sin,
}));

/** Eskidan saqlangan kodlar: server CHECK + ERP (Ekskavator, Kran, Samosval, Buldozer, Boshqa) — hammasi reestrda bor bo'lishi shart. */
export const ESKI_TEXNIKA_KODLARI: readonly string[] = [...SERVER_TURLAR, 'ekskavator', 'kran', 'samosval', 'buldozer', 'boshqa'];

/** ERP texnika kartasidagi eski matn qiymatlari → kod. Saqlangan eski qiymat hech qachon yo'qolmasin. */
export const ERP_ESKI_NOM: Readonly<Record<string, string>> = { Ekskavator: 'ekskavator', Kran: 'kran', Samosval: 'samosval', Buldozer: 'buldozer', Boshqa: 'boshqa' };

const KOD_XARITA = new Map(TEXNIKALAR.map((x) => [x.kod, x]));
export const texnikaTopish = (kod: string | null | undefined): TexnikaYozuv | null => (kod ? KOD_XARITA.get(kod) ?? null : null);
export const texnikaQidir = (q: string): TexnikaYozuv[] => qidir(TEXNIKALAR, q);

/** Bazaga (t2_tr_mashina.turi CHECK) yoziladigan ota kod; noma'lum kod — 'boshqa'. */
export const serverTuri = (kod: string | null | undefined): ServerTur => {
  const x = texnikaTopish(kod);
  if (x) return x.server;
  return (SERVER_TURLAR as readonly string[]).includes(kod ?? '') ? (kod as ServerTur) : 'boshqa';
};
/** Yuk birjasi (t2_yb_yuk.mashina_sinf CHECK) sinfi; reestrda sinf yo'q bo'lsa null. */
export const yukSinfi = (kod: string | null | undefined): YukSinf | null => texnikaTopish(kod)?.sinf ?? null;
/** Ota-kod bo'yicha rus nomi (hujjatlar uchun): yuk → «Грузовой автомобиль» va hokazo. */
export const serverTuriRu = (kod: string): string => texnikaTopish(kod)?.ru ?? kod;
