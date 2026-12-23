// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Sess } from '../_shared/auth';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { onRequestPost } from './ombor-buyruq';

// Faqat sintetik ma'lumot.
const env = { SUPABASE_URL: 'https://synthetic.supabase.co', SUPABASE_KEY: 'synthetic-service', SESSIYA_KALIT: 'k'.repeat(32) };
const mk = (perms: string[]): Sess => ({ rol: 'omborchi', exp: Date.now() + 600000, jti: 'synthetic', foydalanuvchi_id: 7,
  kompaniyalar: [{ kompaniya_id: 1, rol: 'omborchi' }], permissionsByCompany: { 1: perms }, explicitDenialsByCompany: { 1: [] } } as unknown as Sess);
const OP = '00000000-0000-4000-8000-000000000001';
const JUFT = { kirim_nom: 'Sement', kirim_birlik: 'tn', manba_nom: 'Цемент', manba_birlik: 'т' };
const post = (tana: Record<string, unknown>, sess: Sess = mk(['warehouse.write', 'warehouse.read'])) => onRequestPost({
  request: new Request('https://smeta.example/api/ombor-buyruq', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kompaniya_id: 1, ...tana }) }),
  env, data: { roleAuthority: structuredClone(sess) } } as never);

let rpclar: { nom: string; body: Record<string, unknown> }[]; let rpcYoq: boolean;
beforeEach(() => {
  rpclar = []; rpcYoq = false;
  vi.stubGlobal('fetch', vi.fn(async (url: unknown, init?: RequestInit) => {
    rpclar.push({ nom: /\/rpc\/([a-z0-9_]+)/.exec(String(url))?.[1] ?? String(url), body: JSON.parse(String(init?.body ?? '{}')) });
    return rpcYoq ? Response.json({ code: 'PGRST202' }, { status: 404 }) : Response.json({ ok: true, yozildi: 1, juftlar: [JUFT] });
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vakolatKeshTozala(); });

it('juftlar: aktor sessiyadan; o\'qish va yozish alohida RPC', async () => {
  expect((await post({ amal: 'narx_juft_royxat', p_actor_id: 99 }, mk(['warehouse.read']))).status).toBe(200);
  expect((await post({ amal: 'narx_juft_yoz', operation_id: OP, juftlar: [JUFT] })).status).toBe(200);
  expect(rpclar).toEqual([
    { nom: 't2_narx_nom_juft_royxat_v1', body: { p_actor_id: 7, p_kompaniya_id: 1 } },
    { nom: 't2_narx_nom_juft_yoz_v1', body: { p_actor_id: 7, p_kompaniya_id: 1, p_operation_id: OP, p_juftlar: [JUFT] } },
  ]);
});
it('ko\'rish huquqi bilan yozilmaydi; begona kompaniya va noto\'g\'ri shakl — baza chaqirilmaydi', async () => {
  expect((await post({ amal: 'narx_juft_yoz', operation_id: OP, juftlar: [JUFT] }, mk(['warehouse.read']))).status).toBe(403);
  expect((await post({ amal: 'narx_juft_royxat', kompaniya_id: 2 })).status).toBe(403);
  expect((await post({ amal: 'narx_juft_yoz', operation_id: OP, juftlar: [] })).status).toBe(400);
  expect((await post({ amal: 'narx_juft_yoz', juftlar: [JUFT] })).status).toBe(400);
  expect(rpclar).toEqual([]);
});
it('migratsiya yo\'q — 501', async () => {
  rpcYoq = true; const r = await post({ amal: 'narx_juft_royxat' });
  expect([r.status, (await r.json() as { code: string }).code]).toEqual([501, 'MIGRATSIYA_YOQ']);
});
