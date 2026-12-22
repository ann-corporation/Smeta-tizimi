/**
 * material-katalog/daraxt.ts - qurilish MATERIAL kategoriyalari uchun YAGONA daraxt (guruh -> kichik guruh).
 *
 * - Material faqat BITTA kategoriyada turadi: kod `<guruh>.<kichik>` (yoki guruh kodi - kichik guruh tanlanmagan).
 * - Mavjud kodlar bilan moslik: bozor kategoriyalari (lib/bozor/katalog.ts KATEGORIYALAR, 13 ta tovar kodi) `ESKI_KATEGORIYA` orqali
 *   daraxtga tushadi (kodlar saqlanadi, serverda check mavjud: bozor e'loni kategoriya kaliti a-z0-9_ - YANGI kod u yerga YUBORILMAYDI,
 *   `bozorKategoriyasi()` eski 13 ta kalitdan biriga qaytaradi).
 * - Xarajat kategoriyalari (ЧЕЛ/МАШ/МАТ/ОБ/М/К/КАБ/БЕЗ СКЛАД) bu daraxt EMAS: u pul hisobi toifasi (hisob-yadro/kategoriya.ts), serverda
 *   check bilan himoyalangan va o'zgartirilmaydi. Daraxt material TURI uchun (ombor, zayavka, M-29, narx dalili, bozor).
 */
import type { Nom3, Til } from '../hujjat-katalog/turlar';

export type MaterialKichik = { kod: string; nom: Nom3 };
export type MaterialGuruh = { kod: string; nom: Nom3; bozor: string; kichik: readonly MaterialKichik[] };

const k = (kod: string, uz: string, ru: string, en: string): MaterialKichik => ({ kod, nom: { uz, ru, en } });
const g = (kod: string, bozor: string, uz: string, ru: string, en: string, kichik: MaterialKichik[]): MaterialGuruh => ({ kod, bozor, nom: { uz, ru, en }, kichik });

export const MATERIAL_DARAXT: readonly MaterialGuruh[] = [
  g('agregat', 'qum_shagal', 'Agregatlar (qum, shag‘al, tosh)', 'Заполнители (песок, щебень, камень)', 'Aggregates', [
    k('qum', 'Qum', 'Песок', 'Sand'), k('shagal', 'Shag‘al', 'Гравий', 'Gravel'), k('shheben', 'Shcheben (maydalangan tosh)', 'Щебень', 'Crushed stone'),
    k('pgs', 'Qum-shag‘al aralashmasi (PGS)', 'Песчано-гравийная смесь (ПГС)', 'Sand-gravel mix'), k('tosh_tabiiy', 'Tabiiy tosh va valun', 'Природный камень и валун', 'Natural stone and boulders'),
    k('keramzit', 'Keramzit va yengil agregat', 'Керамзит и лёгкие заполнители', 'Expanded clay and light aggregates'), k('grunt', 'Grunt va qazilma tuproq', 'Грунт', 'Soil and fill'),
  ]),
  g('boglovchi', 'sement', 'Bog‘lovchilar va quruq aralashmalar', 'Вяжущие и сухие смеси', 'Binders and dry mixes', [
    k('sement', 'Sement', 'Цемент', 'Cement'), k('ohak', 'Ohak', 'Известь', 'Lime'), k('gips', 'Gips va alebastr', 'Гипс и алебастр', 'Gypsum and plaster'),
    k('quruq_aralashma', 'Quruq qurilish aralashmalari', 'Сухие строительные смеси', 'Dry construction mixes'), k('yelim_plitka', 'Plitka yelimi', 'Плиточный клей', 'Tile adhesive'),
    k('shpaklyovka', 'Shpaklyovka va suvoq', 'Шпатлёвка и штукатурка', 'Putty and plaster'), k('bitum', 'Bitum va bitum emulsiyasi', 'Битум и битумная эмульсия', 'Bitumen and emulsion'),
  ]),
  g('beton_qorishma', 'beton', 'Beton va qorishma (tayyor)', 'Бетон и раствор (готовые)', 'Concrete and mortar (ready-mixed)', [
    k('beton_tovar', 'Tovar beton', 'Товарный бетон', 'Ready-mixed concrete'), k('beton_yengil', 'Yengil va yacheykali beton', 'Лёгкий и ячеистый бетон', 'Light and cellular concrete'),
    k('qorishma', 'Qurilish qorishmasi', 'Строительный раствор', 'Mortar'), k('beton_tayyorlash', 'Beton tagi (tayyorgarlik)', 'Бетонная подготовка', 'Blinding concrete'),
    k('qoshimcha', 'Beton qo‘shimchalari', 'Добавки в бетон', 'Concrete admixtures'), k('shotkrit', 'Torkret va shotkrit', 'Торкрет и шотбетон', 'Shotcrete'),
  ]),
  g('terish', 'gisht', 'Terish materiallari (g‘isht, blok)', 'Кладочные материалы (кирпич, блоки)', 'Masonry', [
    k('gisht_qizil', 'Qizil g‘isht', 'Кирпич керамический', 'Clay brick'), k('gisht_silikat', 'Silikat g‘isht', 'Кирпич силикатный', 'Silicate brick'), k('gisht_yuzaki', 'Yuz g‘ishti (fasad)', 'Облицовочный кирпич', 'Facing brick'),
    k('blok_gazobeton', 'Gazobeton va penobeton blok', 'Газо- и пенобетонные блоки', 'Aerated concrete blocks'), k('blok_beton', 'Beton va keramzitbeton blok', 'Бетонные блоки', 'Concrete blocks'),
    k('blok_tosh', 'Tabiiy tosh blok (kakul, marmar)', 'Блоки из природного камня', 'Natural stone blocks'), k('terish_setka', 'Terish to‘ri va bog‘lagichlar', 'Кладочная сетка и связи', 'Masonry mesh and ties'),
  ]),
  g('metall_armatura', 'armatura', 'Metall va armatura', 'Металл и арматура', 'Metal and rebar', [
    k('armatura_sterjen', 'Armatura sterjenlari', 'Арматура стержневая', 'Rebar bars'), k('armatura_setka', 'Armatura to‘ri', 'Арматурная сетка', 'Rebar mesh'), k('armatura_karkas', 'Armatura karkaslari', 'Арматурные каркасы', 'Rebar cages'),
    k('prokat_balka', 'Balka, shveller, burchak', 'Балка, швеллер, уголок', 'Beams, channels, angles'), k('prokat_list', 'List po‘lat', 'Листовой прокат', 'Steel sheet'), k('quvur_metall', 'Metall quvur va profil', 'Трубы и профили стальные', 'Steel pipes and profiles'),
    k('metall_konstruksiya', 'Tayyor metall konstruksiyalar', 'Металлоконструкции', 'Fabricated steel structures'), k('sim_mix', 'Sim va mix', 'Проволока и гвозди', 'Wire and nails'),
    k('rangsiz_metall', 'Rangli metall (alyuminiy, mis)', 'Цветной металл (алюминий, медь)', 'Non-ferrous metals'), k('zakladnoy', 'Zakladnoy detallar', 'Закладные детали', 'Embedded parts'),
  ]),
  g('yigma_temirbeton', 'beton', 'Yig‘ma temirbeton va beton buyumlar', 'Сборный железобетон и бетонные изделия', 'Precast concrete', [
    k('plita_yopma', 'Yopma plitalari', 'Плиты перекрытия', 'Floor slabs'), k('kolonna_rigel', 'Kolonna va rigel', 'Колонны и ригели', 'Columns and beams'), k('fundament_blok', 'Poydevor bloklari (FBS, stakan)', 'Фундаментные блоки', 'Foundation blocks'),
    k('devor_panel', 'Devor panellari', 'Стеновые панели', 'Wall panels'), k('svay', 'Temirbeton qoziqlar', 'Железобетонные сваи', 'Reinforced concrete piles'), k('zina_mars', 'Zina marshlari va maydonchalar', 'Лестничные марши и площадки', 'Stair flights and landings'),
    k('halqa_quduq', 'Quduq halqalari va quvurlar', 'Кольца колодцев и трубы', 'Manhole rings and pipes'), k('bordyur_plitka', 'Bordyur va yo‘lka plitkasi', 'Бордюры и тротуарная плитка', 'Kerbs and paving'),
  ]),
  g('yogoch', 'yogoch', 'Yog‘och va yog‘och materiallar', 'Древесина и пиломатериалы', 'Timber and wood products', [
    k('taxta', 'Taxta va brus', 'Доска и брус', 'Boards and beams'), k('fanera', 'Fanera, OSB, DSP', 'Фанера, ОСП, ДСП', 'Plywood, OSB, chipboard'), k('opalubka_yogoch', 'Qolip yog‘ochi (opalubka)', 'Опалубочный пиломатериал', 'Formwork timber'),
    k('parket', 'Parket va yog‘och pol', 'Паркет и деревянный пол', 'Parquet and timber flooring'), k('yogoch_konstruksiya', 'Yelimlangan yog‘och konstruksiyalar', 'Клеёные деревянные конструкции', 'Glulam structures'),
    k('antiseptik', 'Antiseptik va yong‘inga qarshi shimdirish', 'Антисептики и антипирены', 'Preservatives and fire retardants'),
  ]),
  g('tom', 'tom_izolyatsiya', 'Tom yopish materiallari', 'Кровельные материалы', 'Roofing', [
    k('profnastil', 'Profnastil va metall tom', 'Профнастил и металлочерепица', 'Profiled sheet and metal tiles'), k('shifer', 'Shifer va yassi list', 'Шифер и плоский лист', 'Slate and flat sheets'), k('bitum_tom', 'Bitumli rulon tom (evroruberoid)', 'Битумные рулонные кровли', 'Bituminous roll roofing'),
    k('membrana_tom', 'Polimer membrana', 'Полимерная мембрана', 'Polymer membrane'), k('chepitsa', 'Tom plitkalari (sopol, bitum)', 'Черепица', 'Roof tiles'), k('tom_aksessuar', 'Tom aksessuarlari va suv oqizish', 'Кровельные аксессуары и водостоки', 'Roof accessories and gutters'),
  ]),
  g('issiqlik_izolyatsiya', 'tom_izolyatsiya', 'Issiqlik va tovush izolyatsiyasi', 'Тепло- и звукоизоляция', 'Thermal and acoustic insulation', [
    k('mineral_paxta', 'Mineral paxta (bazalt)', 'Минеральная вата', 'Mineral wool'), k('penoplast', 'Penoplast va ekstruziyalangan penopolistirol', 'Пенопласт и экструдированный пенополистирол', 'EPS and XPS'),
    k('penopoliuretan', 'Penopoliuretan (PPU)', 'Пенополиуретан (ППУ)', 'Polyurethane foam'), k('foylgali', 'Folgali izolyatsiya', 'Фольгированная изоляция', 'Foil insulation'), k('tovush_izolyatsiya', 'Tovush izolyatsiyasi', 'Звукоизоляция', 'Acoustic insulation'),
    k('quvur_izolyatsiya', 'Quvur izolyatsiyasi', 'Изоляция трубопроводов', 'Pipe insulation'),
  ]),
  g('gidroizolyatsiya', 'tom_izolyatsiya', 'Gidroizolyatsiya va germetiklar', 'Гидроизоляция и герметики', 'Waterproofing and sealants', [
    k('rulon_gidro', 'Rulonli gidroizolyatsiya', 'Рулонная гидроизоляция', 'Roll waterproofing'), k('surtma_gidro', 'Surtma / purkaladigan gidroizolyatsiya', 'Обмазочная гидроизоляция', 'Liquid-applied waterproofing'),
    k('penetron', 'Penetrlovchi gidroizolyatsiya', 'Проникающая гидроизоляция', 'Penetrating waterproofing'), k('shpon_lenta', 'Shov lentalari va suv to‘sgichlar', 'Гидрошпонки и ленты', 'Waterstops and tapes'),
    k('germetik', 'Germetik va mastika', 'Герметики и мастики', 'Sealants and mastics'), k('plyonka', 'Poliyetilen plyonka va geotekstil', 'Плёнки и геотекстиль', 'Films and geotextile'),
  ]),
  g('pardoz', 'boyoq_pardoz', 'Pardozlash materiallari', 'Отделочные материалы', 'Finishing materials', [
    k('gipsokarton', 'Gipsokarton va profil', 'Гипсокартон и профили', 'Plasterboard and studs'), k('plitka_devor', 'Devor plitkasi', 'Плитка настенная', 'Wall tiles'), k('fasad_tizim', 'Fasad tizimlari va kompozit panel', 'Фасадные системы и композитные панели', 'Facade systems and composite panels'),
    k('shift_tizim', 'Osma shift tizimlari', 'Подвесные потолки', 'Suspended ceilings'), k('devor_qoplama', 'Devor qoplamalari (oboy, panel)', 'Обои и стеновые панели', 'Wall coverings'), k('dekor_tosh', 'Dekorativ tosh va suvoq', 'Декоративный камень и штукатурка', 'Decorative stone and render'),
    k('sanitar_pardoz', 'Burchak, profil, listellar', 'Уголки, профили, галтели', 'Trims and profiles'),
  ]),
  g('pol', 'boyoq_pardoz', 'Pol qoplamalari', 'Напольные покрытия', 'Flooring', [
    k('keramogranit', 'Keramogranit va pol plitkasi', 'Керамогранит и плитка для пола', 'Porcelain and floor tiles'), k('linoleum', 'Linoleum va PVX qoplama', 'Линолеум и ПВХ', 'Linoleum and vinyl'), k('laminat', 'Laminat va parket taxta', 'Ламинат и паркетная доска', 'Laminate and engineered wood'),
    k('ustun_pol', 'Ko‘tarma pol va texnik pol', 'Фальшпол и технический пол', 'Raised and technical floors'), k('naliv_pol', 'Quyma (naliv) pol aralashmalari', 'Наливные полы', 'Self-levelling floors'), k('gilam', 'Gilam va kovrolin', 'Ковролин', 'Carpet'),
    k('sport_pol', 'Sport va sanoat pol qoplamasi', 'Спортивные и промышленные покрытия', 'Sports and industrial flooring'),
  ]),
  g('deraza_eshik', 'eshik_deraza', 'Deraza, eshik va vitrajlar', 'Окна, двери и витражи', 'Windows, doors and glazing', [
    k('deraza_pvx', 'PVX / alyuminiy derazalar', 'Окна ПВХ / алюминиевые', 'PVC / aluminium windows'), k('eshik_ichki', 'Ichki eshiklar', 'Двери межкомнатные', 'Interior doors'), k('eshik_tashqi', 'Tashqi va po‘lat eshiklar', 'Двери наружные и стальные', 'Entrance and steel doors'),
    k('eshik_yong', 'Yong‘inga qarshi eshiklar', 'Противопожарные двери', 'Fire doors'), k('vitraj', 'Vitraj va oyna fasadlari', 'Витражи и стеклянные фасады', 'Curtain walls and glazing'), k('oyna', 'Oyna va shisha', 'Стекло', 'Glass'),
    k('furnitura', 'Eshik-deraza furnituralari', 'Фурнитура для окон и дверей', 'Window and door hardware'), k('darvoza', 'Darvoza va rolstavni', 'Ворота и рольставни', 'Gates and roller shutters'),
  ]),
  g('santexnika', 'quvur_santexnika', 'Suv ta’minoti, kanalizatsiya va santexnika', 'Водоснабжение, канализация и сантехника', 'Plumbing and drainage', [
    k('quvur_pp', 'Polipropilen quvurlar', 'Трубы полипропиленовые', 'Polypropylene pipes'), k('quvur_pe', 'Polietilen (PE) quvurlar', 'Трубы полиэтиленовые', 'Polyethylene pipes'), k('quvur_pvx', 'PVX kanalizatsiya quvurlari', 'Трубы ПВХ канализационные', 'PVC drain pipes'),
    k('quvur_cho_yan', 'Cho‘yan va po‘lat quvurlar', 'Трубы чугунные и стальные', 'Cast iron and steel pipes'), k('fitting', 'Fitinglar va ulanmalar', 'Фитинги и соединения', 'Fittings'), k('zadvijka', 'Zadvijka, kran, klapan', 'Задвижки, краны, клапаны', 'Valves and cocks'),
    k('santexnika_buyum', 'Santexnika buyumlari (unitaz, rakovina)', 'Сантехнические приборы', 'Sanitary ware'), k('nasos', 'Nasoslar va gidrofor', 'Насосы и гидрофоры', 'Pumps and boosters'), k('hisoblagich_suv', 'Suv hisoblagichlari', 'Счётчики воды', 'Water meters'),
  ]),
  g('isitish', 'quvur_santexnika', 'Isitish materiallari va uskunalar', 'Отопление: материалы и оборудование', 'Heating', [
    k('radiator', 'Radiatorlar va konvektorlar', 'Радиаторы и конвекторы', 'Radiators and convectors'), k('qozon', 'Qozon va issiqlik generatorlari', 'Котлы и теплогенераторы', 'Boilers'), k('quvur_isitish', 'Isitish quvurlari', 'Трубы отопления', 'Heating pipes'),
    k('issiq_pol', 'Issiq pol tizimlari', 'Тёплые полы', 'Underfloor heating'), k('armatura_isitish', 'Isitish armaturasi va kollektorlar', 'Арматура и коллекторы отопления', 'Heating valves and manifolds'), k('issiqlik_hisoblagich', 'Issiqlik hisoblagichlari', 'Теплосчётчики', 'Heat meters'),
  ]),
  g('ventilyatsiya', 'quvur_santexnika', 'Ventilyatsiya va konditsionerlash', 'Вентиляция и кондиционирование', 'Ventilation and HVAC', [
    k('havo_quvur', 'Havo o‘tkazgichlar va fasonlar', 'Воздуховоды и фасонные части', 'Ducts and fittings'), k('ventilyator', 'Ventilyatorlar', 'Вентиляторы', 'Fans'), k('konditsioner', 'Konditsioner va split tizimlar', 'Кондиционеры и сплит-системы', 'Air conditioners'),
    k('agregat_havo', 'Havo ishlov berish agregatlari', 'Приточно-вытяжные установки', 'Air handling units'), k('panjara_diffuzor', 'Panjara, diffuzor, klapan', 'Решётки, диффузоры, клапаны', 'Grilles, diffusers, dampers'), k('filtr_havo', 'Havo filtrlari', 'Воздушные фильтры', 'Air filters'),
  ]),
  g('elektr', 'elektr', 'Elektr materiallari', 'Электротехнические материалы', 'Electrical', [
    k('kabel_kuch', 'Kuch kabellari', 'Силовые кабели', 'Power cables'), k('sim_elektr', 'Montaj simlari', 'Провода монтажные', 'Wires'), k('lotok_quvur', 'Kabel lotok va gofra quvurlar', 'Кабельные лотки и гофротрубы', 'Cable trays and conduits'),
    k('shit_avtomat', 'Elektr shitlar va avtomatlar', 'Щиты и автоматы', 'Panels and breakers'), k('rozetka_ochirgich', 'Rozetka va o‘chirgichlar', 'Розетки и выключатели', 'Sockets and switches'), k('yoritgich', 'Yoritgichlar va lampalar', 'Светильники и лампы', 'Luminaires and lamps'),
    k('transformator', 'Transformator va taqsimlash uskunalari', 'Трансформаторы и РУ', 'Transformers and switchgear'), k('yashin_zamin', 'Yashindan himoya va zaminlash', 'Молниезащита и заземление', 'Lightning protection and earthing'), k('elektr_hisoblagich', 'Elektr hisoblagichlari', 'Электросчётчики', 'Electricity meters'),
  ]),
  g('kuchsiz_tok', 'elektr', 'Kuchsiz tok va avtomatika', 'Слаботочные системы и автоматика', 'Low-current and automation', [
    k('kabel_aloqa', 'Aloqa va tarmoq kabellari (UTP, optika)', 'Кабели связи и сети (UTP, оптика)', 'Network and fibre cables'), k('videokuzatuv', 'Videokuzatuv', 'Видеонаблюдение', 'CCTV'), k('yong_signal', 'Yong‘in signalizatsiyasi va o‘chirish', 'Пожарная сигнализация и тушение', 'Fire alarm and suppression'),
    k('kirish_nazorat', 'Kirish nazorati va domofon', 'СКУД и домофон', 'Access control and intercom'), k('avtomatika', 'Avtomatika, datchik, kontroller', 'Автоматика, датчики, контроллеры', 'Automation and sensors'), k('ovoz_ogohlantirish', 'Ovozli ogohlantirish', 'Оповещение', 'Public address'),
  ]),
  g('yol_materiallari', 'qum_shagal', 'Yo‘l qurilishi materiallari', 'Дорожные материалы', 'Road materials', [
    k('asfalt_beton', 'Asfalt-beton aralashmasi', 'Асфальтобетонная смесь', 'Asphalt mix'), k('yol_bitum', 'Yo‘l bitumi va emulsiya', 'Дорожный битум и эмульсия', 'Road bitumen and emulsion'), k('geotekstil_yol', 'Geotekstil va geoto‘r', 'Геотекстиль и георешётка', 'Geotextile and geogrid'),
    k('yol_belgi', 'Yo‘l belgilari va chiziqlar', 'Дорожные знаки и разметка', 'Road signs and markings'), k('yol_toska', 'To‘siq va yo‘l to‘siqlari', 'Дорожные ограждения', 'Road barriers'), k('yol_quvur', 'Yo‘l truba va drenaj', 'Дорожные трубы и дренаж', 'Culverts and drainage'),
  ]),
  g('obodonlashtirish', 'tovar_boshqa', 'Obodonlashtirish va ko‘kalamzorlashtirish', 'Благоустройство и озеленение', 'Landscaping', [
    k('daraxt_nihol', 'Daraxt va nihollar', 'Деревья и саженцы', 'Trees and seedlings'), k('chimzor', 'Chimzor va o‘simlik tuprog‘i', 'Газон и растительный грунт', 'Lawn and topsoil'), k('sugorish', 'Sug‘orish tizimlari', 'Системы полива', 'Irrigation'),
    k('kichik_arxitektura', 'Kichik arxitektura shakllari (skameyka, urna)', 'Малые архитектурные формы', 'Street furniture'), k('bolalar_maydoncha', 'Bolalar va sport maydonchasi uskunalari', 'Детские и спортивные площадки', 'Playground equipment'), k('toshplita', 'Yo‘lka toshlari va qoplama', 'Тротуарные покрытия', 'Paving'),
    k('tashqi_yoritish', 'Tashqi yoritish ustunlari', 'Наружное освещение', 'Outdoor lighting'), k('panjara', 'Panjara va to‘siqlar', 'Ограждения', 'Fences'),
  ]),
  g('mahkamlagich', 'tovar_boshqa', 'Mahkamlagichlar va birikmalar', 'Крепёж и соединения', 'Fasteners', [
    k('bolt_gayka', 'Bolt, gayka, shayba', 'Болты, гайки, шайбы', 'Bolts, nuts, washers'), k('samorez', 'Shurup va samorezlar', 'Шурупы и саморезы', 'Screws'), k('dubel_anker', 'Dubel va ankerlar', 'Дюбели и анкеры', 'Dowels and anchors'),
    k('mix', 'Mix va skobalar', 'Гвозди и скобы', 'Nails and staples'), k('elektrod', 'Payvand elektrodlari va sim', 'Сварочные электроды и проволока', 'Welding electrodes and wire'), k('xomut', 'Xomut va tutqichlar', 'Хомуты и держатели', 'Clamps and brackets'),
  ]),
  g('boyoq_kimyo', 'boyoq_pardoz', 'Bo‘yoq, lak va qurilish kimyosi', 'Краски, лаки и строительная химия', 'Paints and chemicals', [
    k('boyoq_suv', 'Suv emulsiyali bo‘yoqlar', 'Водоэмульсионные краски', 'Water-based paints'), k('emal_alkid', 'Emal va alkid bo‘yoqlar', 'Эмали и алкидные краски', 'Enamels'), k('gruntovka', 'Gruntovka va astar', 'Грунтовки', 'Primers'),
    k('lak', 'Lak va antiseptik pardoz', 'Лаки', 'Varnishes'), k('erituvchi', 'Eritgich va suyultirgich', 'Растворители', 'Solvents'), k('antikorroziya_boyoq', 'Antikorroziya va yong‘inga qarshi bo‘yoq', 'Антикоррозийные и огнезащитные краски', 'Anti-corrosion and fire paints'),
    k('kimyo_poliuretan', 'Poliuretan va epoksid kimyosi', 'Полиуретановая и эпоксидная химия', 'Polyurethane and epoxy'), k('yelim_pena', 'Yelim va montaj ko‘pigi', 'Клеи и монтажная пена', 'Adhesives and foam'),
  ]),
  g('yoqilgi_moy', 'tovar_boshqa', 'Yoqilg‘i va moylash materiallari', 'ГСМ (топливо и смазочные материалы)', 'Fuel and lubricants', [
    k('benzin', 'Benzin', 'Бензин', 'Petrol'), k('dizel', 'Dizel yoqilg‘isi', 'Дизельное топливо', 'Diesel'), k('gaz_yoqilgi', 'Gaz (propan, metan)', 'Газ (пропан, метан)', 'Gas (propane, methane)'),
    k('motor_moyi', 'Motor va transmissiya moylari', 'Моторные и трансмиссионные масла', 'Engine and gear oils'), k('gidravlik_moy', 'Gidravlik moy va antifriz', 'Гидравлические масла и антифриз', 'Hydraulic oil and antifreeze'), k('surkov', 'Surkovlar (smazka)', 'Смазки', 'Greases'),
  ]),
  g('asbob_sarf', 'asbob', 'Asbob, inventar va sarf materiallari', 'Инструмент, инвентарь и расходники', 'Tools and consumables', [
    k('qol_asbob', 'Qo‘l asboblari', 'Ручной инструмент', 'Hand tools'), k('elektr_asbob', 'Elektr asboblar', 'Электроинструмент', 'Power tools'), k('olchov_asbob', 'O‘lchov asboblari', 'Измерительный инструмент', 'Measuring instruments'),
    k('iskala_opalubka', 'Iskala va inventar qoliplar', 'Леса и инвентарная опалубка', 'Scaffolding and formwork systems'), k('abraziv', 'Abraziv va kesuvchi disklar', 'Абразивы и диски', 'Abrasives and discs'), k('sarf_boshqa', 'Boshqa sarf materiallari (lenta, ip, plyonka)', 'Прочие расходники', 'Other consumables'),
    k('qadoq', 'Qadoqlash va idish', 'Упаковка и тара', 'Packaging'), k('mebel_inventar', 'Obyekt mebeli va inventari', 'Мебель и инвентарь объекта', 'Site furniture'),
  ]),
  g('shaxsiy_himoya', 'asbob', 'Shaxsiy himoya vositalari (SHHV)', 'СИЗ (средства индивидуальной защиты)', 'PPE', [
    k('kaska', 'Kaska va bosh himoyasi', 'Каски', 'Helmets'), k('maxsus_kiyim', 'Maxsus kiyim', 'Спецодежда', 'Workwear'), k('poyabzal', 'Himoya poyabzali', 'Спецобувь', 'Safety footwear'),
    k('qol_himoya', 'Qo‘lqop va qo‘l himoyasi', 'Перчатки и защита рук', 'Gloves'), k('koz_nafas', 'Ko‘z va nafas himoyasi', 'Защита глаз и органов дыхания', 'Eye and respiratory protection'), k('balandlik_kamar', 'Balandlikda ishlash kamari va arqonlar', 'Страховочные системы', 'Fall protection'),
    k('quloq_himoya', 'Quloq himoyasi', 'Защита слуха', 'Hearing protection'), k('signal_kiyim', 'Signal kiyim va yo‘l belgilari', 'Сигнальная одежда', 'High-visibility clothing'),
  ]),
  g('boshqa', 'tovar_boshqa', 'Boshqa materiallar', 'Прочие материалы', 'Other materials', [
    k('boshqa', 'Boshqa (turi noma’lum)', 'Прочее (тип неизвестен)', 'Other (unknown type)'),
  ]),
];

/** Eski bozor kategoriya kaliti -> daraxt guruhi (13 ta tovar kaliti; qolganlari ish/ijara - material emas). */
export const ESKI_KATEGORIYA: Readonly<Record<string, string>> = {
  sement: 'boglovchi', beton: 'beton_qorishma', armatura: 'metall_armatura', gisht: 'terish', qum_shagal: 'agregat', yogoch: 'yogoch',
  tom_izolyatsiya: 'tom', boyoq_pardoz: 'pardoz', quvur_santexnika: 'santexnika', elektr: 'elektr', eshik_deraza: 'deraza_eshik', asbob: 'asbob_sarf', tovar_boshqa: 'boshqa',
};

const GURUH = new Map(MATERIAL_DARAXT.map((x) => [x.kod, x]));
const KICHIK = new Map<string, { guruh: MaterialGuruh; kichik: MaterialKichik }>();
for (const x of MATERIAL_DARAXT) for (const kk of x.kichik) KICHIK.set(`${x.kod}.${kk.kod}`, { guruh: x, kichik: kk });

/** Daraxt tuguni kodlari: guruh `agregat`, kichik guruh `agregat.qum`. */
export const materialKodlari = (): string[] => [...GURUH.keys(), ...KICHIK.keys()];
export const materialKodi = (kod: string | null | undefined): string | null => {
  const s = String(kod ?? '').trim();
  if (!s) return null;
  if (GURUH.has(s) || KICHIK.has(s)) return s;
  return ESKI_KATEGORIYA[s] ?? null; // eski bozor kaliti -> guruh
};
export function materialNomi(kod: string | null | undefined, til: Til = 'uz'): string {
  const s = materialKodi(kod);
  if (!s) return String(kod ?? '');
  const kk = KICHIK.get(s);
  return kk ? `${kk.guruh.nom[til]} / ${kk.kichik.nom[til]}` : GURUH.get(s)!.nom[til];
}
/** Yangi daraxt kodidan bozor (serverda check bor) eski 13 ta kalitdan birini qaytaradi. */
export function bozorKategoriyasi(kod: string | null | undefined): string | null {
  const s = materialKodi(kod);
  if (!s) return null;
  return (KICHIK.get(s)?.guruh ?? GURUH.get(s)!).bozor;
}
