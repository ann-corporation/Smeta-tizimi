// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { base64url, deviceHash, ANDROID_ORIGIN, bindBffDevice } from '../_shared/desktop-device';
import { imzola } from '../_shared/auth';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { otaKeshTozala } from '../_shared/ota-kesh';
import { onRequestPost as gateway } from './mobil/bff';
import { onRequestGet, onRequestPost } from './sessiyalar';

const env = { SUPABASE_URL: 'https://synthetic.supabase.co', SUPABASE_KEY: 'synthetic-only', SESSIYA_KALIT: 'synthetic-only'.repeat(3) };
const deviceId = '00000000-0000-4000-8000-000000000001';
const otherDevice = '00000000-0000-4000-8000-0000000000bb';
const op = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const token = base64url(new Uint8Array(32).fill(33));
let calls: { path: string; body: any }[] = [];
let rpcs: Record<string, (b: any) => unknown> = {};
const LIST = { ok: true, sessiyalar: [{ device_id: deviceId, platforma: 'android', qurilma_nomi: 'Pixel', os: 'Android 14', ilova_versiya: '0.2.0', yaratildi: 1, oxirgi_kirish: 2, tugaydi: 3, joriy: true }] };
beforeEach(() => {
  calls = []; rpcs = {}; vakolatKeshTozala(); otaKeshTozala();
  vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
    const u = new URL(String(raw)); const b = init?.body ? JSON.parse(String(init.body)) : {};
    const nom = u.pathname.split('/rpc/')[1]; calls.push({ path: u.pathname, body: b });
    const exp = Date.now() + 7 * 86400_000;
    if (nom === 't2_desktop_qurilma_tekshir_v2') return Response.json(b.p_token_hash === await deviceHash(token) ? { ok: true, device_id: deviceId, foydalanuvchi_id: 7, tugaydi: exp, sessiya_exp: exp, versiya: 1 } : { ok: false });
    if (nom === 't2_men_v1') return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, context_kompaniyalar: [{ kompaniya_id: 8, effective_role: 'pto', permissions: [] }] });
    if (nom && rpcs[nom]) { const v = rpcs[nom](b); if (v instanceof Response) return v; return Response.json(v); }
    throw new Error('Unexpected synthetic upstream: ' + u.pathname);
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vakolatKeshTozala(); otaKeshTozala(); });
const ctx = (request: Request) => ({ request, env, data: {}, next: vi.fn() } as never);
const bff = (path: string, method = 'GET', body?: unknown) => gateway(ctx(new Request('https://site.test/api/mobil/bff', { method: 'POST',
  headers: { Authorization: 'Bearer ' + token, Origin: ANDROID_ORIGIN, 'Content-Type': 'application/json' }, body: JSON.stringify({ path, method, ...(body == null ? {} : { body }) }) })));
const rpcCall = (n: string) => calls.filter(c => c.path.endsWith('/rpc/' + n));

describe('/api/sessiyalar through the mobile BFF', () => {
  it('lists only the verified actor own devices and marks the current one (actor never from the client)', async () => {
    rpcs.t2_desktop_sessiyalar_v1 = () => LIST;
    const r = await bff('/api/sessiyalar');
    expect(r.status).toBe(200);
    const j = await r.json() as any;
    expect(j.ok).toBe(true); expect(j.sessiyalar[0].joriy).toBe(true);
    expect(JSON.stringify(j)).not.toMatch(/token|hash|ip/i);
    expect(rpcCall('t2_desktop_sessiyalar_v1')[0].body).toEqual({ p_actor_id: 7, p_joriy_device_id: deviceId });
  });
  it('revoke-one: actor and current device come from the server, a body actor is ignored', async () => {
    rpcs.t2_desktop_sessiya_bekor_v1 = () => ({ ok: true, soni: 1 });
    const r = await bff('/api/sessiyalar', 'POST', { amal: 'bekor', device_id: otherDevice, operation_id: op, p_actor_id: 999, foydalanuvchi_id: 999 });
    expect(r.status).toBe(200); expect(await r.json()).toMatchObject({ ok: true, soni: 1 });
    expect(rpcCall('t2_desktop_sessiya_bekor_v1')[0].body).toEqual({ p_actor_id: 7, p_joriy_device_id: deviceId, p_device_id: otherDevice, p_operation_id: op });
  });
  it('refuses to revoke the current device (409) and answers a foreign device as not found (404)', async () => {
    rpcs.t2_desktop_sessiya_bekor_v1 = b => b.p_device_id === b.p_joriy_device_id ? { ok: false, code: 'CURRENT_DEVICE' } : { ok: false, code: 'DEVICE_NOT_FOUND' };
    expect((await bff('/api/sessiyalar', 'POST', { amal: 'bekor', device_id: deviceId, operation_id: op })).status).toBe(409);
    const foreign = await bff('/api/sessiyalar', 'POST', { amal: 'bekor', device_id: otherDevice, operation_id: op });
    expect(foreign.status).toBe(404); expect(await foreign.json()).toEqual({ ok: false, code: 'DEVICE_NOT_FOUND' });
  });
  it('revoke-all-others keeps the current device and is idempotent (takror)', async () => {
    rpcs.t2_desktop_sessiya_boshqalar_bekor_v1 = () => ({ ok: true, takror: true });
    const r = await bff('/api/sessiyalar', 'POST', { amal: 'boshqalar_bekor', operation_id: op });
    expect(await r.json()).toEqual({ ok: true, soni: 0, takror: true });
    expect(rpcCall('t2_desktop_sessiya_boshqalar_bekor_v1')[0].body).toEqual({ p_actor_id: 7, p_joriy_device_id: deviceId, p_operation_id: op });
  });
  it('rejects unknown actions, bad ids and missing operation ids without touching the DB', async () => {
    for (const body of [{ amal: 'x', operation_id: op }, { amal: 'foydalanuvchi_bekor', operation_id: op }, { amal: '' }]) expect((await bff('/api/sessiyalar', 'POST', body)).status).toBe(400);
    expect((await bff('/api/sessiyalar', 'POST', { amal: 'bekor', device_id: 'nope', operation_id: op })).status).toBe(400);
    expect((await bff('/api/sessiyalar', 'POST', { amal: 'bekor', device_id: otherDevice })).status).toBe(400);
    expect(rpcCall('t2_desktop_sessiya_bekor_v1').length + rpcCall('t2_desktop_sessiya_boshqalar_bekor_v1').length).toBe(0);
  });
  it('a DB failure is a generic error without leaking text', async () => {
    rpcs.t2_desktop_sessiyalar_v1 = () => new Response('secret db detail', { status: 500 });
    const r = await bff('/api/sessiyalar');
    expect(r.status).toBe(503); expect(JSON.stringify(await r.json())).not.toContain('secret');
  });
});

describe('/api/sessiyalar direct (web cookie)', () => {
  const cookie = async () => 'sess=' + await imzola({ rol: 'pto', email: 'a', foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 8, rol: 'pto' }] } as never, env.SESSIYA_KALIT);
  it('needs a session; a bearer token alone is not enough', async () => {
    expect((await onRequestGet(ctx(new Request('https://site.test/api/sessiyalar')))).status).toBe(401);
    expect((await onRequestGet(ctx(new Request('https://site.test/api/sessiyalar', { headers: { Authorization: 'Bearer ' + token, Origin: ANDROID_ORIGIN } })))).status).toBe(401);
  });
  it('cookie caller has no current device (null) and cross-site POST is refused', async () => {
    rpcs.t2_desktop_sessiyalar_v1 = () => LIST;
    const r = await onRequestGet(ctx(new Request('https://site.test/api/sessiyalar', { headers: { Cookie: await cookie() } })));
    expect(r.status).toBe(200);
    expect(rpcCall('t2_desktop_sessiyalar_v1')[0].body).toEqual({ p_actor_id: 7, p_joriy_device_id: null });
    const bad = await onRequestPost(ctx(new Request('https://site.test/api/sessiyalar', { method: 'POST', headers: { Cookie: await cookie(), Origin: 'https://evil.test' }, body: '{}' })));
    expect(bad.status).toBe(403);
  });
  it('a header cannot fake the current device (only the server-bound request identity counts)', async () => {
    rpcs.t2_desktop_sessiyalar_v1 = () => LIST;
    await onRequestGet(ctx(new Request('https://site.test/api/sessiyalar', { headers: { Cookie: await cookie(), 'X-Joriy-Qurilma': otherDevice, 'X-Mobil-Joriy-Qurilma': otherDevice } })));
    expect(rpcCall('t2_desktop_sessiyalar_v1')[0].body.p_joriy_device_id).toBeNull();
    const req = new Request('https://site.test/api/sessiyalar', { headers: { Cookie: await cookie() } });
    bindBffDevice(req, otherDevice);
    await onRequestGet(ctx(req));
    expect(rpcCall('t2_desktop_sessiyalar_v1')[1].body.p_joriy_device_id).toBe(otherDevice);
  });
});

describe('platform identity at enrolment (Windows no longer looks like Android)', () => {
  const reissue = (body: Record<string, unknown>) => bff('/api/profil', 'POST', { amal: 'boshqa_sessiyalar_chiqish', qurilma_nomi: 'PC', os: 'Windows 11', ilova_versiya: '0.2.0', ...body });
  beforeEach(() => {
    rpcs.t2_sessiya_bekor_v1 = () => ({ ok: true, sessiya_bekor_dan: new Date().toISOString() });
    rpcs.t2_desktop_qurilma_bekor_v1 = () => ({ ok: true });
  });
  it('sends the reported platform to the v3 RPC', async () => {
    rpcs.t2_desktop_qurilma_yarat_v3 = b => ({ ok: true, device_id: b.p_device_id, tugaydi: b.p_sessiya_exp });
    expect(((await (await reissue({ platforma: 'windows' })).json()) as any).qurilma.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(rpcCall('t2_desktop_qurilma_yarat_v3')[0].body).toMatchObject({ p_platforma: 'windows', p_actor_id: 7, p_os: 'Windows 11' });
  });
  it('drops an unknown platform and falls back to v2 when v3 is not deployed (old clients keep working)', async () => {
    rpcs.t2_desktop_qurilma_yarat_v2 = b => ({ ok: true, device_id: b.p_device_id, tugaydi: b.p_sessiya_exp });
    expect(((await (await reissue({ platforma: 'linux' })).json()) as any).qurilma).not.toBeNull();
    expect(rpcCall('t2_desktop_qurilma_yarat_v3').length).toBe(0);
    rpcs.t2_desktop_qurilma_yarat_v3 = () => new Response('not found', { status: 404 });
    expect(((await (await reissue({ platforma: 'windows' })).json()) as any).qurilma).not.toBeNull();
    expect(rpcCall('t2_desktop_qurilma_yarat_v2').length).toBe(2);
  });
});
