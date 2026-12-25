import { describe, expect, it } from 'vitest';
import { ikkiTomon, shartnomaFarqi } from './ikki-tomon';
import type { ShartnomaSvodi } from '../nakopitelniy-svod';

const s = (asosiy: boolean, summa: number | null, f3: number, tolov: number, tur = 'avans') => ({
  shartnoma: { asosiy, tolovlar: tolov ? [{ summa: tolov, tur }] : [] }, joriy: { summa }, f2: 0, f2Soni: 0, f3: f3 * 100, f3Soni: f3 ? 1 : 0, tolov: tolov * 100, qoldiq: (f3 - tolov) * 100,
}) as unknown as ShartnomaSvodi;

describe('ikki tomon', () => {
  it('daromad va xarajat qo‘shilmaydi; qarz va avans alohida', () => {
    const r = ikkiTomon([s(true, 1000, 300, 100), s(true, 500, 0, 50), s(false, 400, 0, 20, 'tolov')]);
    expect(r.buyurtmachi).toMatchObject({ shartnoma: 1500, f3: 300, tushum: 150, qarz: 200, ortiqcha: 50, avans: 150 });
    expect(r.sub).toMatchObject({ shartnoma: 400, tolov: 20 });
    expect(shartnomaFarqi(r.buyurtmachi, r.sub)).toBe(1100);
  });
  it('summasiz shartnoma bo‘lsa farq noma’lum (0 emas)', () => {
    const r = ikkiTomon([s(true, null, 0, 0), s(false, 400, 0, 0)]);
    expect(r.buyurtmachi.shartnoma).toBeNull();
    expect(shartnomaFarqi(r.buyurtmachi, r.sub)).toBeNull();
  });
});
