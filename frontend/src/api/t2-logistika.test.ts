import { afterEach, describe, expect, it, vi } from 'vitest';
import { lgBekatBelgi, lgBekatlar, lgBekatSaqla, lgBekatTartib, lgDoska, lgJoylar, lgJoySaqla, lgKerakSaqla, lgQadamJoy } from './t2-logistika';

const javob = (body: unknown, status = 200) => { const f = vi.fn(async (_u: string, _i?: RequestInit) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })); vi.stubGlobal('fetch', f); return f; };
afterEach(() => vi.unstubAllGlobals());

const hammasi: Array<[string, () => Promise<{ ok: boolean; code?: string }>]> = [
  ['joylar', () => lgJoylar(1)], ['joy saqla', () => lgJoySaqla(1, { nom: 'A', lat: 40, lng: 65 })], ['bekat ol', () => lgBekatlar([1])], ['bekat saqla', () => lgBekatSaqla(1, 2, [])],
  ['tartib', () => lgBekatTartib(1, [2])], ['belgi', () => lgBekatBelgi(1, 'keldi')], ['qadam joy', () => lgQadamJoy(1, 'keldi', { lat: 40, lng: 65, aniq: 5 })], ['kerak', () => lgKerakSaqla(1, 2, null)], ['doska', () => lgDoska(1)],
];

describe('logistika mijozi', () => {
  it.each(hammasi)('%s: faqat {ok:true} — JAVOB_NOTOGRI, muvaffaqiyat emas', async (_n, f) => { javob({ ok: true, natija: { ok: true } }); expect(await f()).toMatchObject({ ok: false, code: 'JAVOB_NOTOGRI' }); });
  it.each(hammasi)('%s: server yangilanmagan — kod o‘tadi', async (_n, f) => { javob({ ok: false, code: 'SERVER_YANGILANMAGAN' }, 503); expect(await f()).toMatchObject({ ok: false, code: 'SERVER_YANGILANMAGAN' }); });
  it('yozuvda operation_id bor, bekat ro‘yxati bo‘sh bo‘lsa ham to‘g‘ri', async () => {
    const y = javob({ ok: false, code: 'X' }); await lgDoska(1); await lgBekatBelgi(1, 'keldi'); expect(y.mock.calls.map((x) => x[0])).toEqual(['/api/logistika', '/api/yuk-tashish']);
    const f = javob({ ok: true, natija: { ok: true, id: 4 } }); expect(await lgJoySaqla(1, { nom: 'A', lat: 40, lng: 65 })).toEqual({ ok: true, natija: 4 });
    expect(JSON.parse(String(f.mock.calls[0][1]?.body))).toMatchObject({ amal: 'joy_saqla', kompaniya_id: 1, operation_id: expect.any(String) });
    javob({ ok: true, natija: { ok: true, bekatlar: [] } }); expect(await lgBekatlar([])).toEqual({ ok: true, natija: [] });
  });
});
