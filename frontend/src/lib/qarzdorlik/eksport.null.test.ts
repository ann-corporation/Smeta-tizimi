import { describe, expect, it } from 'vitest';
import { eksportJamilari } from './eksport';

type H = Parameters<typeof eksportJamilari>[1][number];
const h = (boshlangich: number | null, qabul: number | null, tolangan: number | null, qarz: number | null): H => ({ boshlangich, qabul, tolangan, qarz });

/** ESKI (PR oldingi) ИТОГО hisobi — taqqoslash uchun nusxa. */
function eski(sh: { summa: number | null }[], hs: H[]) {
  return {
    H: sh.reduce((a, s) => a + (s.summa ?? 0), 0),
    I: hs.reduce((a, x) => a + (x.boshlangich ?? 0) + (x.qabul ?? 0), 0),
    J: hs.reduce((a, x) => a + (x.tolangan ?? 0), 0),
    K: hs.reduce((a, x) => a + (x.qarz ?? 0), 0),
  };
}

describe('eksportJamilari: eski vs yangi', () => {
  it('hammasi ma\'lum bo\'lsa jami aynan eski bilan bir xil, noma\'lum 0', () => {
    const sh = [{ summa: 1000.5 }, { summa: 250 }, { summa: 0 }];
    const hs = [h(100, 200, 50, 250), h(0, 300, 300, 0), h(10, 0, 0, 10)];
    const o = eski(sh, hs); const n = eksportJamilari(sh, hs);
    expect([n.jamiH, n.jamiI, n.jamiJ, n.jamiK]).toEqual([o.H, o.I, o.J, o.K]);
    expect(n.nomalum).toEqual({ H: 0, I: 0, J: 0, K: 0 });
  });
  it('noma\'lum summa: ma\'lumlar yig\'iladi, lekin noma\'lum soni ko\'rsatiladi', () => {
    const sh = [{ summa: 1000 }, { summa: null }];
    const hs = [h(100, 200, 50, 250), h(null, null, null, null)];
    const n = eksportJamilari(sh, hs);
    expect(n.jamiH).toBe(1000); expect(n.nomalum.H).toBe(1);
    expect(n.jamiI).toBe(300); expect(n.nomalum.I).toBe(1);
    expect(n.jamiJ).toBe(50); expect(n.nomalum.J).toBe(1);
    expect(n.jamiK).toBe(250); expect(n.nomalum.K).toBe(1);
  });
  it('birorta ham ma\'lum qiymat yo\'q bo\'lsa jami null (0 emas)', () => {
    const n = eksportJamilari([{ summa: null }], [h(null, null, null, null)]);
    expect([n.jamiH, n.jamiI, n.jamiJ, n.jamiK]).toEqual([null, null, null, null]);
    expect(eski([{ summa: null }], [h(null, null, null, null)]).H).toBe(0);
  });
});
