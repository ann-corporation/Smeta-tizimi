import { describe, expect, it } from 'vitest';
import { tahrirKunlar, tahrirQator, tahrirQoldi, tahrirYoz } from './tabel-tahrir';

describe('oylik tabel: faqat o‘zgartirilgan kunlar', () => {
  const bor = { 1: 'K', 2: 'K' };
  it('o‘zgarish, olib tashlash, asosga qaytarish', () => {
    let p = tahrirYoz({}, 7, bor, { 1: 'N', 2: 'K', 3: 'O' });
    expect(p[7]).toEqual({ 1: { v: 'N', a: 'K' }, 3: { v: 'O', a: '' } });
    p = tahrirYoz(p, 7, bor, { 1: 'N', 3: 'O' }); expect(p[7][2]).toEqual({ v: '', a: 'K' }); expect(tahrirKunlar(bor, p[7])).toEqual({ 1: 'N', 3: 'O' });
    expect(tahrirYoz(p, 7, bor, bor)).toEqual({});
  });
  it('asos birinchi o‘zgartirishdagi qiymat: orada serverda o‘zgarsa ham almashmaydi', () => {
    const p = tahrirYoz({}, 7, {}, { 3: 'K' });
    expect(tahrirYoz(p, 7, { 3: 'N', 4: 'B' }, { 3: 'O', 4: 'B' })[7]).toEqual({ 3: { v: 'O', a: '' } });
  });
  it('serverga faqat o‘z kunlari ketadi; tasdiqlashda oyning hamma kuni ko‘ringanidek', () => {
    const x = tahrirYoz({}, 7, bor, { 1: 'N' })[7];
    expect(tahrirQator(7, bor, x)).toEqual({ kadr_id: 7, kunlar: { 1: 'N' }, kun_asos: { 1: ['K'], 2: ['K'] } });
    expect(tahrirQator(7, bor, undefined, [1, 2, 3])).toEqual({ kadr_id: 7, kunlar: bor, kun_asos: { 1: ['K'], 2: ['K'], 3: [''] } });
  });
  it('yozilmagan odam: o‘z o‘zgarishi yangi asos bilan qoladi, bir xil bo‘lib qolgani va boshqa sabab tashlanadi', () => {
    const p = { 7: { 3: { v: 'K', a: '' }, 4: { v: 'N', a: '' } }, 8: { 1: { v: 'K', a: '' } }, 9: { 1: { v: 'K', a: '' } } };
    expect(tahrirQoldi(p, [{ kadr_id: 7, sabab: 'ozgargan', hozir: { 3: 'O', 4: 'N' } }, { kadr_id: 8, sabab: 'obyekt_emas' }])).toEqual({ 7: { 3: { v: 'K', a: 'O' } } });
  });
});
