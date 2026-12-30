import { describe, expect, it } from 'vitest';
import type { NormWork } from '../catalog-extraction/norm-catalog';
import { dalilOl, dalilSolishtir, markasiz, parametrlar } from './norm-dalil';
import { NormMoslash, normMatni } from './norm-moslash';
import { nomalumFel, normIborasi, ozbekchami } from './norm-ozbekcha';

const p = (s: string, tur: string) => parametrlar(s).filter(x => x.tur === tur).map(x => [x.quyi, x.yuqori]);
describe('norm-dalil — parametr va material belgisi', () => {
  it('beton klassi, markasi va GOST parametr emas; o‘lcham saqlanadi', () => {
    expect(markasiz('Устройство перемычек В15 /М-200')).toBe('Устройство перемычек');
    expect(markasiz('БЕТОН КЛ. В7,5 толщиной 100 мм')).toContain('толщиной 100 мм');
    for (const x of ['балки длиной 6 м 100 шт', 'толщиной в 10-15 мм', 'в 10 слоев', 'ТОЛЩИНОЙ В 15 ММ']) expect(markasiz(x)).toBe(x);
    expect(markasiz('Прокладка труб 25 мм на 15 м')).toBe('Прокладка труб 25 мм на 15 м');
  });
  it('oraliq, sm va diametr bir xil birlikka keladi', () => {
    expect(p('толщиной до 10 мм', 'qalinlik')).toEqual([[0, 10]]);
    expect(p('толщиной не менее 50 мм', 'qalinlik')).toEqual([[50, Infinity]]);
    expect(p('толщиной 15 см', 'qalinlik')).toEqual([[150, 150]]);
    expect(p('Стяжка 5 см', 'qalinlik')).toEqual([[50, 50]]);
    expect(p('труба ПЭ 110', 'diametr')).toEqual([[110, 110]]);
    expect(p('группа грунтов 2', 'guruh')).toEqual([[2, 2]]);
    expect(p('в два слоя', 'marta')).toEqual([[2, 2]]);
    expect(p('бульдозером 80 л.с.', 'quvvat')[0][0]).toBeCloseTo(58.8, 1);
  });
  it('oraliqqa tushgan qiymat mos, chiqqani zid; torroq oraliq yaxshiroq', () => {
    const q = dalilOl('Установка дверей до 2,5 м2');
    expect(dalilSolishtir(q, dalilOl('ДВЕРИ ПЛОЩАДЬЮ ДО 2,5 М2')).param).toBeGreaterThan(0);
    expect(dalilSolishtir(q, dalilOl('ДВЕРИ ПЛОЩАДЬЮ БОЛЕЕ 2,5 М2')).param).toBeLessThan(0);
    const d = dalilOl('диаметром 45 мм');
    expect(dalilSolishtir(d, dalilOl('ДИАМЕТРОМ ДО 50 ММ')).param).toBeGreaterThan(dalilSolishtir(d, dalilOl('ДИАМЕТРОМ ДО 200 ММ')).param);
  });
  it('buzish va qurish, material va joy ziddiyati', () => {
    const r = dalilSolishtir(dalilOl('Демонтаж плитки со стен'), dalilOl('ОБЛИЦОВКА ПОТОЛКОВ'));
    expect([r.amalZid, r.zid]).toEqual([true, ['joy']]);
    expect(dalilOl('Монтаж без демонтажа').amal).toBe('ISH');
    for (const x of ['Съём дверных блоков', 'Снять вентиляторы', 'Сбивка штукатурки', 'Вскрытие покрытий', 'Удалить покрытие']) expect(dalilOl(x).amal, x).toBe('BUZISH');
    for (const x of ['Монтаж и демонтаж инвентарных лесов', 'Установка лесов с последующей разборкой']) expect(dalilOl(x).amal, x).toBeNull();
    expect(dalilOl('Вентилятор дымоудаления крышный').amal).toBe('ISH');
  });
});

describe('norm-ozbekcha — kundalik yozuv -> normativ ibora', () => {
  it.each([
    ['Devorlarni gipsokarton bilan qoplash', /^Облицовка стен гипсокартонными/], ['Деворларни суваш', /^Штукатурка.*стен/], ['Eski kafelni sokib tashlash', /^Разборка/],
    ['Suv trubasi polipropilen 25 lik tortish', /Прокладка.*водоснабжения.*полипропиленовых.*25/], ['G‘isht devor terish', /^Кладка.*кирпич/], ['Arava bilan tuproq tashish', /Перевозка/],
  ])('%s', (uz, ru) => expect(normIborasi(uz)).toMatch(ru));
  it('ruscha normativ matnga tegilmaydi, lotin tovar belgisi uni o‘zbekcha qilmaydi', () => {
    for (const s of ['УСТРОЙСТВО СТЯЖЕК ЦЕМЕНТНЫХ ТОЛЩИНОЙ 20 ММ', 'РАЗРАБОТКА ГРУНТА ЭКСКАВАТОРАМИ KOMATSU']) { expect(ozbekchami(s)).toBe(false); expect(normMatni(s)).toBe(s); }
    for (const s of ['Водоотлив из котлованов', 'Батарея аккумуляторная', 'Заделка раковин в бетоне', 'Заделка штроб', 'Заливка стыков']) expect(normMatni(s)).toBe(s);
    expect(nomalumFel('Devorni qirtishlash')).not.toBeNull();
    expect(nomalumFel('Devorni suvash')).toBeNull();
    expect(normMatni('Железная дверь')).toBe('металлических дверь');
  });
});

describe('sintetik katalog: ta’mir va buzish', () => {
  const W = (code: string, name: string, unitCode: string): NormWork => ({ id: code, code, name, unitCode, collection: code.split('-')[0], section: null, subsection: null, tableCode: code });
  const nm = new NormMoslash({ tableLabel: () => null, allWorks: () => [
    W('Е16-91-1-1', 'ПРОКЛАДКА ТРУБОПРОВОДОВ ВОДОСНАБЖЕНИЯ ИЗ СТАЛЬНЫХ ТРУБ ДИАМЕТРОМ 50 ММ', '100 м'), W('Е65-91-1-1', 'РАЗБОРКА ТРУБОПРОВОДОВ ИЗ СТАЛЬНЫХ ТРУБ ДИАМЕТРОМ ДО 63 ММ', '100 м'),
    W('Е15-91-1-1', 'ОКРАСКА ВОДОЭМУЛЬСИОННЫМИ СОСТАВАМИ СТЕН', '100 м2'), W('Е46-91-1-1', 'РАЗБОРКА КИРПИЧНЫХ СТЕН', 'м3'), W('Е8-91-1-1', 'КЛАДКА СТЕН ИЗ КИРПИЧА', 'м3')] });
  it.each([['Демонтаж стальных труб 50 мм', 'м', 'Е65-91-1-1'], ['Прокладка стальных труб водоснабжения 50 мм', 'м', 'Е16-91-1-1'], ['Разобрать кирпичную стену', 'м3', 'Е46-91-1-1'],
    ['Gʻisht devorni buzish', 'м3', 'Е46-91-1-1'], ['Gʻisht devor terish', 'м3', 'Е8-91-1-1'], ['Покраска стен водоэмульсионкой', 'м2', 'Е15-91-1-1']])('%s', (nom, birlik, kod) => expect(nm.qidir({ nom, birlik })[0].d.w.code).toBe(kod));
});
