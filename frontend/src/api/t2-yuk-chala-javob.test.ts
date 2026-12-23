// Qoida 16: chala javob ({ ok: true, qatorlar: [] } kabi) sahifani yiqitmaydi va «profil yo'q» deb o'qilmaydi.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ybYuk, ybYuklarim } from './t2-yuk-birjasi';
import { ytProfil } from './t2-yuk-tashish';
import { hujjatRoyxatOl } from './t2-hujjat-canonical';

const javob = (body: unknown) => vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(JSON.stringify(body), { status: 200 }));
afterEach(() => vi.restoreAllMocks());

describe('chala javob', () => {
  it('hujjat ro‘yxati: { ok: true } — xato (Imzolash bo‘limi yiqilmaydi)', async () => {
    javob({ ok: true });
    await expect(hujjatRoyxatOl({ kompaniyaId: 1 })).rejects.toMatchObject({ code: 'JAVOB_NOTOGRI' });
  });
  it('natija ichida ro‘yxat/profil bo‘lmasa — JAVOB_NOTOGRI', async () => {
    javob({ ok: true, natija: { ok: true, qatorlar: [] } });
    const kutilgan = { ok: false, code: 'JAVOB_NOTOGRI' };
    expect(await ybYuklarim(1)).toEqual(kutilgan);
    expect(await ybYuk(1, 2)).toEqual(kutilgan);
    expect(await ytProfil()).toEqual(kutilgan);
  });
  it('yakka { ok: true } — ok: false', async () => {
    javob({ ok: true });
    for (const r of [await ybYuklarim(1), await ybYuk(1, 2), await ytProfil()]) expect(r.ok).toBe(false);
  });
  it('profil aniq null — bu to‘g‘ri javob', async () => {
    javob({ ok: true, natija: { ok: true, tashuvchi: null, mashinalar: [] } });
    expect((await ytProfil()).ok).toBe(true);
  });
});
