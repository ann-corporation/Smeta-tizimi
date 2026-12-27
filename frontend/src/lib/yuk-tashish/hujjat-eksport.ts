/**
 * yuk-tashish/hujjat-eksport.ts — reys hujjatlari: bitta MODEL ekranda ko'rinadi va xuddi shu model .xlsx ga yoziladi (mavjud hujjat-yozuvchi / RasmiyVaraq).
 *   yuk_zayavka     — ЗАЯВКА НА ПЕРЕВОЗКУ ГРУЗА (договор-заявка),
 *   yuk_shartnoma   — ДОГОВОР ПЕРЕВОЗКИ ГРУЗА (2 yoki 3 tomon),
 *   yuk_ishonchnoma — ДОВЕРЕННОСТЬ на получение ТМЦ (klassik М-2 tuzilishi),
 *   yuk_ttn         — ТОВАРНО-ТРАНСПОРТНАЯ НАКЛАДНАЯ (klassik 1-Т tuzilishi),
 *   yuk_putevoy     — ПУТЕВОЙ ЛИСТ ГРУЗОВОГО АВТОМОБИЛЯ (klassik 4-П tuzilishi),
 *   yuk_akt         — АКТ ОКАЗАННЫХ УСЛУГ (перевозка),
 *   yuk_sverka      — АКТ СВЕРКИ РЕЙСОВ за период.
 * Matn RUS tilida (rasmiy hujjat qoidasi). Qiymat manbadan (buyurtma, kompaniya profili, haydovchi/mashina profili, reys qadamlari) — qayta yozilmaydi;
 * yo'q qiymat — to'ldirish chizig'i va «ПОЗИЦИИ, ТРЕБУЮЩИЕ ВНИМАНИЯ», o'ylab topilmaydi. Pul: narx o'zgarishsiz, QQS va jami FAQAT hisob-yadro
 * (qqsSumma, qqsBilan, yigindi2Qatiy); narx ko'rinmaydigan rolda (firma haydovchisi) pul kataklari bo'sh. Huquqiy kuchi DA'VO QILINMAYDI —
 * shakllar huquqshunos tekshiruvidan o'tishi kerak (docs/YUK_TAKSI.md).
 */
import { RasmiyVaraq, hujjatFaylNomi, imzoTomonlari, rasmiyKitob, type ImzoNomlar, type ImzoRol, type RasmiyUstun, type UstunTuri } from '../hujjat-yozuvchi';
import { qqsBilan, qqsSumma, yigindi2Qatiy } from '../hisob-yadro';
import {
  aniqSxema, hujjatZanjiri, kompaniyaNomi, sanaRu, shartnomaTaraflari, tomonlar, uchTomonmi,
  type ReysHujjatMalumot, type Rekvizit, type Sxema, type Taraf, type YukHujjatKalit,
} from './bitim-hujjat';

export type Katak = string | number | null;
export type HujjatModel = {
  kalit: YukHujjatKalit; sarlavha: string; ost: string[]; titul: Array<[string, string | null]>;
  jadval: { ustunlar: Array<{ nom: string; kenglik: number; tur: UstunTuri }>; qatorlar: Katak[][]; jami: Katak[] | null } | null;
  bandlar: string[]; imzolar: ImzoRol[]; nomlar: ImzoNomlar; diqqat: Array<{ nom: string; sabab: string }>; faylNomi: string; varaq: string;
};

/** Rasmiy hujjat ichidagi sarlavha (rus tili — hujjat tili). */
export const DIQQAT_SARLAVHA = 'ПОЗИЦИИ, ТРЕБУЮЩИЕ ВНИМАНИЯ';

export const HUJJAT_NOMI: Readonly<Record<YukHujjatKalit, { uz: string; ru: string }>> = {
  yuk_zayavka: { uz: 'Tashish zayavkasi', ru: 'Заявка на перевозку груза' },
  yuk_shartnoma: { uz: 'Tashish shartnomasi', ru: 'Договор перевозки груза' },
  yuk_ishonchnoma: { uz: 'Ishonchnoma (yukni olish)', ru: 'Доверенность на получение ТМЦ' },
  yuk_ttn: { uz: 'Tovar-transport yuk xati (TTN)', ru: 'Товарно-транспортная накладная' },
  yuk_putevoy: { uz: 'Yo‘l varag‘i', ru: 'Путевой лист грузового автомобиля' },
  yuk_akt: { uz: 'Bajarilgan xizmat akti', ru: 'Акт оказанных услуг' },
  yuk_sverka: { uz: 'Reyslar sverkasi (davr)', ru: 'Акт сверки рейсов' },
};

const TARAF_IMZO: Readonly<Record<Taraf, ImzoRol>> = {
  buyurtmachi: 'ЗАКАЗЧИК', tashuvchi: 'ПЕРЕВОЗЧИК', haydovchi: 'ВОДИТЕЛЬ', yuk_jonatuvchi: 'ГРУЗООТПРАВИТЕЛЬ', yuk_oluvchi: 'ГРУЗОПОЛУЧАТЕЛЬ',
};
export const TARAF_RU: Readonly<Record<Taraf, string>> = {
  buyurtmachi: 'Заказчик', tashuvchi: 'Перевозчик', haydovchi: 'Водитель', yuk_jonatuvchi: 'Грузоотправитель', yuk_oluvchi: 'Грузополучатель',
};

const bosh = (v?: string | null) => (v && v.trim() ? v.trim() : null);
const CHIZIQ = '____________________';
const raqam = (m: ReysHujjatMalumot) => `ЮТ-${m.bron.id}`;
const sonRu = (n: number | null | undefined, kasr = 2) => (n == null ? null : n.toLocaleString('ru-RU', { minimumFractionDigits: kasr, maximumFractionDigits: kasr }));
const tonnaRu = (n: number | null) => (n == null ? null : n.toLocaleString('ru-RU', { maximumFractionDigits: 3 }));
const TOLOV_RU: Record<string, string> = { naqd: 'наличный расчёт', otkazma: 'перечисление на расчётный счёт', ikkalasi: 'наличный или безналичный расчёт' };
const MASHINA_RU: Record<string, string> = { yuk: 'бортовой', samosval: 'самосвал', tent: 'тентованный', ref: 'рефрижератор', boshqa: 'иной' };

function rekvizitMatn(r: Rekvizit | null | undefined, bank: boolean): string {
  if (!r) return CHIZIQ;
  const q = [kompaniyaNomi(r) ?? CHIZIQ, `ИНН ${bosh(r.inn) ?? CHIZIQ}`, `адрес: ${bosh(r.manzil) ?? CHIZIQ}`];
  if (bank) q.push(`р/с ${bosh(r.hisob_raqam) ?? CHIZIQ}`, `банк ${bosh(r.bank) ?? CHIZIQ}`, `МФО ${bosh(r.mfo) ?? CHIZIQ}`);
  q.push(`руководитель: ${[bosh(r.rahbar_lavozimi), bosh(r.rahbar)].filter(Boolean).join(' ') || CHIZIQ}`);
  return q.join('; ');
}

/** Narx bloki — faqat hisob-yadro: QQS = ROUND(asos × foiz/100, 2), jami = asos + QQS. Narx yoki foiz noma'lum — null. */
export function narxBloki(m: ReysHujjatMalumot): { asos: number | null; foiz: number | null; qqs: number | null; jami: number | null } {
  if (!m.pul_korinadi) return { asos: null, foiz: null, qqs: null, jami: null };
  const asos = m.bron.narx_qqs_siz, foiz = m.bron.qqs_foiz;
  return { asos, foiz, qqs: qqsSumma(asos, foiz), jami: qqsBilan(asos, foiz) };
}

function mashinaMatn(m: ReysHujjatMalumot): string | null {
  const x = m.mashina;
  if (!x) return null;
  return [bosh(x.marka), x.turi ? MASHINA_RU[x.turi] ?? x.turi : null, x.yuk_t != null ? `г/п ${tonnaRu(x.yuk_t)} т` : null].filter(Boolean).join(', ') || null;
}
function haydovchiMatn(m: ReysHujjatMalumot): string | null {
  const h = m.haydovchi;
  if (!h) return null;
  const g = bosh(h.guvohnoma_raqam);
  return [bosh(h.ism), g ? `вод. удостоверение № ${g}${bosh(h.guvohnoma_toifa) ? `, кат. ${h.guvohnoma_toifa}` : ''}` : null].filter(Boolean).join('; ') || null;
}

const SABAB_JOY: Record<string, string> = {
  kompaniya: 'заполняется один раз в профиле компании', mashina: 'заполняется один раз в профиле автомобиля', haydovchi: 'заполняется один раз в профиле водителя',
  reys: 'не указано в рейсе', buyurtma: 'нет в заявке/заказе', qogozda: 'заполняется в бумажном экземпляре',
};

function diqqatlar(m: ReysHujjatMalumot, kalit: YukHujjatKalit) {
  const q = hujjatZanjiri(m).find((x) => x.kalit === kalit);
  return (q?.yetishmaydi ?? []).map((y) => ({ nom: y.nom, sabab: SABAB_JOY[y.joy] ?? '' }));
}

/** Hujjat modeli (ekran ko'rinishi va xlsx uchun BITTA manba). */
export function hujjatModel(kalit: Exclude<YukHujjatKalit, 'yuk_sverka'>, m: ReysHujjatMalumot): HujjatModel {
  const t = tomonlar(m);
  const { sxema } = aniqSxema(m);
  const n = narxBloki(m);
  const sana = sanaRu(m.bron.yaratildi);
  const yukMiqdor = [m.yuk.tonna != null ? `${tonnaRu(m.yuk.tonna)} т` : null, m.yuk.hajm_m3 != null ? `${tonnaRu(m.yuk.hajm_m3)} м³` : null].filter(Boolean).join(', ') || null;
  const nomlar: ImzoNomlar = {
    zakazchik: t.buyurtmachi.nom ?? undefined, tashuvchi: t.tashuvchi.nom ?? undefined, haydovchi: t.haydovchi.nom ?? undefined,
    jonatuvchi: t.yuk_jonatuvchi.nom ?? undefined, oluvchi: t.yuk_oluvchi.nom ?? undefined,
  };
  const fayl = (nom: string) => hujjatFaylNomi({ obyekt: m.yuk.nom, hujjat: `${nom}_${raqam(m)}`, davr: m.bron.yaratildi ? m.bron.yaratildi.slice(0, 10) : null });
  const asos: Omit<HujjatModel, 'kalit' | 'sarlavha' | 'ost' | 'titul' | 'imzolar' | 'faylNomi' | 'varaq'> = { jadval: null, bandlar: [], nomlar, diqqat: diqqatlar(m, kalit) };
  const pulUstun = (nom: string): { nom: string; kenglik: number; tur: UstunTuri } => ({ nom, kenglik: 16, tur: 'pul' });

  if (kalit === 'yuk_zayavka') {
    return {
      ...asos, kalit, varaq: 'Заявка', sarlavha: `ЗАЯВКА НА ПЕРЕВОЗКУ ГРУЗА № ${raqam(m)}`, ost: ['(договор-заявка на разовую перевозку)'], faylNomi: fayl('ЗАЯВКА'),
      titul: [
        ['Дата:', sana], ['Заказчик:', t.buyurtmachi.nom], ['Перевозчик:', t.tashuvchi.nom],
        ['Наименование груза:', bosh(m.yuk.nom)], ['Масса / объём:', yukMiqdor], ['Пункт погрузки:', bosh(m.yuk.a_nom)], ['Пункт разгрузки:', bosh(m.yuk.b_nom)],
        ['Расстояние, км:', m.yuk.masofa_km != null ? sonRu(m.yuk.masofa_km, 1) : null],
        ['Срок подачи ТС:', [sanaRu(m.yuk.sana_dan), sanaRu(m.yuk.sana_gacha)].filter(Boolean).join(' – ') || null],
        ['Автомобиль, гос. №:', [mashinaMatn(m), m.mashina?.davlat_raqami ?? null].filter(Boolean).join(', ') || null], ['Водитель:', haydovchiMatn(m)],
        ['Стоимость перевозки без НДС, сум:', sonRu(n.asos)], ['НДС:', n.foiz == null ? null : `${n.foiz}% — ${sonRu(n.qqs) ?? CHIZIQ}`], ['Всего с НДС, сум:', sonRu(n.jami)],
        ['Форма оплаты:', m.bron.tolov_shakli ? TOLOV_RU[m.bron.tolov_shakli] ?? m.bron.tolov_shakli : null], ['Примечание:', bosh(m.yuk.izoh)],
      ],
      bandlar: [
        'Заявка размещена Заказчиком и принята Перевозчиком в системе QURAI; отметки системы носят информационный характер, юридическую силу имеет подписанный экземпляр.',
        'Перевозчик подаёт исправное транспортное средство, соответствующее характеристикам груза, с водителем, имеющим право управления соответствующей категории.',
      ],
      imzolar: ['ЗАКАЗЧИК', 'ПЕРЕВОЗЧИК'],
    };
  }
  if (kalit === 'yuk_shartnoma') {
    const taraflar = shartnomaTaraflari(sxema);
    const uch = uchTomonmi(sxema);
    const preamb = taraflar.map((x) => `${t[x].nom ?? CHIZIQ}, именуемое в дальнейшем «${TARAF_RU[x]}»`).join(', ');
    const bandlar = [
      `${preamb}, ${uch ? 'совместно' : 'вместе'} именуемые «Стороны», заключили настоящий договор о нижеследующем.`,
      '1. Предмет. Перевозчик обязуется доставить вверенный ему груз в пункт назначения и выдать его Грузополучателю, а Заказчик обязуется оплатить перевозку.',
      `2. Груз, маршрут и сроки определяются Заявкой № ${raqam(m)}, являющейся неотъемлемой частью договора: ${bosh(m.yuk.nom) ?? CHIZIQ}, ${yukMiqdor ?? CHIZIQ}; ${bosh(m.yuk.a_nom) ?? CHIZIQ} → ${bosh(m.yuk.b_nom) ?? CHIZIQ}.`,
      `3. Стоимость перевозки: ${sonRu(n.asos) ?? CHIZIQ} сум без НДС; НДС ${n.foiz ?? '__'}% — ${sonRu(n.qqs) ?? CHIZIQ} сум; всего ${sonRu(n.jami) ?? CHIZIQ} сум. Форма оплаты: ${m.bron.tolov_shakli ? TOLOV_RU[m.bron.tolov_shakli] ?? CHIZIQ : CHIZIQ}; срок оплаты — ____ банковских дней после подписания Акта оказанных услуг.`,
      '4. Перевозчик обеспечивает сохранность груза с момента принятия до выдачи Грузополучателю, оформляет товарно-транспортную накладную и путевой лист.',
      '5. Грузоотправитель предъявляет груз, подготовленный к перевозке, и сопроводительные документы; Грузополучатель принимает груз и делает отметки в товарно-транспортной накладной.',
      '6. Факт оказания услуги подтверждается товарно-транспортной накладной с отметкой Грузополучателя и Актом оказанных услуг.',
      '7. За неисполнение обязательств Стороны несут ответственность в соответствии с законодательством Республики Узбекистан; размер неустойки — по соглашению Сторон: ____.',
      '8. Споры разрешаются путём переговоров, при недостижении согласия — в суде в порядке, установленном законодательством Республики Узбекистан.',
      '9. Отметки этапов в системе QURAI (принятие заявки, погрузка, доставка, подтверждение) Стороны используют как информационное подтверждение; юридическую силу имеют подписанные экземпляры.',
    ];
    if (sxema === 'uch_firma_haydovchi') bandlar.splice(4, 0, '4.1. Водитель выполняет перевозку по поручению Перевозчика, отвечает перед Перевозчиком за сохранность груза в пути; перед Заказчиком отвечает Перевозчик.');
    if (sxema === 'uch_yetkazuvchi') bandlar.splice(5, 0, '5.1. Грузоотправитель (поставщик) передаёт груз Перевозчику по товарно-транспортной накладной (при необходимости — по доверенности Заказчика); переход права собственности и риска определяется договором поставки между Заказчиком и Грузоотправителем.');
    bandlar.push('Реквизиты Сторон:', ...taraflar.map((x) => `${TARAF_RU[x]}: ${x === 'haydovchi' ? haydovchiMatn(m) ?? CHIZIQ : t[x].rekvizit ? rekvizitMatn(t[x].rekvizit, m.pul_korinadi) : `${t[x].nom ?? CHIZIQ}; паспорт ${CHIZIQ}; адрес ${CHIZIQ}`}`));
    return {
      ...asos, kalit, varaq: 'Договор', bandlar, faylNomi: fayl('ДОГОВОР_ПЕРЕВОЗКИ'),
      sarlavha: `ДОГОВОР ПЕРЕВОЗКИ ГРУЗА № ${raqam(m)}`, ost: [uch ? '(трёхсторонний)' : '(двусторонний)'],
      titul: [['Дата:', sana], ['Место заключения:', CHIZIQ]],
      imzolar: taraflar.map((x) => TARAF_IMZO[x]),
    };
  }
  if (kalit === 'yuk_ishonchnoma') {
    return {
      ...asos, kalit, varaq: 'Доверенность', sarlavha: `ДОВЕРЕННОСТЬ № ${raqam(m)}`, ost: ['(на получение товарно-материальных ценностей)'], faylNomi: fayl('ДОВЕРЕННОСТЬ'),
      titul: [
        ['Дата выдачи:', sana], ['Действительна по:', CHIZIQ], ['Организация (доверитель):', rekvizitMatn(m.buyurtmachi, false)],
        ['Доверенность выдана:', haydovchiMatn(m)], ['Паспорт:', `серия ____ № ________ выдан ____________________`],
        ['На получение от:', t.yuk_jonatuvchi.nom], ['Материальных ценностей по документу:', CHIZIQ],
      ],
      jadval: { ustunlar: [{ nom: '№ п/п', kenglik: 6, tur: 'tartib' }, { nom: 'Наименование материальных ценностей', kenglik: 46, tur: 'matn' }, { nom: 'Ед. изм.', kenglik: 10, tur: 'birlik' }, { nom: 'Количество', kenglik: 14, tur: 'hajm' }, { nom: 'Количество (прописью)', kenglik: 26, tur: 'matn' }],
        qatorlar: [[1, bosh(m.yuk.nom), m.yuk.tonna != null ? 'т' : m.yuk.hajm_m3 != null ? 'м³' : null, m.yuk.tonna ?? m.yuk.hajm_m3, null]], jami: null },
      bandlar: [`Подпись лица, получившего доверенность, ${CHIZIQ} удостоверяем.`, `Руководитель ${CHIZIQ}        Главный бухгалтер ${CHIZIQ}        М.П.`],
      imzolar: ['ЗАКАЗЧИК', 'ВОДИТЕЛЬ'],
    };
  }
  if (kalit === 'yuk_ttn') {
    return {
      ...asos, kalit, varaq: 'ТТН', sarlavha: `ТОВАРНО-ТРАНСПОРТНАЯ НАКЛАДНАЯ № ${raqam(m)}`, ost: ['(структура формы 1-Т; электронная ТТН через оператора — по требованиям законодательства)'], faylNomi: fayl('ТТН'),
      titul: [
        ['Дата:', sana], ['Автомобиль:', mashinaMatn(m)], ['Гос. номер:', m.mashina?.davlat_raqami ?? null], ['Прицеп:', bosh(m.mashina?.tirkama_raqami)],
        ['Перевозчик:', t.tashuvchi.nom], ['Водитель:', haydovchiMatn(m)], ['Заказчик (плательщик):', t.buyurtmachi.nom],
        ['Грузоотправитель:', t.yuk_jonatuvchi.nom], ['Грузополучатель:', t.yuk_oluvchi.nom],
        ['Пункт погрузки:', bosh(m.yuk.a_nom)], ['Пункт разгрузки:', bosh(m.yuk.b_nom)], ['Основание:', `Заявка № ${raqam(m)}`],
      ],
      jadval: { ustunlar: [{ nom: '№ п/п', kenglik: 6, tur: 'tartib' }, { nom: 'Наименование груза', kenglik: 40, tur: 'matn' }, { nom: 'Масса, т', kenglik: 12, tur: 'hajm' }, { nom: 'Объём, м³', kenglik: 12, tur: 'hajm' }, { nom: 'Вид упаковки', kenglik: 16, tur: 'matn' }, { nom: 'Примечание', kenglik: 20, tur: 'matn' }],
        qatorlar: [[1, bosh(m.yuk.nom), m.yuk.tonna, m.yuk.hajm_m3, null, null]], jami: null },
      bandlar: [
        `Прибытие под погрузку: ${sanaRu(m.bron.keldi_vaqt) ?? CHIZIQ}; убытие после погрузки: ${sanaRu(m.bron.yuklandi_vaqt) ?? CHIZIQ}.`,
        `Груз сдал (грузоотправитель): ${CHIZIQ}; груз к перевозке принял (водитель): ${t.haydovchi.nom ?? CHIZIQ}.`,
        `Груз получил (грузополучатель): ${bosh(m.bron.qabul_nom) ?? CHIZIQ}; дата доставки: ${sanaRu(m.bron.yetkazildi_vaqt) ?? CHIZIQ}.`,
      ],
      imzolar: ['ГРУЗООТПРАВИТЕЛЬ', 'ВОДИТЕЛЬ', 'ГРУЗОПОЛУЧАТЕЛЬ'],
    };
  }
  if (kalit === 'yuk_putevoy') {
    return {
      ...asos, kalit, varaq: 'Путевой лист', sarlavha: `ПУТЕВОЙ ЛИСТ ГРУЗОВОГО АВТОМОБИЛЯ № ${raqam(m)}`, ost: ['(структура формы 4-П)'], faylNomi: fayl('ПУТЕВОЙ_ЛИСТ'),
      titul: [
        ['Дата:', sanaRu(m.bron.tayinlandi_vaqt ?? m.bron.yaratildi)], ['Организация (перевозчик):', t.tashuvchi.nom], ['Автомобиль:', mashinaMatn(m)],
        ['Гос. номер:', m.mashina?.davlat_raqami ?? null], ['Прицеп:', bosh(m.mashina?.tirkama_raqami)], ['Водитель:', haydovchiMatn(m)],
        ['Показание спидометра при выезде / возвращении, км:', `${CHIZIQ} / ${CHIZIQ}`],
      ],
      jadval: { ustunlar: [{ nom: 'В чьё распоряжение', kenglik: 26, tur: 'matn' }, { nom: 'Адрес погрузки', kenglik: 24, tur: 'matn' }, { nom: 'Адрес разгрузки', kenglik: 24, tur: 'matn' }, { nom: 'Наименование груза', kenglik: 22, tur: 'matn' }, { nom: 'Расстояние, км', kenglik: 12, tur: 'hajm' }, { nom: 'Перевезено, т', kenglik: 12, tur: 'hajm' }],
        qatorlar: [[t.buyurtmachi.nom, bosh(m.yuk.a_nom), bosh(m.yuk.b_nom), bosh(m.yuk.nom), m.yuk.masofa_km, m.bron.yetkazildi_vaqt ? m.yuk.tonna : null]], jami: null },
      bandlar: [
        `Выезд: ${sanaRu(m.bron.keldi_vaqt) ?? CHIZIQ}; возвращение: ${CHIZIQ}.`,
        `Предрейсовый медицинский осмотр пройден: ${CHIZIQ}. Автомобиль технически исправен, выезд разрешён (механик): ${CHIZIQ}.`,
      ],
      imzolar: ['ПЕРЕВОЗЧИК', 'ВОДИТЕЛЬ'],
    };
  }
  // yuk_akt
  const ust: Array<{ nom: string; kenglik: number; tur: UstunTuri }> = [{ nom: '№ п/п', kenglik: 6, tur: 'tartib' }, { nom: 'Наименование услуги', kenglik: 40, tur: 'matn' }, { nom: 'Ед. изм.', kenglik: 8, tur: 'birlik' }, { nom: 'Кол-во', kenglik: 8, tur: 'hajm' },
    pulUstun('Сумма без НДС, сум'), { nom: 'НДС, %', kenglik: 8, tur: 'foiz' }, pulUstun('НДС, сум'), pulUstun('Всего с НДС, сум')];
  return {
    ...asos, kalit, varaq: 'Акт', sarlavha: `АКТ ОКАЗАННЫХ УСЛУГ № ${raqam(m)}`, ost: ['(перевозка груза автомобильным транспортом)'], faylNomi: fayl('АКТ_УСЛУГ'),
    titul: [['Дата:', sanaRu(m.bron.yetkazildi_vaqt)], ['Исполнитель (перевозчик):', t.tashuvchi.nom], ['Заказчик:', t.buyurtmachi.nom], ['Основание:', `Заявка / договор № ${raqam(m)}`]],
    jadval: { ustunlar: ust, qatorlar: [[1, `Перевозка груза «${bosh(m.yuk.nom) ?? ''}» по маршруту ${bosh(m.yuk.a_nom) ?? CHIZIQ} — ${bosh(m.yuk.b_nom) ?? CHIZIQ}`, 'рейс', 1, n.asos, n.foiz, n.qqs, n.jami]], jami: null },
    bandlar: ['Вышеперечисленные услуги оказаны полностью и в срок. Заказчик претензий по объёму, качеству и срокам оказания услуг не имеет.'],
    imzolar: ['ПЕРЕВОЗЧИК', 'ЗАКАЗЧИК'],
  };
}

/* ───────── Sverka (davr) ───────── */
export type SverkaReys = { bron_id: number; sana: string | null; yuk: string | null; a_nom: string | null; b_nom: string | null; tonna: number | null; narx_qqs_siz: number | null; qqs_foiz: number | null; holat: string; davlat_raqami: string | null };
export type SverkaJavob = { rol: 'buyurtmachi' | 'tashuvchi'; dan: string; gacha: string; buyurtmachi: Rekvizit | null; tashuvchi: { id: number; tur: string; ism: string; kompaniya: Rekvizit | null }; reyslar: SverkaReys[] };

export function sverkaTekshir(x: unknown): SverkaJavob {
  if (!x || typeof x !== 'object' || !Array.isArray((x as { reyslar?: unknown }).reyslar)) throw new Error('JAVOB_NOTOGRI');
  const j = x as SverkaJavob;
  return { ...j, reyslar: j.reyslar.map((r) => ({ ...r, narx_qqs_siz: r.narx_qqs_siz == null ? null : Number(r.narx_qqs_siz), qqs_foiz: r.qqs_foiz == null ? null : Number(r.qqs_foiz), tonna: r.tonna == null ? null : Number(r.tonna) })) };
}

/** Sverka jami (hisob-yadro): birorta narx noma'lum bo'lsa jami ham noma'lum (null), 0 emas. */
export function sverkaJami(reyslar: readonly SverkaReys[]) {
  const qqs = reyslar.map((r) => qqsSumma(r.narx_qqs_siz, r.qqs_foiz));
  const jami = reyslar.map((r) => qqsBilan(r.narx_qqs_siz, r.qqs_foiz));
  return { soni: reyslar.length, asos: yigindi2Qatiy(reyslar.map((r) => r.narx_qqs_siz)), qqs: yigindi2Qatiy(qqs), jami: yigindi2Qatiy(jami), qatorQqs: qqs, qatorJami: jami };
}

export function sverkaModel(s: SverkaJavob): HujjatModel {
  const buy = kompaniyaNomi(s.buyurtmachi);
  const tash = s.tashuvchi.tur === 'firma' ? kompaniyaNomi(s.tashuvchi.kompaniya) ?? s.tashuvchi.ism : s.tashuvchi.ism;
  const j = sverkaJami(s.reyslar);
  const pul = (nom: string): { nom: string; kenglik: number; tur: UstunTuri } => ({ nom, kenglik: 16, tur: 'pul' });
  return {
    kalit: 'yuk_sverka', varaq: 'Сверка', sarlavha: 'АКТ СВЕРКИ РЕЙСОВ', ost: [`(за период с ${sanaRu(s.dan) ?? CHIZIQ} по ${sanaRu(s.gacha) ?? CHIZIQ})`],
    titul: [['Заказчик:', buy], ['Перевозчик:', tash], ['Количество рейсов:', String(j.soni)]],
    jadval: {
      ustunlar: [{ nom: '№ п/п', kenglik: 6, tur: 'tartib' }, { nom: 'Дата', kenglik: 11, tur: 'matn' }, { nom: '№ рейса', kenglik: 10, tur: 'kod' }, { nom: 'Маршрут', kenglik: 30, tur: 'matn' },
        { nom: 'Груз', kenglik: 20, tur: 'matn' }, { nom: 'Масса, т', kenglik: 10, tur: 'hajm' }, { nom: 'Гос. №', kenglik: 12, tur: 'kod' }, pul('Сумма без НДС, сум'), pul('НДС, сум'), pul('Всего, сум')],
      qatorlar: s.reyslar.map((r, i) => [i + 1, sanaRu(r.sana), `ЮТ-${r.bron_id}`, `${r.a_nom ?? '—'} — ${r.b_nom ?? '—'}`, r.yuk, r.tonna, r.davlat_raqami, r.narx_qqs_siz, j.qatorQqs[i], j.qatorJami[i]]),
      jami: [null, 'Итого', null, null, null, null, null, j.asos, j.qqs, j.jami],
    },
    bandlar: [j.jami == null && s.reyslar.length
      ? 'По части рейсов стоимость не согласована в системе — итог не определён; такие рейсы подлежат отдельной сверке.'
      : `По данным системы за период оказано рейсов: ${j.soni}; на сумму ${sonRu(j.jami) ?? '0,00'} сум с НДС.`,
      'Расхождения указываются сторонами при подписании.'],
    imzolar: ['ЗАКАЗЧИК', 'ПЕРЕВОЗЧИК'], nomlar: { zakazchik: buy ?? undefined, tashuvchi: tash ?? undefined },
    diqqat: [], faylNomi: hujjatFaylNomi({ obyekt: buy ?? undefined, hujjat: 'СВЕРКА_РЕЙСОВ', davr: `${s.dan}_${s.gacha}` }),
  };
}

/** Modelni .xlsx ga yozadi (mavjud RasmiyVaraq: ramkali, rangsiz; yetishmaganlar hujjat ichida). */
export function hujjatYoz(model: HujjatModel): { bytes: Uint8Array; faylNomi: string; yetishmaydi: number } {
  const ustunlar: RasmiyUstun[] = model.jadval
    ? model.jadval.ustunlar.map((u) => ({ sarlavha: u.nom, kenglik: u.kenglik, tur: u.tur }))
    : [{ sarlavha: '№ п/п', kenglik: 6, tur: 'tartib' }, { sarlavha: 'Содержание', kenglik: 94, tur: 'matn' }];
  const v = new RasmiyVaraq({ nom: model.varaq, kattaHarf: false, sarlavha: model.sarlavha, yonalish: ustunlar.length > 6 ? 'landscape' : 'portrait', ostSarlavha: model.ost, titul: model.titul, ustunlar });
  const oxir = ustunlar.length - 1;
  if (model.jadval) {
    for (const q of model.jadval.qatorlar) v.qator('oddiy', q);
    if (!model.jadval.qatorlar.length) v.qator('oddiy', ustunlar.map(() => null));
    if (model.jadval.jami) v.qator('jami', model.jadval.jami);
    v.bosh();
    for (const b of model.bandlar) v.blok([{ c1: 0, c2: oxir, matn: b, tur: 'qiymat' }]);
  } else {
    model.bandlar.forEach((b, i) => v.qator('oddiy', [i + 1, b]));
    v.bosh();
  }
  v.diqqat(model.diqqat);
  v.imzo(imzoTomonlari(model.imzolar, model.nomlar));
  const { bytes } = rasmiyKitob([v]);
  return { bytes, faylNomi: model.faylNomi, yetishmaydi: model.diqqat.length };
}

/**
 * Token kaliti: mavjud kalitlarning birortasi yuk tashish hujjatiga mos emas (TexnikaHujjat qarori bilan bir xil — «Путевой лист» ham tokensiz o'chiq).
 * Yangi kalit va narx — egasi qarori; qaror bo'lguncha yuklab olish O'CHIQ (tokensiz fayl berilmaydi). Qaror kelsa — shu yerga kalit yoziladi.
 */
export const YUK_TOKEN_KODI: Readonly<Record<YukHujjatKalit, string | null>> = {
  yuk_zayavka: null, yuk_shartnoma: null, yuk_ishonchnoma: null, yuk_ttn: null, yuk_putevoy: null, yuk_akt: null, yuk_sverka: null,
};
export const TOKEN_YOQ_SABAB = 'Yuklab olish hozircha o‘chiq: bu hujjat uchun token narxi hali belgilanmagan (egasi qarori kerak). Hujjat ekranda to‘liq ko‘rinadi.';
export type { Sxema };
