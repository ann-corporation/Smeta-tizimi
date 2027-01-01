import { describe, expect, it } from 'vitest';
import { birlikOl } from './birlik';
import { formatliQiymat, royxatFayldan, royxatMatndan } from './oqish';
import { royxatQatorlardan } from './oqish-jadval';
import type { Xom } from './oqish-katak';
import type { RoyxatIshi, RoyxatNatija } from './turlar';

/**
 * Jim hajm xatosi ovi: ko'p ko'rinishdagi ro'yxatlarda hajm yo to'g'ri o'qiladi, yo so'raladi. Uchinchi holat (noto'g'ri, lekin savolsiz) bo'lmasligi kerak.
 * `jim` — ekranda savolsiz «Tayyor» bo'la oladigan hajm (м2, м3 … dagi son), savol bo'lsa null.
 */
const HAJM_SAVOLI = new Set(['KOPAYTMA', 'ICHIDA', 'HAJM_NOANIQ', 'HAJM_YOQ', 'BIRLIK_YOQ']);
const jim = (i: RoyxatIshi): number | null => { const b = birlikOl(i.birlik); return i.hajm == null || !b || i.ogoh.some(o => HAJM_SAVOLI.has(o)) ? null : Number((Number(i.hajm) * Number(b.koef)).toPrecision(12)); };
const jadval = (...rows: Xom[][]) => royxatQatorlardan([{ nom: 'Varaq1', rows }], { fayl: 'sinov.xlsx', tur: 'excel' });
const H = ['№', 'Наименование работ', 'Ед. изм.', 'Кол-во'];
const ISH = 'Устройство цементной стяжки';
const bitta = (n: RoyxatNatija): (number | null)[] => n.ishlar.map(jim);
/** Savol bo'lsa mayli; savolsiz bo'lsa faqat shu son. */
const jimXatoYoq = (n: RoyxatNatija, togri: number | null) => { expect(n.ishlar.length).toBeGreaterThan(0); for (const x of bitta(n)) if (x !== null) expect(x).toBe(togri); };

const SHKALA_BIRLIK: Array<[string, number | null]> = [
  ['100 м2', 150], ['100м2', 150], ['100 кв.м', 150], ['100 м²', 150], ['тыс. м2', 1500], ['тыс.м2', 1500], ['1000 м2', 1500], ['1 000 м2', 1500], ['10 м2', 15], ['yuz m2', 150], ['юз м2', 150], ['ming m2', 1500], ['минг м2', 1500], ['1 тыс. м2', 1500], ['1,0 м2', 1.5],
  // Ma'nosi ikki xil yoki chala: faqat savol.
  ...['т.м2', 'т. м2', 'тм2', 'т.кв.м', 'м2 (в тыс.)', 'м2 x100', 'м2 х 100', 'м2х100', 'м2*100', 'м2 × 1000', 'х100 м2', 'x100 м2', '*100 м2', 'м2/100', '100/м2', 'на 100 м2', 'за 100 м2', 'сот. м2', 'сот.м2', 'сотка', 'сотни м2', 'сотня м2',
    'м2 (100)', '(100) м2', 'м2, 100', 'м2 тыс', 'м2 тыс.', 'м2 минг', 'м2 yuz', '10^2 м2', '10² м2', '10^3 м2', 'дес. м2', 'десятки м2', 'k m2', 'к м2', 'млн', 'тыс', 'тыс.', '100', '1000', 'м2 100', 'м2-100', 'м2:100', '0,01 м2', '0,1 м2', '2 м2', '50 м2',
    'м2/м3', 'м2 (м3)', 'м2, м3', 'м2/смена', 'м2 в смену', 'м2·сут', 'га', 'ар', 'соток', '%', 'м2 %', 'усл. ед.', 'ед.', 'поз.', '?', 'м2?', '"', 'то же', '-//-', 'см2', 'мм2', 'дм2', 'км2', 'ft2', 'м4', 'м22', 'м2м', 'мм', 'см', 'т·км', 'раз', 'слой', 'м2/слой', 'м2 x 2 слоя', 'м2 (2 слоя)',
  ].map((b): [string, null] => [b, null]),
];
const SARLAVHA: Array<[string, number | null]> = [
  ...['Кол-во', 'Количество', 'Кол.', 'Объем', 'Объём работ', 'Объем работ', 'Общий объем', 'Кол-во всего', 'Кол-во по смете', 'Количество по проекту', 'Hajmi', 'Ish hajmi', 'Miqdori', 'Ҳажми', 'Миқдори', 'Объем, м2', 'Объем (м2)', 'Кол-во, ед.изм.', 'Объем земляных работ', 'Quantity'].map((h): [string, number] => [h, 1.5]),
  ...['Кол-во, 100 м2', 'Кол-во (100 м2)', 'Объем в 100 м2', 'Объем, сотни м2', 'Объем в сотнях м2', 'Объем (тыс. м2)', 'Объем, тыс.м2', 'Объем, т.м2', 'Объем тыс', 'Кол-во (тыс.)', 'Кол-во (в тысячах)', 'Кол-во (х100)', 'Кол-во x100', 'Кол-во ×100', 'Кол-во *100', 'Кол-во/100', 'Кол-во (100)', 'Кол-во 1000', 'Кол-во, 10^3', 'Кол-во, 10³', 'Hajmi, yuz m2',
    'Hajmi (ming m2)', 'Ҳажми, минг м2', 'Ҳажми (100 м2)', 'Miqdori yuzlab', 'Количество на 100 м2', 'Объем, м3', 'Объем, шт', 'Объем на 1 этаж', 'Кол-во на 1 секцию', 'Кол-во на каждый этаж', 'Объем, %', 'Кол-во, k', 'Quantity, hundreds', 'Quantity (thousand m2)', 'Объем, млн м2', 'Кол-во, десятки'].map((h): [string, null] => [h, null]),
];
const IZOHLAR = ['Объемы в 100 м2', 'Объемы даны в тыс. м2', 'Все объемы указаны в сотнях м2', 'Ҳажмлар минг м2 да', 'Hajmlar 100 m2 da berilgan', 'Hajmlar yuz m2 da', 'Объем работ: тыс. м2', 'Количество (тыс.)', '(в тыс. м2)', 'в тысячах м2', 'Ед. изм.: 100 м2', 'единица измерения - 1000 м2', 'Birlik: ming m2', "O'lchov birligi 100 m2", 'Примечание: объемы приведены в 100 м2', 'Объемы х100', 'Кол-во указано в десятках'];
const PUL_IZOHI = ['Объем работ на сумму: 100 млн сум', 'Сметная стоимость 1 500 тыс. сум', 'Цены в тыс. сум', 'Объем финансирования 2 млрд. сум', "Narxlar ming so'mda", 'Общая площадь здания 1000 м2', 'Строительный объем 10000 м3', 'Объект: жилой дом на 100 квартир'];

describe('birlik ustunidagi yozuv', () => {
  it.each(SHKALA_BIRLIK)('«%s» → %s yoki savol', (b, togri) => {
    jimXatoYoq(jadval(H, [1, ISH, b, 1.5], [2, 'Окраска стен', b, 1.5]), togri);
    if (togri != null) expect(bitta(jadval(H, [1, ISH, b, 1.5]))).toEqual([togri]);
  });
  it.each(['м2', 'м²', 'кв.м', 'кв. м.', 'м.кв', 'м^2', 'М2', 'm2', 'kv.m', 'м2 поверхности', '100 м2 окрашиваемой поверхности', 'м3', 'куб.м', 'м3 грунта', 'шт', 'шт.', 'dona', 'дона', 'т', 'тн', 'тонна', 'кг', 'м', 'п.м', 'пог.м', 'м.п.', 'км', 'компл.', 'к-т', '1000 шт', '100 м', '100м2 стен (за вычетом проемов)', '1000 м2 основания или покрытия', '100м3 материала основания (в плотном теле)', 'т арматурных каркасов', '1тн', '10компл.'])('odatdagi «%s» savolsiz', b =>
    expect(bitta(jadval(H, [1, ISH, b, 2]))[0]).not.toBeNull());
});

describe('miqdor sarlavhasi', () => {
  it.each(SARLAVHA)('«%s»', (h, togri) => {
    const n = jadval([...H.slice(0, 3), h], [1, ISH, 'м2', 1.5]);
    expect(bitta(n)).toEqual([togri]);
    // Birlik sarlavha ostida, alohida yoki birlashgan katakda; ikki va uch qavatda ham.
    if (togri == null && !/м3|шт|этаж|секц/.test(h)) for (const rows of [[[...H.slice(0, 3), 'Объем'], [null, null, null, h.replace(/^\S+\s*,?\s*/, '') || h]], [[...H.slice(0, 3), 'Объем работ', null], [null, null, null, 'всего', 'факт'], [null, null, null, h.replace(/^\S+\s*,?\s*/, '') || h, null]]])
      jimXatoYoq(jadval(...rows, [1, ISH, 'м2', 1.5]), null);
  });
  it.each(['Ед. изм., 100 м2', 'Ед.изм. (тыс.)', 'Единица измерения х100', "O'lchov birligi (ming)"])('birlik sarlavhasi «%s»', h => jimXatoYoq(jadval(['№', 'Наименование работ', h, 'Кол-во'], [1, ISH, 'м2', 1.5]), null));
  it.each(['(тыс.)', 'х100', '100 м2', 'тыс. м2', '×1000', 'в сотнях', '100', '(100)'])('sarlavha ostida yolg‘iz «%s»', m => {
    for (const oraliq of [[], [[]], [[null, null, null, 'всего']]]) jimXatoYoq(jadval([...H.slice(0, 3), 'Объем'], ...oraliq, [null, null, null, m], [1, ISH, 'м2', 1.5]), null);
  });
  it('nom sarlavhasidagi masshtab', () => jimXatoYoq(jadval(['№', 'Наименование работ (объемы в 100 м2)', 'Ед. изм.', 'Кол-во'], [1, ISH, 'м2', 1.5]), null));
});

describe('izoh, bo‘lim nomi, varaq nomi va qatorning o‘zi', () => {
  it.each(IZOHLAR)('«%s»', z => {
    for (const rows of [[[z], H, [1, ISH, 'м2', 1.5]], [H, [z], [1, ISH, 'м2', 1.5]], [H, [1, ISH, 'м2', 1.5], [], [z]], [H, [null, z], [1, ISH, 'м2', 1.5]], [[z], [], ['Кровля'], H, ['Полы'], [1, ISH, 'м2', 1.5]]]) jimXatoYoq(jadval(...rows as Xom[][]), null);
    jimXatoYoq(royxatMatndan(`${z}\n1. ${ISH} - 1,5 м2\n2. Окраска стен - 3 м2`), null);
    jimXatoYoq(royxatQatorlardan([{ nom: z, rows: [H, [1, ISH, 'м2', 1.5]] }], { fayl: 'x', tur: 'excel' }), null);
  });
  it.each(PUL_IZOHI)('pul yoki bino izohi «%s» savol tug‘dirmaydi', z => expect(bitta(jadval([z], H, [1, ISH, 'м2', 1.5]))).toEqual([1.5]));
  it('bo‘lim nomidagi masshtab faqat shu bo‘limga', () => expect(bitta(jadval(H, ['Полы (100 м2)'], [1, ISH, 'м2', 1.5], ['Стены'], [2, 'Окраска стен', 'м2', 3]))).toEqual([null, 3]));
  it('nomi yoki izoh ustunida', () => {
    jimXatoYoq(jadval(H, [1, `${ISH} (100 м2)`, 'м2', 1.5]), null);
    jimXatoYoq(jadval(H, [1, `${ISH}, тыс. м2`, 'м2', 1.5]), null);
    jimXatoYoq(jadval([...H, 'Примечание'], [1, ISH, 'м2', 1.5, 'объем в тыс. м2']), null);
    jimXatoYoq(jadval([...H, 'Примечание'], [1, ISH, 'м2', 1.5, '(х100)']), null);
    expect(bitta(jadval(H, [1, 'Резервуар, 100 м3', 'шт', 2], [2, 'Кладка стен высотой до 100 м', 'м3', 5]))).toEqual([2, 5]);
  });
});

describe('miqdor katagi', () => {
  it.each<[Xom, number | null]>([['1.234', null], ['12.500', null], ['1,234', null], ['12,500', null], ['1.234,5', 1234.5], ['1 234,5', 1234.5], ['0,125', 0.125], ['0.125', 0.125], ['12,5', 12.5], ['1,5 тыс.', null], ['1,5 тыс', null], ['1,5к', null], ['1,5 100 м2', 150], ['1,5 (100 м2)', null], ['95 100 м2', null], ['1 100 м2', null], ['95 100', 95100],
    ['~150', null], ['≈150', null], ['150?', null], ['100-150', null], ['100…150', null], ['100/150', null], ['5×102', null], ['60х60', null], ['2,5*4', 10], ['-150', null], ['(150)', null], ['150*', null], ['01.05.2026', null], ['1.май', null], ['#REF!', null], ['15%', null], ['1,5 м3', 1.5], ['1,5 м2', 1.5], ['по факту', null], ['1,5 / 100', null], ['1.5e3', null], ['1’234', null], ["1'234", null], ['100 100 м2', null]])('«%s» → %s yoki savol', (v, togri) => {
    const n = jadval(H, [1, ISH, 'м2', v]);
    if (/м3$/.test(String(v))) return jimXatoYoq(n, null);
    jimXatoYoq(n, togri); jimXatoYoq(royxatMatndan(`№\tНаименование работ\tЕд. изм.\tКол-во\n1\t${ISH}\tм2\t${v}`), togri);
  });
  it('ajratgich hujjatning o‘zidan aniq bo‘lsa savolsiz', () => {
    expect(bitta(jadval(H, [1, ISH, 'м2', '12,525'], [2, 'Окраска стен', 'м2', '3,75']))).toEqual([12.525, 3.75]);
    expect(bitta(jadval(H, [1, ISH, 'м2', '12.500'], [2, 'Окраска стен', 'м2', '3,75']))).toEqual([null, 3.75]);
    expect(bitta(jadval(H, [1, ISH, 'м2', '12.525'], [2, 'Окраска стен', 'м2', '3.75']))).toEqual([12.525, 3.75]);
  });
  it('katak birligi ustunnikidan boshqa', () => { jimXatoYoq(jadval(H, [1, ISH, '100 м2', '1,5 м2']), null); jimXatoYoq(jadval(H, [1, ISH, 'м2', '1,5 100 м2']), null); });
});

describe('qaysi ustun miqdor', () => {
  it.each<[string, Xom[], Xom[], number | null]>([
    ['Расценка + Всего', [...H, 'Расценка', 'Всего'], [1, ISH, 'м2', 30, 1000, 30000], 30], ['Цена + Всего', [...H, 'Цена', 'Всего'], [1, ISH, 'м2', 30, 1000, 30000], 30], ['Тариф + Итого', [...H, 'Тариф', 'Итого'], [1, ISH, 'м2', 30, 1000, 30000], 30],
    ['Всего, Расценка', [...H, 'Всего', 'Расценка'], [1, ISH, 'м2', 30, 30000, 1000], null], ['Ставка + Всего', [...H, 'Ставка', 'Всего'], [1, ISH, 'м2', 30, 1000, 30000], null], ['Коэф.', [...H, 'Коэф.'], [1, ISH, 'м2', 30, 1.2], null], ['Коэф. 1', [...H, 'Коэф.'], [1, ISH, 'м2', 30, 1], 30],
    ['слои', [...H, 'Кол-во слоев'], [1, ISH, 'м2', 30, 2], null], ['по смете / факт', [...H.slice(0, 3), 'По смете', 'Факт'], [1, ISH, 'м2', 30, 25], null], ['qavatlar teng', [...H.slice(0, 3), '1 этаж', '2 этаж'], [1, ISH, 'м2', 5, 5], null],
    ['qavatlar + всего', [...H.slice(0, 3), '1 этаж', '2 этаж', 'Всего'], [1, ISH, 'м2', 10, 20, 30], 30], ['qavatlar + noto‘g‘ri всего', [...H.slice(0, 3), '1 этаж', '2 этаж', 'Всего'], [1, ISH, 'м2', 10, 20, 35], null], ['tanilmagan sarlavha', [...H.slice(0, 3), 'Данные'], [1, ISH, 'м2', 30], null],
    ['sarlavhada birlik boshqa', [...H.slice(0, 3), 'Объем, м3'], [1, ISH, 'м2', 30], null],
  ])('%s', (_n, h, q, togri) => expect(bitta(jadval(h, q, [2, 'Окраска стен', ...q.slice(2)]))).toEqual([togri, togri]));
  it('sarlavhasiz: bitta son — miqdor, ikkitasi — savol', () => {
    expect(bitta(jadval([1, ISH, 'м2', 30], [2, 'Окраска стен', 'м2', 40]))).toEqual([30, 40]);
    expect(bitta(jadval([1, ISH, 'м2', 30, 120000], [2, 'Окраска стен', 'м2', 40, 90000]))).toEqual([null, null]);
    expect(bitta(jadval([1, ISH, 120000, 'м2', 30], [2, 'Окраска стен', 90000, 'м2', 40]))).toEqual([null, null]);
  });
});

describe('ikki marta sanash', () => {
  const m3 = (r: Xom, n: string, h: number, b = 'м3'): Xom[] => [r, n, b, h];
  it.each<[string, Xom[][], number]>([
    ['1 → 1.1, 1.2', [m3(1, 'Кладка стен', 100), m3('1.1', 'наружных', 60), m3('1.2', 'внутренних', 40)], 3], ['1 → 1.1, 1.2 chala', [m3(1, 'Кладка стен', 100), m3('1.1', 'Кладка наружная', 60), m3('1.2', 'Кладка внутренняя', 30)], 3],
    ['1 → 1а, 1б', [m3(1, 'Кладка стен', 100), m3('1а', 'наружных', 60), m3('1б', 'внутренних', 40)], 3], ['1 → а) б)', [m3(1, 'Кладка стен', 100), m3('а)', 'наружных', 60), m3('б)', 'внутренних', 40)], 3], ['1 → 1-1, 1-2', [m3(1, 'Кладка стен', 100), m3('1-1', 'наружных', 60), m3('1-2', 'внутренних', 40)], 3],
    ['chiziqcha', [m3(1, 'Кладка стен', 100), m3(null, '- наружных', 60), m3(null, '- внутренних', 40)], 3], ['aniqlovchi', [m3(1, 'Кладка стен', 100), m3(null, 'наружных', 60), m3(null, 'внутренних', 40)], 3], ['qismlar, keyin jami', [m3(1, 'Кладка наружная', 60), m3(2, 'Кладка внутренняя', 40), m3(3, 'Кладка стен', 100)], 3],
    ['qismlar, keyin «всего»', [m3(1, 'Наружные стены', 60), m3(2, 'Перегородки', 40), m3(3, 'Стены, всего', 100)], 3], ['qismlar, keyin «общий»', [m3(1, 'Наружные стены', 60), m3(2, 'Перегородки', 40), m3(null, 'Общий объем кладки', 100)], 3], ['в том числе', [m3(1, 'Кладка стен', 100), m3(null, 'в том числе наружных', 60)], 2], ['из них', [m3(1, 'Кладка стен', 100), m3(null, 'из них армированных', 60)], 2],
    ['shu jumladan', [m3(1, 'Devor terish', 100), m3(null, 'shu jumladan tashqi', 60)], 2], ['boshqa masshtab', [m3(1, 'Кладка стен', 1, '100 м3'), m3('1.1', 'наружных', 60), m3('1.2', 'внутренних', 40)], 3],
  ])('%s', (_n, rows, k) => { const n = jadval(H, ...rows, m3(9, 'Засыпка пазух', 7)); expect(bitta(n).slice(0, k).every(x => x === null)).toBe(true); expect(bitta(n).at(-1)).toBe(7); });
  it('oddiy ro‘yxatda yolg‘on savol yo‘q', () => expect(bitta(jadval(H, [1, 'Стяжка пола', 'м2', 300], [2, 'Плитка на пол', 'м2', 120], [3, 'Линолеум на пол', 'м2', 180], [4, 'Окраска стен', 'м2', 300], ['5.1', 'Монтаж дверей', 'шт', 4], ['5.2', 'Монтаж окон', 'шт', 6]))).toEqual([300, 120, 180, 300, 4, 6]));
});

describe('Excel katagi formati va birlashgan kataklar', () => {
  it.each<[number, string, Xom]>([[46054, 'dd.mm.yyyy', '01.02.2026'], [46054, '[$-419]d mmm;@', '01.02.2026'], [0.15, '0%', '15%'], [1.5, '0.00" тыс. м2"', '1.5 тыс. м2'], [1.5, '#,##0.00\\ [$сум-419]', '1.5 сум'], [1500, '0.0,', '1500 (mingga bo‘lib ko‘rsatilgan)'], [1.5, '0.00', 1.5], [1500, '#,##0.00', 1500], [1500, '# ##0,0', 1500], [2, '@', 2], [1.5, '_-* #,##0.00_-;-* #,##0.00_-', 1.5]])('%s, «%s»', (n, f, k) => expect(formatliQiymat(n, f)).toBe(k));
  it('fayldan: sana, foiz, matnli format, uch ishga bitta katak', async () => {
    const { default: ExcelJS } = await import('exceljs');
    const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Акт'); ws.addRow(H);
    const fmt = ['dd.mm.yyyy', '0%', '0.0" тыс. м2"', '#,##0.00', '0.0,'];
    fmt.forEach((f, i) => { ws.addRow([i + 1, `${ISH} ${'абвгд'[i]}`, 'м2', i ? 1.5 : 46054]); ws.getCell(i + 2, 4).numFmt = f; });
    ws.addRow([6, 'Окраска стен', 'м2', 90]); ws.addRow([7, 'Окраска потолков', 'м2']); ws.mergeCells('D7:D8');
    const n = await royxatFayldan({ name: 'акт.xlsx', bytes: new Uint8Array(await wb.xlsx.writeBuffer() as ArrayBuffer).slice().buffer });
    expect(bitta(n)).toEqual([null, null, null, 1.5, null, null, null]);
  });
});
