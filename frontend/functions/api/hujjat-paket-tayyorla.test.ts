import { expect, it, vi } from 'vitest';
import { onRequestPost } from './hujjat-paket';

const mocks = vi.hoisted(() => ({ royxat: vi.fn(), tezlat: vi.fn(), ishlovchi: vi.fn() }));
vi.mock('../_shared/hujjat-maydoni', async (orig) => ({
  ...(await orig<object>()), sessiyaAktor: async () => ({ actorId: 17 }), hmRpc: mocks.tezlat,
}));
vi.mock('./hujjat-maydoni', () => ({ onRequestGet: mocks.royxat }));
vi.mock('../_shared/hujjat-yangila', () => ({ haqiqiyDeps: vi.fn(), navbatniIshla: mocks.ishlovchi }));

it('tayyorlash HTTP 202 ni generatsiyani kutmasdan yuboradi, tayyor hujjat uchun ish ochmaydi', async () => {
  let tugat!: (r: { xato: number }) => void;
  mocks.ishlovchi.mockReturnValue(new Promise((resolve) => { tugat = resolve; }));
  mocks.tezlat.mockResolvedValue({ httpOk: true, body: { ok: true } });
  const x = { kalit: 'f2:49', tur: 'f2', akt_id: 49, fayl_id: null };
  mocks.royxat.mockImplementationOnce(async () => Response.json({ ok: true, nomzodlar: [x], jami: 1 }));
  const waitUntil = vi.fn();
  const sorov = () => ({
    request: new Request('https://t2.test/api/hujjat-paket', { method: 'POST', body: JSON.stringify({ amal: 'tayyorla', kompaniya_id: 12, kalitlar: ['f2:49'] }) }),
    waitUntil,
  }) as never;
  const javob = await onRequestPost(sorov());
  expect(javob.status).toBe(202);
  expect(javob.headers.get('Retry-After')).toBe('3');
  expect(await javob.json()).toMatchObject({ ok: true, qolgan: 1 });
  expect(waitUntil).toHaveBeenCalledTimes(1);
  expect(mocks.ishlovchi).toHaveBeenCalledWith(undefined, { limit: 3, byudjetMs: 20_000 });
  expect(mocks.tezlat).toHaveBeenCalledWith(undefined, 't2_hujjat_yangila_tezlat_v1', { p_kompaniya: 12, p_tur: 'f2', p_idlar: [49] });
  tugat({ xato: 0 });
  await waitUntil.mock.calls[0][0];

  mocks.royxat.mockImplementationOnce(async () => Response.json({ ok: true, nomzodlar: [{ ...x, fayl_id: 5, versiya: 2 }], jami: 1 }));
  const tayyor = await onRequestPost(sorov());
  expect(tayyor.status).toBe(200);
  expect(await tayyor.json()).toMatchObject({ ok: true, qolgan: 0 });
  expect(waitUntil).toHaveBeenCalledTimes(1);
});
