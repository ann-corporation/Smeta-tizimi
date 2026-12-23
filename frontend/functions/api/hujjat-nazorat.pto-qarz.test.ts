import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestGet, onRequestPost } from './hujjat-nazorat';
import { imzola } from '../_shared/auth';

vi.mock('../_shared/auth', () => ({ tekshir: vi.fn(async () => ({ foydalanuvchi_id: 7 })), imzola: vi.fn() }));

const env = { SUPABASE_URL: 'https://example.test', SUPABASE_KEY: 'k', SESSIYA_KALIT: 's' };
const get = (qs: string) => onRequestGet({ request: new Request('https://example.test/api/hujjat-nazorat?' + qs), env } as any);
const post = (body: unknown) => onRequestPost({ request: new Request('https://example.test/api/hujjat-nazorat', { method: 'POST', body: JSON.stringify(body) }), env } as any);
function rpc(javob: unknown = { ok: true }, status = 200) {
  const f = vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify(javob), { status }));
  vi.stubGlobal('fetch', f);
  return () => f.mock.calls.map(([u, i]) => [String(u).split('/rpc/')[1], JSON.parse(String(i?.body))]);
}
afterEach(() => { vi.unstubAllGlobals(); void imzola; });

describe('hujjat-nazorat: PTO nazorati amallari', () => {
  it('o‘qish: aktor sessiyadan, kompaniya va obyekt uzatiladi', async () => {
    const c = rpc();
    expect((await get('amal=pto-qarz&kompaniya_id=10&obyekt_id=3&actor_id=99')).status).toBe(200);
    expect((await get('amal=obyekt-sinonim&kompaniya_id=10')).status).toBe(200);
    expect(c()).toEqual([
      ['t2_kesh_pto_qarz_v1', { p_kompaniya_id: 10, p_actor_id: 7, p_obyekt_id: 3 }],
      ['t2_obyekt_sinonim_royxat_v1', { p_actor_id: 7, p_kompaniya_id: 10 }],
    ]);
  });
  it('noto‘g‘ri parametr — 400, baza chaqirilmaydi', async () => {
    const c = rpc();
    expect((await get('amal=pto-qarz')).status).toBe(400);
    expect((await post({ amal: 'juft-belgi', kompaniya_id: 10, obyekt_id: 1, qator_a: 5 })).status).toBe(400);
    expect((await post({ amal: 'obyekt-sinonim-yoz', kompaniya_id: 10, obyekt_id: 1, nom: '  ' })).status).toBe(400);
    expect(c()).toEqual([]);
  });
  it('funksiya bazada yo‘q — 501', async () => {
    rpc({ code: 'PGRST202', message: 'Could not find the function' }, 404);
    expect((await get('amal=pto-qarz&kompaniya_id=10')).status).toBe(501);
  });
  it('yozish: belgi va sinonim; biznes rad etishi 409 va kodi saqlanadi', async () => {
    const c = rpc();
    const op = '11111111-1111-4111-8111-111111111111';
    expect((await post({ amal: 'juft-belgi', kompaniya_id: 10, obyekt_id: 1, qator_a: 5, qator_b: 6, izoh: 'x', operation_id: op })).status).toBe(200);
    expect((await post({ amal: 'obyekt-sinonim-yoz', kompaniya_id: 10, obyekt_id: 1, ochir_id: 4, operation_id: op })).status).toBe(200);
    expect(c()).toEqual([
      ['t2_juft_fakt_belgi_v1', { p_actor_id: 7, p_kompaniya_id: 10, p_obyekt_id: 1, p_qator_a: 5, p_qator_b: 6, p_izoh: 'x', p_belgi: true, p_operation_id: op }],
      ['t2_obyekt_sinonim_yoz_v1', { p_actor_id: 7, p_kompaniya_id: 10, p_obyekt_id: 1, p_nom: null, p_ochir_id: 4, p_operation_id: op }],
    ]);
    rpc({ ok: false, code: 'HAJM_OZGARGAN' });
    const r = await post({ amal: 'juft-belgi', kompaniya_id: 10, obyekt_id: 1, qator_a: 5, qator_b: 6, izoh: 'x' });
    expect([r.status, ((await r.json()) as { code: string }).code]).toEqual([409, 'HAJM_OZGARGAN']);
  });
});
