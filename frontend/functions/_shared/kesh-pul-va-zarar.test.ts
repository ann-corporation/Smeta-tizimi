import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost as kesh } from '../api/kesh';
import { imzola } from './auth';
import { otaKeshTozala } from './ota-kesh';
import { vakolatKeshTozala } from './role-authority';
import { keshArgs, keshFunksiyaYoqmi } from './kesh-rpc';

const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'test-key', SESSIYA_KALIT: 'k'.repeat(32) };
afterEach(() => { vi.unstubAllGlobals(); otaKeshTozala(); vakolatKeshTozala(); });

async function chaqir(body: unknown, upstream: Response) {
  const rpc: { nom: string; body: unknown }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
    const url = new URL(String(raw));
    if (url.pathname.endsWith('/rpc/t2_men_v1')) return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, azoliklar: [{ kompaniya_id: 17, rol: 'boss', faol: true }], context_kompaniyalar: [{ kompaniya_id: 17, effective_role: 'boss' }] });
    if (url.pathname.endsWith('/rpc/t2_modul_holat_v1')) return Response.json({ ok: true, modullar: [] }); // ilova darvozasi holatni o'qiydi
    rpc.push({ nom: url.pathname.split('/').pop()!, body: JSON.parse(String(init?.body ?? '{}')) });
    return upstream;
  }));
  const token = await imzola({ rol: 'boss' as never, foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 17, rol: 'boss' }] }, env.SESSIYA_KALIT);
  const res = await kesh({ request: new Request('https://test/api/kesh', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: 'sess=' + token }, body: JSON.stringify(body) }), env } as never);
  return { res, rpc };
}

describe.each([['t2_kesh_pul_qotgan_v1'], ['t2_kesh_pul_zarar_v1']] as const)('/api/kesh: %s', (rpcNom) => {
  it('kompaniya bo‘yicha chaqiriladi, actor sessiyadan', async () => {
    const { res, rpc } = await chaqir({ rpc: rpcNom, kompaniya_id: 17, p_actor_id: 999 }, Response.json({ ok: true }));
    expect(res.status).toBe(200); expect(rpc).toEqual([{ nom: rpcNom, body: { p_kompaniya_id: 17, p_actor_id: 7 } }]);
  });
  it('kompaniyasiz va begona kompaniya RPC ga yetmaydi', async () => {
    expect(keshArgs(rpcNom, {}).ok).toBe(false);
    const { res, rpc } = await chaqir({ rpc: rpcNom, kompaniya_id: 99 }, Response.json({ ok: true }));
    expect(res.status).toBe(403); expect(rpc).toHaveLength(0);
  });
  it('funksiya bazada yo‘q — 501 FUNKSIYA_YOQ; boshqa xato umumiy xato bo‘lib qoladi', async () => {
    const a = await chaqir({ rpc: rpcNom, kompaniya_id: 17 }, new Response('{"code":"PGRST202"}', { status: 404 }));
    expect(a.res.status).toBe(501); expect(await a.res.json()).toMatchObject({ ok: false, code: 'FUNKSIYA_YOQ' });
    const b = await chaqir({ rpc: rpcNom, kompaniya_id: 17 }, new Response('maxfiy', { status: 500 }));
    expect(b.res.status).toBe(502); expect(JSON.stringify(await b.res.json())).not.toContain('maxfiy');
  });
});
it('eski o‘ramlarga bu qoida tegmaydi', () => expect(keshFunksiyaYoqmi('t2_kesh_akt_summa_v1', 404, 'PGRST202')).toBe(false));
