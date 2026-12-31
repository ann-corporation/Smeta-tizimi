/**
 * hujjat-katalog/turlar.ts - qurilish hujjat TURLARI uchun YAGONA katalog (tanlov ro'yxatlari manbai).
 *
 * Qoidalar:
 *  - Saqlangan kodlar (document_type, hujjat_turi, Disk turi ...) HECH QACHON o'zgarmaydi/o'chirilmaydi: faqat qo'shiladi.
 *  - Bir xil hujjatning ikki yozilishi bo'lsa, bittasi asosiy (kod), qolgani `eski` ro'yxatida: hujjatKodi() ikkalasini ham asosiyga keltiradi.
 *  - Har yozuvda uz / ru / en nom. Guruhlar GURUHLAR da.
 *  - Bu katalog ijro dvigateli reestri (hujjat-dvigatel/reestr.ts: eksportyor, token kaliti) EMAS - u alohida; bu yerda faqat tanlov va nom.
 *    Reestrdagi turga bu katalogda ham yozuv bor (mavjud kalitlar o'zgarmagan).
 *  - Serverda enum/check yo'q: t2_document_registry.document_type va t2_hm_fayl.hujjat_turi erkin matn (btrim). Shartnoma hujjat turi
 *    (shartnoma_hujjat_bogla_v1 tur: asosiy|ds|ilova|boshqa) serverda tekshirilishi mumkin - yangi kodlar u yerga YUBORILMAYDI (hujjatShartnomaTuri).
 */
export type HujjatGuruh =
  | 'ruxsat' | 'loyiha' | 'shartnoma' | 'ijro' | 'sifat' | 'xavfsizlik' | 'oylik' | 'taminot' | 'moliya' | 'kadr' | 'yozishma' | 'topshirish' | 'texnika' | 'boshqa';

export type Nom3 = { uz: string; ru: string; en: string };
export type HujjatTuriYozuv = { kod: string; guruh: HujjatGuruh; nom: Nom3; eski: readonly string[] };

export const GURUHLAR: ReadonlyArray<{ kod: HujjatGuruh; nom: Nom3 }> = [
  { kod: 'ruxsat', nom: { uz: 'Ruxsatnomalar va boshlang‘ich hujjatlar', ru: 'Разрешения и исходные документы', en: 'Permits and initial documents' } },
  { kod: 'loyiha', nom: { uz: 'Loyiha va smeta', ru: 'Проект и смета', en: 'Design and estimate' } },
  { kod: 'shartnoma', nom: { uz: 'Shartnomalar va qo‘shimcha kelishuvlar', ru: 'Договоры и допсоглашения', en: 'Contracts and amendments' } },
  { kod: 'ijro', nom: { uz: 'Ijro hujjatlari', ru: 'Исполнительная документация', en: 'Executive documentation' } },
  { kod: 'sifat', nom: { uz: 'Sifat (sertifikat, pasport, laboratoriya)', ru: 'Качество (сертификаты, паспорта, лаборатория)', en: 'Quality (certificates, passports, lab)' } },
  { kod: 'xavfsizlik', nom: { uz: 'Mehnat muhofazasi va xavfsizlik', ru: 'Охрана труда и безопасность', en: 'Health, safety and environment' } },
  { kod: 'oylik', nom: { uz: 'Oylik yopish (F-2, F-3, M-29 ...)', ru: 'Ежемесячное закрытие (Ф-2, Ф-3, М-29 ...)', en: 'Monthly closing (F-2, F-3, M-29 ...)' } },
  { kod: 'taminot', nom: { uz: 'Ta’minot va ombor', ru: 'Снабжение и склад', en: 'Supply and warehouse' } },
  { kod: 'moliya', nom: { uz: 'Moliya va buxgalteriya', ru: 'Финансы и бухгалтерия', en: 'Finance and accounting' } },
  { kod: 'kadr', nom: { uz: 'Kadrlar', ru: 'Кадры', en: 'HR' } },
  { kod: 'yozishma', nom: { uz: 'Yozishmalar', ru: 'Переписка', en: 'Correspondence' } },
  { kod: 'topshirish', nom: { uz: 'Topshirish va kafolat', ru: 'Сдача и гарантия', en: 'Handover and warranty' } },
  { kod: 'texnika', nom: { uz: 'Texnika hujjatlari', ru: 'Документы по технике', en: 'Machinery documents' } },
  { kod: 'boshqa', nom: { uz: 'Boshqa', ru: 'Прочее', en: 'Other' } },
];

const y = (kod: string, guruh: HujjatGuruh, uz: string, ru: string, en: string, ...eski: string[]): HujjatTuriYozuv => ({ kod, guruh, nom: { uz, ru, en }, eski });

export const HUJJAT_TURLARI_KATALOG: readonly HujjatTuriYozuv[] = [
  /* ---- Ruxsatnomalar va boshlang'ich hujjatlar ---- */
  y('yer_ajratish', 'ruxsat', 'Yer uchastkasi ajratish qarori', 'Решение о выделении земельного участка', 'Land allocation decision'),
  y('yer_kadastr', 'ruxsat', 'Yer kadastr hujjati', 'Кадастровый документ на землю', 'Land cadastre document'),
  y('shaharsozlik_hujjati', 'ruxsat', 'Shaharsozlik hujjati (GPZU)', 'Градостроительный план (ГПЗУ)', 'Urban planning document'),
  y('texnik_shart_suv', 'ruxsat', 'Texnik shartlar: suv ta’minoti', 'Технические условия: водоснабжение', 'Technical conditions: water supply'),
  y('texnik_shart_kanalizatsiya', 'ruxsat', 'Texnik shartlar: kanalizatsiya', 'Технические условия: канализация', 'Technical conditions: sewerage'),
  y('texnik_shart_elektr', 'ruxsat', 'Texnik shartlar: elektr ta’minoti', 'Технические условия: электроснабжение', 'Technical conditions: power supply'),
  y('texnik_shart_gaz', 'ruxsat', 'Texnik shartlar: gaz ta’minoti', 'Технические условия: газоснабжение', 'Technical conditions: gas supply'),
  y('texnik_shart_issiqlik', 'ruxsat', 'Texnik shartlar: issiqlik ta’minoti', 'Технические условия: теплоснабжение', 'Technical conditions: heat supply'),
  y('texnik_shart_aloqa', 'ruxsat', 'Texnik shartlar: aloqa', 'Технические условия: связь', 'Technical conditions: communications'),
  y('texnik_shart_yomgir', 'ruxsat', 'Texnik shartlar: yomg‘ir suvi', 'Технические условия: ливневая канализация', 'Technical conditions: storm drainage'),
  y('qurilish_ruxsatnomasi', 'ruxsat', 'Qurilish ruxsatnomasi', 'Разрешение на строительство', 'Building permit'),
  y('qurilish_boshlash_xabarnomasi', 'ruxsat', 'Qurilish boshlanishi xabarnomasi', 'Уведомление о начале строительства', 'Notice of construction start'),
  y('buzish_ruxsatnomasi', 'ruxsat', 'Buzish (demontaj) ruxsatnomasi', 'Разрешение на снос', 'Demolition permit'),
  y('daraxt_kesish_ruxsati', 'ruxsat', 'Daraxt kesish / ko‘chirish ruxsati', 'Разрешение на вырубку / пересадку деревьев', 'Tree removal permit'),
  y('yol_qazish_ruxsati', 'ruxsat', 'Yo‘l qazish / yopish ruxsati', 'Ордер на земляные работы / перекрытие дороги', 'Excavation / road closure permit'),
  y('geodeziya_asos', 'ruxsat', 'Geodezik asos va razbivka ma’lumotlari', 'Геодезическая основа и данные разбивки', 'Geodetic base and setting-out data'),
  y('muhandislik_izlanish', 'ruxsat', 'Muhandislik izlanishlari hisoboti (geologiya, geodeziya)', 'Отчёт об инженерных изысканиях', 'Engineering survey report'),
  y('ekspertiza_xulosa', 'ruxsat', 'Davlat ekspertizasi xulosasi', 'Заключение государственной экспертизы', 'State expertise conclusion'),
  y('ekologiya_xulosa', 'ruxsat', 'Ekologiya xulosasi', 'Экологическое заключение', 'Environmental conclusion'),
  y('yong_xavfsizligi_xulosa', 'ruxsat', 'Yong‘in xavfsizligi xulosasi', 'Заключение пожарной безопасности', 'Fire safety conclusion'),
  y('sanitariya_xulosa', 'ruxsat', 'Sanitariya-epidemiologiya xulosasi', 'Санитарно-эпидемиологическое заключение', 'Sanitary-epidemiological conclusion'),
  y('litsenziya', 'ruxsat', 'Litsenziya / ruxsat beruvchi hujjat', 'Лицензия / разрешительный документ', 'Licence / permit document'),
  y('malaka_guvohnoma_tashkilot', 'ruxsat', 'Tashkilot malaka guvohnomasi / a’zolik', 'Свидетельство об аттестации / членство', 'Company qualification / membership certificate'),
  y('ishonchnoma', 'ruxsat', 'Ishonchnoma', 'Доверенность', 'Power of attorney'),
  y('tashkilot_rekvizit', 'ruxsat', 'Tashkilot rekvizitlari va ustav hujjatlari', 'Реквизиты и учредительные документы', 'Company details and charter documents'),
  y('obyekt_pasporti', 'ruxsat', 'Qurilish obyekti pasporti', 'Паспорт строительного объекта', 'Construction site passport'),
  y('bosh_reja_kelishuv', 'ruxsat', 'Bosh reja va kelishuv varaqlari', 'Генплан и листы согласования', 'Master plan and approval sheets'),

  /* ---- Loyiha va smeta ---- */
  y('texnik_topshiriq', 'loyiha', 'Texnik topshiriq (TZ)', 'Техническое задание (ТЗ)', 'Technical specification'),
  y('loyiha_hujjati', 'loyiha', 'Loyiha hujjatlari (umumiy)', 'Проектная документация (общая)', 'Design documentation (general)'),
  y('loyiha_arxitektura', 'loyiha', 'Arxitektura bo‘limi', 'Раздел АР (архитектура)', 'Architectural section'),
  y('loyiha_konstruksiya', 'loyiha', 'Konstruksiya bo‘limi (KJ / KM)', 'Раздел КЖ / КМ (конструкции)', 'Structural section'),
  y('loyiha_elektr', 'loyiha', 'Elektr ta’minoti bo‘limi', 'Раздел ЭО / ЭС (электроснабжение)', 'Electrical section'),
  y('loyiha_vk', 'loyiha', 'Suv ta’minoti va kanalizatsiya bo‘limi', 'Раздел ВК (водоснабжение и канализация)', 'Water supply and sewerage section'),
  y('loyiha_isitish_ventilyatsiya', 'loyiha', 'Isitish va ventilyatsiya bo‘limi', 'Раздел ОВ (отопление и вентиляция)', 'Heating and ventilation section'),
  y('loyiha_kuchsiz_tok', 'loyiha', 'Kuchsiz tok bo‘limi', 'Раздел СС (слаботочные системы)', 'Low-current section'),
  y('loyiha_gaz', 'loyiha', 'Gaz ta’minoti bo‘limi', 'Раздел ГСН (газоснабжение)', 'Gas supply section'),
  y('loyiha_bosh_reja', 'loyiha', 'Bosh reja va obodonlashtirish bo‘limi', 'Раздел ГП (генплан и благоустройство)', 'Site plan and landscaping section'),
  y('loyiha_tashkil', 'loyiha', 'Qurilishni tashkil etish loyihasi (QTL / POS)', 'Проект организации строительства (ПОС)', 'Construction organisation design'),
  y('loyiha_ish_ishlab_chiqarish', 'loyiha', 'Ishlarni bajarish loyihasi (PPR)', 'Проект производства работ (ППР)', 'Work execution design'),
  y('texnologik_karta', 'loyiha', 'Texnologik karta', 'Технологическая карта', 'Process method card'),
  y('chizma', 'loyiha', 'Chizma (varaq)', 'Чертёж (лист)', 'Drawing sheet'),
  y('chizma_reviziya', 'loyiha', 'Chizma reviziyasi / almashtirish varag‘i', 'Ревизия чертежа / замена листа', 'Drawing revision'),
  y('loyiha_ozgartirish', 'loyiha', 'Loyiha o‘zgartirish xabarnomasi', 'Извещение об изменении проекта', 'Design change notice'),
  y('hajm_vedomosti', 'loyiha', 'Ishlar hajmi vedomosti', 'Ведомость объёмов работ', 'Bill of quantities'),
  y('smeta', 'loyiha', 'Smeta', 'Смета', 'Estimate'),
  y('smeta_lrv', 'loyiha', 'Smeta - LRV (limit-resurs vedomosti)', 'Смета - ЛРВ (лимитно-ресурсная ведомость)', 'Estimate - limit-resource statement', 'lrv'),
  y('smeta_res', 'loyiha', 'Smeta - RES (resurs smeta)', 'Смета - РЕС (ресурсная)', 'Estimate - resource estimate'),
  y('smeta_lokal', 'loyiha', 'Lokal smeta', 'Локальная смета', 'Local estimate'),
  y('smeta_obyekt', 'loyiha', 'Obyekt smetasi', 'Объектная смета', 'Object estimate'),
  y('smeta_yigma', 'loyiha', 'Yig‘ma smeta hisobi', 'Сводный сметный расчёт', 'Summary estimate'),
  y('smeta_ekspertiza', 'loyiha', 'Smeta ekspertizasi svodi', 'Свод экспертизы сметы', 'Estimate expertise summary'),
  y('resurs_vedomost', 'loyiha', 'Resurslar vedomosti', 'Ведомость ресурсов', 'Resource statement'),
  y('lrv_sverka', 'loyiha', 'LRV ↔ RES solishtirma', 'Сверка ЛРВ ↔ РЕС', 'LRV-RES reconciliation', 'sverka_lrv_res'),
  y('narx_asoslash', 'loyiha', 'Narx asoslash (dalil)', 'Обоснование цен', 'Price justification', 'narx_dalil'),
  y('narx_protokol', 'loyiha', 'Narx kelishuv protokoli', 'Протокол согласования цен', 'Price agreement protocol'),
  y('kommersiya_taklifi', 'loyiha', 'Tijorat taklifi (KP) / narx varag‘i', 'Коммерческое предложение (КП) / прайс-лист', 'Commercial offer / price list'),
  y('loyiha_smeta_fakt', 'loyiha', 'Loyiha-smeta-fakt solishtirmasi', 'Сопоставление проект-смета-факт', 'Design-estimate-actual comparison'),
  y('smeta_dava', 'loyiha', 'Smeta bo‘yicha da’vo', 'Претензия по смете', 'Estimate claim'),
  y('obosnovanie', 'loyiha', 'Bajarilgan hajmlar asosnomasi (F-2 dan tashqari)', 'Обоснование объёмов, не закрытых Ф-2', 'Justification of volumes outside F-2'),
  y('ozgarish_dalili', 'loyiha', 'O‘zgarish dalili (zamena, qo‘shimcha ish)', 'Подтверждение изменения (замена, допработы)', 'Change evidence', 'change_evidence'),
  y('studio_hujjat', 'loyiha', 'Studiya hujjati', 'Документ студии', 'Studio document'),
  y('defekt_vedomost', 'loyiha', 'Defekt vedomosti', 'Дефектная ведомость', 'Defects statement'),

  /* ---- Shartnomalar va qo'shimcha kelishuvlar ---- */
  y('shartnoma', 'shartnoma', 'Shartnoma', 'Договор', 'Contract'),
  y('shartnoma_asosiy', 'shartnoma', 'Asosiy shartnoma (imzolangan nusxa)', 'Основной договор (подписанный)', 'Main contract (signed copy)', 'asosiy', 'contract'),
  y('shartnoma_ds', 'shartnoma', 'Qo‘shimcha kelishuv (DS)', 'Дополнительное соглашение (ДС)', 'Amendment', 'ds'),
  y('shartnoma_ilova', 'shartnoma', 'Shartnoma ilovasi', 'Приложение к договору', 'Contract appendix', 'ilova'),
  y('shartnoma_smeta_ilova', 'shartnoma', 'Ilova: shartnoma smetasi / narx kelishuvi', 'Приложение: смета / протокол цены', 'Appendix: contract estimate / price agreement'),
  y('shartnoma_grafik_ilova', 'shartnoma', 'Ilova: ishlar grafigi', 'Приложение: график работ', 'Appendix: work schedule'),
  y('shartnoma_kelishmovchilik', 'shartnoma', 'Kelishmovchiliklar bayonnomasi', 'Протокол разногласий', 'Protocol of disagreements'),
  y('shartnoma_bekor', 'shartnoma', 'Shartnomani bekor qilish / to‘xtatish hujjati', 'Документ о расторжении / приостановке', 'Termination / suspension document'),
  y('subpudrat_shartnoma', 'shartnoma', 'Subpudrat bitimi (imzolangan)', 'Субподрядный договор (подписанный)', 'Subcontract (signed)'),
  y('tender_hujjati', 'shartnoma', 'Tender hujjatlari', 'Тендерная документация', 'Tender documents'),
  y('tender_bayonnoma', 'shartnoma', 'Tender bayonnomasi', 'Протокол тендера', 'Tender minutes'),
  y('oferta', 'shartnoma', 'Tender oferta (taklif)', 'Тендерная оферта', 'Tender offer'),
  y('taklif_solishtirma', 'shartnoma', 'Takliflar solishtirma jadvali', 'Сравнительная таблица предложений', 'Bid comparison table'),
  y('bank_kafolat', 'shartnoma', 'Bank kafolati', 'Банковская гарантия', 'Bank guarantee'),
  y('sugurta_polisi', 'shartnoma', 'Sug‘urta polisi (qurilish xavfi, javobgarlik)', 'Страховой полис (СМР, ответственность)', 'Insurance policy'),
  y('shartnoma_svod', 'shartnoma', 'Shartnomalar svodi', 'Свод договоров', 'Contracts summary'),

  /* ---- Ijro hujjatlari ---- */
  y('aosr', 'ijro', 'Yashirin ishlar dalolatnomasi (AOSR)', 'Акт освидетельствования скрытых работ (АОСР)', 'Hidden works acceptance act'),
  y('aosr_yer_ishlari', 'ijro', 'AOSR: yer ishlari (qazish, to‘kish, zichlash)', 'АОСР: земляные работы', 'Hidden works: earthworks'),
  y('aosr_asos_tayyorlash', 'ijro', 'AOSR: asos tayyorlash (tuproq asos, qum-shag‘al yostiq)', 'АОСР: подготовка основания', 'Hidden works: base preparation'),
  y('aosr_svay', 'ijro', 'AOSR: qoziq (svay) ishlari', 'АОСР: свайные работы', 'Hidden works: piling'),
  y('aosr_opalubka', 'ijro', 'AOSR: qolip (opalubka) o‘rnatish', 'АОСР: монтаж опалубки', 'Hidden works: formwork'),
  y('aosr_armatura', 'ijro', 'AOSR: armatura o‘rnatish', 'АОСР: армирование', 'Hidden works: reinforcement'),
  y('aosr_beton', 'ijro', 'AOSR: beton quyish', 'АОСР: бетонирование', 'Hidden works: concreting'),
  y('aosr_payvand', 'ijro', 'AOSR: payvandlash ishlari', 'АОСР: сварочные работы', 'Hidden works: welding'),
  y('aosr_metall_konstruksiya', 'ijro', 'AOSR: metall konstruksiya montaji', 'АОСР: монтаж металлоконструкций', 'Hidden works: steel erection'),
  y('aosr_gidroizolyatsiya', 'ijro', 'AOSR: gidroizolyatsiya', 'АОСР: гидроизоляция', 'Hidden works: waterproofing'),
  y('aosr_issiqlik_izolyatsiya', 'ijro', 'AOSR: issiqlik izolyatsiyasi', 'АОСР: теплоизоляция', 'Hidden works: thermal insulation'),
  y('aosr_antikorroziya', 'ijro', 'AOSR: korroziyaga qarshi himoya', 'АОСР: антикоррозионная защита', 'Hidden works: anti-corrosion'),
  y('aosr_yong_himoya', 'ijro', 'AOSR: yong‘inga qarshi qoplama', 'АОСР: огнезащита', 'Hidden works: fireproofing'),
  y('aosr_tom', 'ijro', 'AOSR: tom yopish asoslari', 'АОСР: кровельные основания', 'Hidden works: roofing base'),
  y('aosr_pol_asos', 'ijro', 'AOSR: pol asoslari va stiyajka', 'АОСР: основания полов и стяжка', 'Hidden works: floor base and screed'),
  y('aosr_quvur', 'ijro', 'AOSR: quvur o‘tkazgichlar yotqizish', 'АОСР: прокладка трубопроводов', 'Hidden works: pipe laying'),
  y('aosr_kabel', 'ijro', 'AOSR: kabel yotqizish', 'АОСР: прокладка кабелей', 'Hidden works: cable laying'),
  y('aosr_zaminlash', 'ijro', 'AOSR: yerga ulash (zaminlash)', 'АОСР: заземление', 'Hidden works: earthing'),
  y('aosr_orqa_toldirish', 'ijro', 'AOSR: orqaga to‘ldirish', 'АОСР: обратная засыпка', 'Hidden works: backfilling'),
  y('aosr_yol_asos', 'ijro', 'AOSR: yo‘l asosi va asfalt qatlamlari', 'АОСР: дорожные основания и асфальт', 'Hidden works: road base and asphalt'),
  y('akt_osvidetelstvovaniya', 'ijro', 'Dalolatnoma (guvohlik)', 'Акт освидетельствования', 'Inspection act'),
  y('akt_oraliq_qabul', 'ijro', 'Mas’ul konstruksiyalarni oraliq qabul dalolatnomasi', 'Акт промежуточной приёмки ответственных конструкций', 'Interim acceptance of critical structures'),
  y('akt_geodeziya_asos', 'ijro', 'Geodezik asosni qabul qilish dalolatnomasi', 'Акт приёмки геодезической основы', 'Geodetic base acceptance act'),
  y('akt_sinov_bosim', 'ijro', 'Quvur bosim sinovi dalolatnomasi', 'Акт гидравлического испытания', 'Pressure test act'),
  y('akt_sinov_elektr', 'ijro', 'Elektr o‘lchovlari / izolyatsiya sinovi dalolatnomasi', 'Акт электрических измерений и испытаний', 'Electrical test act'),
  y('akt_sinov_ventilyatsiya', 'ijro', 'Ventilyatsiya sinov va sozlash dalolatnomasi', 'Акт испытания и наладки вентиляции', 'Ventilation test act'),
  y('akt_sinov_yuklama', 'ijro', 'Yuklama sinovi dalolatnomasi', 'Акт нагрузочных испытаний', 'Load test act'),
  y('akt_yuvish', 'ijro', 'Quvurni yuvish va dezinfeksiya dalolatnomasi', 'Акт промывки и дезинфекции трубопроводов', 'Flushing and disinfection act'),
  y('jurnal_umumiy_ish', 'ijro', 'Umumiy ishlar jurnali', 'Общий журнал работ', 'General works journal', 'ish_jurnali'),
  y('jurnal_beton', 'ijro', 'Beton ishlari jurnali', 'Журнал бетонных работ', 'Concrete works journal'),
  y('jurnal_payvand', 'ijro', 'Payvandlash ishlari jurnali', 'Журнал сварочных работ', 'Welding journal'),
  y('jurnal_svay', 'ijro', 'Qoziq (svay) qoqish jurnali', 'Журнал погружения свай', 'Pile driving journal', 'jurnal_qoziq'),
  y('jurnal_kirish_nazorat', 'ijro', 'Kirish nazorati jurnali', 'Журнал входного контроля', 'Incoming control journal', 'kirish_nazorat_jurnal'),
  y('jurnal_muallif_nazorat', 'ijro', 'Muallif nazorati jurnali', 'Журнал авторского надзора', 'Author’s supervision journal'),
  y('jurnal_montaj', 'ijro', 'Konstruksiyalar montaji jurnali', 'Журнал монтажа конструкций', 'Erection journal'),
  y('jurnal_antikorroziya', 'ijro', 'Korroziyaga qarshi himoya jurnali', 'Журнал антикоррозионных работ', 'Anti-corrosion journal'),
  y('jurnal_geodeziya', 'ijro', 'Geodezik ishlar jurnali', 'Журнал геодезических работ', 'Survey works journal'),
  y('jurnal_betonlash_sovuq', 'ijro', 'Qishda betonlash jurnali', 'Журнал зимнего бетонирования', 'Winter concreting journal', 'jurnal_beton_parvarish'),
  y('jurnal_maxsus_ish', 'ijro', 'Maxsus ishlar jurnali', 'Специальный журнал работ', 'Special works journal'),
  y('ijro_sxema', 'ijro', 'Ijro sxemasi (as-built)', 'Исполнительная схема (as-built)', 'As-built scheme'),
  y('geodezik_akt', 'ijro', 'Geodezik akt (o‘qlar, reper, ijro s‘yomkasi)', 'Геодезический акт (оси, реперы, исполнительная съёмка)', 'Survey act (axes, benchmarks, as-built survey)'),
  y('ijro_geodeziya_sxema', 'ijro', 'Ijro geodezik sxema', 'Исполнительная геодезическая схема', 'As-built survey scheme'),
  y('ijro_razbivka', 'ijro', 'Razbivka (hajm taqsimoti)', 'Разбивка объёмов', 'Quantity breakdown'),
  y('ijro_reestr', 'ijro', 'Ijro hujjatlari reestri', 'Реестр исполнительной документации', 'Executive documents register'),
  y('ijro_paket', 'ijro', 'Ijro hujjatlari paketi', 'Пакет исполнительной документации', 'Executive documents package'),
  y('texnadzor_solishtir', 'ijro', 'Texnadzor solishtirmasi', 'Сверка с техническим надзором', 'Technical supervision comparison'),
  y('bajarilmadi', 'ijro', 'Bajarilmadi ro‘yxati', 'Перечень невыполненных работ', 'Not-performed list'),

  /* ---- Sifat ---- */
  y('sifat_sertifikat', 'sifat', 'Kirish nazorati sifat hujjati (sertifikat / pasport)', 'Документ о качестве входного контроля (сертификат / паспорт)', 'Incoming control quality document (certificate / passport)'),
  y('sertifikat_muvofiqlik', 'sifat', 'Muvofiqlik sertifikati', 'Сертификат соответствия', 'Certificate of conformity'),
  y('sifat_pasporti', 'sifat', 'Sifat pasporti', 'Паспорт качества', 'Quality passport'),
  y('texnik_pasport', 'sifat', 'Texnik pasport (uskuna, mahsulot)', 'Технический паспорт (оборудование, изделие)', 'Technical passport'),
  y('gigiyena_sertifikat', 'sifat', 'Gigiyena sertifikati', 'Гигиенический сертификат', 'Hygiene certificate'),
  y('yong_sertifikat', 'sifat', 'Yong‘in sertifikati', 'Пожарный сертификат', 'Fire certificate'),
  y('ishlab_chiqaruvchi_kafolat', 'sifat', 'Ishlab chiqaruvchi kafolat xati', 'Гарантийное письмо производителя', 'Manufacturer warranty letter'),
  y('lab_protokol', 'sifat', 'Laboratoriya sinov protokoli', 'Протокол лабораторных испытаний', 'Lab test protocol'),
  y('lab_beton', 'sifat', 'Beton sinovi protokoli (siqilish, suv o‘tkazmaslik)', 'Протокол испытания бетона', 'Concrete test protocol'),
  y('lab_armatura', 'sifat', 'Armatura / metall sinovi protokoli', 'Протокол испытания арматуры / металла', 'Rebar / metal test protocol'),
  y('lab_tuproq', 'sifat', 'Tuproq zichlanishi protokoli', 'Протокол уплотнения грунта', 'Soil compaction protocol'),
  y('lab_payvand', 'sifat', 'Payvand choklari nazorati protokoli', 'Протокол контроля сварных швов', 'Weld inspection protocol'),
  y('lab_qorishma', 'sifat', 'Qorishma sinovi protokoli', 'Протокол испытания раствора', 'Mortar test protocol'),
  y('lab_asfalt', 'sifat', 'Asfalt-beton sinovi protokoli', 'Протокол испытания асфальтобетона', 'Asphalt test protocol'),
  y('lab_agregat', 'sifat', 'Agregat (qum, shag‘al) sinovi protokoli', 'Протокол испытания заполнителей', 'Aggregate test protocol'),
  y('namuna_akti', 'sifat', 'Beton namunalarini olish akti', 'Акт отбора образцов бетона', 'Concrete sampling act'),
  y('namuna_akti_umumiy', 'sifat', 'Namuna (material) olish dalolatnomasi', 'Акт отбора образцов материалов', 'Material sampling act'),
  y('kirish_nazorat_akti', 'sifat', 'Kirish nazorati dalolatnomasi', 'Акт входного контроля', 'Incoming control act'),
  y('predpisaniya', 'sifat', 'Predpisaniya (texnik nazorat)', 'Предписание технического надзора', 'Supervision order'),
  y('nomuvofiqlik_akti', 'sifat', 'Nomuvofiqlik dalolatnomasi', 'Акт о несоответствии', 'Non-conformity report'),
  y('tuzatish_chorasi', 'sifat', 'Tuzatish choralari rejasi', 'План корректирующих действий', 'Corrective action plan'),
  y('tekshiruv_jurnal', 'sifat', 'Tekshiruvlar jurnali', 'Журнал проверок', 'Inspections journal'),
  y('sifat_rejasi', 'sifat', 'Sifat nazorati rejasi', 'План контроля качества', 'Quality control plan'),

  /* ---- Xavfsizlik ---- */
  y('xavf_instruktaj_jurnal', 'xavfsizlik', 'Instruktaj o‘tkazish jurnali', 'Журнал инструктажа', 'Safety briefing journal'),
  y('xavf_ish_ruxsatnomasi', 'xavfsizlik', 'Ish ruxsatnomasi (naryad-dopusk)', 'Наряд-допуск', 'Permit to work'),
  y('xavf_balandlik', 'xavfsizlik', 'Balandlikda ishlash ruxsatnomasi', 'Допуск к работам на высоте', 'Work at height permit'),
  y('xavf_olov_ishlari', 'xavfsizlik', 'Olovli ishlar ruxsatnomasi', 'Разрешение на огневые работы', 'Hot work permit'),
  y('xavf_baxtsiz_hodisa', 'xavfsizlik', 'Baxtsiz hodisa dalolatnomasi (N-1)', 'Акт о несчастном случае (Н-1)', 'Accident report'),
  y('xavf_baholash', 'xavfsizlik', 'Xavf baholash kartasi', 'Карта оценки рисков', 'Risk assessment'),
  y('xavf_yoriqnoma', 'xavfsizlik', 'Xavfsizlik yo‘riqnomasi', 'Инструкция по охране труда', 'Safety instruction'),
  y('xavf_yong_yoriqnoma', 'xavfsizlik', 'Yong‘in xavfsizligi yo‘riqnomasi', 'Инструкция по пожарной безопасности', 'Fire safety instruction'),
  y('xavf_shaxsiy_himoya', 'xavfsizlik', 'Shaxsiy himoya vositalari berish qaydnomasi', 'Ведомость выдачи СИЗ', 'PPE issue sheet'),
  y('xavf_tibbiy_korik', 'xavfsizlik', 'Tibbiy ko‘rik natijalari', 'Результаты медосмотра', 'Medical check results'),
  y('xavf_kran_korik', 'xavfsizlik', 'Yuk ko‘tarish mexanizmi texnik ko‘rigi', 'Техосвидетельствование грузоподъёмного механизма', 'Lifting equipment inspection'),
  y('xavf_iskala_qabul', 'xavfsizlik', 'Iskala qabul qilish dalolatnomasi', 'Акт приёмки лесов', 'Scaffold acceptance act'),
  y('xavf_elektr_guruh', 'xavfsizlik', 'Elektr xavfsizligi guruhi guvohnomasi', 'Удостоверение по электробезопасности', 'Electrical safety certificate'),
  y('xavf_chiqindi', 'xavfsizlik', 'Qurilish chiqindilari pasporti / hisobi', 'Паспорт / учёт строительных отходов', 'Construction waste record'),

  /* ---- Oylik yopish ---- */
  y('f2', 'oylik', 'Forma-2 (bajarilgan ishlar akti)', 'Форма № 02 (акт выполненных работ)', 'Form 2 (completed works act)', 'f2_hujjat', 'f2_akt', 'act'),
  y('forma3', 'oylik', 'Forma-3 (to‘lov spravkasi)', 'Форма № 3 (справка о стоимости)', 'Form 3 (payment certificate)', 'f3', 'payment_certification'),
  y('nakopitelniy', 'oylik', 'Nakopitelniy vedomost (jamlanma)', 'Накопительная ведомость', 'Cumulative statement', 'cumulative_statement'),
  y('m29', 'oylik', 'M-29 (material sarfi hisoboti)', 'М-29 (отчёт о расходе материалов)', 'M-29 (material consumption report)'),
  y('ostatka', 'oylik', 'Ostatka vedomosti (qolgan hajm)', 'Ведомость остатка', 'Remaining volumes statement'),
  y('slichitelniy', 'oylik', 'Slichitelniy vedomost (solishtirma)', 'Сличительная ведомость', 'Reconciliation statement'),
  y('shartnoma_oylik_paket', 'oylik', 'Shartnoma oylik paketi', 'Ежемесячный пакет по договору', 'Monthly contract package'),
  y('f2_portfel', 'oylik', 'F-2 portfeli', 'Портфель Ф-2', 'F-2 portfolio'),
  y('pereraschet', 'oylik', 'Pereraschet (qayta hisob)', 'Перерасчёт', 'Recalculation'),
  y('akt_sverka', 'oylik', 'Akt-sverka (o‘zaro hisob-kitob)', 'Акт сверки взаиморасчётов', 'Reconciliation act', 'akt_sverki', 'sverka'),
  y('sverka_shartnoma', 'oylik', 'Shartnoma sverkasi', 'Сверка по договору', 'Contract reconciliation'),
  y('sverka_tomon', 'oylik', 'Tomonlar sverkasi', 'Сверка сторон', 'Parties reconciliation'),
  y('davalcheskiy_qabul', 'oylik', 'Davalcheskiy material qabul-topshirish akti', 'Акт приёма-передачи давальческих материалов', 'Customer-supplied materials transfer act'),
  y('davalcheskiy_hisobot', 'oylik', 'Davalcheskiy material sarfi hisoboti', 'Отчёт об использовании давальческих материалов', 'Customer-supplied materials report'),
  y('sub_akt', 'oylik', 'Subpudratchi akti (bajarilgan ish)', 'Акт выполненных работ субподрядчика', 'Subcontractor completion act'),
  y('rahbar_panel', 'oylik', 'Rahbar paneli hisoboti', 'Отчёт панели руководителя', 'Manager dashboard report'),
  y('zakazchik_hisobot', 'oylik', 'Buyurtmachi hisoboti', 'Отчёт заказчику', 'Customer report'),
  y('hujjat_aylanish', 'oylik', 'Hujjat aylanishi', 'Документооборот', 'Document flow'),

  /* ---- Ta'minot va ombor ---- */
  y('zayavka', 'taminot', 'Material zayavkasi', 'Заявка на материалы', 'Material request'),
  y('taminot_buyurtma', 'taminot', 'Yetkazib berish buyurtmasi', 'Заказ поставщику', 'Purchase order', 'buyurtma'),
  y('nakladnoy', 'taminot', 'Yuk xati (tovar-transport nakladnoy)', 'Товарно-транспортная накладная', 'Delivery waybill', 'yuk_ttn'),
  y('tovar_nakladnoy', 'taminot', 'Tovar nakladnoyi', 'Товарная накладная', 'Goods invoice (waybill)'),
  y('kirim_order', 'taminot', 'Kirim orderi (omborga kirim)', 'Приходный ордер', 'Goods receipt note', 'm4'),
  y('chiqim_order', 'taminot', 'Chiqim orderi (ombordan chiqim)', 'Расходный ордер', 'Goods issue note', 'm11', 'm15'),
  y('limit_zabor_karta', 'taminot', 'Limit-zabor kartasi', 'Лимитно-заборная карта', 'Limit-withdrawal card'),
  y('qabul_dalolatnoma', 'taminot', 'Material qabul qilish dalolatnomasi', 'Акт приёмки материалов', 'Material receiving act'),
  y('qaytarish_akti', 'taminot', 'Materialni qaytarish akti', 'Акт возврата материалов', 'Return act'),
  y('spisaniya_akti', 'taminot', 'Spisaniya (hisobdan chiqarish) akti', 'Акт списания', 'Write-off act'),
  y('inventarizatsiya_royxat', 'taminot', 'Inventarizatsiya ro‘yxati', 'Инвентаризационная опись', 'Stocktaking list'),
  y('inventarizatsiya_solishtirma', 'taminot', 'Inventarizatsiya solishtirma vedomosti', 'Сличительная ведомость инвентаризации', 'Stocktaking reconciliation'),
  y('asbob_qabul_akti', 'taminot', 'Asbob qabul-topshirish akti', 'Акт приёма-передачи инструмента', 'Tool handover act'),
  y('asbob_kartochka', 'taminot', 'Berilgan asboblar hisobi kartochkasi', 'Карточка учёта выданного инструмента', 'Issued tools record card'),
  y('ombor_qoralama', 'taminot', 'Ombor kirim qoralamasi', 'Черновик прихода на склад', 'Warehouse receipt draft'),
  y('gtd', 'taminot', 'Yuk bojxona deklaratsiyasi (GTD)', 'Грузовая таможенная декларация (ГТД)', 'Customs declaration'),
  y('taminot_sertifikat_toplam', 'taminot', 'Partiya hujjatlari to‘plami (sertifikat + nakladnoy)', 'Комплект документов партии', 'Batch document set'),
  y('yuk_zayavka', 'taminot', 'Tashish zayavkasi', 'Заявка на перевозку груза', 'Cargo transport request'),
  y('yuk_shartnoma', 'taminot', 'Tashish shartnomasi', 'Договор перевозки груза', 'Cargo carriage contract'),
  y('yuk_ishonchnoma', 'taminot', 'Ishonchnoma (yukni olish)', 'Доверенность на получение ТМЦ', 'Power of attorney to receive goods'),
  y('yuk_akt', 'taminot', 'Bajarilgan xizmat akti (tashish)', 'Акт оказанных услуг по перевозке', 'Transport services acceptance act'),
  y('yuk_sverka', 'taminot', 'Reyslar sverkasi (davr)', 'Акт сверки рейсов', 'Trip reconciliation act'),

  /* ---- Moliya ---- */
  y('tolov_topshiriqnoma', 'moliya', 'To‘lov topshiriqnomasi', 'Платёжное поручение', 'Payment order'),
  y('schet', 'moliya', 'To‘lov uchun schet', 'Счёт на оплату', 'Invoice for payment'),
  y('esf', 'moliya', 'Elektron schet-faktura (ESF)', 'Электронная счёт-фактура (ЭСФ)', 'Electronic invoice', 'schet_faktura', 'invoice'),
  y('kassa_order', 'moliya', 'Kassa orderi', 'Кассовый ордер', 'Cash order'),
  y('avans_hisobot', 'moliya', 'Avans hisoboti', 'Авансовый отчёт', 'Advance report'),
  y('bank_vypiska', 'moliya', 'Bank ko‘chirmasi', 'Банковская выписка', 'Bank statement'),
  y('oborot_saldo', 'moliya', 'Oborot-saldo vedomosti', 'Оборотно-сальдовая ведомость', 'Trial balance'),
  y('bux_hisobot', 'moliya', 'Buxgalteriya hisoboti', 'Бухгалтерский отчёт', 'Accounting report'),
  y('qarzdorlik', 'moliya', 'Qarzdorlik asosnomasi', 'Обоснование задолженности', 'Debt justification'),
  y('moliya_tahlil', 'moliya', 'Moliyaviy tahlil', 'Финансовый анализ', 'Financial analysis'),
  y('boshqaruv_hisobot', 'moliya', 'Boshqaruv hisoboti', 'Управленческий отчёт', 'Management report'),
  y('avans_kafolat_xat', 'moliya', 'Avans to‘lovi bo‘yicha xat / hisob-kitob', 'Письмо / расчёт по авансу', 'Advance payment letter'),
  y('tolov_tasdiq', 'moliya', 'To‘lovni tasdiqlovchi hujjat', 'Подтверждение оплаты', 'Payment confirmation'),

  /* ---- Kadrlar ---- */
  y('qabul_buyruq', 'kadr', 'Ishga qabul buyrug‘i', 'Приказ о приёме на работу', 'Hiring order'),
  y('bosh_buyruq', 'kadr', 'Ishdan bo‘shatish buyrug‘i', 'Приказ об увольнении', 'Dismissal order'),
  y('tatil_buyruq', 'kadr', 'Mehnat ta’tili buyrug‘i', 'Приказ об отпуске', 'Leave order'),
  y('mehnat_shartnoma', 'kadr', 'Mehnat shartnomasi', 'Трудовой договор', 'Employment contract'),
  y('shaxsiy_karta', 'kadr', 'Shaxsiy karta (T-2)', 'Личная карточка (Т-2)', 'Personal card'),
  y('tabel', 'kadr', 'Ish vaqti tabeli', 'Табель учёта рабочего времени', 'Timesheet'),
  y('ish_haqi_vedomost', 'kadr', 'Ish haqi hisoblash vedomosti', 'Ведомость начисления заработной платы', 'Payroll statement', 'ish_haqi'),
  y('kalendar_reja', 'loyiha', 'Kalendar reja (ish ishlab chiqarish grafigi)', 'Календарный план производства работ', 'Construction schedule (calendar plan)'),
  y('kunlik_hisobot', 'ijro', 'Buyurtmachiga kunlik hisobot', 'Ежедневный отчёт о ходе строительства', 'Daily progress report to the client'),
  y('naryad', 'kadr', 'Naryad-topshiriq (brigada)', 'Наряд-задание бригаде', 'Crew work order'),
  y('komandirovka_buyruq', 'kadr', 'Xizmat safari buyrug‘i', 'Приказ о командировке', 'Business trip order'),
  y('jazo_buyruq', 'kadr', 'Rag‘batlantirish / intizomiy buyruq', 'Приказ о поощрении / взыскании', 'Incentive / disciplinary order'),
  y('lavozim_yoriqnoma', 'kadr', 'Lavozim yo‘riqnomasi', 'Должностная инструкция', 'Job description'),
  y('malaka_hujjat_xodim', 'kadr', 'Xodim malaka hujjati (guvohnoma, diplom)', 'Квалификационный документ работника', 'Employee qualification document'),

  /* ---- Yozishmalar ---- */
  y('xat', 'yozishma', 'Xat (umumiy)', 'Письмо (общее)', 'Letter'),
  y('soprovod_xat', 'yozishma', 'Kuzatuv xati', 'Сопроводительное письмо', 'Cover letter', 'soprovod'),
  y('talabnoma', 'yozishma', 'Talabnoma', 'Требование', 'Demand letter'),
  y('ogohlantirish', 'yozishma', 'Ogohlantirish xati', 'Предупреждение', 'Warning letter'),
  y('javob_xati', 'yozishma', 'Javob xati', 'Ответное письмо', 'Reply letter'),
  y('kiruvchi_xat', 'yozishma', 'Kiruvchi xat (ro‘yxatga olingan)', 'Входящее письмо', 'Incoming letter'),
  y('chiquvchi_xat', 'yozishma', 'Chiquvchi xat (ro‘yxatga olingan)', 'Исходящее письмо', 'Outgoing letter'),
  y('ariza', 'yozishma', 'Ariza', 'Заявление', 'Application'),
  y('pretenziya', 'yozishma', 'Pretenziya (e’tiroz)', 'Претензия', 'Claim'),
  y('bildirishnoma', 'yozishma', 'Rasmiy bildirishnoma', 'Официальное уведомление', 'Formal notice'),
  y('muddat_uzaytirish_xat', 'yozishma', 'Muddatni uzaytirish so‘rovi', 'Запрос о продлении срока', 'Extension request'),
  y('majlis_bayonnoma', 'yozishma', 'Majlis (yig‘ilish) bayonnomasi', 'Протокол совещания', 'Meeting minutes'),
  y('buyruq_farmoyish', 'yozishma', 'Buyruq / farmoyish (ichki)', 'Приказ / распоряжение (внутренний)', 'Internal order'),
  y('telefonogramma', 'yozishma', 'Telefonogramma / elektron xabar', 'Телефонограмма / электронное сообщение', 'Telephone / electronic message'),

  /* ---- Topshirish va kafolat ---- */
  y('yakuniy_qabul', 'topshirish', 'Yakuniy qabul dalolatnomasi', 'Акт приёмки законченного строительством объекта', 'Final acceptance act', 'handover'),
  y('ishchi_komissiya_akti', 'topshirish', 'Ishchi komissiya dalolatnomasi', 'Акт рабочей комиссии', 'Working commission act'),
  y('davlat_komissiya_akti', 'topshirish', 'Davlat qabul komissiyasi dalolatnomasi', 'Акт государственной приёмочной комиссии', 'State acceptance commission act'),
  y('foydalanish_topshirish', 'topshirish', 'Foydalanishga topshirish hujjati', 'Документ о вводе в эксплуатацию', 'Commissioning document'),
  y('ijro_topshirish_akti', 'topshirish', 'Ijro hujjatlarini topshirish dalolatnomasi', 'Акт передачи исполнительной документации', 'As-built documents handover act'),
  y('ekspluatatsiya_yoriqnoma', 'topshirish', 'Ekspluatatsiya yo‘riqnomasi', 'Инструкция по эксплуатации', 'Operation manual'),
  y('nuqson_dalolatnoma', 'topshirish', 'Nuqson dalolatnomasi', 'Дефектный акт', 'Defect act'),
  y('nuqson_bartaraf_akti', 'topshirish', 'Nuqsonlar bartaraf etilgani dalolatnomasi', 'Акт устранения недостатков', 'Defect rectification act'),
  y('kafolat_majburiyat', 'topshirish', 'Kafolat majburiyatnomasi', 'Гарантийное обязательство', 'Warranty undertaking'),
  y('kafolat_nazorat', 'topshirish', 'Kafolat davri ko‘rik dalolatnomasi', 'Акт осмотра в гарантийный период', 'Warranty period inspection act'),
  y('kadastr_royxat', 'topshirish', 'Kadastr hujjati / mulk ro‘yxati', 'Кадастровый документ / регистрация', 'Cadastre / registration document'),

  /* ---- Texnika ---- */
  y('putevoy', 'texnika', 'Yo‘l varag‘i', 'Путевой лист', 'Waybill (trip sheet)', 'yuk_putevoy'),
  y('raport', 'texnika', 'Mashina ish soati raporti', 'Рапорт машиниста (машино-часы)', 'Machine hours report'),
  y('gsm', 'texnika', 'Yoqilg‘i sarfi qaydnomasi', 'Ведомость расхода ГСМ', 'Fuel consumption sheet'),
  y('texnika_pasport', 'texnika', 'Texnika pasporti / ro‘yxatdan o‘tish', 'Паспорт / регистрация техники', 'Machinery passport / registration'),
  y('texnika_ijara_akti', 'texnika', 'Texnika ijarasi bajarilish dalolatnomasi', 'Акт оказанных услуг по аренде техники', 'Machinery rental act'),
  y('texnika_tamir', 'texnika', 'Texnik xizmat / ta’mir dalolatnomasi', 'Акт ТО / ремонта техники', 'Maintenance / repair act'),
  y('texnika_defekt_vedomost', 'texnika', 'Ta’mir uchun nuqsonlar vedomosti', 'Дефектная ведомость на ремонт', 'Repair defects statement'),
  y('texnika_to_grafik', 'texnika', 'Texnik xizmat (TO) grafigi', 'График технического обслуживания', 'Maintenance schedule'),
  y('texnika_korik', 'texnika', 'Texnik ko‘rik / diagnostika dalolatnomasi', 'Акт техосмотра / диагностики', 'Inspection / diagnostics act'),

  /* ---- Boshqa ---- */
  y('boshqa', 'boshqa', 'Boshqa hujjat', 'Прочий документ', 'Other document'),
  y('foto_dalil', 'boshqa', 'Foto / video dalil', 'Фото / видео подтверждение', 'Photo / video evidence'),
  /* ---- Hodisa → hujjat (22.12.2026: har amal rasmiy hujjat qoldiradi) ---- */
  y('zamena_akti', 'loyiha', 'Material / ish zamena akti', 'Акт замены материала (работы)', 'Replacement act'),
  y('bajarilmadi_akti', 'ijro', 'Bajarilmaganlik akti (talab asosi)', 'Акт о невыполнении работ', 'Non-performance act'),
  y('esm7', 'texnika', 'Mashina ishlari spravkasi (ESM-7)', 'Справка о работах машин и механизмов (ЭСМ-7)', 'Machinery services statement (ESM-7)'),
  y('sotuv_akt', 'topshirish', 'Qabul-topshirish akti (sotuv)', 'Акт приёма-передачи (продажа)', 'Handover act (sale)'),
  y('skan_nusxa', 'boshqa', 'Skan nusxa (turi noma’lum)', 'Скан-копия (тип неизвестен)', 'Scanned copy (type unknown)'),
];

/* ---------- qidiruv va moslash ---------- */
const BY_KOD = new Map<string, HujjatTuriYozuv>();
const BY_ESKI = new Map<string, string>();
for (const t of HUJJAT_TURLARI_KATALOG) {
  BY_KOD.set(t.kod, t);
  for (const e of t.eski) BY_ESKI.set(e, t.kod);
}

/** `kompaniya_<asos>` Disk prefiksini olib tashlaydi (Diskdagi kompaniya darajasi kodlari). */
const asosKod = (k: string) => (k.startsWith('kompaniya_') && !BY_KOD.has(k) && !BY_ESKI.has(k) ? k.slice('kompaniya_'.length) : k);

/** Saqlangan (eski yoki yangi) kod -> asosiy kod; notanish kod -> null. */
export function hujjatKodi(saqlangan: string | null | undefined): string | null {
  const k = asosKod(String(saqlangan ?? '').trim());
  if (!k) return null;
  if (BY_KOD.has(k)) return k;
  return BY_ESKI.get(k) ?? null;
}
export const hujjatTuriOl = (saqlangan: string | null | undefined): HujjatTuriYozuv | null => { const k = hujjatKodi(saqlangan); return k ? BY_KOD.get(k) ?? null : null; };
export type Til = 'uz' | 'ru' | 'en';
/** Ko'rinadigan nom; notanish kod - kodning o'zi (taxmin yo'q). */
export const hujjatNomi = (saqlangan: string | null | undefined, til: Til = 'uz'): string => hujjatTuriOl(saqlangan)?.nom[til] ?? String(saqlangan ?? '');
/** Shartnoma hujjat bog'i serveri (shartnoma_hujjat_bogla_v1) faqat 4 ta eski turni biladi - yangi kod shu 4 tadan biriga tushiriladi. */
export function hujjatShartnomaTuri(kod: string | null | undefined): 'asosiy' | 'ds' | 'ilova' | 'boshqa' {
  const k = hujjatKodi(kod);
  return k === 'shartnoma_asosiy' || k === 'shartnoma' ? 'asosiy' : k === 'shartnoma_ds' ? 'ds' : k === 'shartnoma_ilova' || k === 'shartnoma_smeta_ilova' || k === 'shartnoma_grafik_ilova' ? 'ilova' : 'boshqa';
}
