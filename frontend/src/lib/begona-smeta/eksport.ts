/**
 * Begona smeta — Excel hisobot (RUS tilida: rasmiy hujjat qoidasi). Repo'ning mavjud eksport uslubi: ExcelJS (kech yuklanadi) +
 * `exceljsJadvalUslubi`. Bu yerda FAYL BERISH yo'q: baytlarni qaytaradi; yetkazish qarori (token/bepul) alohida — `downloadBlob`
 * chaqiruvi bu modulda emas. Pul QQS siz; bo'sh katak = noma'lum (0 emas).
 */
import { exceljsJadvalUslubi } from '../hujjat-yozuvchi/exceljs-dizayn';
import type { BegonaNatija } from './yigish';
import { tartibla } from './yigish';
import type { Qamrov, Topilma, TopilmaKichik, TopilmaTuri } from './turlar';

export const TUR_RU: Record<TopilmaTuri, string> = {
  norma: 'Норма', narx: 'Цена', arifmetika: 'Арифметика', takror: 'Повтор', ustama: 'Накладные (как в файле)',
};
export const KICHIK_RU: Record<TopilmaKichik, string> = {
  norma_kod_yoq: 'Шифр не найден в каталоге норм',
  norma_nom: 'Наименование работы не соответствует норме этого шифра (расхождение, возможно применён аналог)',
  norma_birlik: 'Единица измерения отличается от нормы',
  norma_sarf: 'Расход ресурса отличается от нормы (расхождение, не обязательно ошибка)',
  norma_koef: 'Единый коэффициент на все ресурсы работы (принятый коэффициент, не ошибка)',
  narx_yuqori: 'Цена в файле выше каталожной',
  narx_past: 'Цена в файле ниже каталожной',
  narx_topilmadi: 'Цена в каталоге не найдена (не 0)',
  ar_qator: 'Количество × цена ≠ сумма',
  ar_ish: 'Сумма работы ≠ сумма ресурсов',
  ar_jami: 'Итог не подтверждён суммой строк (не доказано ≠ ошибка)',
  ar_formula: 'Формула даёт значение, отличное от сохранённого',
  takror: 'Возможный повтор (тот же шифр, объём и раздел)',
  ustama: 'Процент накладных, прочитанный из файла (без оценки)',
};
export const SABAB_RU: Record<string, string> = {
  shifr_kod_emas: 'шифр не похож на код нормы',
  kod_ikki_manoli: 'код в каталоге неоднозначен',
  fayl_birlik_yoq: 'единица в файле неизвестна',
  katalog_birlik_yoq: 'единица в каталоге неизвестна',
  resurs_kod_sarf_yoq: 'у ресурса нет кода или расхода',
  birlik_mos_emas: 'базы единиц не совпадают или неизвестны',
  katalog_yuklanmadi: 'каталог не загрузился',
  resurs_normada_yoq: 'ресурса нет в норме',
  resurs_kodi_takror: 'код ресурса повторяется (неоднозначно)',
  katalog_sarf_yoq: 'расход в каталоге неизвестен',
  mehnat_mashina: 'труд/машины — нет в каталоге материалов',
  fayl_narx_yoq: 'в файле нет цены',
  fayl_narx_nol: 'цена в файле 0 (может быть намеренным нулём)',
  katalog_narx_yoq: 'цена в каталоге не найдена',
  moslik_noaniq: 'подходящий продукт неоднозначен',
  birlik_nomalum: 'единица неизвестна',
  davr_nomalum: 'период каталога неизвестен',
  nom_yoq: 'нет наименования ресурса',
  ish_nomi_yoq: 'нет наименования работы',
  nom_solishtirilmadi: 'наименование не на русском языке или без слов: сравнить не удалось',
  katalog_nom_yoq: 'нет наименования в каталоге',
  boshqa: 'сравнить не удалось',
  toxtatildi: 'проверка остановлена',
  toplam_katalogda_yoq: 'сборника шифра нет в каталоге',
  dop_shifr: 'дополнение к ШНК («ДОП») не выделено в каталоге',
  birlik_noaniq: 'единица измерения неоднозначна',
  jami_isbotlanmadi: 'итог не подтверждён суммой (не равно ошибке)',
  resurs_birlik_farqli: 'единица ресурса отличается от каталожной и не приводится',
};
const QAMROV_RU: Record<string, string> = {
  ish: 'Работы: шифр найден в каталоге', nom: 'Работы: наименование сравнено с нормой', birlik: 'Работы: единица сравнена', sarf: 'Ресурсы: расход сравнен с нормой',
  narx: 'Ресурсы: цена сравнена с каталогом', arifmetika: 'Арифметика: проверено строк/формул',
};
const son = (x: number | null): number | null => (x == null || !Number.isFinite(x) ? null : x);

/** Excel qatorlari (testlanadigan toza qism). */
export function begonaVaraqlari(n: BegonaNatija, o: { davr: string; hudud: string; chegaraFoiz: number; sana: string }): Array<{ nom: string; sarlavha: string[]; qatorlar: Array<Array<string | number | null>> }> {
  const jami: Array<Array<string | number | null>> = [
    ['Файл', n.fayl.fayl, ''],
    ['Дата проверки', o.sana, ''],
    ['Период каталога цен', o.davr, ''],
    ['Регион каталога', o.hudud, ''],
    ['Порог отклонения цены, %', o.chegaraFoiz, 'Отклонения меньше порога не считаются'],
    ['Цена в файле ВЫШЕ каталожной: сумма (без НДС)', son(n.pul.yuqori), `${n.pul.yuqoriSoni} строк`],
    ['Цена в файле НИЖЕ каталожной: сумма (без НДС)', son(n.pul.past), `${n.pul.pastSoni} строк`],
    ['Отклонения без известного количества (в сумму не входят)', n.pul.pulsiz, 'строк'],
    ['Замечания по норме', n.sanoq.norma, ''],
    ['Замечания по цене', n.sanoq.narx, ''],
    ['Замечания по арифметике', n.sanoq.arifmetika, ''],
    ['Возможные повторы', n.sanoq.takror, ''],
    ['Накладные: прочитано из файла (без оценки)', n.ustama.length, ''],
    ['Примечание', 'Все суммы без НДС. Расхождение расхода по норме — «расхождение», а не «ошибка»: принятые коэффициенты законны. PDF не поддерживается.', ''],
  ];
  const topilmalar = tartibla(n.topilmalar, 'pul').map((t: Topilma): Array<string | number | null> => [
    TUR_RU[t.tur], KICHIK_RU[t.kichik], t.varaq, t.qator, t.kod ?? '', t.nom, t.fayl, t.solishtirilgan, son(t.koef), son(t.pul),
    t.soni ?? 1, (t.joylar ?? []).map(([v, q]) => `«${v}»!${q}`).join('; '),
  ]);
  const qamrov = n.qamrovlar.flatMap((q) => qamrovQatorlari(q));
  const ustama = n.ustama.map((t): Array<string | number | null> => [t.varaq, t.qator, t.kod ?? '', t.nom, t.fayl, t.solishtirilgan]);
  return [
    { nom: 'Сводка', sarlavha: ['Показатель', 'Значение', 'Комментарий'], qatorlar: jami },
    { nom: 'Замечания', sarlavha: ['Тип', 'Что найдено', 'Лист', 'Строка', 'Шифр / код', 'Наименование', 'В файле', 'Сравнено с', 'Коэффициент (файл/каталог)', 'Сумма, сум без НДС', 'Строк', 'Места (лист:строка)'], qatorlar: topilmalar },
    { nom: 'Охват', sarlavha: ['Проверка', 'Сравнено', 'Всего', 'Не сравнено: причина'], qatorlar: qamrov },
    { nom: 'Накладные', sarlavha: ['Лист', 'Строка', 'Код', 'Наименование', 'Процент', 'Сумма'], qatorlar: ustama },
  ];
}

function qamrovQatorlari(q: { kalit: string } & Qamrov): Array<Array<string | number | null>> {
  const nom = QAMROV_RU[q.kalit] ?? q.kalit;
  const sabablar = Object.entries(q.sabablar);
  if (!sabablar.length) return [[nom, q.solishtirildi, q.jami, '']];
  return sabablar.map(([s, c], i) => [i === 0 ? nom : '', i === 0 ? q.solishtirildi : null, i === 0 ? q.jami : null, `${SABAB_RU[s] ?? s}: ${c}`]);
}

export async function begonaXlsx(n: BegonaNatija, o: { davr: string; hudud: string; chegaraFoiz: number; sana: string }): Promise<{ bytes: Uint8Array; faylNomi: string; qatorSoni: number }> {
  const ExcelJS = (await import('exceljs')).default; // og'ir kutubxona — faqat eksportda yuklanadi
  const wb = new ExcelJS.Workbook();
  let qatorSoni = 0;
  for (const v of begonaVaraqlari(n, o)) {
    const ws = wb.addWorksheet(v.nom);
    ws.addRow(['Проверка чужой сметы']).font = { bold: true, size: 13 };
    ws.addRow([`Файл: ${n.fayl.fayl}`]);
    ws.addRow(['Суммы без НДС. Пустая ячейка = неизвестно (не 0).']);
    const bosh = ws.addRow(v.sarlavha);
    bosh.font = { bold: true }; bosh.alignment = { wrapText: true, vertical: 'middle' };
    for (const q of v.qatorlar) ws.addRow(q);
    qatorSoni += v.qatorlar.length;
    v.sarlavha.forEach((_, i) => { ws.getColumn(i + 1).width = v.nom === 'Замечания' ? [16, 40, 14, 8, 18, 44, 26, 30, 14, 18, 8, 40][i] ?? 16 : i === 0 || i === 1 ? 46 : 28; });
    exceljsJadvalUslubi(ws, { sarlavha: bosh.number, pulUstunlari: v.nom === 'Замечания' ? [10] : undefined });
  }
  const buf = await wb.xlsx.writeBuffer();
  const toza = n.fayl.fayl.replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60) || 'smeta';
  return { bytes: new Uint8Array(buf as ArrayBuffer), faylNomi: `Проверка_сметы_${toza}_${o.sana.replace(/-/g, '')}.xlsx`, qatorSoni };
}
