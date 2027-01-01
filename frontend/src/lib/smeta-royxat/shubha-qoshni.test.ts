import { describe, expect, it } from 'vitest';
import { qoplanmagan, shubhaOl } from './shubha';

const N = (nom: string) => ({ id: nom, kod: 'Е90-1-1-1', nom });
const bor = (ish: string, norma: string) => shubhaOl(ish, N(norma), [N(norma)]);

// To'g'ri norma katalogda bo'lmaganda eng yaqin qo'shnisi baland ball oladi: «Tayyor» bo'lib o'tmasin.
describe('qo‘shni norma jim o‘tmaydi', () => {
  it.each([
    ['Устройство основания из щебня', 'УСТРОЙСТВО ОСНОВАНИЙ ИЗ ГРАВИЯ'],
    ['Установка выключателя одноклавишного', 'УСТАНОВКА ВЫКЛЮЧАТЕЛЕЙ ДВУХКЛАВИШНЫХ'],
    ['Установка счетчика однофазного', 'УСТАНОВКА СЧЕТЧИКОВ ТРЕХФАЗНЫХ'],
    ['Устройство стяжек цементных', 'УСТРОЙСТВО СТЯЖЕК БЕТОННЫХ'],
    ['Щитки мощностью до 300', 'ЩИТКИ МОЩНОСТЬЮ ДО 500'],
    ['Кабель массой до 1000', 'КАБЕЛЬ МАССОЙ БОЛЕЕ 1000'],
  ])('%s ≠ %s', (a, b) => expect(bor(a, b)).not.toBeNull());
  it('faqat norma so‘z qo‘shgani yengil shubha (birga tasdiqlanadi), almashgan so‘z emas', () => {
    expect(bor('Кабель массой до 1000', 'КАБЕЛЬ МАССОЙ БОЛЕЕ 1000')!.yengil).toBe(false);
    expect(bor('Устройство основания из щебня', 'УСТРОЙСТВО ОСНОВАНИЙ ИЗ ГРАВИЯ')!.yengil).toBe(false);
    expect(bor('Окраска стен', 'ОКРАСКА СТЕН МАСЛЯНОЙ СОСТАВАМИ УЛУЧШЕННАЯ ПО ШТУКАТУРКЕ')!.yengil).toBe(true);
  });
  it('bir xil ma’noli yozuv farq sanalmaydi', () => {
    expect(qoplanmagan('Устройство плит из бетона', 'УСТРОЙСТВО ПЛИТ ЖЕЛЕЗОБЕТОННЫХ')).toEqual({ ish: [], norma: [] });
    expect(bor('Окраска стен масляной краской', 'ОКРАСКА МАСЛЯНОЙ КРАСКОЙ СТЕН')).toBeNull();
  });
});
