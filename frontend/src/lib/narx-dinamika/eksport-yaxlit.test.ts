import { describe, expect, it } from 'vitest';
import { yaxlit2N } from '../hisob-yadro';

/** OLD (eksport.ts ichidagi mahalliy yaxlit) vs NEW (yagona yadro yaxlit2N): oddiy qiymatlarda bir xil; null saqlanadi. */
const eski = (x: number | null | undefined): number | null => (typeof x === 'number' && Number.isFinite(x) ? Math.round(x * 100) / 100 : null);

describe('narx-dinamika eksport: yadro yaxlitlashiga o‘tish (OLD ≡ NEW)', () => {
  it('tasodifiy qiymatlarda (tie bo‘lmagan) eski va yangi bir xil', () => {
    let s = 12345;
    const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
    for (let i = 0; i < 5000; i++) {
      const x = (rnd() - 0.3) * 1e9 + rnd() * 0.0037;
      expect(yaxlit2N(x)).toBe(eski(x));
    }
  });
  it('noma‘lum — null, 0 emas', () => {
    for (const x of [null, undefined, NaN, Infinity]) { expect(yaxlit2N(x)).toBeNull(); expect(eski(x)).toBeNull(); }
    expect(yaxlit2N(0)).toBe(0);
  });
});
