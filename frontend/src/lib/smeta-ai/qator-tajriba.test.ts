import { describe, expect, it } from 'vitest';
import { QATOR_SOZLAMA, qatorEngKop, qatorSanoqlari, qatorTajribaSababi, qatorTartibla } from './qator-tajriba';

const qatorlar = [{ kod: '15-01-090-1' }, { kod: '15-01-090-2' }, { kod: '15-01-090-3' }];

describe('qatorSanoqlari', () => {
  it('maps experience codes (any spelling) onto the table rows, unknown rows count 0', () => {
    const t = qatorSanoqlari(qatorlar, [{ kod: '15-1-90-2', n: 4 }, { kod: '15-01-090-2', n: 6 }, { kod: '99-1-1-1', n: 9 }]);
    expect(t.map(x => x.n)).toEqual([0, 6, 0]);
  });
});

describe('qatorEngKop', () => {
  const soz = { minN: 3, ulush: 0.8 };
  it('a row with enough uses and a clear share dominates', () => {
    const e = qatorEngKop([{ kod: 'a', n: 1 }, { kod: 'b', n: 8 }, { kod: 'c', n: 1 }], soz)!;
    expect(e).toMatchObject({ kod: 'b', n: 8, jami: 10, ustun: true });
    expect(e.ulush).toBeCloseTo(0.8);
  });
  it('too few uses or too small a share is not dominance', () => {
    expect(qatorEngKop([{ kod: 'a', n: 2 }, { kod: 'b', n: 0 }], soz)!.ustun).toBe(false);
    expect(qatorEngKop([{ kod: 'a', n: 6 }, { kod: 'b', n: 4 }], soz)!.ustun).toBe(false);
  });
  it('no recorded usage -> null; ties keep the better-ranked (earlier) row', () => {
    expect(qatorEngKop([{ kod: 'a', n: 0 }, { kod: 'b', n: 0 }], soz)).toBeNull();
    expect(qatorEngKop([{ kod: 'a', n: 3 }, { kod: 'b', n: 3 }], soz)!.kod).toBe('a');
  });
  it('default setting never turns a dominant row into a decision (measured precision is far below auto precision)', () => {
    expect(QATOR_SOZLAMA.ishonchli).toBe(false);
    expect(QATOR_SOZLAMA.minN).toBeGreaterThanOrEqual(3);
  });
});

describe('qatorTartibla', () => {
  it('orders the table rows by usage inside their own slots; other tables stay put', () => {
    const royxat = [{ kod: '15-01-090-1' }, { kod: '16-02-001-1' }, { kod: '15-01-090-2' }, { kod: '15-01-090-3' }];
    const sanoq = [{ kod: '15-01-090-1', n: 1 }, { kod: '15-01-090-2', n: 0 }, { kod: '15-01-090-3', n: 9 }];
    expect(qatorTartibla(royxat, sanoq).map(x => x.kod)).toEqual(['15-01-090-3', '16-02-001-1', '15-01-090-1', '15-01-090-2']);
  });
  it('ties keep the original order', () => {
    const sanoq = qatorlar.map(q => ({ kod: q.kod, n: 2 }));
    expect(qatorTartibla(qatorlar, sanoq)).toEqual(qatorlar);
  });
});

it('reason text is Uzbek', () => expect(qatorTajribaSababi(7)).toBe('eng ko‘p ishlatilgan variant: 7 marta'));
