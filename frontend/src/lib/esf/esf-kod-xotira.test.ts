import { describe, expect, it } from 'vitest';
import { birXilNomliQatorlar, esfNomKalit, kodTanla, saqlanadiganlar, xotiraXaritasi } from './esf-kod-xotira';

describe('ESF kod xotirasi', () => {
  it('nom kaliti registr va bo‘shliqqa befarq', () => {
    expect(esfNomKalit('  Строительно-монтажные   РАБОТЫ ')).toBe('строительно-монтажные работы');
  });
  it('kodTanla: qo‘lda yozilgan ustun; yo‘q bo‘lsa xotira; ikkalasi yo‘q — bo‘sh (taxmin yo‘q)', () => {
    expect(kodTanla('111', '999')).toEqual({ qiymat: '111', manba: 'qolda' });
    expect(kodTanla(undefined, '999')).toEqual({ qiymat: '999', manba: 'xotira' });
    expect(kodTanla('', '999')).toEqual({ qiymat: '', manba: null });   // foydalanuvchi ataylab tozalagan
    expect(kodTanla(undefined, null)).toEqual({ qiymat: '', manba: null });
  });
  it('bir xil nomli qatorlar', () => {
    expect(birXilNomliQatorlar(['A x', 'b', 'a  X', ''], 0)).toEqual([0, 2]);
    expect(birXilNomliQatorlar(['', ''], 0)).toEqual([]);
  });
  it('saqlanadiganlar: faqat kiritilgan va farqli; bo‘sh yoki o‘zgarmagan tashlanadi', () => {
    const x = xotiraXaritasi([{ nom: 'Цемент', ikpu: '111', birlik_kodi: '5' }]);
    const r = saqlanadiganlar([
      { nom: 'цемент', ikpu: '111', birlik: '5' },
      { nom: 'Песок', ikpu: ' 22 2 ', birlik: '' },
      { nom: 'Щебень', ikpu: '', birlik: '' },
      { nom: 'Песок', ikpu: '222', birlik: '' },
    ], x);
    expect(r).toEqual([{ nom: 'Песок', ikpu: '222', birlik_kodi: null }]);
  });
});
