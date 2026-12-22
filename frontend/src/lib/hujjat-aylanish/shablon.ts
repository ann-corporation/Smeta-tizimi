/**
 * hujjat-aylanish/shablon.ts — qurilish hujjatlarining 4 ta yangi shabloni (MVP v1), markaziy `hujjat-yozuvchi` uslubida:
 *   lab_protokol            — ЛАБОРАТОРНЫЙ ПРОТОКОЛ ИСПЫТАНИЙ (ШНК 3.01.01-22 bo'yicha laboratoriya dalili),
 *   akt_osvidetelstvovaniya — АКТ ОСВИДЕТЕЛЬСТВОВАНИЯ (ответственных конструкций / выполненных работ),
 *   predpisaniya            — ПРЕДПИСАНИЕ технического надзора (muddat, nuqsonlar, norma bandi),
 *   soprovod_xat            — СОПРОВОДИТЕЛЬНОЕ ПИСЬМО (ilovalar ro'yxati bilan),
 *   nuqson_dalolatnoma      — ДЕФЕКТНЫЙ АКТ (nazorat: nuqsonlar, joy, muddat, kim hisobidan),
 *   namuna_akti             — АКТ ОТБОРА ОБРАЗЦОВ БЕТОНА (lab: seriyalar, konstruksiya, sinf),
 *   taklif_solishtirma      — СРАВНИТЕЛЬНАЯ ТАБЛИЦА ПРЕДЛОЖЕНИЙ (tender: kiritilgan summalar, minimaldan chetlanish, g'olib).
 * АОСР allaqachon `aosr-export.ts` da. Hujjat matni RUS tilida (rasmiy hujjat qoidasi); qiymat yo'q bo'lsa — to'ldirish chizig'i,
 * o'ylab topilmaydi. To'liqlik tekshiruvi (`toliqlik.ts`) yetishmaganlarni «ПОЗИЦИИ, ТРЕБУЮЩИЕ ВНИМАНИЯ» sifatida hujjat ichida ko'rsatadi.
 * Smeta hujjati emas — matnlar katta harfga majburlanmaydi (kattaHarf: false). Rang yo'q, barcha qatorlar ramkali (RasmiyVaraq).
 */
import { RasmiyVaraq, hujjatFaylNomi, imzoTomonlari, rasmiyKitob, type ImzoNomlar, type ImzoRol, type RasmiyUstun } from '../hujjat-yozuvchi';
import { bugunSana } from '../hujjat-yozuvchi/fayl-nomi';
import { shablonToliqligi, type ShablonKirish, type ShablonTuri } from './toliqlik';

export type { ShablonKirish, ShablonTuri } from './toliqlik';

export type ShablonNatija = { bytes: Uint8Array; faylNomi: string; yetishmaydi: number };

const sanaRu = (iso?: string | null) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10).split('-').reverse().join('.') : null);
const bosh = (v?: string | null) => (v && v.trim() ? v.trim() : null);

const NOM: Record<ShablonTuri, { sarlavha: string; fayl: string; varaq: string }> = {
  lab_protokol: { sarlavha: 'ПРОТОКОЛ ЛАБОРАТОРНЫХ ИСПЫТАНИЙ', fayl: 'ПРОТОКОЛ_ИСПЫТАНИЙ', varaq: 'Протокол' },
  akt_osvidetelstvovaniya: { sarlavha: 'АКТ ОСВИДЕТЕЛЬСТВОВАНИЯ', fayl: 'АКТ_ОСВИДЕТЕЛЬСТВОВАНИЯ', varaq: 'Акт' },
  predpisaniya: { sarlavha: 'ПРЕДПИСАНИЕ ТЕХНИЧЕСКОГО НАДЗОРА', fayl: 'ПРЕДПИСАНИЕ', varaq: 'Предписание' },
  soprovod_xat: { sarlavha: 'СОПРОВОДИТЕЛЬНОЕ ПИСЬМО', fayl: 'ПИСЬМО', varaq: 'Письмо' },
  yakuniy_qabul: { sarlavha: 'АКТ ПРИЁМКИ ЗАКОНЧЕННОГО СТРОИТЕЛЬСТВОМ ОБЪЕКТА', fayl: 'АКТ_ПРИЁМКИ_ОБЪЕКТА', varaq: 'Акт приёмки' },
  nuqson_dalolatnoma: { sarlavha: 'ДЕФЕКТНЫЙ АКТ', fayl: 'ДЕФЕКТНЫЙ_АКТ', varaq: 'Дефектный акт' },
  namuna_akti: { sarlavha: 'АКТ ОТБОРА ОБРАЗЦОВ БЕТОНА', fayl: 'АКТ_ОТБОРА_ОБРАЗЦОВ', varaq: 'Отбор образцов' },
  taklif_solishtirma: { sarlavha: 'СРАВНИТЕЛЬНАЯ ТАБЛИЦА ПРЕДЛОЖЕНИЙ', fayl: 'СРАВНЕНИЕ_ПРЕДЛОЖЕНИЙ', varaq: 'Сравнение' },
};

const ustun = (sarlavha: string, kenglik: number, tur: RasmiyUstun['tur'] = 'matn'): RasmiyUstun => ({ sarlavha, kenglik, tur });

function umumiyTitul(k: ShablonKirish, qoshimcha: ReadonlyArray<readonly [string, string | null | undefined]>) {
  return [
    ['№:', bosh(k.raqam)],
    ['Дата:', sanaRu(k.sana)],
    ['Объект:', bosh(k.obyekt)],
    ...qoshimcha,
  ] as ReadonlyArray<readonly [string, string | null | undefined]>;
}

/** Kiritilgan summalar ichidagi eng kichigi (musbat, chekli); yo'q bo'lsa null. Tizim summani o'zgartirmaydi. */
export function takliflarMinimumi(takliflar: ReadonlyArray<{ summa?: number | null }>): number | null {
  const s = takliflar.map((q) => q.summa).filter((x): x is number => x != null && Number.isFinite(x) && x > 0);
  return s.length ? Math.min(...s) : null;
}

/** Minimaldan chetlanish, % (1 kasr). Summa yoki minimum noma'lum — null («—»), 0 emas. */
export function chetlanishFoiz(summa: number | null | undefined, min: number | null): number | null {
  if (summa == null || !Number.isFinite(summa) || summa <= 0 || min == null) return null;
  return Math.round(((summa - min) / min) * 1000) / 10;
}

function varaqYasa(tur: ShablonTuri, k: ShablonKirish): RasmiyVaraq {
  const n = NOM[tur];
  const sarlavha = n.sarlavha;
  if (tur === 'lab_protokol') {
    const v = new RasmiyVaraq({
      nom: n.varaq, kattaHarf: false, sarlavha, yonalish: 'portrait',
      ostSarlavha: ['(на основании ШНК 3.01.01-22 и нормативных документов на испытание)'],
      titul: umumiyTitul(k, [
        ['Лаборатория:', bosh(k.laboratoriya)], ['Заказчик:', bosh(k.zakazchik)], ['Подрядчик:', bosh(k.pudratchi)],
        ['Вид испытания:', bosh(k.sinovTuri)], ['Конструкция / место отбора:', bosh(k.konstruksiya)], ['Марка / класс:', bosh(k.marka)],
        ['Нормативный документ:', bosh(k.normativ)],
      ]),
      ustunlar: [ustun('№ п/п', 6, 'tartib'), ustun('Показатель', 36), ustun('Ед. изм.', 10, 'birlik'), ustun('Требование НД', 22), ustun('Результат', 18), ustun('Заключение', 18)],
    });
    for (const q of k.korsatkichlar ?? []) v.qator('oddiy', [null, q.nom, q.birlik ?? null, q.talab ?? null, q.natija ?? null, q.xulosa ?? null]);
    if (!(k.korsatkichlar ?? []).length) v.qator('oddiy', [null, null, null, null, null, null]);
    v.bosh();
    v.blok([{ c1: 0, c2: 5, matn: `Заключение: ${bosh(k.xulosa) ?? 'соответствует / не соответствует требованиям (нужное указать) ____________________'}`, tur: 'qalin' }]);
    return v;
  }
  if (tur === 'akt_osvidetelstvovaniya') {
    const v = new RasmiyVaraq({
      nom: n.varaq, kattaHarf: false, sarlavha, yonalish: 'portrait',
      ostSarlavha: ['(освидетельствование выполненных работ, конструкций и участков сетей)'],
      titul: umumiyTitul(k, [
        ['Заказчик:', bosh(k.zakazchik)], ['Подрядчик:', bosh(k.pudratchi)], ['Технический надзор:', bosh(k.texnadzor)],
        ['Предъявлено к освидетельствованию:', bosh(k.ishNomi)], ['Проектная документация:', bosh(k.loyiha)],
      ]),
      ustunlar: [ustun('№ п/п', 6, 'tartib'), ustun('Наименование', 34), ustun('Содержание', 58)],
    });
    const bandlar: ReadonlyArray<readonly [string, string | null]> = [
      ['Выполненные работы, конструкции', bosh(k.ishTavsifi)],
      ['Применённые материалы (сертификаты, паспорта)', bosh(k.materiallar)],
      ['Отступления от проекта', bosh(k.chetlanishlar)],
      ['Результаты замеров / испытаний', bosh(k.natijalar)],
    ];
    bandlar.forEach(([nom, qiy]) => v.qator('oddiy', [null, nom, qiy]));
    v.bosh();
    v.blok([{ c1: 0, c2: 2, matn: `Решение комиссии: ${bosh(k.xulosa) ?? 'работы выполнены в соответствии с проектом; разрешается производство последующих работ ____________________'}`, tur: 'qalin' }]);
    return v;
  }
  if (tur === 'predpisaniya') {
    const v = new RasmiyVaraq({
      nom: n.varaq, kattaHarf: false, sarlavha, yonalish: 'portrait',
      ostSarlavha: ['(выдаётся при выявлении нарушений проектных решений и требований норм)'],
      titul: umumiyTitul(k, [
        ['Кому (подрядчик):', bosh(k.pudratchi)], ['От кого:', bosh(k.texnadzor)], ['Заказчик:', bosh(k.zakazchik)],
        ['Срок устранения:', sanaRu(k.muddat)], ['Основание (норма, п.):', bosh(k.normativ)],
      ]),
      ustunlar: [ustun('№ п/п', 6, 'tartib'), ustun('Выявленное нарушение', 46), ustun('Место (ось, отметка)', 22), ustun('Срок устранения', 14), ustun('Отметка об устранении', 18)],
    });
    for (const q of k.nuqsonlar ?? []) v.qator('oddiy', [null, q.matn, q.joy ?? null, sanaRu(q.muddat) ?? sanaRu(k.muddat), null]);
    if (!(k.nuqsonlar ?? []).length) v.qator('oddiy', [null, null, null, null, null]);
    v.bosh();
    v.blok([{ c1: 0, c2: 4, matn: 'О выполнении предписания письменно уведомить технический надзор в указанный срок. Невыполнение влечёт приостановку работ на участке.', tur: 'izoh' }]);
    return v;
  }
  if (tur === 'yakuniy_qabul') {
    const v = new RasmiyVaraq({
      nom: n.varaq, kattaHarf: false, sarlavha, yonalish: 'portrait',
      ostSarlavha: ['(приёмка объекта, законченного строительством, приёмочной комиссией)'],
      titul: umumiyTitul(k, [
        ['Заказчик:', bosh(k.zakazchik)], ['Генподрядчик:', bosh(k.pudratchi)], ['Технический надзор:', bosh(k.texnadzor)],
        ['Проектная организация:', bosh(k.loyihachi)], ['Эксплуатирующая организация:', bosh(k.ekspluatatsiya)],
        ['Договор подряда:', bosh(k.shartnoma)], ['Начало работ:', sanaRu(k.ishBoshlanishi)], ['Окончание работ:', sanaRu(k.ishTugashi)],
        ['Проектная документация:', bosh(k.loyiha)],
      ]),
      ustunlar: [ustun('№ п/п', 6, 'tartib'), ustun('Ф.И.О. члена комиссии', 34), ustun('Должность', 30), ustun('Организация', 30)],
    });
    for (const q of k.komissiya ?? []) v.qator('oddiy', [null, q.nom, q.lavozim ?? null, q.tashkilot ?? null]);
    if (!(k.komissiya ?? []).length) v.qator('oddiy', [null, null, null, null]);
    v.bosh();
    const qaror = k.qabulQarori === 'qabul' ? 'объект принят в эксплуатацию' : k.qabulQarori === 'qabul_emas' ? 'объект не принят в эксплуатацию' : 'объект принят / не принят в эксплуатацию (нужное указать) ____________________';
    v.blok([{ c1: 0, c2: 3, matn: `Решение комиссии: ${qaror}`, tur: 'qalin' }]);
    if (bosh(k.xulosa)) v.blok([{ c1: 0, c2: 3, matn: bosh(k.xulosa)!, tur: 'qiymat' }]);
    v.blok([{ c1: 0, c2: 3, matn: 'Перечень оставшихся недоделок:', tur: 'qalin' }]);
    const nuq = (k.nuqsonlar ?? []).filter((q) => bosh(q.matn));
    if (!nuq.length) v.blok([{ c1: 0, c2: 3, matn: 'недоделок нет / ____________________', tur: 'qiymat' }]);
    nuq.forEach((q, i) => v.blok([{ c1: 0, c2: 3, matn: `${i + 1}. ${q.matn}${bosh(q.joy) ? ` (${q.joy})` : ''}${sanaRu(q.muddat) ? `; срок устранения: ${sanaRu(q.muddat)}` : ''}`, tur: 'qiymat' }]));
    return v;
  }
  if (tur === 'nuqson_dalolatnoma' && k.defektQatorlar) {
    // Ta'mirlash ishlari defekt akti: smeta ishlaridan (nom, birlik, hajm) + bir marta yozilgan nuqson matni. Narx yo'q. Normativ asos o'ylab topilmaydi.
    const v = new RasmiyVaraq({
      nom: n.varaq, kattaHarf: false, sarlavha, yonalish: 'landscape',
      ostSarlavha: ['(ведомость дефектов и перечень работ по их устранению)'],
      titul: umumiyTitul(k, [
        ['Заказчик:', bosh(k.zakazchik)], ['Подрядчик:', bosh(k.pudratchi)], ['Технический надзор:', bosh(k.texnadzor)],
        ['Адрес объекта:', bosh(k.manzil)], ['Договор подряда:', bosh(k.shartnoma)],
      ]),
      ustunlar: [ustun('№ п/п', 6, 'tartib'), ustun('Наименование конструкции, помещения', 24), ustun('Выявленный дефект', 30), ustun('Рекомендуемые работы', 30),
        ustun('Ед. изм.', 8, 'birlik'), ustun('Кол-во', 10, 'hajm'), ustun('Примечание', 16)],
    });
    k.defektQatorlar.forEach((q, i) => v.qator('oddiy', [i + 1, bosh(q.nom), bosh(q.nuqson), bosh(q.tavsiya), bosh(q.birlik), q.hajm ?? null, bosh(q.izoh)]));
    if (!k.defektQatorlar.length) v.qator('oddiy', [null, null, null, null, null, null, null]);
    v.bosh();
    v.blok([{ c1: 0, c2: 6, matn: 'Комиссия в составе:', tur: 'qalin' }]);
    const komissiya = (k.komissiya ?? []).filter((q) => bosh(q.nom));
    if (!komissiya.length) v.blok([{ c1: 0, c2: 6, matn: '____________________', tur: 'qiymat' }]);
    komissiya.forEach((q, i) => v.blok([{ c1: 0, c2: 6, matn: `${i + 1}. ${[bosh(q.lavozim), q.nom.trim()].filter(Boolean).join(', ')}${bosh(q.tashkilot) ? ` (${q.tashkilot!.trim()})` : ''}`, tur: 'qiymat' }]));
    v.blok([{ c1: 0, c2: 6, matn: `Заключение: ${bosh(k.xulosa) ?? '____________________'}`, tur: 'qalin' }]);
    return v;
  }
  if (tur === 'nuqson_dalolatnoma') {
    const v = new RasmiyVaraq({
      nom: n.varaq, kattaHarf: false, sarlavha, yonalish: 'portrait',
      ostSarlavha: ['(о выявленных дефектах и недоделках выполненных работ)'],
      titul: umumiyTitul(k, [
        ['Заказчик:', bosh(k.zakazchik)], ['Подрядчик:', bosh(k.pudratchi)], ['Технический надзор:', bosh(k.texnadzor)],
        ['Срок устранения:', sanaRu(k.muddat)], ['Основание (норма, п.):', bosh(k.normativ)],
      ]),
      ustunlar: [ustun('№ п/п', 6, 'tartib'), ustun('Дефект (недоделка)', 44), ustun('Место (ось, отметка)', 22), ustun('Срок устранения', 14), ustun('Отметка об устранении', 18)],
    });
    for (const q of k.nuqsonlar ?? []) v.qator('oddiy', [null, q.matn, q.joy ?? null, sanaRu(q.muddat) ?? sanaRu(k.muddat), null]);
    if (!(k.nuqsonlar ?? []).length) v.qator('oddiy', [null, null, null, null, null]);
    v.bosh();
    v.blok([{ c1: 0, c2: 4, matn: `Заключение: ${bosh(k.xulosa) ?? 'дефекты подлежат устранению подрядчиком за свой счёт в указанный срок ____________________'}`, tur: 'qalin' }]);
    return v;
  }
  if (tur === 'namuna_akti') {
    const v = new RasmiyVaraq({
      nom: n.varaq, kattaHarf: false, sarlavha, yonalish: 'portrait',
      ostSarlavha: ['(отбор, маркировка и передача контрольных образцов в лабораторию)'],
      titul: umumiyTitul(k, [
        ['Подрядчик:', bosh(k.pudratchi)], ['Технический надзор:', bosh(k.texnadzor)], ['Лаборатория:', bosh(k.laboratoriya)],
        ['Конструкция (оси, отметка):', bosh(k.konstruksiya)], ['Класс (марка) бетона по проекту:', bosh(k.marka)],
        ['Поставщик бетонной смеси:', bosh(k.yetkazuvchi)], ['Объём укладки, м³:', bosh(k.betonHajmi)], ['Нормативный документ:', bosh(k.normativ)],
      ]),
      ustunlar: [ustun('№ п/п', 6, 'tartib'), ustun('Серия (маркировка)', 26), ustun('Кол-во образцов, шт', 14, 'hajm'), ustun('Место отбора', 30), ustun('Примечание', 24)],
    });
    for (const q of k.namunalar ?? []) v.qator('oddiy', [null, q.seriya, q.soni ?? null, q.joy ?? null, q.izoh ?? null]);
    if (!(k.namunalar ?? []).length) v.qator('oddiy', [null, null, null, null, null]);
    v.bosh();
    v.blok([{ c1: 0, c2: 4, matn: 'Образцы отобраны в присутствии представителей сторон, замаркированы и переданы в лабораторию для испытаний.', tur: 'izoh' }]);
    return v;
  }
  if (tur === 'taklif_solishtirma') {
    const v = new RasmiyVaraq({
      nom: n.varaq, kattaHarf: false, sarlavha, yonalish: 'landscape',
      ostSarlavha: ['(конкурсный отбор; суммы указаны участниками без НДС)'],
      titul: umumiyTitul(k, [['Заказчик:', bosh(k.zakazchik)], ['Предмет закупки:', bosh(k.mavzu)]]),
      ustunlar: [ustun('№ п/п', 6, 'tartib'), ustun('Участник', 34), ustun('Сумма без НДС, сум', 18, 'pul'), ustun('Отклонение от минимальной, %', 14, 'hajm'),
        ustun('Срок выполнения', 16), ustun('Гарантия', 14), ustun('Примечание', 24)],
    });
    const takliflar = k.takliflar ?? [];
    const min = takliflarMinimumi(takliflar);
    for (const q of takliflar) v.qator('oddiy', [null, q.ishtirokchi, q.summa ?? null, chetlanishFoiz(q.summa, min), q.muddat ?? null, q.kafolat ?? null, q.izoh ?? null]);
    if (!takliflar.length) v.qator('oddiy', [null, null, null, null, null, null, null]);
    v.bosh();
    v.blok([{ c1: 0, c2: 6, matn: `Победитель: ${bosh(k.golib) ?? '____________________'}`, tur: 'qalin' }]);
    if (bosh(k.xulosa)) v.blok([{ c1: 0, c2: 6, matn: `Обоснование выбора: ${bosh(k.xulosa)}`, tur: 'qiymat' }]);
    return v;
  }
  const v = new RasmiyVaraq({
    nom: n.varaq, kattaHarf: false, sarlavha, yonalish: 'portrait',
    titul: umumiyTitul(k, [['Кому:', bosh(k.qabulQiluvchi)], ['От кого:', bosh(k.yuboruvchi)], ['Тема:', bosh(k.mavzu)], ['Просим ответить до:', sanaRu(k.muddat)]]),
    ustunlar: [ustun('№ п/п', 6, 'tartib'), ustun('Наименование документа (приложения)', 60), ustun('Листов', 10, 'hajm'), ustun('Примечание', 24)],
  });
  for (const q of k.ilovalar ?? []) v.qator('oddiy', [null, q.nom, q.varaqlar ?? null, q.izoh ?? null]);
  if (!(k.ilovalar ?? []).length) v.qator('oddiy', [null, null, null, null]);
  v.bosh();
  v.blok([{ c1: 0, c2: 3, matn: bosh(k.matn) ?? 'Направляем Вам документы согласно приложению для рассмотрения и согласования.', tur: 'qiymat' }]);
  return v;
}

const IMZO_ROLLAR: Record<ShablonTuri, readonly ImzoRol[]> = {
  lab_protokol: ['СОСТАВИЛ', 'ПРОВЕРИЛ'],
  akt_osvidetelstvovaniya: ['ЗАКАЗЧИК', 'ТЕХНАДЗОР', 'ПОДРЯДЧИК'],
  predpisaniya: ['ТЕХНАДЗОР', 'ПОДРЯДЧИК'],
  soprovod_xat: ['СОСТАВИЛ'],
  yakuniy_qabul: ['ЗАКАЗЧИК', 'ПОДРЯДЧИК', 'ТЕХНАДЗОР', 'ПРОЕКТИРОВЩИК', 'ЭКСПЛУАТИРУЮЩАЯ ОРГАНИЗАЦИЯ'],
  nuqson_dalolatnoma: ['ЗАКАЗЧИК', 'ТЕХНАДЗОР', 'ПОДРЯДЧИК'],
  namuna_akti: ['ПОДРЯДЧИК', 'ТЕХНАДЗОР', 'ЛАБОРАТОРИЯ'],
  taklif_solishtirma: ['СОСТАВИЛ', 'ПРОВЕРИЛ', 'ЗАКАЗЧИК'],
};

/** Shablonni .xlsx ga yozadi. Yetishmagan maydonlar hujjat ichida «ПОЗИЦИИ, ТРЕБУЮЩИЕ ВНИМАНИЯ» sifatida ko'rinadi. */
export function shablonYoz(tur: ShablonTuri, k: ShablonKirish): ShablonNatija {
  const v = varaqYasa(tur, k);
  const yetishmaydi = shablonToliqligi(tur, k);
  v.diqqat(yetishmaydi.map((y) => ({ nom: y.nom, sabab: y.sabab })));
  const nomlar: ImzoNomlar = { zakazchik: k.zakazchik ?? undefined, pudratchi: k.pudratchi ?? undefined, texnadzor: k.texnadzor ?? undefined, loyihachi: k.loyihachi ?? undefined, ekspluatatsiya: k.ekspluatatsiya ?? undefined, laboratoriya: k.laboratoriya ?? undefined, tuzuvchi: k.tuzuvchi ?? undefined, tekshiruvchi: k.tekshiruvchi ?? undefined };
  v.imzo(imzoTomonlari(IMZO_ROLLAR[tur], nomlar));
  const { bytes } = rasmiyKitob([v]);
  return { bytes, faylNomi: hujjatFaylNomi({ obyekt: k.obyekt ?? undefined, hujjat: NOM[tur].fayl, davr: k.sana ?? bugunSana() }), yetishmaydi: yetishmaydi.length };
}
