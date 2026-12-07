import { describe, expect, it } from 'vitest';
import { qqsBilan, tiyinga, sonMatn } from './qqs';
import { kanonikJson, kvitansiyaXesh } from './xesh';

describe('QQS (butun tiyin, float yo\'q, null != 0)', () => {
  it('36 400 + 12% = 4 368 QQS = 40 768', () => {
    expect(qqsBilan(36400, 12)).toEqual({ netto: '36400.00', qqs: '4368.00', jami: '40768.00', foiz: '12.00' });
  });
  it('tiyin yaxlitlash: yarim yuqoriga, float xatosiz', () => {
    expect(qqsBilan('0.05', 12)?.qqs).toBe('0.01');   // 0.006 -> 0.01
    expect(qqsBilan('0.04', 12)?.qqs).toBe('0.00');   // 0.0048 -> 0.00
    expect(qqsBilan('1.15', 12)?.jami).toBe('1.29');  // 0.138 -> 0.14
    expect(qqsBilan('0.1', 12)?.jami).toBe('0.11');
  });
  it('noma\'lum narx yoki foiz = null (0 emas)', () => {
    expect(qqsBilan(null, 12)).toBeNull(); expect(qqsBilan(100, null)).toBeNull(); expect(qqsBilan(undefined, undefined)).toBeNull();
    expect(qqsBilan('abc', 12)).toBeNull(); expect(qqsBilan(-1, 12)).toBeNull();
  });
  it('0 haqiqiy qiymat: 0 narx -> 0 jami; tiyinga', () => {
    expect(qqsBilan(0, 12)?.jami).toBe('0.00'); expect(tiyinga('12.3')).toBe(1230n); expect(tiyinga(NaN)).toBeNull();
  });
  it('sonMatn', () => { expect(sonMatn('40768.00', 'en-US')).toBe('40,768'); expect(sonMatn('0.11', 'en-US')).toBe('0,11'); });
});

describe('kanonik JSON xesh', () => {
  it('kalit tartibi muhim emas, bo\'shliq yo\'q', () => {
    expect(kanonikJson({ b: 1, a: [true, null, 'x'], c: undefined })).toBe('{"a":[true,null,"x"],"b":1}');
  });
  it('cheksiz son rad etiladi', () => { expect(() => kanonikJson({ a: Infinity })).toThrow(); });
  it('SQL trigger bilan bir xil paket xeshi (supabase/tests/token-kvitansiya-pglite.mjs: sha256 \'["p..","q.."]\')', async () => {
    const p = 'p'.repeat(32); const q = 'q'.repeat(32);
    expect(await kvitansiyaXesh([p, q])).toBe(await kvitansiyaXesh([p, q]));
    expect(await kvitansiyaXesh({ y: 2, x: 1 })).toBe(await kvitansiyaXesh({ x: 1, y: 2 }));
    expect(await kvitansiyaXesh([p])).not.toBe(await kvitansiyaXesh([q]));
    expect((await kvitansiyaXesh([p, q])).length).toBe(64);
    // qat'iy vektor: sha256('["pppp...","qqqq..."]') — node:crypto bilan hisoblangan va pglite testida SQL natijasi bilan teng
    const { createHash } = await import('node:crypto');
    expect(await kvitansiyaXesh([p, q])).toBe(createHash('sha256').update(`["${p}","${q}"]`).digest('hex'));
  });
});
