import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ prostoy: vi.fn(), sb: vi.fn() }));
vi.mock('./t2-maydon', () => ({ prostoyOl: m.prostoy }));
vi.mock('./supabase', () => ({ sbOqi: m.sb }));
import { kechikishKeshTozala, kechikishManbaOl } from './t2-kechikish-sabab';

const T = (id: number, qator_id: number | null, holat = 'faol') => ({ id, sana: '2026-12-02', soat: 1, qator_id, holat });
const so = (p = {}) => kechikishManbaOl({ kompaniyaId: 1, obyektId: 5, dan: '2026-10-01', gacha: '2026-12-30', razdellar: new Set([10, 20]), ...p });
beforeEach(() => { vi.clearAllMocks(); kechikishKeshTozala(); });

describe('kechikishManbaOl', () => {
  it('62 kunlik oynalar; faqat bog‘langan qatorlarning ota zanjiri o‘qiladi; ikkinchi ochish — keshdan', async () => {
    m.prostoy.mockResolvedValueOnce({ ok: true, qatorlar: [T(1, 101), T(2, null), T(3, 777, 'bekor')] }).mockResolvedValueOnce({ ok: true, qatorlar: [T(4, 20)] });
    m.sb.mockResolvedValueOnce({ ok: true, qatorlar: [{ id: 101, ota_id: 55 }] }).mockResolvedValueOnce({ ok: true, qatorlar: [{ id: 55, ota_id: 10 }] });
    const r = await so(); if (!r.ok) throw new Error('xato');
    expect(m.prostoy.mock.calls.map((c) => c.slice(2))).toEqual([['2026-10-30', '2026-12-30'], ['2026-10-01', '2026-10-29']]);
    expect(m.sb.mock.calls.map((c) => c[0].filtr)).toEqual(['obyekt_id=eq.5&id=in.(101)', 'obyekt_id=eq.5&id=in.(55)']);
    expect([...r.razdel]).toEqual([[101, 10], [20, 20]]); expect(r.toxtash).toHaveLength(4);
    await so(); expect(m.prostoy).toHaveBeenCalledTimes(2);
    m.prostoy.mockResolvedValue({ ok: true, qatorlar: [] }); await so({ majburiy: true }); expect(m.prostoy).toHaveBeenCalledTimes(4);
  });
  it('xato va o‘qilmagan bog‘ keshlanmaydi', async () => {
    m.prostoy.mockResolvedValue({ ok: false, code: 'TARMOQ' }); expect(await so()).toMatchObject({ ok: false }); await so(); expect(m.prostoy).toHaveBeenCalledTimes(4);
    m.prostoy.mockResolvedValue({ ok: true, qatorlar: [T(1, 101)] }); m.sb.mockResolvedValue({ ok: false }); expect(await so()).toMatchObject({ ok: true, bogOqilmadi: true });
  });
});
