import { afterEach, expect, it, vi } from 'vitest';
import { asbobKadr, asbobKimda, asbobRoyxat, asbobTarix, asbobYoz } from './t2-ombor-asbob';

const f = vi.fn();
vi.stubGlobal('fetch', f);
afterEach(() => { f.mockReset(); });
const javob = (x: unknown, status = 200) => f.mockResolvedValueOnce(Response.json(x, { status }));
const tana = () => JSON.parse(String(f.mock.calls.at(-1)![1].body));

it('so‘rov shakli; aktor yuborilmaydi', async () => {
  javob({ ok: true, takror: false, operatsiya_id: 5 });
  expect(await asbobYoz(1, 9, 'berish', { kadr_id: 3 }, 'op')).toMatchObject({ ok: true, operatsiya_id: 5 });
  expect(tana()).toEqual({ amal: 'asbob_yoz', kompaniya_id: 1, sklad_id: 9, harakat: 'berish', yuk: { kadr_id: 3 }, operation_id: 'op' });
  javob({ ok: true, jami: 0, qatorlar: [] }); await asbobTarix(1, 9, { operatsiyaId: 5, limit: 500 });
  expect(tana()).toEqual({ amal: 'asbob_tarix', kompaniya_id: 1, sklad_id: 9, operatsiya_id: 5, limit: 500, offset: 0 });
  javob({ ok: true, kadr: {}, asboblar: [], harakatlar: [] }); expect((await asbobKadr(1, 3)).ok).toBe(true);
  expect(tana()).toEqual({ amal: 'asbob_kadr', kompaniya_id: 1, kadr_id: 3 });
});
it('buzuq javob bo‘sh ro‘yxat emas — xato; rad sababi va tafsiloti saqlanadi', async () => {
  for (const [ol, x] of [[() => asbobRoyxat(1, 9), { ok: true, qatorlar: [] }], [() => asbobRoyxat(1, 9), { ok: true, jami: 1, xulosa: {}, qatorlar: [{ id: 1 }] }], [() => asbobKimda(1, 9), { ok: true, qatorlar: null, xodimlar: [] }],
    [() => asbobKadr(1, 3), { ok: true, kadr: {}, harakatlar: [] }], [() => asbobYoz(1, 9, 'berish', {}, 'op'), { ok: true }], [() => asbobKimda(1, 9), {}]] as const) { javob(x); expect(await ol()).toMatchObject({ ok: false, code: 'SHAKL' }); }
  javob({ ok: false, code: 'OMBORDA_YETMAYDI', bor: 3, nom: 'Xomut' }, 409); expect(await asbobYoz(1, 9, 'berish', {}, 'op')).toMatchObject({ ok: false, code: 'OMBORDA_YETMAYDI', bor: 3, nom: 'Xomut' });
  f.mockRejectedValueOnce(new Error('x')); expect(await asbobKimda(1, 9)).toEqual({ ok: false, code: 'NETWORK' });
});
