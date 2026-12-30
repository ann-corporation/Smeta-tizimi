import { describe, expect, it } from 'vitest';
import { qarshiTomonSorovi } from './tomon-nishon';

const q = (s = '') => new URLSearchParams(s);
describe('qarshi tomon so‘rovi (tomon, laboratoriya)', () => {
  it('bitta aniq kompaniya bilan: yozuv egasi kompaniyada a‘zolik so‘ralmaydi', () => {
    expect(qarshiTomonSorovi('tomon', 'GET', {}, q('bolim=hajm&kompaniya_id=7&obyekt_id=2'))).toBe(true);
    expect(qarshiTomonSorovi('tomon', 'POST', { kompaniya_id: 7, obyekt_id: 2 }, q())).toBe(true);
    expect(qarshiTomonSorovi('laboratoriya', 'POST', { kompaniya_id: '7' }, q())).toBe(true);
  });
  it('kompaniyasiz, ikki xil yoki yaroqsiz kompaniya: umumiy qoida qoladi', () => {
    expect(qarshiTomonSorovi('tomon', 'GET', {}, q('obyekt_id=2'))).toBe(false);
    expect(qarshiTomonSorovi('tomon', 'GET', {}, q('kompaniya_id=7&kompaniya_id=8'))).toBe(false);
    expect(qarshiTomonSorovi('tomon', 'POST', { kompaniya_id: 7 }, q('kompaniya_id=8'))).toBe(false);
    expect(qarshiTomonSorovi('tomon', 'POST', { kompaniya_id: [7, 8] }, q())).toBe(false);
    expect(qarshiTomonSorovi('tomon', 'POST', {}, q())).toBe(false);
  });
  it('boshqa hech bir eshikka tegishli emas', () => {
    for (const api of ['sb', 'sb-yoz', 'hujjat-ol', 'hujjat-nazorat', 'bitim', 'company']) expect(qarshiTomonSorovi(api, 'POST', { kompaniya_id: 7, obyekt_id: 2 }, q())).toBe(false);
  });
});
