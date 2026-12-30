import { describe, expect, it } from 'vitest';
import { birlikKatagimi, birlikTanildimi, hajmOqi, kodOqi, nomdanBirlik, nomdanKod, raqamOqi, satrOqi } from './oqish-katak';

describe('hajmOqi', () => {
  it.each([
    ['1 234,5', '1234.5'], ['14,4', '14.4'], ['0.95', '0.95'], ['1\u00a0234,50', '1234.5'], ['12\u202f000', '12000'], ['1.234,5', '1234.5'], ['1,234.5', '1234.5'], ['007', '7'],
    ['12*0,6*0,1', '0.72'], ['2,5х4', '10'], ['=12*0.6', '7.2'], ['(6+4)*2', '20'], ['12*0,6*0,1=0,72', '0.72'], ['3*1,333=4', '4'.replace('4', '3.999')],
  ])('%s → %s', (a, b) => expect(hajmOqi(a)).toEqual({ hajm: b, birlik: null, noaniq: false }));
  it('Excel double shovqini va kichik son', () => {
    expect(hajmOqi(14.399999999999999).hajm).toBe('14.4');
    expect(hajmOqi(0.0000005).hajm).toBe('0.0000005');
  });
  it('katakdagi birlik', () => {
    expect(hajmOqi('14,4 м2')).toEqual({ hajm: '14.4', birlik: 'м2', noaniq: false });
    expect(hajmOqi('5 dona').birlik).toBe('dona');
    expect(hajmOqi('0,95 100 м2')).toEqual({ hajm: '0.95', birlik: '100 м2', noaniq: false });
  });
  it.each(['', ' ', '-', '—', null, undefined])('bo‘sh: %s', v => expect(hajmOqi(v)).toEqual({ hajm: null, birlik: null, noaniq: false }));
  it.each([0, -5, NaN, '0', '0,00', '-4', '(12)', '5-7', '5/3', '~5', 'по проекту', '12.05.2024', '12 34', '2х3=7', '#REF!', '=SUM(A1:A3)', '5 шт (2 компл)'])('noaniq, null: %s', v => {
    const h = hajmOqi(v); expect(h.hajm).toBeNull(); expect(h.noaniq).toBe(true);
  });
});

describe('birlik', () => {
  it.each(['м2', 'м²', 'м 3', 'M2', 'm³', '100 м2', 'кв.м', 'куб.м.', 'kv.m', 'kub', 'п.м', 'пог. м', 'шт.', 'dona', 'metr', 'tonna', 'т', 'компл.', 'чел.-ч', 'маш.-ч', 'т·км', 'дона', 'тыс. шт'])('%s', b => expect(birlikKatagimi(b)).toBe(true));
  it.each(['Стяжка', '5', 'проект', 'хрень', 'м2 и м3', 'Иванов'])('birlik emas: %s', b => expect(birlikKatagimi(b)).toBe(false));
  it('uzun o‘lchov ham tushunarli', () => expect(birlikTanildimi('100 м2 окрашиваемой поверхности')).toBe(true));
  it('nom dumidagi birlik', () => {
    expect(nomdanBirlik('Стяжка, м2')).toEqual({ nom: 'Стяжка', birlik: 'м2' });
    expect(nomdanBirlik('Кабель (м)')).toEqual({ nom: 'Кабель', birlik: 'м' });
    expect(nomdanBirlik('Стяжка толщиной 50 мм')).toBeNull();
  });
});

describe('kod va raqam', () => {
  it.each([['Е11-01-011-01', 'Е11-01-011-01'], ['E11-1-11-1', 'E11-1-11-1'], ['ШНК Е11-01-011-01', 'Е11-01-011-01'], ['ШНК 4.02.11-04 Е11-01-011-01', 'Е11-01-011-01'], ['11-01-011-01', '11-01-011-01'], ['С124-55', 'С124-55'], ['Е0101-009-08 ДОП. 3', 'Е0101-009-08'],
    ['прайс', null], ['В15', null], ['12', null], ['12.05.2024', null], ['', null]])('%s → %s', (a, b) => expect(kodOqi(a)).toBe(b));
  it('nom boshidagi shifr', () => expect(nomdanKod('Е11-01-011-01 Устройство стяжек')).toEqual({ kod: 'Е11-01-011-01', nom: 'Устройство стяжек' }));
  it('tartib raqami', () => { expect(raqamOqi('2.1.')).toBe('2.1'); expect(raqamOqi(3)).toBe('3'); expect(raqamOqi('Итого')).toBeNull(); });
});

describe('satrOqi', () => {
  const s = (t: string, erkin = true) => { const r = satrOqi(t, erkin); return r && [r.nom, r.hajm, r.birlik]; };
  it('yozilish shakllari', () => {
    expect(s('Стяжка - 95 м2')).toEqual(['Стяжка', '95', 'м2']);
    expect(s('Окраска: 12,5 м²')).toEqual(['Окраска', '12,5', 'м²']);
    expect(s('Стяжка, м2 - 95')).toEqual(['Стяжка', '95', 'м2']);
    expect(s('12,5 м² плитка на пол')).toEqual(['плитка на пол', '12,5', 'м²']);
    expect(s('Pol quyish 45 kv.m')).toEqual(['Pol quyish', '45', 'kv.m']);
    expect(s('Вывоз мусора на 10 км 22 т')).toEqual(['Вывоз мусора на 10 км', '22', 'т']);
    expect(s('Бетон В15 120 м3')).toEqual(['Бетон В15', '120', 'м3']);
  });
  it('o‘lcham miqdor deb olinmaydi', () => {
    expect(s('Вывоз мусора на 10 км')).toBeNull();
    expect(s('Кладка стен высотой до 4 м')).toBeNull();
    expect(s('Стяжка толщиной 50 мм')).toBeNull();
    expect(s('Плитка 60х60 м2')?.[1]).toBe('60х60?');
  });
  it('jadval katagida aniq ajratgich kerak', () => { expect(s('Стяжка 95 м2', false)).toBeNull(); expect(s('Стяжка - 95 м2', false)).toEqual(['Стяжка', '95', 'м2']); expect(s('Труба, 6 м', false)).toBeNull(); });
});

describe('jim xato bo‘lmasin (mustaqil tekshiruvdan)', () => {
  it('beton markasi miqdor emas, «60х60» tasdiq so‘raydi, «2 ming m3» miqdor', () => {
    expect(satrOqi('Устройство стяжек цементных, М-200', true)).toBeNull();
    expect(hajmOqi('60х60')).toMatchObject({ noaniq: true });
    expect(hajmOqi('12*4')).toMatchObject({ hajm: '48', noaniq: false });
    expect(satrOqi('Yer qazish 2 ming m3', true)).toMatchObject({ hajm: '2', birlik: 'ming m3' });
  });
});
