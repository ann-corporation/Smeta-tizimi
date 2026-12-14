import { afterEach, describe, expect, it, vi } from 'vitest';
import { balansOzgardi, balansTingla } from './balans-signal';

let bekor: (() => void) | null = null;
afterEach(() => { bekor?.(); bekor = null; });

describe('Token balansi xabari — yuqori panel tarmoqsiz yangilanadi', () => {
  it('aniq qoldiq va «qayta o‘qing» belgisini yetkazadi', () => {
    const f = vi.fn();
    bekor = balansTingla(f);
    balansOzgardi(17, 1200);
    balansOzgardi(17, '839782.00');
    balansOzgardi(17);
    expect(f.mock.calls.map((c) => c[0])).toEqual([
      { kompaniyaId: 17, balans: 1200 }, { kompaniyaId: 17, balans: 839782 }, { kompaniyaId: 17, balans: null },
    ]);
  });
  it('yaroqsiz kompaniya yoki qiymat yuborilmaydi / sonsiz qiymat — null', () => {
    const f = vi.fn();
    bekor = balansTingla(f);
    balansOzgardi(null, 5); balansOzgardi(0, 5); balansOzgardi(17.5, 5);
    expect(f).not.toHaveBeenCalled();
    balansOzgardi(17, 'abc');
    expect(f).toHaveBeenCalledWith({ kompaniyaId: 17, balans: null });
  });
});
