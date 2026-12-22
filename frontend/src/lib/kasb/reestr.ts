/**
 * Kasb va lavozimlar YAGONA reestri (qurilish sohasi). Boshqa modullar shu yerdan import qiladi.
 * QOIDA: kod o'zgartirilmaydi/o'chirilmaydi, faqat qo'shiladi. Eski kodlar (mutaxassis.kasb CHECK: pto, smetachi, prorab,
 * loyihachi, bugalter, muhandis; taklif rollari: usta, brigadir, haydovchi, omborchi, mexanik, inspektor, kadr, taminotchi,
 * sotuvchi, yurist, laborant, dispetcher, sifat, mehnat_muhofaza, tender, ekspert, rahbar) shu yerda o'z kodi bilan turadi.
 * Server enum/CHECK ga bu reestr tegmaydi (u alohida migratsiya talab qiladi — docs/VARIANTLAR_KASB_TEXNIKA.md).
 */
import { qidir, type Til3 } from '../variant/turi';

export type KasbGuruh = 'rahbariyat' | 'itr' | 'loyiha' | 'nazorat' | 'ishchi_asosiy' | 'ishchi_pardoz' | 'ishchi_muhandislik' | 'ishchi_yol' | 'operator' | 'haydovchi' | 'yordamchi' | 'ofis';

export const KASB_GURUHLAR: ReadonlyArray<{ kod: KasbGuruh } & Til3> = [
  { kod: 'rahbariyat', uz: 'Rahbariyat va boshqaruv', ru: 'Руководство и управление', en: 'Management' },
  { kod: 'itr', uz: 'Muhandis-texnik xodimlar (MTX)', ru: 'ИТР (инженерно-технические работники)', en: 'Engineers and technical staff' },
  { kod: 'loyiha', uz: 'Loyihalash va izlanish', ru: 'Проектирование и изыскания', en: 'Design and surveys' },
  { kod: 'nazorat', uz: 'Nazorat, sifat va xavfsizlik', ru: 'Контроль, качество и безопасность', en: 'Supervision, quality and safety' },
  { kod: 'ishchi_asosiy', uz: 'Ishchilar: asosiy qurilish', ru: 'Рабочие: основное строительство', en: 'Trades: main construction' },
  { kod: 'ishchi_pardoz', uz: 'Ishchilar: pardozlash', ru: 'Рабочие: отделка', en: 'Trades: finishing' },
  { kod: 'ishchi_muhandislik', uz: 'Ishchilar: muhandislik tarmoqlari', ru: 'Рабочие: инженерные сети', en: 'Trades: building services' },
  { kod: 'ishchi_yol', uz: 'Ishchilar: yo‘l, obodonlashtirish', ru: 'Рабочие: дороги и благоустройство', en: 'Trades: roads and landscaping' },
  { kod: 'operator', uz: 'Texnika operatorlari va mashinistlar', ru: 'Операторы и машинисты', en: 'Equipment operators' },
  { kod: 'haydovchi', uz: 'Haydovchilar', ru: 'Водители', en: 'Drivers' },
  { kod: 'yordamchi', uz: 'Yordamchi va xizmat xodimlari', ru: 'Вспомогательный и обслуживающий персонал', en: 'Support and service staff' },
  { kod: 'ofis', uz: 'Idora va ta‘minot', ru: 'Офис и снабжение', en: 'Office and supply' },
];

export type KasbYozuv = Til3 & { kod: string; guruh: KasbGuruh; sin?: string };

/** [kod, guruh, uz, ru, en, qo'shimcha qidiruv so'zlari?] */
type Q = [string, KasbGuruh, string, string, string, string?];

const Q_RAHBAR: Q[] = [
  ['rahbar', 'rahbariyat', 'Rahbar (direktor)', 'Руководитель (директор)', 'Director', 'direktor boss'],
  ['direktor_orinbosari', 'rahbariyat', 'Direktor o‘rinbosari', 'Заместитель директора', 'Deputy director'],
  ['ishlab_chiqarish_direktori', 'rahbariyat', 'Ishlab chiqarish direktori', 'Директор по производству', 'Production director'],
  ['texnik_direktor', 'rahbariyat', 'Texnik direktor', 'Технический директор', 'Technical director'],
  ['tijorat_direktori', 'rahbariyat', 'Tijorat direktori', 'Коммерческий директор', 'Commercial director'],
  ['moliya_direktori', 'rahbariyat', 'Moliya direktori', 'Финансовый директор', 'Finance director'],
  ['loyiha_rahbari', 'rahbariyat', 'Loyiha rahbari (menejer)', 'Руководитель проекта', 'Project manager', 'rp pm'],
  ['obyekt_boshlighi', 'rahbariyat', 'Obyekt boshlig‘i', 'Начальник объекта', 'Site manager'],
  ['uchastka_boshlighi', 'rahbariyat', 'Uchastka boshlig‘i', 'Начальник участка', 'Section head'],
  ['prorab', 'rahbariyat', 'Prorab (ish yurituvchi)', 'Прораб', 'Site foreman', 'ish yurituvchi'],
  ['katta_prorab', 'rahbariyat', 'Katta prorab', 'Старший прораб', 'Senior site foreman'],
  ['brigadir', 'rahbariyat', 'Brigadir', 'Бригадир', 'Gang leader'],
  ['usta', 'rahbariyat', 'Usta', 'Мастер', 'Site master'],
  ['smena_ustasi', 'rahbariyat', 'Smena ustasi', 'Сменный мастер', 'Shift master'],
  ['bolim_boshlighi', 'rahbariyat', 'Bo‘lim boshlig‘i', 'Начальник отдела', 'Department head'],
  ['bosh_muhandis', 'rahbariyat', 'Bosh muhandis', 'Главный инженер', 'Chief engineer'],
  ['bosh_mexanik', 'rahbariyat', 'Bosh mexanik', 'Главный механик', 'Chief mechanic'],
  ['bosh_energetik', 'rahbariyat', 'Bosh energetik', 'Главный энергетик', 'Chief power engineer'],
  ['bosh_hisobchi', 'rahbariyat', 'Bosh hisobchi', 'Главный бухгалтер', 'Chief accountant'],
  ['bosh_geodezist', 'rahbariyat', 'Bosh geodezist', 'Главный геодезист', 'Chief surveyor'],
  ['bosh_texnolog', 'rahbariyat', 'Bosh texnolog', 'Главный технолог', 'Chief technologist'],
];

const Q_ITR: Q[] = [
  ['muhandis', 'itr', 'Muhandis', 'Инженер', 'Engineer'],
  ['qurilish_muhandisi', 'itr', 'Qurilish muhandisi', 'Инженер-строитель', 'Civil engineer'],
  ['pto', 'itr', 'PTO muhandisi', 'Инженер ПТО', 'Production-technical engineer', 'pto ishlab chiqarish texnik bolim'],
  ['pto_boshlighi', 'itr', 'PTO boshlig‘i', 'Начальник ПТО', 'Head of PTO'],
  ['smetachi', 'itr', 'Smetachi (smeta muhandisi)', 'Сметчик (инженер-сметчик)', 'Estimator', 'smeta'],
  ['katta_smetachi', 'itr', 'Katta smetachi', 'Ведущий сметчик', 'Senior estimator'],
  ['geodezist', 'itr', 'Geodezist (marksheyder)', 'Геодезист', 'Surveyor', 'marksheyder'],
  ['grafik_muhandisi', 'itr', 'Reja-grafik muhandisi (planovik)', 'Инженер-плановик', 'Scheduler / planning engineer', 'planovik'],
  ['montaj_muhandisi', 'itr', 'Montaj muhandisi', 'Инженер по монтажу', 'Erection engineer'],
  ['texnolog', 'itr', 'Texnolog', 'Технолог', 'Technologist'],
  ['beton_texnologi', 'itr', 'Beton texnologi', 'Технолог бетонного производства', 'Concrete technologist'],
  ['mexanik', 'itr', 'Mexanik', 'Механик', 'Mechanic (fleet)'],
  ['mexanik_kolonna', 'itr', 'Kolonna mexanigi (avtopark)', 'Механик колонны', 'Fleet mechanic'],
  ['energetik', 'itr', 'Energetik (elektr xo‘jaligi)', 'Энергетик', 'Power engineer'],
  ['elektr_muhandisi', 'itr', 'Elektr muhandisi', 'Инженер-электрик', 'Electrical engineer'],
  ['santexnika_muhandisi', 'itr', 'Santexnika (VK) muhandisi', 'Инженер ВК', 'Plumbing engineer'],
  ['ovk_muhandisi', 'itr', 'Isitish-shamollatish (OV) muhandisi', 'Инженер ОВиК', 'HVAC engineer', 'isitish shamollatish konditsioner'],
  ['kuchsiz_tok_muhandisi', 'itr', 'Kuchsiz tok (SS) muhandisi', 'Инженер слаботочных систем', 'Low-voltage systems engineer'],
  ['avtomatika_muhandisi', 'itr', 'Avtomatlashtirish (KIPiA) muhandisi', 'Инженер КИПиА', 'Instrumentation and automation engineer'],
  ['gaz_muhandisi', 'itr', 'Gaz ta‘minoti muhandisi', 'Инженер по газоснабжению', 'Gas supply engineer'],
  ['bim_menejer', 'itr', 'BIM-menejer', 'BIM-менеджер', 'BIM manager'],
  ['bim_modellovchi', 'itr', 'BIM-modellovchi', 'BIM-моделлер', 'BIM modeller'],
  ['tender', 'itr', 'Tender mutaxassisi', 'Специалист по тендерам', 'Tender specialist'],
  ['shartnoma_muhandisi', 'itr', 'Shartnoma va da‘vo muhandisi', 'Инженер по договорам и претензиям', 'Contracts and claims engineer'],
  ['ekspert', 'itr', 'Ekspert', 'Эксперт', 'Expert'],
  ['muhandis_texnolog_beton', 'itr', 'Beton zavodi muhandisi', 'Инженер бетонного завода', 'Batching plant engineer'],
  ['asboblar_muhandisi', 'itr', 'Asbob-uskunalar muhandisi', 'Инженер по оборудованию', 'Equipment engineer'],
];

const Q_LOYIHA: Q[] = [
  ['loyihachi', 'loyiha', 'Loyihachi', 'Проектировщик', 'Designer'],
  ['gip', 'loyiha', 'Bosh loyiha muhandisi (GIP)', 'Главный инженер проекта (ГИП)', 'Chief project engineer', 'gip'],
  ['gap', 'loyiha', 'Bosh arxitektor loyihalari (GAP)', 'Главный архитектор проекта (ГАП)', 'Chief project architect', 'gap'],
  ['arxitektor', 'loyiha', 'Arxitektor', 'Архитектор', 'Architect'],
  ['konstruktor', 'loyiha', 'Konstruktor (KJ/KM)', 'Конструктор (КР/КЖ/КМ)', 'Structural designer'],
  ['elektr_loyihachi', 'loyiha', 'Elektr bo‘limi loyihachisi', 'Проектировщик электроснабжения', 'Electrical designer'],
  ['santexnika_loyihachi', 'loyiha', 'Suv va kanalizatsiya loyihachisi (VK)', 'Проектировщик ВК', 'Plumbing designer'],
  ['ovk_loyihachi', 'loyiha', 'Isitish va shamollatish loyihachisi (OV)', 'Проектировщик ОВиК', 'HVAC designer'],
  ['gaz_loyihachi', 'loyiha', 'Gaz ta‘minoti loyihachisi', 'Проектировщик газоснабжения', 'Gas designer'],
  ['kuchsiz_tok_loyihachi', 'loyiha', 'Kuchsiz tok loyihachisi', 'Проектировщик слаботочных систем', 'Low-voltage designer'],
  ['texnolog_loyihachi', 'loyiha', 'Texnologik loyihachi', 'Инженер-технолог проекта', 'Process designer'],
  ['generalplan_loyihachi', 'loyiha', 'Bosh reja va transport loyihachisi', 'Проектировщик генплана и транспорта', 'Masterplan and transport designer'],
  ['yol_loyihachisi', 'loyiha', 'Avtomobil yo‘llari loyihachisi', 'Проектировщик автомобильных дорог', 'Road designer'],
  ['pos_loyihachisi', 'loyiha', 'QTT (POS) loyihachisi', 'Проектировщик ПОС/ППР', 'Construction organisation designer', 'pos ppr qtt'],
  ['smeta_loyihachisi', 'loyiha', 'Smeta hujjatlari loyihachisi', 'Проектировщик сметной документации', 'Estimating designer'],
  ['interyer_dizayner', 'loyiha', 'Interyer dizayneri', 'Дизайнер интерьера', 'Interior designer'],
  ['landshaft_dizayner', 'loyiha', 'Landshaft dizayneri', 'Ландшафтный дизайнер', 'Landscape designer'],
  ['chizmachi', 'loyiha', 'Chizmachi (CAD operatori)', 'Чертёжник (оператор CAD)', 'Draughtsperson'],
  ['geolog', 'loyiha', 'Muhandis-geolog', 'Инженер-геолог', 'Geotechnical engineer'],
  ['gidrogeolog', 'loyiha', 'Gidrogeolog', 'Гидрогеолог', 'Hydrogeologist'],
  ['izlanish_geodezisti', 'loyiha', 'Muhandislik-geodezik izlanish mutaxassisi', 'Специалист инженерно-геодезических изысканий', 'Survey specialist'],
  ['ekolog', 'loyiha', 'Ekolog', 'Эколог', 'Environmental specialist'],
];

const Q_NAZORAT: Q[] = [
  ['texnik_nazoratchi', 'nazorat', 'Texnik nazoratchi (buyurtmachi)', 'Технический надзор (заказчика)', 'Technical supervisor (client)', 'texnadzor'],
  ['mualliflik_nazorati', 'nazorat', 'Mualliflik nazorati muhandisi', 'Инженер авторского надзора', 'Author supervision engineer', 'avtor nadzor'],
  ['inspektor', 'nazorat', 'Inspektor', 'Инспектор', 'Inspector'],
  ['arxitektura_inspektori', 'nazorat', 'Arxitektura-qurilish nazorati inspektori', 'Инспектор архитектурно-строительного контроля', 'Building control inspector'],
  ['sifat', 'nazorat', 'Sifat nazorati muhandisi (QA/QC)', 'Инженер по качеству (QA/QC)', 'QA/QC engineer', 'qa qc'],
  ['sifat_nazoratchi', 'nazorat', 'Sifat nazoratchisi', 'Контролёр качества', 'Quality controller'],
  ['mehnat_muhofaza', 'nazorat', 'Mehnat muhofazasi va xavfsizlik muhandisi (HSE)', 'Инженер по охране труда и ТБ (HSE)', 'HSE engineer', 'hse tb'],
  ['yongin_xavfsizligi', 'nazorat', 'Yong‘in xavfsizligi mutaxassisi', 'Специалист по пожарной безопасности', 'Fire safety officer'],
  ['ekologiya_nazorati', 'nazorat', 'Ekologik nazorat mutaxassisi', 'Специалист по экологическому контролю', 'Environmental compliance officer'],
  ['laborant', 'nazorat', 'Laborant', 'Лаборант', 'Laboratory technician', 'laboratoriya'],
  ['laboratoriya_boshlighi', 'nazorat', 'Qurilish laboratoriyasi boshlig‘i', 'Начальник строительной лаборатории', 'Laboratory head'],
  ['grunt_laboranti', 'nazorat', 'Grunt laboranti', 'Лаборант по грунтам', 'Soil lab technician'],
  ['beton_laboranti', 'nazorat', 'Beton laboranti', 'Лаборант по бетону', 'Concrete lab technician'],
  ['asfalt_laboranti', 'nazorat', 'Asfalt-beton laboranti', 'Лаборант по асфальтобетону', 'Asphalt lab technician'],
  ['nrk_defektoskopist', 'nazorat', 'Payvand choklarini nazorat qiluvchi (defektoskopist)', 'Дефектоскопист', 'NDT inspector', 'nrk ndt'],
  ['audit_ichki', 'nazorat', 'Ichki auditor', 'Внутренний аудитор', 'Internal auditor'],
];

const Q_ASOSIY: Q[] = [
  ['gishtteruvchi', 'ishchi_asosiy', 'G‘isht teruvchi (g‘ishtchi)', 'Каменщик', 'Bricklayer', 'gishtchi kirpich'],
  ['tosh_teruvchi', 'ishchi_asosiy', 'Tosh teruvchi', 'Каменщик по камню', 'Stonemason'],
  ['betonchi', 'ishchi_asosiy', 'Betonchi (beton ishchisi)', 'Бетонщик', 'Concrete worker'],
  ['beton_pol_ishchisi', 'ishchi_asosiy', 'Beton pol (styazhka) ustasi', 'Мастер по бетонным полам и стяжке', 'Screed / floor slab finisher'],
  ['armaturachi', 'ishchi_asosiy', 'Armaturachi (armatura bog‘lovchi)', 'Арматурщик', 'Rebar fixer', 'armatura'],
  ['opalubkachi', 'ishchi_asosiy', 'Opalubkachi', 'Опалубщик', 'Formworker', 'kalip'],
  ['payvandchi', 'ishchi_asosiy', 'Payvandchi', 'Сварщик', 'Welder'],
  ['payvandchi_elektr', 'ishchi_asosiy', 'Elektr yoyli payvandchi (qo‘lda)', 'Электросварщик ручной сварки', 'Manual arc welder (MMA)'],
  ['payvandchi_gaz', 'ishchi_asosiy', 'Gaz payvandchisi', 'Газосварщик', 'Gas welder'],
  ['payvandchi_yarim_avtomat', 'ishchi_asosiy', 'Yarim avtomat payvandchi (MIG/MAG)', 'Сварщик полуавтоматической сварки', 'Semi-automatic welder (MIG/MAG)'],
  ['payvandchi_argon', 'ishchi_asosiy', 'Argon payvandchisi (TIG)', 'Сварщик аргонодуговой сварки', 'TIG welder', 'argon tig'],
  ['payvandchi_quvur', 'ishchi_asosiy', 'Quvur payvandchisi', 'Сварщик трубопроводов', 'Pipe welder'],
  ['payvandchi_polietilen', 'ishchi_asosiy', 'Polietilen quvur payvandchisi', 'Сварщик полиэтиленовых труб', 'PE pipe fusion welder'],
  ['gaz_kesuvchi', 'ishchi_asosiy', 'Gaz bilan kesuvchi', 'Газорезчик', 'Gas cutter'],
  ['montajchi_konstruksiya', 'ishchi_asosiy', 'Metall konstruksiya montajchisi', 'Монтажник стальных конструкций', 'Steel erector'],
  ['montajchi_temirbeton', 'ishchi_asosiy', 'Temirbeton konstruksiya montajchisi', 'Монтажник железобетонных конструкций', 'Precast concrete erector'],
  ['montajchi_yuqori', 'ishchi_asosiy', 'Balandlikda ishlovchi montajchi', 'Монтажник-высотник', 'High-rise rigger / steel fixer'],
  ['montajchi_sendvich', 'ishchi_asosiy', 'Sendvich-panel montajchisi', 'Монтажник сэндвич-панелей', 'Sandwich panel installer'],
  ['montajchi_lstk', 'ishchi_asosiy', 'Yengil po‘lat konstruksiya (LSTK) montajchisi', 'Монтажник ЛСТК', 'Light steel frame installer'],
  ['stropalchi', 'ishchi_asosiy', 'Stropalchi (yuk ilgichi)', 'Стропальщик', 'Rigger / slinger', 'stropalshik'],
  ['signalchi', 'ishchi_asosiy', 'Signalchi (kran signalchisi)', 'Сигнальщик (такелажник)', 'Banksman / signaller'],
  ['iskalachi', 'ishchi_asosiy', 'Iskala yig‘uvchi (iskalachi)', 'Монтажник строительных лесов', 'Scaffolder', 'iskala lesa'],
  ['duradgor', 'ishchi_asosiy', 'Duradgor (qurilish)', 'Плотник', 'Carpenter'],
  ['stolyar', 'ishchi_asosiy', 'Stolyar (mebel, eshik-deraza)', 'Столяр', 'Joiner'],
  ['tom_yopuvchi', 'ishchi_asosiy', 'Tom yopuvchi', 'Кровельщик', 'Roofer'],
  ['tom_metall_yopuvchi', 'ishchi_asosiy', 'Metall tom (profnastil) yopuvchi', 'Кровельщик по металлу', 'Metal roofer'],
  ['tom_yumshoq_yopuvchi', 'ishchi_asosiy', 'Yumshoq tom (bitum, membrana) yopuvchi', 'Кровельщик по рулонным и мембранным кровлям', 'Membrane / flat roofer'],
  ['gidroizolyatsiyachi', 'ishchi_asosiy', 'Gidroizolyatsiyachi', 'Гидроизолировщик', 'Waterproofer'],
  ['izolyatsiyachi', 'ishchi_asosiy', 'Issiqlik izolyatsiyachisi', 'Изолировщик', 'Insulation installer'],
  ['devorchi_blok', 'ishchi_asosiy', 'Gazobeton va blok teruvchi', 'Каменщик блочной кладки', 'Block layer'],
  ['pechkachi', 'ishchi_asosiy', 'Pechkachi (o‘choq, kamin)', 'Печник', 'Stove / fireplace builder'],
  ['demontajchi', 'ishchi_asosiy', 'Buzish va demontaj ishchisi', 'Рабочий по демонтажу', 'Demolition worker'],
  ['qazuvchi', 'ishchi_asosiy', 'Qo‘lda qazuvchi (zemlekop)', 'Землекоп', 'Excavation labourer'],
  ['svayachi', 'ishchi_asosiy', 'Svay ishchisi', 'Свайщик', 'Piling hand'],
  ['burgulovchi', 'ishchi_asosiy', 'Burg‘ulovchi', 'Бурильщик', 'Driller'],
  ['tunnelchi', 'ishchi_asosiy', 'Tunnel va shaxta ishchisi (prokhodchik)', 'Проходчик', 'Tunneller'],
  ['quduq_qazuvchi', 'ishchi_asosiy', 'Quduq qazuvchi', 'Копщик колодцев', 'Well digger'],
  ['alpinist', 'ishchi_asosiy', 'Sanoat alpinisti', 'Промышленный альпинист', 'Rope-access technician'],
  ['olmos_kesuvchi', 'ishchi_asosiy', 'Olmos bilan kesuvchi va burg‘ulovchi', 'Резчик и бурильщик алмазным инструментом', 'Diamond cutting and coring operator'],
  ['liftmontajchi', 'ishchi_asosiy', 'Lift montajchisi', 'Монтажник лифтов', 'Lift installer'],
  ['chilangar', 'ishchi_asosiy', 'Chilangar (slesar)', 'Слесарь', 'Fitter / locksmith'],
  ['chilangar_montaj', 'ishchi_asosiy', 'Qurilish-montaj chilangari', 'Слесарь-строитель', 'Construction fitter'],
  ['tokar', 'ishchi_asosiy', 'Tokar', 'Токарь', 'Lathe operator'],
  ['temirchi', 'ishchi_asosiy', 'Temirchi (kovka)', 'Кузнец', 'Blacksmith'],
];

const Q_PARDOZ: Q[] = [
  ['suvoqchi', 'ishchi_pardoz', 'Suvoqchi (shtukatur)', 'Штукатур', 'Plasterer', 'shtukatur'],
  ['suvoq_mashina', 'ishchi_pardoz', 'Mashina suvoqchisi', 'Штукатур-машинист', 'Machine plasterer'],
  ['shpatlyovkachi', 'ishchi_pardoz', 'Shpatlyovkachi', 'Шпаклёвщик', 'Skim plasterer'],
  ['plitkachi', 'ishchi_pardoz', 'Plitkachi (kafel yotqizuvchi)', 'Плиточник', 'Tiler', 'kafel'],
  ['boyoqchi', 'ishchi_pardoz', 'Bo‘yoqchi (malyar)', 'Маляр', 'Painter', 'malyar'],
  ['boyoq_purkovchi', 'ishchi_pardoz', 'Bo‘yoq purkovchi (apparat bilan)', 'Маляр-распылитель', 'Spray painter'],
  ['gipsokartonchi', 'ishchi_pardoz', 'Gipsokartonchi', 'Монтажник гипсокартона', 'Drywall installer'],
  ['shift_montajchisi', 'ishchi_pardoz', 'Osma shift montajchisi', 'Монтажник подвесных потолков', 'Suspended ceiling installer'],
  ['oboychi', 'ishchi_pardoz', 'Oboychi (qog‘oz yopishtiruvchi)', 'Обойщик', 'Wallpaper hanger'],
  ['pol_yotqizuvchi', 'ishchi_pardoz', 'Pol yotqizuvchi (parket, laminat, linoleum)', 'Облицовщик полов', 'Floor layer'],
  ['parketchi', 'ishchi_pardoz', 'Parketchi', 'Паркетчик', 'Parquet layer'],
  ['shishachi', 'ishchi_pardoz', 'Shishachi (oyna o‘rnatuvchi)', 'Стекольщик', 'Glazier', 'oyna'],
  ['deraza_montajchisi', 'ishchi_pardoz', 'Deraza va eshik montajchisi', 'Монтажник окон и дверей', 'Window and door installer'],
  ['fasadchi', 'ishchi_pardoz', 'Fasad ishchisi (shamollatiladigan fasad)', 'Фасадчик', 'Facade installer'],
  ['fasad_suvoqchi', 'ishchi_pardoz', 'Fasad suvoqchisi (ho‘l fasad, issiqlik)', 'Фасадчик мокрого фасада', 'ETICS / render facade worker'],
  ['dekorativ_pardozchi', 'ishchi_pardoz', 'Dekorativ pardozchi (lepnina, dekor)', 'Декоратор-лепщик', 'Decorative finisher'],
  ['pardozchi', 'ishchi_pardoz', 'Umumiy pardozchi', 'Отделочник широкого профиля', 'General finisher'],
  ['kamin_toshchi', 'ishchi_pardoz', 'Tabiiy va sun‘iy tosh bilan qoplovchi', 'Облицовщик камнем', 'Stone cladding installer'],
  ['mebel_montajchisi', 'ishchi_pardoz', 'Mebel montajchisi', 'Сборщик мебели', 'Furniture assembler'],
];

const Q_MUHANDISLIK: Q[] = [
  ['santexnik', 'ishchi_muhandislik', 'Santexnik', 'Сантехник', 'Plumber'],
  ['quvur_montajchisi', 'ishchi_muhandislik', 'Quvur o‘tkazgich montajchisi', 'Монтажник трубопроводов', 'Pipefitter'],
  ['kanalizatsiya_montajchisi', 'ishchi_muhandislik', 'Tashqi tarmoqlar (suv, kanalizatsiya) montajchisi', 'Монтажник наружных сетей ВК', 'External utilities pipelayer'],
  ['elektrik', 'ishchi_muhandislik', 'Elektrmontajchi (elektrik)', 'Электромонтажник', 'Electrician'],
  ['elektr_kabel_tortuvchi', 'ishchi_muhandislik', 'Kabel tortuvchi', 'Кабельщик-монтажник', 'Cable installer'],
  ['kabel_muftachi', 'ishchi_muhandislik', 'Kabel muftachisi', 'Кабельщик-спайщик', 'Cable jointer'],
  ['elektr_shit_yigish', 'ishchi_muhandislik', 'Elektr shit yig‘uvchi', 'Сборщик электрощитов', 'Switchboard assembler'],
  ['ovk_montajchisi', 'ishchi_muhandislik', 'Isitish-shamollatish montajchisi', 'Монтажник систем ОВиК', 'HVAC fitter'],
  ['konditsioner_montajchisi', 'ishchi_muhandislik', 'Konditsioner (split) montajchisi', 'Монтажник кондиционеров', 'AC installer'],
  ['havo_kanal_montajchisi', 'ishchi_muhandislik', 'Havo kanali montajchisi', 'Монтажник воздуховодов', 'Ductwork installer'],
  ['gaz_montajchisi', 'ishchi_muhandislik', 'Gaz tarmoqlari montajchisi', 'Монтажник газового оборудования', 'Gas fitter'],
  ['kuchsiz_tok_montajchisi', 'ishchi_muhandislik', 'Kuchsiz tok tarmoqlari montajchisi', 'Монтажник слаботочных систем', 'Low-voltage installer'],
  ['yongin_signal_montajchisi', 'ishchi_muhandislik', 'Yong‘in signalizatsiyasi va o‘chirish montajchisi', 'Монтажник пожарной сигнализации и пожаротушения', 'Fire alarm and sprinkler installer'],
  ['isitish_montajchisi', 'ishchi_muhandislik', 'Isitish tizimlari (radiator, issiq pol) montajchisi', 'Монтажник систем отопления', 'Heating installer'],
  ['nasos_montajchisi', 'ishchi_muhandislik', 'Nasos va qozonxona jihozlari montajchisi', 'Монтажник насосов и котельного оборудования', 'Pump and boiler installer'],
  ['izolyatsiya_quvur', 'ishchi_muhandislik', 'Quvur izolyatsiyachisi', 'Изолировщик трубопроводов', 'Pipe insulator'],
  ['elektr_sinov', 'ishchi_muhandislik', 'Elektr o‘lchash va sinov (laboratoriya) elektrigi', 'Электромонтёр-испытатель', 'Electrical test technician'],
  ['kipia_montajchisi', 'ishchi_muhandislik', 'Asbob-avtomatika (KIPiA) montajchisi', 'Слесарь КИПиА', 'Instrument fitter'],
];

const Q_YOL: Q[] = [
  ['yol_ishchisi', 'ishchi_yol', 'Yo‘l ishchisi', 'Дорожный рабочий', 'Road worker'],
  ['asfalt_yotqizuvchi', 'ishchi_yol', 'Asfalt yotqizuvchi', 'Асфальтировщик', 'Asphalt layer'],
  ['asfalt_pichoqchi', 'ishchi_yol', 'Asfalt qo‘lda tekislovchi (greblo)', 'Асфальтобетонщик (ручной)', 'Asphalt raker'],
  ['bruschatka', 'ishchi_yol', 'Trotuar plitka va bruschatka yotqizuvchi', 'Укладчик тротуарной плитки и брусчатки', 'Paver'],
  ['bordyurchi', 'ishchi_yol', 'Bordyur o‘rnatuvchi', 'Бордюрщик', 'Kerb layer'],
  ['yol_belgi', 'ishchi_yol', 'Yo‘l chiziqlari va belgilari ishchisi', 'Дорожный разметчик', 'Road marking worker'],
  ['yol_belgi_ornatuvchi', 'ishchi_yol', 'Yo‘l belgilari va to‘siq o‘rnatuvchi', 'Монтажник дорожных знаков и ограждений', 'Road sign and barrier installer'],
  ['relsli_yol', 'ishchi_yol', 'Temir yo‘l (izli) ishchisi', 'Монтёр пути', 'Track worker'],
  ['kopik_ishchisi', 'ishchi_yol', 'Ko‘prik ishchisi', 'Мостовик', 'Bridge worker'],
  ['landshaft_ishchisi', 'ishchi_yol', 'Obodonlashtirish ishchisi (landshaft)', 'Рабочий по благоустройству', 'Landscaper'],
  ['bogbon', 'ishchi_yol', 'Bog‘bon', 'Садовник', 'Gardener'],
  ['maysa_ishchisi', 'ishchi_yol', 'Maysazor va sug‘orish tizimi ishchisi', 'Рабочий по газонам и поливу', 'Lawn and irrigation worker'],
  ['kochat_ekuvchi', 'ishchi_yol', 'Daraxt va ko‘chat o‘tqazuvchi', 'Озеленитель', 'Tree planter'],
  ['qishloq_xojalik_melioratsiya', 'ishchi_yol', 'Melioratsiya va ariq ishchisi', 'Рабочий мелиоративных работ', 'Irrigation canal worker'],
];

const Q_OPERATOR: Q[] = [
  ['kran_operatori', 'operator', 'Kran operatori (kranchi)', 'Машинист крана', 'Crane operator', 'kranchi'],
  ['avtokran_mashinisti', 'operator', 'Avtokran mashinisti', 'Машинист автокрана', 'Mobile crane operator'],
  ['minorali_kran_operatori', 'operator', 'Minorali kran operatori', 'Машинист башенного крана', 'Tower crane operator'],
  ['gusenitsa_kran_operatori', 'operator', 'Gusenitsali kran operatori', 'Машинист гусеничного крана', 'Crawler crane operator'],
  ['manipulyator_operatori', 'operator', 'Kran-manipulyator operatori', 'Машинист крана-манипулятора', 'Loader crane operator'],
  ['ekskavatorchi', 'operator', 'Ekskavatorchi', 'Машинист экскаватора', 'Excavator operator'],
  ['mini_ekskavatorchi', 'operator', 'Mini-ekskavator operatori', 'Машинист мини-экскаватора', 'Mini-excavator operator'],
  ['buldozerchi', 'operator', 'Buldozerchi', 'Машинист бульдозера', 'Bulldozer operator'],
  ['yuklagichchi', 'operator', 'Yuklagich (pogruzchik) operatori', 'Машинист погрузчика', 'Loader operator'],
  ['ekskavator_yuklagichchi', 'operator', 'Ekskavator-yuklagich operatori', 'Машинист экскаватора-погрузчика', 'Backhoe loader operator'],
  ['greyderchi', 'operator', 'Greyderchi', 'Машинист автогрейдера', 'Grader operator'],
  ['katokchi', 'operator', 'Katok (yo‘l g‘ildirak) mashinisti', 'Машинист катка', 'Roller operator'],
  ['asfalt_yotqizgich_operatori', 'operator', 'Asfalt yotqizgich mashinisti', 'Машинист асфальтоукладчика', 'Paver operator'],
  ['frezer_operatori', 'operator', 'Sovuq frezerlash mashinisti', 'Машинист дорожной фрезы', 'Cold planer operator'],
  ['skreper_mashinisti', 'operator', 'Skreper mashinisti', 'Машинист скрепера', 'Scraper operator'],
  ['traktorchi', 'operator', 'Traktorchi', 'Тракторист', 'Tractor operator'],
  ['beton_nasos_operatori', 'operator', 'Avtobeton nasos operatori', 'Машинист автобетононасоса', 'Concrete pump operator'],
  ['beton_zavod_operatori', 'operator', 'Beton zavodi (BSU) operatori', 'Оператор бетонного завода', 'Batching plant operator'],
  ['beton_aralashtirgich_operatori', 'operator', 'Beton aralashtirgich operatori', 'Машинист бетоносмесителя', 'Mixer operator'],
  ['burgulash_operatori', 'operator', 'Burg‘ulash qurilmasi mashinisti', 'Машинист буровой установки', 'Drilling rig operator'],
  ['svay_urish_operatori', 'operator', 'Svay urish qurilmasi mashinisti', 'Машинист копровой установки', 'Piling rig operator'],
  ['yuk_lifti_operatori', 'operator', 'Qurilish lifti (yuk-yo‘lovchi) operatori', 'Машинист строительного подъёмника', 'Hoist operator'],
  ['avtovyshka_operatori', 'operator', 'Avtogidropodyomnik (avtovyshka) operatori', 'Машинист автогидроподъёмника', 'Aerial platform operator'],
  ['telehandler_operatori', 'operator', 'Teleskopik yuklagich operatori', 'Машинист телескопического погрузчика', 'Telehandler operator'],
  ['forklift_operatori', 'operator', 'Forklift (avtoyuklagich) haydovchisi', 'Водитель погрузчика', 'Forklift operator'],
  ['kompressorchi', 'operator', 'Kompressor mashinisti', 'Машинист компрессора', 'Compressor operator'],
  ['elektrostansiya_operatori', 'operator', 'Dizel elektrostansiya mashinisti', 'Машинист дизельной электростанции', 'Generator operator'],
  ['qozonxona_operatori', 'operator', 'Qozonxona operatori (kochegar)', 'Оператор котельной', 'Boiler operator'],
  ['nasos_operatori', 'operator', 'Nasos stansiyasi operatori', 'Оператор насосной станции', 'Pump operator'],
];

const Q_HAYDOVCHI: Q[] = [
  ['haydovchi', 'haydovchi', 'Haydovchi', 'Водитель', 'Driver'],
  ['haydovchi_b', 'haydovchi', 'Haydovchi (B toifa, yengil avtomobil)', 'Водитель категории B (легковой)', 'Driver, category B'],
  ['haydovchi_c', 'haydovchi', 'Haydovchi (C toifa, yuk avtomobili)', 'Водитель категории C (грузовой)', 'Driver, category C'],
  ['haydovchi_ce', 'haydovchi', 'Haydovchi (CE toifa, tirkamali)', 'Водитель категории CE (с прицепом)', 'Driver, category CE'],
  ['haydovchi_d', 'haydovchi', 'Haydovchi (D toifa, avtobus)', 'Водитель категории D (автобус)', 'Driver, category D'],
  ['samosval_haydovchisi', 'haydovchi', 'Samosval haydovchisi', 'Водитель самосвала', 'Dump truck driver'],
  ['mikser_haydovchisi', 'haydovchi', 'Avtobeton aralashtirgich haydovchisi', 'Водитель автобетоносмесителя', 'Mixer truck driver'],
  ['bortli_haydovchisi', 'haydovchi', 'Bortli yuk avtomobili haydovchisi', 'Водитель бортового автомобиля', 'Flatbed truck driver'],
  ['fura_haydovchisi', 'haydovchi', 'Fura (tentli tirkama) haydovchisi', 'Водитель фуры (тягач с полуприцепом)', 'Semi-trailer driver'],
  ['treyler_haydovchisi', 'haydovchi', 'Treyler (tral) haydovchisi', 'Водитель трала', 'Low-loader driver'],
  ['tsisterna_haydovchisi', 'haydovchi', 'Avtotsisterna haydovchisi', 'Водитель автоцистерны', 'Tanker driver'],
  ['xavfli_yuk_haydovchisi', 'haydovchi', 'Xavfli yuk (ADR) haydovchisi', 'Водитель опасных грузов (ADR)', 'ADR driver'],
  ['avtobus_haydovchisi', 'haydovchi', 'Xodimlar avtobusi haydovchisi', 'Водитель вахтового автобуса', 'Crew bus driver'],
  ['xizmat_haydovchisi', 'haydovchi', 'Xizmat avtomobili haydovchisi', 'Водитель служебного автомобиля', 'Company car driver'],
  ['evakuator_haydovchisi', 'haydovchi', 'Evakuator haydovchisi', 'Водитель эвакуатора', 'Tow truck driver'],
];

const Q_YORDAMCHI: Q[] = [
  ['oddiy_ishchi', 'yordamchi', 'Oddiy ishchi (yordamchi)', 'Разнорабочий', 'General labourer', 'chernorabochiy'],
  ['qurilish_ishchisi', 'yordamchi', 'Qurilish ishchisi (umumiy)', 'Рабочий строительный', 'Construction worker'],
  ['yuk_tashuvchi', 'yordamchi', 'Yuk tashuvchi (gruzchik)', 'Грузчик', 'Loader hand'],
  ['geodezist_yordamchisi', 'yordamchi', 'Geodezist yordamchisi (reykachi)', 'Помощник геодезиста (реечник)', 'Surveyor assistant / rod person'],
  ['laborant_yordamchisi', 'yordamchi', 'Laborant yordamchisi', 'Помощник лаборанта', 'Lab assistant'],
  ['payvandchi_yordamchisi', 'yordamchi', 'Payvandchi yordamchisi', 'Подсобник сварщика', 'Welder helper'],
  ['montajchi_yordamchisi', 'yordamchi', 'Montajchi yordamchisi', 'Подсобник монтажника', 'Fitter helper'],
  ['qorovul', 'yordamchi', 'Qorovul (qo‘riqchi)', 'Охранник (сторож)', 'Security guard'],
  ['eshik_qorovuli', 'yordamchi', 'Shlagbaum va kirish nazoratchisi', 'Контролёр на КПП', 'Gate controller'],
  ['tozalovchi', 'yordamchi', 'Tozalovchi (uborshchik)', 'Уборщик', 'Cleaner'],
  ['oshpaz', 'yordamchi', 'Oshpaz (obyekt oshxonasi)', 'Повар', 'Cook'],
  ['fel_dsher', 'yordamchi', 'Tibbiyot xodimi (obyekt)', 'Медработник на объекте', 'Site medic'],
  ['vagonchik_boshlighi', 'yordamchi', 'Turar joy (vagon-uy) mudiri', 'Комендант вахтового посёлка', 'Camp manager'],
  ['yoqilgi_quyuvchi', 'yordamchi', 'Yoqilg‘i quyuvchi (zapravshchik)', 'Заправщик', 'Fuel attendant'],
  ['avto_elektrik', 'yordamchi', 'Avtoelektrik', 'Автоэлектрик', 'Auto electrician'],
  ['avtoslesar', 'yordamchi', 'Avtoslesar (avto ustasi)', 'Автослесарь', 'Vehicle mechanic'],
  ['shinomontajchi', 'yordamchi', 'Shinomontajchi (balon ustasi)', 'Шиномонтажник', 'Tyre fitter'],
  ['mojchik', 'yordamchi', 'Mashina yuvuvchi', 'Мойщик машин', 'Vehicle washer'],
];

const Q_OFIS: Q[] = [
  ['bugalter', 'ofis', 'Buxgalter', 'Бухгалтер', 'Accountant', 'buxgalter'],
  ['bugalter_ish_haqi', 'ofis', 'Ish haqi buxgalteri', 'Бухгалтер по заработной плате', 'Payroll accountant'],
  ['bugalter_material', 'ofis', 'Material hisobi buxgalteri', 'Бухгалтер по учёту материалов', 'Materials accountant'],
  ['bugalter_asosiy', 'ofis', 'Asosiy vositalar buxgalteri', 'Бухгалтер по основным средствам', 'Fixed assets accountant'],
  ['kassir', 'ofis', 'Kassir', 'Кассир', 'Cashier'],
  ['iqtisodchi', 'ofis', 'Iqtisodchi', 'Экономист', 'Economist'],
  ['moliyachi', 'ofis', 'Moliyaviy tahlilchi', 'Финансовый аналитик', 'Financial analyst'],
  ['soliq_mutaxassisi', 'ofis', 'Soliq mutaxassisi', 'Налоговый специалист', 'Tax specialist'],
  ['auditor', 'ofis', 'Auditor', 'Аудитор', 'Auditor'],
  ['kadr', 'ofis', 'Kadrlar bo‘yicha mutaxassis (HR)', 'Специалист по кадрам (HR)', 'HR officer', 'hr kadrlar'],
  ['kadrlar_boshlighi', 'ofis', 'Kadrlar bo‘limi boshlig‘i', 'Начальник отдела кадров', 'HR manager'],
  ['mehnat_normalovchi', 'ofis', 'Mehnat me‘yorlash muhandisi', 'Инженер по нормированию труда', 'Labour rating engineer'],
  ['taminotchi', 'ofis', 'Ta‘minotchi (snabjenets)', 'Специалист по снабжению', 'Procurement / supply officer', 'snabjenets'],
  ['taminot_boshlighi', 'ofis', 'Ta‘minot bo‘limi boshlig‘i', 'Начальник отдела снабжения', 'Head of supply'],
  ['xaridchi', 'ofis', 'Xarid menejeri', 'Менеджер по закупкам', 'Purchasing manager'],
  ['omborchi', 'ofis', 'Omborchi (skladchi)', 'Кладовщик', 'Storekeeper', 'sklad'],
  ['ombor_mudiri', 'ofis', 'Ombor mudiri', 'Заведующий складом', 'Warehouse manager'],
  ['dispetcher', 'ofis', 'Dispetcher', 'Диспетчер', 'Dispatcher'],
  ['logist', 'ofis', 'Logist', 'Логист', 'Logistician'],
  ['transport_menejeri', 'ofis', 'Transport va texnika menejeri', 'Менеджер по транспорту и технике', 'Fleet manager'],
  ['yurist', 'ofis', 'Yurist (yuriskonsult)', 'Юрист (юрисконсульт)', 'Lawyer', 'yuriskonsult'],
  ['shartnoma_mutaxassisi', 'ofis', 'Shartnoma mutaxassisi', 'Специалист по договорам', 'Contract administrator'],
  ['sotuvchi', 'ofis', 'Sotuv menejeri', 'Менеджер по продажам', 'Sales manager', 'sotuvchi'],
  ['marketolog', 'ofis', 'Marketolog', 'Маркетолог', 'Marketer'],
  ['kotib', 'ofis', 'Kotib (kotiba)', 'Секретарь', 'Secretary'],
  ['ofis_menejeri', 'ofis', 'Ofis menejeri', 'Офис-менеджер', 'Office manager'],
  ['devonxona', 'ofis', 'Hujjat aylanishi (devonxona) mutaxassisi', 'Делопроизводитель', 'Records clerk'],
  ['arxivarius', 'ofis', 'Arxivchi', 'Архивариус', 'Archivist'],
  ['operator_kiritish', 'ofis', 'Ma‘lumot kiritish operatori', 'Оператор ввода данных', 'Data entry operator'],
  ['it_mutaxassisi', 'ofis', 'IT-mutaxassis', 'ИТ-специалист', 'IT specialist'],
  ['tizim_administratori', 'ofis', 'Tizim administratori', 'Системный администратор', 'System administrator'],
  ['tarjimon', 'ofis', 'Tarjimon', 'Переводчик', 'Translator'],
  ['xojalik_mudiri', 'ofis', 'Xo‘jalik mudiri (AXCh)', 'Заведующий хозяйством (АХЧ)', 'Facilities manager'],
  ['foto_video', 'ofis', 'Foto va video hujjatlashtiruvchi', 'Фото- и видеофиксация', 'Site photographer'],
];

const HAMMASI: Q[] = [
  ...Q_RAHBAR, ...Q_ITR, ...Q_LOYIHA, ...Q_NAZORAT, ...Q_ASOSIY, ...Q_PARDOZ,
  ...Q_MUHANDISLIK, ...Q_YOL, ...Q_OPERATOR, ...Q_HAYDOVCHI, ...Q_YORDAMCHI, ...Q_OFIS,
];

/** Barcha kasb va lavozimlar (guruhlar bo'yicha tartiblangan). */
export const KASBLAR: readonly KasbYozuv[] = HAMMASI.map(([kod, guruh, uz, ru, en, sin]) => ({ kod, guruh, uz, ru, en, sin }));

/** Eskidan saqlangan (server CHECK / taklif roli) kodlar — hammasi reestrda bor bo'lishi shart (test). */
export const ESKI_KASB_KODLARI: readonly string[] = [
  'pto', 'smetachi', 'prorab', 'loyihachi', 'bugalter', 'muhandis',
  'usta', 'brigadir', 'haydovchi', 'omborchi', 'mexanik', 'inspektor', 'kadr', 'taminotchi', 'rahbar', 'sotuvchi', 'yurist', 'laborant',
  'dispetcher', 'sifat', 'mehnat_muhofaza', 'tender', 'ekspert',
];

const KOD_XARITA = new Map(KASBLAR.map((k) => [k.kod, k]));

/** Kod bo'yicha yozuv; noma'lum kod — null. */
export const kasbTopish = (kod: string | null | undefined): KasbYozuv | null => (kod ? KOD_XARITA.get(kod) ?? null : null);

/** Saqlangan matn (kod yoki o'zbekcha nom) → yozuv. Erkin matn bo'lsa — null (u «boshqa» sifatida saqlanadi). */
export function kasbMatndan(matn: string | null | undefined): KasbYozuv | null {
  const m = (matn ?? '').trim();
  if (!m) return null;
  const kodBilan = KOD_XARITA.get(m);
  if (kodBilan) return kodBilan;
  const q = m.toLowerCase();
  return KASBLAR.find((k) => k.uz.toLowerCase() === q || k.ru.toLowerCase() === q || k.en.toLowerCase() === q) ?? null;
}

/** Kasb nomi tanlangan tilda (til: 'uz' | 'ru' | 'en'); noma'lum kod — kodning o'zi. */
export function kasbNomi(kod: string, til: 'uz' | 'ru' | 'en' = 'uz'): string {
  const k = KOD_XARITA.get(kod);
  return k ? k[til] : kod;
}

export const kasbQidir = (q: string): KasbYozuv[] => qidir(KASBLAR, q);
