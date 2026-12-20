import { describe, expect, it } from 'vitest';
import { kitobAnatomiyasi } from './index';
import { futerQatorimi, ndsNomimi } from './futer';
import { omborHarakatiniTop } from './ombor-hisobot';
import { varaqOqishJami, kitobOqishJami } from '../hujjat-tekshir/oqish-jami';
import { nakrutkaPodvaliniOqi } from './nakrutka';
import type { Katak } from './turlar';

/** Sintetik RES shakli: resurslar + oxirida QQS/ustama qatorlari (haqiqiy fayl emas, raqamlar o'ylab topilgan). */
const resVaraq = (futer: Katak[][]): Katak[][] => [
  [null, 'НА СТРОИТЕЛЬСТВО ОБЪЕКТА'],
  [null, '(наименование стройки)'],
  ['N п.п.', 'Шифр', 'Наименование', 'Ед. изм.', 'Количество', 'Цена', 'Сумма'],
  [1, 2, 3, 4, 5, 6, 7],
  [null, null, 'МАТЕРИАЛЫ'],
  ['1', '100001', 'КИРПИЧ ОБЛИЦОВОЧНЫЙ', 'ШТ', 100, 10, 1000],
  ['2', '100002', 'ЦЕМЕНТ М400', 'Т', 2, 500, 1000],
  [null, null, 'ИТОГО', 'СУМ', null, null, 2000],
  ...futer,
];

const kitob = (rows: Katak[][], nom = 'RES') => kitobAnatomiyasi({ fayl: 'sintetik.xlsx', varaqlar: [{ nom, rows }] });
const resurslar = (rows: Katak[][]) => kitob(rows).varaqlar[0].vedomost.map((r) => r.nom);

describe('QQS va futer qatorlari resurs emas', () => {
  it.each(['НДС 12%', 'NDS 12%', 'QQS 12%', 'ҚҚС 12%', 'ККС 12%', 'Налог на добавленную стоимость', 'НDС 12%'])('%s', (nom) => {
    expect(ndsNomimi(nom)).toBe(true);
    const nomlar = resurslar(resVaraq([[null, null, nom, 'СУМ', 1, 240, 240], [null, null, 'ВСЕГО С НДС', 'СУМ', null, null, 2240]]));
    expect(nomlar.some((n) => /НДС|НDС|NDS|QQS|ҚҚС|ККС|Налог/i.test(String(n)))).toBe(false);
    expect(nomlar).toHaveLength(2);
  });

  it('shifri/miqdori bor haqiqiy resurs futer emas', () => {
    expect(futerQatorimi({ nom: 'НДС', kod: '123456', birlik: 'ШТ', miqdorBor: true, tartibRaqam: '3' })).toBe(false);
    expect(futerQatorimi({ nom: 'КАБЕЛЬ ДЛЯ НДС-ШКАФА', kod: '', birlik: 'М', miqdorBor: true, tartibRaqam: '3' })).toBe(false);
  });

  it('transport/ombor ustama qatori (birlik СУМ, tartib raqamsiz) futer', () => {
    expect(futerQatorimi({ nom: 'ТРАНСПОРТНЫЕ РАСХОДЫ', kod: '', birlik: 'СУМ', miqdorBor: false, tartibRaqam: '' })).toBe(true);
  });
});

describe('ombor harakati hisoboti smeta emas', () => {
  const hisobot: Katak[][] = [
    ['Отчет по складу за период'],
    [null, 'Остаток на начало', null, 'Приход', null, 'Расход', null, 'Остаток на конец'],
    ['Номенклатура', 'Количество', 'Сумма', 'Количество', 'Сумма', 'Количество', 'Сумма', 'Количество', 'Сумма'],
    ['Цемент', 1, 100, 2, 200, 1, 100, 2, 200],
  ];
  it('aniqlanadi va rad etiladi', () => {
    expect(omborHarakatiniTop(hisobot)).not.toBeNull();
    const k = kitob(hisobot, 'TDSheet');
    expect(k.varaqlar[0].rol).toBe('bosh');
    expect(k.varaqlar[0].vedomost).toHaveLength(0);
    expect(k.review.some((r) => r.kod === 'ombor_harakat_hisoboti' && r.bloklovchi)).toBe(true);
  });
  it('oddiy smeta (Остаток so\'zi bor) rad etilmaydi', () => {
    expect(omborHarakatiniTop(resVaraq([]))).toBeNull();
  });
});

describe("o'qish xavfsizlik to'ri: fayl jami ↔ o'qilgan", () => {
  it('mos kelsa mos', () => {
    const v = kitob(resVaraq([])).varaqlar[0];
    expect(varaqOqishJami(v)?.holat).toBe('mos');
  });
  it('fayl jami o\'qilganga teng emas bo\'lsa farq + joyi', () => {
    const rows = resVaraq([]);
    rows[7] = [null, null, 'ИТОГО', 'СУМ', null, null, 2500];
    const j = varaqOqishJami(kitob(rows).varaqlar[0]);
    expect(j?.holat).toBe('farq');
    expect(j?.farqlar[0]).toMatchObject({ qator: 8, faylda: 2500, oqildi: 2000, farq: 500 });
  });
  it("jami chop etilmagan bo'lsa «topilmadi», «mos» emas", () => {
    const rows = resVaraq([]);
    rows.splice(7, 1);
    const j = varaqOqishJami(kitob(rows).varaqlar[0]);
    expect(j?.holat).toBe('topilmadi');
    expect(kitobOqishJami(kitob(rows).varaqlar).topilmadi).toBe(1);
  });
});

describe('ustama foizi futerga o‘tgach ham podval sifatida saqlanadi (jim yo‘qotish yo‘q)', () => {
  const rows: Katak[][] = resVaraq([
    [null, null, 'ТРАНСПОРТНЫЕ УСЛУГИ=5%', 'СУМ', null, null, 100],
    [null, null, 'ЗАГОТОВИТЕЛЬНО-СКЛАДСКИЕ РАСХОДЫ =2%', 'СУМ', null, null, 40],
    [null, null, 'ИТОГО ПРЯМЫЕ ЗАТРАТЫ', 'СУМ', null, null, 2000],
  ]);
  it('resurs jamiga qo‘shilmaydi, lekin podval qatori sifatida o‘qiladi', () => {
    const v = kitob(rows).varaqlar[0];
    const n = nakrutkaPodvaliniOqi({ fayl: 'sintetik.xlsx', varaqlar: [{ nom: 'RES', rows }] });
    expect(v.vedomost).toHaveLength(2);
    expect(v.vedomost.reduce((s, r) => s + (r.summa ?? 0), 0)).toBe(2000);
    const ustama = [...(v.podvalSatrlar ?? []), ...v.jamilar].map((p) => ('qiymat' in p ? p.qiymat : null));
    expect(ustama).toEqual(expect.arrayContaining([100, 40]));
    expect(n.koeffitsientlar.ЗАГОТ_СКЛАД_МАТЕРИАЛ ?? n.koeffitsientlar.СКЛАДСКИЕ_МАТЕРИАЛ).toBe(2);
  });
  it('import podvali foizni saqlaydi va u faqat BIR marta hisoblanadi', () => {
    const n = nakrutkaPodvaliniOqi({ fayl: 'sintetik.xlsx', varaqlar: [{ nom: 'RES', rows }] });
    expect(n.koeffitsientlar.ТРАНСПОРТ_МАТЕРИАЛ).toBe(5);
    expect(n.qatorlar.filter((q) => q.kod === 'tr_mat')).toHaveLength(1);
  });
});
describe('svod/PZ varag‘idagi raqamli «НДС 12%» qatori ish emas', () => {
  const rows: Katak[][] = [
    ['Сводный расчет стоимости'],
    ['№ п/п', 'Наименование работ и затрат', 'Стоимость в текущих ценах (сум)'],
    [1, 'ИТОГО ОСНОВНАЯ ЗАРПЛАТА (ГОНОРАР)', 1000],
    [2, 'ЗАТРАТЫ НА СТРОИТЕЛЬНЫЕ МАТЕРИАЛЫ', 500],
    [null, 'ВСЕГО ПРЯМЫЕ РАСХОДЫ', 1500],
    [3, 'НДС 12%', 180],
    [4, 'ВСЕГО РАСХОДЫ С УЧЕТОМ НДС', 1680],
  ];
  it('QQS qatori ishlar ro‘yxatiga kirmaydi', () => {
    const v = kitob(rows, 'СВОД И ПЗ').varaqlar[0];
    expect(v.ishlar.some((i) => ndsNomimi(i.xom))).toBe(false);
  });
});
describe("o'qish to'ri: ichma-ich jamilar va zanjir jamilari yolg'on signal bermaydi", () => {
  const ikkiBolim = (umumiy: number, zanjir: number): Katak[][] => [
    [null, 'НА СТРОИТЕЛЬСТВО ОБЪЕКТА'],
    [null, '(наименование стройки)'],
    ['N п.п.', 'Шифр', 'Наименование', 'Ед. изм.', 'Количество', 'Цена', 'Сумма'],
    [1, 2, 3, 4, 5, 6, 7],
    [null, null, 'МАТЕРИАЛЫ'],
    ['1', '100001', 'КИРПИЧ ОБЛИЦОВОЧНЫЙ', 'ШТ', 100, 10, 1000],
    ['2', '100002', 'ЦЕМЕНТ М400', 'Т', 2, 500, 1000],
    [null, null, 'ИТОГО ПО МАТЕРИАЛАМ', 'СУМ', null, null, 2000],
    [null, null, 'МАШИНЫ'],
    ['3', '200001', 'КРАН', 'МАШ-Ч', 10, 300, 3000],
    [null, null, 'ИТОГО ПО МАШИНАМ', 'СУМ', null, null, 3000],
    [null, null, 'ВСЕГО ПРЯМЫЕ ЗАТРАТЫ', 'СУМ', null, null, umumiy],
    [null, null, 'ИТОГО-1', 'СУМ', null, null, zanjir],
  ];
  it("bo'lim jamilari yig'indisi = umumiy jami -> mos; zanjir jami (ИТОГО-1) taqqoslanmaydi", () => {
    const j = varaqOqishJami(kitob(ikkiBolim(5000, 7777)).varaqlar[0]);
    expect(j?.holat).toBe('mos');
  });
  it("umumiy jami bo'limlar yig'indisiga teng bo'lmasa - farq", () => {
    const j = varaqOqishJami(kitob(ikkiBolim(5400, 7777)).varaqlar[0]);
    expect(j?.holat).toBe('farq');
    expect(j?.farqlar[0].farq).toBe(400);
  });
});