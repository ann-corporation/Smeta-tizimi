import { afterEach, describe, expect, it, vi } from 'vitest';
import { hujjatKorinishOl } from './hujjat-yarat';

const m = vi.hoisted(() => ({ oqish: vi.fn() }));
vi.mock('./vaqtli-fetch', () => ({ vaqtliOqish: m.oqish }));
const P = { kompaniyaId: 1, obyektId: 8, tur: 'f2' as const, parametrlar: { akt_id: 3 }, kutishlar: [0, 0] };
const javob = (b: unknown, status = 200) => new Response(typeof b === 'string' ? b : JSON.stringify(b), { status });
afterEach(() => m.oqish.mockReset());

describe('hujjatKorinishOl', () => {
  it('yalang‘och 503 — o‘zi qayta uriniladi va ko‘rinish keladi', async () => {
    m.oqish.mockResolvedValueOnce(javob('<html>503</html>', 503)).mockRejectedValueOnce(new Error('tarmoq')).mockResolvedValueOnce(javob({ ok: true, varaqlar: [] }));
    const kut = vi.fn();
    expect(await hujjatKorinishOl({ ...P, onTayyorlanmoqda: kut })).toEqual({ ok: true, varaqlar: [] });
    expect(kut).toHaveBeenCalledTimes(2);
  });
  it('urinishlar tugasa ham «HTTP 503» chiqmaydi', async () => {
    m.oqish.mockImplementation(async () => javob('x', 503));
    const r = await hujjatKorinishOl(P);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.xabar).toContain('tayyorlanmoqda');
    expect(!r.ok && r.xabar).not.toContain('503');
    expect(m.oqish).toHaveBeenCalledTimes(3);
  });
  it('403 qayta urinilmaydi; {ok:true} (varaqsiz) muvaffaqiyat emas', async () => {
    m.oqish.mockResolvedValueOnce(javob({ ok: false, xato: 'Ruxsat yo‘q' }, 403)).mockResolvedValueOnce(javob({ ok: true }));
    expect(await hujjatKorinishOl(P)).toEqual({ ok: false, xabar: 'Ruxsat yo‘q' });
    expect((await hujjatKorinishOl(P)).ok).toBe(false);
    expect(m.oqish).toHaveBeenCalledTimes(2);
  });
});
