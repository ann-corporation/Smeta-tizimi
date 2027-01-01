import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { joriyIshJoyiQoy } from '../../umumiy/kontekst/KompaniyaKontekst';
import { YANGI_AZO_MUDDAT_MS, qoshilganJoygaOt, yangiAzoBelgila, yangiAzoYop, yangiAzomi } from './yangi-azo';

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());
const otish = () => { const assign = vi.fn(); vi.stubGlobal('window', { location: { assign } }); return assign; };

it('qo‘shilgan ish joyi joriy bo‘ladi — yozuv KompaniyaKontekst niki bilan aynan bir xil', () => {
  joriyIshJoyiQoy(7, 55); const asl = localStorage.getItem('t2_kompaniya_kontekst'); expect(asl).toBeTruthy(); localStorage.clear();
  const assign = otish(); qoshilganJoygaOt(7, 55);
  expect(localStorage.getItem('t2_kompaniya_kontekst')).toBe(asl); expect(assign).toHaveBeenCalledWith('/admin'); expect(yangiAzomi(7, 55)).toBe(true); expect(yangiAzomi(7, 56)).toBe(false); expect(yangiAzomi(8, 55)).toBe(false);
});
it('odam yoki kompaniya noma‘lum bo‘lsa — tanlov o‘zgarmaydi, baribir bosh sahifa', () => {
  const assign = otish(); qoshilganJoygaOt(null, 55); expect(localStorage.length).toBe(0); expect(assign).toHaveBeenCalledTimes(1);
});
it('belgi muddati va yopish', () => {
  yangiAzoBelgila(1, 2, 1000); expect(yangiAzomi(1, 2, 1000 + YANGI_AZO_MUDDAT_MS - 1)).toBe(true); expect(yangiAzomi(1, 2, 1000 + YANGI_AZO_MUDDAT_MS)).toBe(false);
  yangiAzoYop(1, 2); expect(yangiAzomi(1, 2, 1001)).toBe(false);
});
