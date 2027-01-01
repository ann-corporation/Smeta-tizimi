/** Versiya farqi sahifasi: eski qatorlardagi F-2 o'qishi shlyuz filtr qoidasidan o'tadi (avval `or=(…)` sabab 400 FILTR qaytardi va farq hech qachon ochilmasdi). */
import { expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ filtr: [] as string[] }));
vi.mock('./supabase', async (asl) => ({ ...await asl<object>(), sbOqi: async (s: { filtr: string }) => {
  m.filtr.push(s.filtr);
  const qatorlar = [{ qator_id: 1, f2_hajm: 3, f2_summa: 30 }, { qator_id: 2, f2_hajm: 0, f2_summa: 0 }, { qator_id: 3, f2_hajm: null, f2_summa: null, pul_yashirin: true }];
  return { ok: true, qatorlar, soni: 3, toliq: true, jamiServerda: 3 };
} }));
import { filtrXavfsizmi } from '../../functions/_shared/tenant-oqish';
import { eskiF2Ol } from './t2-smeta-versiya';

it('filtr shlyuzdan o‘tadi, F-2 siz qator tashlanadi, yopiq qator qoladi', async () => {
  const r = await eskiF2Ol(8);
  expect(m.filtr.every(filtrXavfsizmi)).toBe(true);
  expect(r.qatorlar?.map((q) => q.qator_id)).toEqual([1, 3]);
});
