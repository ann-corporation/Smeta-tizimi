import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ yoz: vi.fn(), oqi: vi.fn() }));
vi.mock('./supabase', () => ({ yozAmali: m.yoz }));
vi.mock('./vaqtli-fetch', () => ({ vaqtliOqish: m.oqi }));
import { parkMashinaQosh, tamirBandlik, tamirMashina, tamirPark, tamirYoz } from './t2-texnika-tamir';

const javob = (natija: unknown, tashqi: Record<string, unknown> = {}) => m.oqi.mockResolvedValue(Response.json({ ok: true, natija, ...tashqi }));
beforeEach(() => { m.yoz.mockReset(); m.oqi.mockReset(); });

describe('t2-texnika-tamir', () => {
  it('buzuq yoki qisman javob — SHAKL (bo‘sh ro‘yxat emas)', async () => {
    for (const n of [{ ok: true }, { ok: true, bugun: '2027-01-01', mashinalar: [{ id: 1 }] }, { ok: true, bugun: 'x', mashinalar: [] }]) { javob(n); expect(await tamirPark(1)).toEqual({ ok: false, code: 'SHAKL' }); }
    javob({ ok: true, bugun: '2027-01-01', mashina: { id: 1, nomi: 'M', qoidalar: [], ochiq: [] }, tamirlar: [{ id: 1 }], yozuvlar: [], hisoblagich: [] }); expect(await tamirMashina(1, 1)).toEqual({ ok: false, code: 'SHAKL' });
    javob({ ok: true, bugun: '2027-01-01', mashinalar: [] }); expect(await tamirPark(1)).toEqual({ ok: true, bugun: '2027-01-01', mashinalar: [] });
  });
  it('server kodi va tarmoq xatosi', async () => {
    m.oqi.mockResolvedValue(Response.json({ ok: false, code: 'FUNKSIYA_YOQ' })); expect(await tamirBandlik(1, '2027-01-01', '2027-01-02')).toEqual({ ok: false, code: 'FUNKSIYA_YOQ' });
    m.oqi.mockRejectedValue(new Error('x')); expect(await tamirPark(1)).toEqual({ ok: false, code: 'NETWORK' });
  });
  it('yozish yuki: amal data ichida, operation_id tashqarida; mashina mavjud RPC orqali', async () => {
    m.yoz.mockResolvedValue({ ok: true, id: 3 }); await tamirYoz(1, 'to_bekor', { id: 5, sabab: 'xato' }, 'op');
    expect(m.yoz).toHaveBeenCalledWith({ amal: 'tr_tamir_yoz_v1', kompaniya_id: 1, operation_id: 'op', data: { id: 5, sabab: 'xato', amal: 'to_bekor' } });
    await parkMashinaQosh(1, { nomi: 'Kran', davlat_raqami: null, turi: 'kran', yoqilgi_turi: 'dizel', texnika_id: 501 }, 'op2'); expect(m.yoz).toHaveBeenLastCalledWith(expect.objectContaining({ amal: 'transport_mashina_saqla_v1', data: expect.objectContaining({ texnika_id: 501 }) }));
    m.yoz.mockResolvedValue({ ok: false, error: 'x' }); expect((await tamirYoz(1, 'to_bekor', {}, 'op')).ok).toBe(false);
  });
});
