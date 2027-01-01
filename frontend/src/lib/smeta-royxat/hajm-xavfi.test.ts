import { describe, expect, it } from 'vitest';
import { birlikOl } from './birlik';
import { royxatMatndan } from './oqish';
import { royxatQatorlardan } from './oqish-jadval';
import { kopaytmaOl } from './oqish-ustun';

const oqi = (...satrlar: string[]) => royxatMatndan(satrlar.map(s => s.replaceAll('|', '\t')).join('\n')).ishlar;
const OGOH = ['KOPAYTMA', 'ICHIDA', 'HAJM_NOANIQ'];
const xavf = (r: ReturnType<typeof oqi>) => r.map(i => i.ogoh.filter(o => OGOH.includes(o)).join());

describe('ustun sarlavhasidagi ko‘paytma jim yo‘qolmaydi', () => {
  it.each([
    ['Кол-во, 100 м2', 100], ['Объем (тыс. м2)', 1000], ['Кол-во (х100)', 100], ['Количество, 1000 м3', 1000], ['Hajmi, ming m2', 1000], ['Кол-во 100м2', 100],
    ['Кол-во', null], ['Количество, м2', null], ['Объем (м3)', null], ['Кол-во бетона М100', null], ['Кол-во на 10 этажей', null], ['Кол-во (в т.ч. 1 этаж)', null],
  ])('%s → %s', (s, k) => expect(kopaytmaOl(s)).toBe(k));
  it.each(['Кол-во, 100 м2', 'Объем (тыс. м2)', 'Кол-во (х100)'])('«%s» va birlik ustuni м2: so‘raladi', h =>
    expect(xavf(oqi(`№|Наименование работ|Ед. изм.|${h}`, '1|Устройство стяжки|м2|1,5', '2|Окраска стен|м2|3'))).toEqual(['KOPAYTMA', 'KOPAYTMA']));
  it.each(['100 м2', 'тыс.м2'])('«Объем» tagidagi alohida «%s» katagi ham ko‘paytma', m =>
    expect(xavf(royxatQatorlardan([{ nom: 'a', rows: [['№', 'Наименование работ', 'Ед. изм.', 'Объем'], [null, null, null, m], [1, 'Устройство стяжки', 'м2', 1.5]] }], { fayl: 'a', tur: 'excel' }).ishlar)).toEqual(['KOPAYTMA']));
  it('birlik ustunida ham shu masshtab yozilgan bo‘lsa aniq', () =>
    expect(xavf(oqi('№|Наименование работ|Ед. изм.|Кол-во, 100 м2', '1|Устройство стяжки|100 м2|1,5'))).toEqual(['']));
  it('birlik ustuni yo‘q: sarlavhadagi «100 м2» birlikning o‘zi', () => {
    const r = oqi('№|Наименование работ|Кол-во, 100 м2', '1|Устройство стяжки пола|1,5');
    expect([r[0].birlik && birlikOl(r[0].birlik), xavf(r)]).toEqual([expect.objectContaining({ koef: '100' }), ['']]);
  });
  it('jadval ustidagi umumiy izoh', () =>
    expect(xavf(oqi('Объемы работ даны в тыс. м2', '№|Наименование работ|Ед. изм.|Количество', '1|Устройство стяжки|м2|1,5'))).toEqual(['KOPAYTMA']));
});

describe('kvadrat va kub metr pogon metr bo‘lib qolmaydi', () => {
  it.each([['м.кв', 'м2'], ['м. кв.', 'м2'], ['м^2', 'м2'], ['кв.м', 'м2'], ['м2', 'м2'], ['m.kv', 'м2'], ['м.куб', 'м3'], ['м^3', 'м3'], ['м куб.', 'м3']])('%s → %s', (b, k) => {
    const r = birlikOl(b);
    // Tanilsa — to'g'ri tanilsin, tanilmasa — so'ralsin; hech qachon pogon metr emas.
    if (r) expect(r.birlik.toLowerCase()).toBe(k); else expect(b).toBe('m.kv');
  });
  it('pogon metr o‘z holicha', () => { for (const b of ['м', 'п.м', 'пог. м', 'м.п.']) expect(birlikOl(b)?.birlik).toBe('м'); });
});

describe('jami va uning qismi ikki marta sanalmaydi', () => {
  const H = '№|Наименование работ|Ед. изм.|Количество';
  it('«в том числе» qatori va undan keyingi qismlar', () => {
    expect(xavf(oqi(H, '1|Кладка стен из кирпича|м3|100', '|в том числе наружных стен|м3|60', '2|Окраска фасада|м2|500'))).toEqual(['ICHIDA', 'ICHIDA', '']);
    expect(xavf(oqi(H, '1|Кладка стен из кирпича|м3|100', '|в том числе:||', '|наружные стены толщиной 510|м3|60', '|внутренние стены толщиной 380|м3|40', '2|Кладка перегородок|м3|12'))).toEqual(['ICHIDA', 'ICHIDA', 'ICHIDA', '']);
  });
  it('«всего» va yig‘indisi teng qismlar; teng bo‘lmasa tegilmaydi', () => {
    expect(xavf(oqi(H, '1|Штукатурка стен, всего|м2|300', '2|Штукатурка стен 1 этажа|м2|120', '3|Штукатурка стен 2 этажа|м2|180', '4|Окраска стен|м2|300'))).toEqual(['ICHIDA', 'ICHIDA', 'ICHIDA', '']);
    expect(xavf(oqi(H, '1|Штукатурка стен, всего|м2|300', '2|Окраска стен|м2|120', '3|Окраска потолков|м2|90'))).toEqual(['', '', '']);
  });
});
