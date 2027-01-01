import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost } from './sb';
import { imzola } from '../_shared/auth';
import { otaKeshTozala } from '../_shared/ota-kesh';

const KEY = 'k'.repeat(32);
afterEach(() => { vi.unstubAllGlobals(); otaKeshTozala(); });

async function sora(so: Record<string, unknown>, rpc: () => Response) {
  const urllar: URL[] = [];
  vi.stubGlobal('fetch', vi.fn(async (u: string) => {
    const url = new URL(String(u));
    if (url.pathname === '/rest/v1/rpc/t2_men_v1') return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, azoliklar: [{ kompaniya_id: 1, rol: 'pto', faol: true }] });
    if (url.pathname === '/rest/v1/t2_obyekt') return Response.json([{ kompaniya_id: url.searchParams.get('id') === 'eq.9' ? 2 : 1 }]);
    urllar.push(url);
    return rpc();
  }));
  const sess = await imzola({ rol: 'pto', foydalanuvchi_id: 5, kompaniyalar: [{ kompaniya_id: 1, rol: 'pto' }] }, KEY);
  const request = new Request('https://x/api/sb', { method: 'POST', headers: { Cookie: 'sess=' + sess }, body: JSON.stringify({ soro: 'm29_manba_v1', kompaniya_id: 1, obyekt_id: 7, ...so }) });
  const r = await onRequestPost({ request, env: { SUPABASE_URL: 'https://a.supabase.co', SUPABASE_KEY: 'k', SESSIYA_KALIT: KEY } } as never);
  return { status: r.status, json: await r.json() as Record<string, unknown>, urllar };
}

describe('/api/sb m29_manba_v1', () => {
  it('aktor sessiyadan, obyekt va kompaniya tekshirilib RPC ga boradi', async () => {
    const { json, urllar } = await sora({ actor_id: 999 }, () => Response.json({ ok: true, sabablar: [] }));
    expect(json).toMatchObject({ ok: true, natija: { ok: true } });
    expect(urllar[0].pathname).toBe('/rest/v1/rpc/t2_m29_manba_v1');
    expect(Object.fromEntries(urllar[0].searchParams)).toEqual({ p_actor_id: '5', p_kompaniya_id: '1', p_obyekt_id: '7' });
  });
  it('begona obyekt — 403, RPC chaqirilmaydi', async () => {
    const { status, urllar } = await sora({ obyekt_id: 9 }, () => Response.json({ ok: true }));
    expect(status).toBe(403); expect(urllar).toHaveLength(0);
  });
  it('migratsiya qo‘llanmagan — FUNKSIYA_YOQ (ekran aytadi, yiqilmaydi)', async () => {
    const { json } = await sora({}, () => Response.json({ code: 'PGRST202' }, { status: 404 }));
    expect(json).toMatchObject({ ok: false, code: 'FUNKSIYA_YOQ' });
  });
});
