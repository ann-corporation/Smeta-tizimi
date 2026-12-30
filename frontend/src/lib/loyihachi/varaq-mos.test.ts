import { describe, expect, it } from 'vitest';
import { mosBolimlar, nomdaBelgiBormi, varaqAniqBelgi } from './varaq-mos';
import { varaqKalit } from '../loyiha-smeta/tahlil';

describe('varaqAniqBelgi', () => {
  it.each([['КЖ', '12', 'КЖ-12'], ['kj', ' 12 ', 'КЖ-12'], ['КЖ', '3.2', 'КЖ-3.2'], ['КЖ', 'KJ-3.2', 'КЖ-3.2'], ['КЖ1', '5', 'КЖ1-5'], ['НВК', '7А', 'НВК-7А']])('%s + %s → %s', (m, v, k) => expect(varaqAniqBelgi(m, v)).toBe(k));
  it.each([['КЖ', '1-5'], ['КЖ', '1,2'], ['КЖ', 'АР-3'], ['КЖ', 'общие данные'], ['', '1'], ['КЖ/АР', '1']])('aniq emas: %s + %s', (m, v) => expect(varaqAniqBelgi(m, v)).toBeNull());
  it('oddiy belgi PTO xaritasidagi kalit bilan bir xil', () => {
    for (const s of ['КЖ-12', 'KR-5', 'АР-3.1']) { const [m, v] = s.split('-'); expect(varaqAniqBelgi(m, v)).toBe(varaqKalit(s)); }
  });
});

describe('nomdaBelgiBormi: faqat aniq moslik', () => {
  it.each(['Раздел 1. Фундаменты (КЖ-12)', 'Фундаменты КЖ 12', 'Фундаменты (KJ-12)', 'Фундаменты (кж, л. 12)', 'Фундаменты КЖ лист 12', 'Фундаменты (КЖ-2,12)', 'Фундаменты (КЖ-12, КЖ-13)', '[лист КЖ-12]'])('bor: %s', (n) => expect(nomdaBelgiBormi(n, 'КЖ-12')).toBe(true));
  it.each(['Фундаменты', 'Фундаменты (КЖ-1)', 'Фундаменты (КЖ-120)', 'Фундаменты (КЖ-12.3)', 'Фундаменты (КЖ-12А)', 'Фундаменты (КЖ-12-15)', 'Фундаменты (КЖ-12…15)', 'Фундаменты (КЖ-2, 12-15)', 'Фундаменты (АКЖ-12)', 'Фундаменты (КМ-12)', 'Фундаменты (КЖ1-12)', '12 КЖ'])('yo‘q: %s', (n) => expect(nomdaBelgiBormi(n, 'КЖ-12')).toBe(false));
  it('bir harfli marka nomdan izlanmaydi (beton sinfi emas)', () => expect(nomdaBelgiBormi('Бетон В 25', 'В-25')).toBe(false));
  it('kasr raqam o‘zi bilan mos', () => { expect(nomdaBelgiBormi('Стены (КР-5.1)', 'КР-5.1')).toBe(true); expect(nomdaBelgiBormi('Стены (КР-5.1.2)', 'КР-5.1')).toBe(false); });
  it('mosBolimlar id larni saqlaydi', () => expect(mosBolimlar([{ id: 1, nom: 'A (КЖ-1)' }, { id: 2, nom: 'B (КЖ-2)' }], 'КЖ-2')).toEqual([{ id: 2, nom: 'B (КЖ-2)' }]));
});
