/** Chizma spetsifikatsiyasidan ishlar: sintetik matn elementlari (haqiqiy chizma yo'q). */
import { describe, expect, it } from 'vitest';
import type { MatnBo } from '../loyiha-smeta/jadval';
import { proyomOlchami } from './loyihadan';
import { royxatPdfItemlardan } from './oqish';

const T = (s: string, x: number, y: number, sahifa = 1): MatnBo => ({ s, x, y, w: s.length * 5, h: 8, sahifa });
const shtamp = (prefiks: string, raqam: string, sahifa = 1, izm?: string) => [T(prefiks, 1040, 650, sahifa), T('Стадия', 1000, 700, sahifa), T('Лист', 1050, 700, sahifa), T(raqam, 1058, 720, sahifa), ...(izm ? [T(`Изм. ${izm}`, 900, 720, sahifa)] : [])];
const jadval = (qatorlar: Array<Array<string | null>>, sahifa = 1, x = [100, 160, 420, 520]) => qatorlar.flatMap((q, i) => q.flatMap((s, c) => (s == null ? [] : [T(s, x[c], 100 + i * 24, sahifa)])));

const eshiklar = (sahifa = 1) => [...shtamp('АР', '12', sahifa), ...jadval([
  ['Поз.', 'Наименование', 'Ед. изм.', 'Кол-во'],
  ['1', 'Дверь внутренняя ДГ 21-9', 'шт', '12'],
  ['2', 'Окно ПВХ 1500х1200', 'шт', '8'],
  ['3', 'Дверь противопожарная', 'шт', '2'],
], sahifa)];

describe('chizmadagi eshik va oyna', () => {
  it('o‘lchami yozilgan bo‘lsa maydonga o‘tadi, yozilmagani dona bo‘lib qoladi', () => {
    const r = royxatPdfItemlardan(eshiklar(), 'a.pdf');
    expect(r.xato).toBeNull();
    expect(r.ishlar.map(i => [i.nom, i.birlik, i.hajm])).toEqual([['Дверь внутренняя ДГ 21-9', 'м2', '12*2.1*0.9'], ['Окно ПВХ 1500х1200', 'м2', '8*1.5*1.2'], ['Дверь противопожарная', 'шт', '2']]);
    expect(r.ishlar[0].ibora).toMatch(/дверных блоков/); expect(r.ishlar[1].ibora).toMatch(/оконных блоков/);
    expect(r.ishlar.every(i => i.bolim === 'АР-12' && i.manba.sahifa === 1)).toBe(true);
  });
  it('proyom o‘lchami faqat ishonarli yozuvdan olinadi', () => {
    expect(proyomOlchami('ОР 15-12')).toMatchObject({ a: '1.5', b: '1.2' });
    expect(proyomOlchami('Дверь 900 х 2100')).toMatchObject({ a: '0.9', b: '2.1' });
    expect(proyomOlchami('ГОСТ 475-2016')).toBeNull();
    expect(proyomOlchami('Дверь Д-1')).toBeNull();
    expect(proyomOlchami('Плитка 300х300')).toBeNull();
  });
});

describe('beton va armatura', () => {
  const kr = (sahifa = 1, b20 = '43,25', izm?: string) => [...shtamp('КР', '9', sahifa, izm), T('Спецификация элементов', 100, 20, sahifa), T('Кол.', 300, 50, sahifa), T('Масса ед.', 340, 50, sahifa), T('Приме-', 400, 50, sahifa),
    T('Ø12AIII', 100, 90, sahifa), T('L=1100 мм', 160, 90, sahifa), T('257', 300, 90, sahifa), T('0.9761', 345, 90, sahifa), T('250.8578', 400, 90, sahifa),
    T('Бетон кл. В20', 100, 200, sahifa), T(b20, 345, 200, sahifa), T('м³', 420, 200, sahifa), T('Бетон кл. В7.5', 100, 240, sahifa), T('5,1', 345, 240, sahifa), T('м³', 420, 240, sahifa)];
  it('armatura alohida ish bo‘lmaydi, yengil beton tayyorgarlik deb qidiriladi, konstruksiyasi noma’lum beton taxmin qilinmaydi', () => {
    const r = royxatPdfItemlardan(kr(), 'k.pdf');
    expect(r.ishlar.map(i => [i.nom, i.birlik, i.hajm, i.ibora])).toEqual([['Бетон кл. В20', 'м3', '43.25', 'Бетон кл. В20'], ['Бетон кл. В7.5', 'м3', '5.1', 'Устройство бетонной подготовки']]);
    expect(r.otkazilgan.filter(o => o.sabab === 'RESURS').map(o => o.matn).join()).toMatch(/250\.858 кг/);
  });
  it('eski tahrir ko‘rinadi, lekin hisobga ikki marta kirmaydi', () => {
    const r = royxatPdfItemlardan([...kr(1, '40,00', '1'), ...kr(2, '43,25', '2')], 'k.pdf');
    expect(r.ishlar.filter(i => i.nom.includes('В20')).map(i => i.hajm)).toEqual(['43.25']);
    expect(r.otkazilgan.some(o => o.sabab === 'NUSXA' && o.matn.includes('40'))).toBe(true);
  });
  it('bir varaqning boshqa mazmunli ikki sahifasi ikkalasi ham olinadi', () => {
    const r = royxatPdfItemlardan([...kr(1, '40,00'), ...kr(2, '43,25')], 'k.pdf');
    expect(r.ishlar.filter(i => i.nom.includes('В20')).map(i => i.hajm)).toEqual(['40', '43.25']);
  });
});

describe('aralash PDF', () => {
  const vedomost = (sahifa: number, sh: MatnBo[] = []) => [...sh, ...jadval([['№', 'Наименование работ', 'Ед. изм.', 'Кол-во'], ['1', 'Окраска стен водоэмульсионной краской', 'м2', '120'], ['2', 'Устройство стяжек цементных', 'м2', '80'], ['3', 'Кладка перегородок из кирпича', 'м2', '35']], sahifa)];
  it('ishlar vedomosti shtampli varaqda ham ro‘yxat o‘quvchisida qoladi, jadvalsiz reja sanab o‘tiladi', () => {
    const reja = [...shtamp('АР', '3', 3), ...Array.from({ length: 9 }, (_, i) => T(`ось ${i}`, 20 + i * 60, 300, 3))];
    const r = royxatPdfItemlardan([...vedomost(1, shtamp('АР', '1', 1)), ...eshiklar(2), ...reja], 'x.pdf');
    expect(r.ishlar.filter(i => !i.ibora).map(i => i.hajm)).toEqual(['120', '80', '35']);
    expect(r.ishlar.filter(i => i.ibora)).toHaveLength(3);
    expect(new Set(r.ishlar.map(i => i.id)).size).toBe(6);
    expect(r.otkazilgan.some(o => o.manba.sahifa === 3)).toBe(true);
  });
  it('oddiy ro‘yxatga chizma o‘quvchisi aralashmaydi', () => {
    expect(royxatPdfItemlardan(vedomost(1), 'x.pdf').ishlar.map(i => i.ibora)).toEqual([undefined, undefined, undefined]);
  });
  it('shtampli ishlar vedomosti «работ» so‘zisiz ham buzilmaydi: ish nomiga hech narsa qo‘shilmaydi, bo‘lim va jami ajraladi', () => {
    const r = royxatPdfItemlardan([...shtamp('АР', '2'), ...jadval([['№', 'Наименование', 'Ед. изм.', 'Кол-во'], [null, 'Кровля'], ['1', 'Очистка кровли от мусора', 'м2', '250'], ['2', 'Штукатурка фасада по сетке', 'м2', '350'], [null, 'Итого:', null, '600']])], 'x.pdf');
    expect(r.ishlar.map(i => [i.nom, i.birlik, i.hajm, i.ibora, i.bolim])).toEqual([['Очистка кровли от мусора', 'м2', '250', undefined, 'АР-2 · Кровля'], ['Штукатурка фасада по сетке', 'м2', '350', undefined, 'АР-2 · Кровля']]);
    expect(r.otkazilgan.some(o => o.sabab === 'JAMI')).toBe(true);
  });
  it('umumiy izohdagi «виды работ» chizmani ro‘yxatga aylantirmaydi', () => {
    const r = royxatPdfItemlardan([...shtamp('КР', '4'), T('Все виды работ выполнять по СНиП', 100, 400), ...jadval([['Поз.', 'Наименование', 'Ед. изм.', 'Кол-во'], ['1', 'Арматура А500С д12', 'кг', '250'], ['2', 'Фундамент ФМ-1', 'м3', '12']])], 'x.pdf');
    expect(r.ishlar.map(i => [i.nom, i.hajm, i.ibora])).toEqual([['Фундамент ФМ-1', '12', 'Устройство железобетонных конструкций: Фундамент ФМ-1']]);
    expect(r.otkazilgan.filter(o => o.sabab === 'RESURS')).toHaveLength(1);
  });
});

describe('chizma jadvalining qiyin joylari', () => {
  const sh = shtamp('АР', '7');
  it('sarlavhasiz beton qatori varaqdagi boshqa jadvalni yashirmaydi va ikki marta sanalmaydi', () => {
    const r = royxatPdfItemlardan([...shtamp('КР', '7'), ...jadval([['Поз.', 'Наименование', 'Ед. изм.', 'Кол-во'], ['1', 'ФБС 24.4.6', 'шт', '12'], ['2', 'Плита ПК 60.12', 'шт', '20'], ['3', 'Бетон В20', 'м3', '9']]), T('Бетон кл. В15', 100, 400), T('7,5', 300, 400), T('м³', 340, 400)], 'x.pdf');
    expect(r.ishlar.map(i => [i.nom, i.hajm])).toEqual([['ФБС 24.4.6', '12'], ['Плита ПК 60.12', '20'], ['Бетон В20', '9'], ['Бетон кл. В15', '7.5']]);
  });
  it('«Обозначение» ustuni nomni bosib ketmaydi, guruh nomi oldingi qatorga yopishmaydi', () => {
    const x = [100, 160, 300, 460, 540];
    const r = royxatPdfItemlardan([...sh, ...jadval([['Поз.', 'Обозначение', 'Наименование', 'Кол.', 'Масса ед.'], ['1', 'ГОСТ 475-2016', 'Дверь ДГ 21-9', '12', null], [null, null, 'Окна', null, null], ['2', 'ГОСТ 30674-99', 'ОП В2 1840-1220', '5', null], ['3', null, 'Блок из ПВХ профиля 1500х1500', '4', null]], 1, x)], 'x.pdf');
    expect(r.ishlar.map(i => [i.nom, i.hajm])).toEqual([['Дверь ДГ 21-9', '12*2.1*0.9'], ['ОП В2 1840-1220', '5*1.84*1.22'], ['Блок из ПВХ профиля 1500х1500', '4*1.5*1.5']]);
    expect(r.ishlar.map(i => /оконных/.test(i.ibora!))).toEqual([false, true, true]);
  });
  it('miqdori o‘qilmagan qator yo‘qolmaydi, ustun raqamlari va jami ish bo‘lmaydi', () => {
    const r = royxatPdfItemlardan([...sh, ...jadval([['Поз.', 'Наименование', 'Ед. изм.', 'Кол-во'], ['1', '2', '3', '4'], ['1', 'Дверь ДГ 21-9', 'шт', '10 шт'], ['2', 'Дверь ДО 21-10', 'шт', 'по месту'], ['3', 'Окно ОР 15-12', 'шт', null], [null, 'Итого:', 'шт', '22']])], 'x.pdf');
    expect(r.ishlar.map(i => [i.nom, i.birlik, i.hajm])).toEqual([['Дверь ДГ 21-9', 'м2', '10*2.1*0.9'], ['Дверь ДО 21-10', 'шт', null], ['Окно ОР 15-12', 'шт', null]]);
    expect(r.otkazilgan.some(o => o.sabab === 'JAMI')).toBe(true);
  });
  const oyna = (maydon: string[]) => royxatPdfItemlardan([...sh, T('Размер', 160, 100), T('Количество', 420, 100), T('Площадь изделия', 520, 100), T('1500х1200', 160, 124), T('18', 420, 124), ...maydon.map((m, i) => T(m, 520 + i * 60, 124)), ...Array.from({ length: 6 }, (_, i) => T(`прим ${i}`, 700, 300 + i * 20))], 'x.pdf').ishlar;
  it('bitta oynaning maydoni jami deb olinmaydi; jami yozilgan bo‘lsa o‘zi, tushunarsiz bo‘lsa shubha bilan', () => {
    expect(oyna(['1,8']).map(i => [i.birlik, i.hajm])).toEqual([['м2', '18*1.5*1.2']]);
    expect(oyna(['1,8', '32,4']).map(i => [i.hajm, i.ogoh])).toEqual([['32.4', []]]);
    expect(oyna(['5']).map(i => [i.hajm, i.ogoh])).toEqual([['5', ['HAJM_NOANIQ']]]);
  });
  it('yonma-yon ikki jadval va chizmaning o‘zidagi yozuvlar aralashmaydi', () => {
    const chap = jadval([['Поз.', 'Наименование', 'Кол.'], ['1', 'Дверь ДГ 21-9', '3'], ['2', 'Дверь ДГ 21-8', '2']], 1, [300, 340, 480]), ong = jadval([['Поз.', 'Наименование', 'Кол.'], ['1', 'Окно ОР 15-12', '6']], 1, [560, 600, 740]);
    const r = royxatPdfItemlardan([...sh, T('3600', 40, 124), T('План этажа', 60, 148), ...chap, ...ong], 'x.pdf');
    expect(r.ishlar.map(i => i.hajm)).toEqual(['3*2.1*0.9', '2*2.1*0.8', '6*1.5*1.2']);
  });
  it('tahrir belgisi yo‘q davomi varag‘i takror sanalmaydi', () => {
    const v = (s: number, nom: string, izm?: string) => [...shtamp('АР', '7', s, izm), ...jadval([['Поз.', 'Наименование', 'Ед. изм.', 'Кол-во'], ['1', nom, 'шт', '2'], ['2', `${nom} правая`, 'шт', '3']], s)];
    expect(royxatPdfItemlardan([...v(1, 'Дверь ДГ 21-9', '1'), ...v(2, 'Дверь ДО 21-13')], 'x.pdf').ishlar).toHaveLength(4);
  });
});
