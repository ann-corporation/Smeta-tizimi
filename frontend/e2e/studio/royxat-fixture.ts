import { strToU8, zipSync } from 'fflate';
import { katalogFayllari, type Ish } from './katalog-fixture';

/** O'ylab topilgan kichik katalog va ishlar ro'yxati: hech qaysi haqiqiy smeta, narx yoki tashkilotdan olinmagan. */
const mehnat = (qty: number) => ({ res: '1-100-30', grp: 'labour', name: 'Затраты труда рабочих', unit: 'чел.-ч', qty });
const material = (res: string, name: string, unit: string, qty: number) => ({ res, grp: 'material', name, unit, qty });
const ish = (key: string, name: string, measure: string, ...recipes: Ish['recipes']): Ish => ({ key, name, table: key.split('-').slice(0, 2).join('-'), measure, recipes });

const KATALOG: Ish[] = [
  ish('Е1-1-1', 'РАЗРАБОТКА ГРУНТА ВРУЧНУЮ В ТРАНШЕЯХ ГЛУБИНОЙ ДО 2 М, ГРУППА ГРУНТОВ 1', '100 М3', mehnat(110)),
  ish('Е1-1-2', 'РАЗРАБОТКА ГРУНТА ВРУЧНУЮ В ТРАНШЕЯХ ГЛУБИНОЙ ДО 2 М, ГРУППА ГРУНТОВ 2', '100 М3', mehnat(150)),
  ish('Е8-1-1', 'КЛАДКА ПЕРЕГОРОДОК ИЗ КИРПИЧА НЕАРМИРОВАННЫХ ТОЛЩИНОЙ В 1/2 КИРПИЧА', '100 М2', mehnat(140), material('101-1', 'Кирпич керамический', '1000 шт', 5)),
  ish('Е8-1-2', 'КЛАДКА СТЕН НАРУЖНЫХ ПРОСТЫХ ИЗ КИРПИЧА', 'М3', mehnat(5.4), material('101-1', 'Кирпич керамический', '1000 шт', 0.39), material('101-2', 'Раствор кладочный', 'м3', 0.24)),
  ish('Е11-1-1', 'УСТРОЙСТВО СТЯЖЕК ЦЕМЕНТНЫХ ТОЛЩИНОЙ 20 ММ', '100 М2', mehnat(39), material('102-1', 'Раствор цементный', 'м3', 2.04)),
  ish('Е11-1-2', 'НА КАЖДЫЕ 5 ММ ИЗМЕНЕНИЯ ТОЛЩИНЫ СТЯЖКИ ДОБАВЛЯТЬ ИЛИ ИСКЛЮЧАТЬ К НОРМЕ 11-1-1', '100 М2', mehnat(0.5), material('102-1', 'Раствор цементный', 'м3', 0.51)),
  ish('Е11-2-1', 'УСТРОЙСТВО ПОКРЫТИЙ ИЗ ПЛИТОК КЕРАМИЧЕСКИХ НА ЦЕМЕНТНОМ РАСТВОРЕ', '100 М2', mehnat(106), material('103-1', 'Плитки керамические для полов', 'м2', 102)),
  ish('Е15-1-1', 'ШТУКАТУРКА СТЕН ЦЕМЕНТНО-ИЗВЕСТКОВЫМ РАСТВОРОМ УЛУЧШЕННАЯ', '100 М2', mehnat(86), material('104-1', 'Раствор отделочный', 'м3', 1.9)),
  ish('Е15-1-2', 'ШТУКАТУРКА ПОТОЛКОВ ЦЕМЕНТНО-ИЗВЕСТКОВЫМ РАСТВОРОМ УЛУЧШЕННАЯ', '100 М2', mehnat(96), material('104-1', 'Раствор отделочный', 'м3', 1.9)),
  ish('Е15-2-1', 'ОКРАСКА ВОДОЭМУЛЬСИОННЫМИ СОСТАВАМИ СТЕН ПО ШТУКАТУРКЕ УЛУЧШЕННАЯ', '100 М2', mehnat(43), material('105-1', 'Краска водоэмульсионная', 'т', 0.063)),
  ish('Е16-1-1', 'ПРОКЛАДКА ТРУБОПРОВОДОВ ВОДОСНАБЖЕНИЯ ИЗ ПОЛИПРОПИЛЕНОВЫХ ТРУБ ДИАМЕТРОМ 25 ММ', '100 М', mehnat(70), material('106-1', 'Трубы полипропиленовые 25 мм', 'м', 101)),
  ish('Е16-1-2', 'ПРОКЛАДКА ТРУБОПРОВОДОВ ВОДОСНАБЖЕНИЯ ИЗ ПОЛИПРОПИЛЕНОВЫХ ТРУБ ДИАМЕТРОМ 32 ММ', '100 М', mehnat(74), material('106-2', 'Трубы полипропиленовые 32 мм', 'м', 101)),
  ish('Е20-1-1', 'УСТАНОВКА ВЕНТИЛЯТОРОВ РАДИАЛЬНЫХ МАССОЙ ДО 0,05 Т', 'ШТ', mehnat(6)),
];

export const royxatKatalogi = () => katalogFayllari(KATALOG, { Е1: 'Земляные работы', Е8: 'Кирпичные конструкции', Е11: 'Полы', Е15: 'Отделочные работы', Е16: 'Трубопроводы внутренние', Е20: 'Вентиляция' });

const SATRLAR: Array<Array<string | number>> = [
  ['Ведомость объемов работ (учебный пример)'],
  [],
  ['№', 'Наименование работ', 'Ед. изм.', 'Кол-во'],
  ['', 'Стены и полы', '', ''],
  [1, 'Кладка наружных стен из кирпича', 'м3', 42.5],
  [2, 'Стяжка цементная 50 мм', 'м2', 180],
  [3, 'Полга кафель ётқизиш', 'м2', 180],
  ['', 'Пардозлаш', '', ''],
  [4, 'Devorlarni suvoq qilish', 'm2', 640],
  [5, 'Окраска стен водоэмульсионной краской', '100 м2', 6.4],
  ['', 'Инженерные работы', '', ''],
  [6, 'Трубопровод водоснабжения из полипропиленовых труб диаметром 25 мм', 'м', 96],
  [7, 'Разработка грунта вручную в траншеях', 'м3', 18],
  [8, 'Установка вентиляторов осевых массой до 0,05 т', 'шт', 4],
  ['', 'Итого работ', '', 8],
];
/** Eng kichik haqiqiy .xlsx (bitta varaq, matnlar katak ichida): Excel yozuvchi modulga bog'lanmaydi. */
export function royxatFayli() {
  const xavfsiz = (x: string) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const katak = (v: string | number, r: number, c: number) => { const a = `${String.fromCharCode(65 + c)}${r + 1}`;
    return v === '' ? '' : typeof v === 'number' ? `<c r="${a}"><v>${v}</v></c>` : `<c r="${a}" t="inlineStr"><is><t>${xavfsiz(v)}</t></is></c>`; };
  const varaq = SATRLAR.map((s, r) => `<row r="${r + 1}">${s.map((v, c) => katak(v, r, c)).join('')}</row>`).join('');
  const bosh = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', M = 'http://schemas.openxmlformats.org', O = `${M}/officeDocument/2006/relationships`, T = 'application/vnd.openxmlformats-';
  const zip = zipSync(Object.fromEntries(Object.entries({
    '[Content_Types].xml': `${bosh}<Types xmlns="${M}/package/2006/content-types"><Default Extension="rels" ContentType="${T}package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${T}officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${T}officedocument.spreadsheetml.worksheet+xml"/></Types>`,
    '_rels/.rels': `${bosh}<Relationships xmlns="${M}/package/2006/relationships"><Relationship Id="rId1" Type="${O}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${bosh}<workbook xmlns="${M}/spreadsheetml/2006/main" xmlns:r="${O}"><sheets><sheet name="Ishlar" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${bosh}<Relationships xmlns="${M}/package/2006/relationships"><Relationship Id="rId1" Type="${O}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    'xl/worksheets/sheet1.xml': `${bosh}<worksheet xmlns="${M}/spreadsheetml/2006/main"><sheetData>${varaq}</sheetData></worksheet>`,
  }).map(([k, v]) => [k, strToU8(v)])));
  return { name: 'ishlar-royxati-namuna.xlsx', mimeType: `${T}officedocument.spreadsheetml.sheet`, buffer: Buffer.from(zip) };
}
