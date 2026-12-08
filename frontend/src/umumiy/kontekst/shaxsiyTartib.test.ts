import { describe, expect, it } from 'vitest';
import { boshlangichJoy, shaxsiyBirinchi, shaxsiyYoq } from './shaxsiyTartib';

const S = (id: number) => ({ id, turi: 'shaxsiy' as const });
const T = (id: number) => ({ id, turi: 'tashkilot' as const });

describe('shaxsiyBirinchi', () => {
  it('shaxsiy ish joyi birinchi, qolgan tartib saqlanadi', () => {
    expect(shaxsiyBirinchi([T(5), T(2), S(9), T(7)]).map((x) => x.id)).toEqual([9, 5, 2, 7]);
    expect(shaxsiyBirinchi([T(1), T(2)]).map((x) => x.id)).toEqual([1, 2]);
    expect(shaxsiyBirinchi([])).toEqual([]);
  });
  it('turi yo\'q (eski server) tashkilot deb olinadi', () => { expect(shaxsiyBirinchi([{ id: 1 }, S(2)]).map((x) => x.id)).toEqual([2, 1]); });
});

describe('boshlangichJoy (saqlangan tanlov yo\'q)', () => {
  it('bitta joy - o\'sha; aynan bitta tashkilot (+ shaxsiy) - tashkilot (avvalgi xulq buzilmaydi)', () => {
    expect(boshlangichJoy([S(9)])?.id).toBe(9);
    expect(boshlangichJoy([S(9), T(5)])?.id).toBe(5);
  });
  it('bir nechta tashkilot - tanlov kerak (null); bo\'sh - null', () => {
    expect(boshlangichJoy([S(9), T(5), T(6)])).toBeNull();
    expect(boshlangichJoy([])).toBeNull();
  });
});

describe('shaxsiyYoq', () => {
  it('shaxsiy joy bo\'lmasa true', () => { expect(shaxsiyYoq([T(1)])).toBe(true); expect(shaxsiyYoq([])).toBe(true); expect(shaxsiyYoq([S(2), T(1)])).toBe(false); });
});
