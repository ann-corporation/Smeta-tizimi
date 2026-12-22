import { describe, expect, it } from 'vitest';
import { aktOyi, f2HujjatSanoq, f2Hujjatlari } from './f2-hujjatlar';

const akt = (o: Partial<{ oy: string | null; holat: string; qator_soni: number | null }> = {}) =>
  ({ id: 11, raqam: '3', oy: '2026-10-01', holat: 'tasdiqlangan', qator_soni: 4, ...o });

describe('F-2 akt kartasi: Hujjatlar bloki modeli', () => {
  it('tasdiqlangan akt: F-2 bor, Nakopitelniy va M-29 yasaladi, F-3/AOSR havola (shu obyekt va oy)', () => {
    const q = f2Hujjatlari({ obyektId: 5, akt: akt() });
    expect(q.map((x) => [x.kalit, x.holat])).toEqual([['f2', 'bor'], ['nakopitelniy', 'yasash'], ['m29', 'yasash'], ['forma3', 'havola'], ['aosr', 'havola']]);
    expect(q.find((x) => x.kalit === 'forma3')?.havola).toBe('/admin/nakopitelniy?obyekt=5&davr=2026-10-01&f3=1');
    expect(q.find((x) => x.kalit === 'aosr')?.havola).toBe('/admin/aosr?obyekt=5&davr=2026-10');
    expect(f2HujjatSanoq(q)).toEqual({ jami: 5, tayyor: 5, yoq: 0 });
  });
  it('qoralama: oylik hujjatlar yo‘q, sababi bilan (jim emas)', () => {
    const q = f2Hujjatlari({ obyektId: 5, akt: akt({ holat: 'qoralama' }) });
    for (const k of ['nakopitelniy', 'm29', 'forma3'] as const) {
      const x = q.find((y) => y.kalit === k)!;
      expect(x.holat).toBe('yoq');
      expect(x.sabab).toMatch(/tasdiq/);
    }
    expect(f2HujjatSanoq(q).yoq).toBe(3);
  });
  it('oy noma’lum — joriy oy deb taxmin qilinmaydi; qator soni noma’lum — F-2 «yo‘q»', () => {
    expect(aktOyi(null)).toBeNull();
    expect(aktOyi('2026-10-01')).toBe('2026-10');
    const q = f2Hujjatlari({ obyektId: 5, akt: akt({ oy: null, qator_soni: null }) });
    expect(q.find((x) => x.kalit === 'f2')?.holat).toBe('yoq');
    expect(q.find((x) => x.kalit === 'nakopitelniy')?.sabab).toMatch(/oyi/);
    expect(q.find((x) => x.kalit === 'aosr')?.havola).toBe('/admin/aosr?obyekt=5');
  });
});
