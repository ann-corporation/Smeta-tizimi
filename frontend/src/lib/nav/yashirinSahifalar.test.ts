import { describe, expect, it } from 'vitest';
import { YASHIRIN_YOLLAR, yashirinSahifami } from './yashirinSahifalar';
import { NAV_SAHIFALAR } from './navReestr';

describe('Yashirin sahifalar ro‘yxati', () => {
  it('yo‘l (so‘rov qismisiz) bo‘yicha tanlanadi', () => {
    const r = new Set(['/admin/hr']);
    expect(yashirinSahifami('/admin/hr', r)).toBe(true);
    expect(yashirinSahifami('/admin/hr?tab=1', r)).toBe(true);
    expect(yashirinSahifami('/admin/hr-x', r)).toBe(false);
  });
  it('ro‘yxatdagi har yo‘l reestrda bor (xato yozuv jimgina hech narsani yashirmasin)', () => {
    const yollar = new Set(NAV_SAHIFALAR.map((s) => s.yol));
    expect([...YASHIRIN_YOLLAR].filter((y) => !yollar.has(y))).toEqual([]);
  });
});
