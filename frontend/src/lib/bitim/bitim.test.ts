import { describe, expect, it } from 'vitest';
import { asbobHavolalari, qadamHolati } from './bitim';

describe('bitim lib', () => {
  it('asboblar faqat mavjud sahifalarga, noma‘lum kalit tashlanadi', () => {
    expect(asbobHavolalari(['f2', 'yoq', 'pul']).map((a) => a.yol)).toEqual(['/admin/f2', '/admin/moliya']);
    expect(asbobHavolalari(['nazorat', 'zakazchik', 'loyihachi']).map((a) => a.yol)).toEqual(['/admin/nazorat', '/admin/zakazchik', '/admin/loyihachi']);
  });
  it('holat chizig‘i: 4 qadam, joriy belgilanadi', () => {
    expect(qadamHolati({ joriy: 'topshirish', qadamlar: [{ kalit: 'kelishuv', bajarildi: true }, { kalit: 'ijro', bajarildi: true }, { kalit: 'topshirish', bajarildi: false }, { kalit: 'tolov', bajarildi: false }] })
      .map((q) => q.holat)).toEqual(['bajarildi', 'bajarildi', 'joriy', 'kutilmoqda']);
    expect(qadamHolati(null).map((q) => q.holat)).toEqual(['kutilmoqda', 'kutilmoqda', 'kutilmoqda', 'kutilmoqda']);
  });
});
