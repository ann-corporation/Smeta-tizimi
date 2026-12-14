import { describe, it, expect, vi, beforeEach } from 'vitest';

const m = vi.hoisted(() => ({ oqish: vi.fn() }));
vi.mock('./vaqtli-fetch', () => ({ vaqtliOqish: (...a: unknown[]) => m.oqish(...a) }));
import { hujjatNarxOl } from './hujjat-yarat';

const javob = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('hujjatNarxOl — yuklashdan oldin aniq narx', () => {
  beforeEach(() => m.oqish.mockReset());

  it('server korinish (token yechilmaydi) so‘raladi va aniq token qaytadi', async () => {
    m.oqish.mockResolvedValue(javob({ ok: true, narx_token: 312, narx_aniq: true, bepul: false }));
    const r = await hujjatNarxOl({ kompaniyaId: 1, obyektId: 2, tur: 'f2', parametrlar: { akt_id: 9 } });
    expect(r).toEqual({ ok: true, narxToken: 312, bepul: false });
    const body = JSON.parse(String((m.oqish.mock.calls[0][1] as RequestInit).body));
    expect(body).toMatchObject({ amal: 'korinish', tur: 'f2', kompaniya_id: 1, obyekt_id: 2, akt_id: 9 });
  });

  it('oldin to‘langan hujjat — bepul', async () => {
    m.oqish.mockResolvedValue(javob({ ok: true, narx_token: 0, bepul: true }));
    expect(await hujjatNarxOl({ kompaniyaId: 1, obyektId: 2, tur: 'f2' })).toEqual({ ok: true, narxToken: 0, bepul: true });
  });

  it('server xatosi yoki tarmoq — ok:false (yuklash baribir tasdiq bilan)', async () => {
    m.oqish.mockResolvedValue(javob({ ok: false, xato: 'akt_id kerak' }, 400));
    expect(await hujjatNarxOl({ kompaniyaId: 1, obyektId: 2, tur: 'f2' })).toEqual({ ok: false, xabar: 'akt_id kerak' });
    m.oqish.mockImplementation(() => Promise.reject(new Error('uzildi')));
    expect(await hujjatNarxOl({ kompaniyaId: 1, obyektId: 2, tur: 'f2' })).toEqual({ ok: false, xabar: 'uzildi' });
  });
});
