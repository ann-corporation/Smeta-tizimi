import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./suhbat', () => ({
  json: (b: unknown, status = 200) => Response.json(b, { status }),
  originYaroqli: () => true,
  suhbatAktor: async () => ({ u: 5, k: [1] }),
  ichkiSorov: (_: unknown, yol: string) => new Request('https://suhbat.ichki' + yol),
}));
import { onRequestPost } from './suhbat-bog';

const chaqir = (body: unknown, azo: unknown = null) => onRequestPost({
  request: new Request('https://x/api/suhbat-bog', { method: 'POST', body: JSON.stringify(body) }),
  env: { SESSIYA_KALIT: 'k', SUPABASE_URL: 'https://db.test', SUPABASE_KEY: 'k', SUHBAT: { fetch: async () => Response.json({ ok: true, info: { azolar: [azo] } }) } },
});
const rpc = () => { const f = vi.fn(async (_u: string, _i?: RequestInit) => Response.json({ ok: true })); vi.stubGlobal('fetch', f); return f; };
const G = 'g-00000000-0000-0000-0000-000000000001';

afterEach(() => vi.unstubAllGlobals());

describe('/api/suhbat-bog', () => {
  it('begona 1:1 suhbat so‘ralmaydi; begona kompaniya rad', async () => {
    const f = rpc();
    await chaqir({ amal: 'royxat', kompaniya_id: 1, suhbatlar: ['dm-5-6', 'dm-6-7'] });
    expect(JSON.parse(String(f.mock.calls[0][1]?.body)).p_suhbatlar).toEqual(['dm-5-6']);
    expect((await chaqir({ amal: 'royxat', kompaniya_id: 2, suhbatlar: [] })).status).toBe(403);
  });
  it('guruhni oddiy a‘zo bog‘lay olmaydi, egasi bog‘laydi', async () => {
    const f = rpc();
    const soz = { amal: 'yoz', kompaniya_id: 1, suhbat: G, obyekt_id: 3, manba: 'qolda' };
    expect((await chaqir(soz, { u: 5, rol: 'azo' })).status).toBe(403);
    expect(f).not.toHaveBeenCalled();
    expect((await chaqir(soz, { u: 5, rol: 'egasi' })).status).toBe(200);
  });
});
