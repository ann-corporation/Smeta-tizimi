import { beforeEach, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ hajm: vi.fn(), saqla: vi.fn(), oqi: vi.fn() }));
vi.mock('./t2-slichitelniy-asos', () => ({ aosrBogHajm: m.hajm }));
vi.mock('./t2-aosr', () => ({ sbAosrBogSaqla: m.saqla }));
vi.mock('./supabase', () => ({ sbOqi: m.oqi }));
import { aktgaBogla, aosrBogHajmQatiy, bogHajmToldir, bogYozuvlari, eskiHajmOl } from './t2-aosr-hajm';

beforeEach(() => { for (const f of Object.values(m)) f.mockReset(); });
const c = (qator_id: number, nom: string, kat: string, fakt_hajm: number) => ({ qator_id, nom, kat, birlik: 'м3', fakt_hajm });

it('bog‘ yozuvi: ishga aktdagi hajm, materialga hajmsiz', () => {
  expect(bogYozuvlari('Бетон — 12,5 м3', [1, 2, 1, 3], [c(1, 'Бетон', 'ИШ', 40), c(2, 'Цемент', 'МАТ', 9)])).toEqual([{ qator_id: 1, hajm: 12.5 }, { qator_id: 2, hajm: null }, { qator_id: 3, hajm: null }]);
});
it('hajm bilan bog‘lanadi; eski hajmsiz yo‘l chaqirilmaydi', async () => {
  m.hajm.mockResolvedValue({ ok: true });
  expect(await aktgaBogla(1, 9, [{ qator_id: 1, hajm: 5 }])).toEqual({ ok: true, hajmsizSabab: null });
  expect(m.hajm).toHaveBeenCalledWith(1, 9, [{ qator_id: 1, hajm: 5 }]); expect(m.saqla).not.toHaveBeenCalled();
});
it('server hajmni rad etsa bog‘ yo‘qolmaydi: hajmsiz bog‘lanadi va sababi aytiladi', async () => {
  m.hajm.mockResolvedValue({ ok: false, error: 'Hajm ortiqcha' }); m.saqla.mockResolvedValue({ ok: true });
  expect(await aktgaBogla(1, 9, [{ qator_id: 1, hajm: 5 }, { qator_id: 2, hajm: null }])).toEqual({ ok: true, hajmsizSabab: 'Hajm ortiqcha' });
  expect(m.saqla).toHaveBeenCalledWith([9], [1, 2]);
  m.saqla.mockResolvedValue({ ok: false, error: 'Ruxsat yo‘q' });
  expect(await aktgaBogla(1, 9, [{ qator_id: 1, hajm: 5 }])).toEqual({ ok: false, error: 'Ruxsat yo‘q' });
});
it('hajmlar qat’iy: xato yoki to‘liq kelmagan javob — null, NULL hajm — null', async () => {
  m.oqi.mockResolvedValue({ ok: true, qatorlar: [{ aosr_id: 1, qator_id: 2, hajm: '3.5' }, { aosr_id: 1, qator_id: 4, hajm: null }] });
  expect([...(await aosrBogHajmQatiy(1, [1]))!.get(1)!]).toEqual([[2, 3.5], [4, null]]);
  m.oqi.mockResolvedValue({ ok: true, toliq: false, qatorlar: [] }); expect(await aosrBogHajmQatiy(1, [1])).toBeNull();
  m.oqi.mockResolvedValue({ ok: false }); expect(await aosrBogHajmQatiy(1, [1])).toBeNull();
});
it('eski akt tasdig‘i: yangisi oldinda; ustun hali yo‘q bo‘lsa — bo‘sh (hajm noma’lumligicha qoladi)', async () => {
  m.oqi.mockResolvedValue({ ok: true, qatorlar: [{ id: 5, qator_id: 2, oldingi_hajm: '6', oldingi_aktlar: [1, 2] }, { id: 8, qator_id: 2, oldingi_hajm: 7, oldingi_aktlar: ['1', '2'] }] });
  expect([...await eskiHajmOl(1, [1, 2])]).toEqual([[2, [{ hajm: 7, aktlar: [1, 2] }, { hajm: 6, aktlar: [1, 2] }]]]);
  m.oqi.mockResolvedValue({ ok: false, error: 'column does not exist' }); expect((await eskiHajmOl(1, [1])).size).toBe(0);
  m.oqi.mockRejectedValue(new Error('x')); expect((await eskiHajmOl(1, [1])).size).toBe(0);
});
it('natural hajmli bog‘ga tegilmaydi', async () => {
  m.oqi.mockResolvedValue({ ok: true, qatorlar: [{ hajm_natural: 222 }] });
  expect((await bogHajmToldir(1, 9, 2, 5)).ok).toBe(false); expect(m.hajm).not.toHaveBeenCalled();
  m.oqi.mockResolvedValue({ ok: true, qatorlar: [{ hajm_natural: null }] }); m.hajm.mockResolvedValue({ ok: true });
  expect(await bogHajmToldir(1, 9, 2, 5)).toEqual({ ok: true }); expect(m.hajm).toHaveBeenCalledWith(1, 9, [{ qator_id: 2, hajm: 5 }]);
});
