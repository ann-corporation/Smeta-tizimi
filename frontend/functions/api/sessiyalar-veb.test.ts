// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { imzola } from '../_shared/auth';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { seansHash } from '../_shared/veb-seans';
import { onRequestGet, onRequestPost } from './sessiyalar';
import { onRequest as apiMiddleware } from './_middleware';

const env = { SUPABASE_URL: 'https://synthetic.supabase.co', SUPABASE_KEY: 'synthetic-only', SESSIYA_KALIT: 'synthetic-only'.repeat(3) };
const op = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const other = '00000000-0000-4000-8000-0000000000bb';
let calls: { nom: string; body: any }[] = [];
let rpcs: Record<string, (b: any) => unknown> = {};
const LIST = { ok: true, sessiyalar: [{ device_id: other, platforma: 'android', joriy: false }] };
const VEB = { ok: true, sessiyalar: [{ id: other, brauzer: 'Chrome', os: 'Windows', yaratildi: 1, oxirgi_kirish: 2, tugaydi: 3, joriy: true }] };

beforeEach(() => {
  calls = []; rpcs = {}; vakolatKeshTozala();
  vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
    const nom = new URL(String(raw)).pathname.split('/rpc/')[1]; const body = init?.body ? JSON.parse(String(init.body)) : {};
    calls.push({ nom, body });
    if (nom === 't2_men_v1') return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, context_kompaniyalar: [{ kompaniya_id: 8, effective_role: 'pto', permissions: [] }] });
    if (rpcs[nom]) { const v = rpcs[nom](body); return v instanceof Response ? v : Response.json(v); }
    return new Response('{"code":"PGRST202"}', { status: 404 }); // function not deployed
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vakolatKeshTozala(); });

const ctx = (request: Request) => ({ request, env, data: {}, next: vi.fn(async () => new Response('next')), waitUntil: () => {} } as never);
const mk = async () => {
  const token = await imzola({ rol: 'pto', foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 8, rol: 'pto' }] } as never, env.SESSIYA_KALIT);
  return { cookie: 'sess=' + token, hash: await seansHash(JSON.parse(atob(token.split('.')[0])).jti) };
};
const get = (cookie: string) => onRequestGet(ctx(new Request('https://site.test/api/sessiyalar', { headers: { Cookie: cookie } })));
const post = (cookie: string, body: unknown) => onRequestPost(ctx(new Request('https://site.test/api/sessiyalar', { method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })));
const rpcCall = (n: string) => calls.filter(c => c.nom === n);

describe('/api/sessiyalar — web sessions', () => {
  it('lists own web sessions next to devices; actor and the current session come from the cookie only', async () => {
    const { cookie, hash } = await mk();
    rpcs.t2_desktop_sessiyalar_v1 = () => LIST; rpcs.t2_veb_seans_royxat_v1 = () => VEB;
    const r = await get(cookie); const j = await r.json() as any;
    expect(r.status).toBe(200); expect(j.sessiyalar).toHaveLength(1); expect(j.veb_sessiyalar[0]).toMatchObject({ brauzer: 'Chrome', joriy: true });
    expect(rpcCall('t2_veb_seans_royxat_v1')[0].body).toEqual({ p_actor_id: 7, p_joriy_hash: hash });
    expect(JSON.stringify(j)).not.toContain(hash);
  });

  it('no-migration fallback: the answer is exactly the old one (no veb_sessiyalar key), also when the list is not an array', async () => {
    const { cookie } = await mk();
    rpcs.t2_desktop_sessiyalar_v1 = () => LIST;
    expect(await (await get(cookie)).json()).toEqual({ ok: true, sessiyalar: LIST.sessiyalar });
    rpcs.t2_veb_seans_royxat_v1 = () => ({ ok: true });
    expect(await (await get(cookie)).json()).toEqual({ ok: true, sessiyalar: LIST.sessiyalar });
  });

  it('end one: id and operation id are validated, actor from the cookie, a body actor is ignored', async () => {
    const { cookie, hash } = await mk();
    rpcs.t2_veb_seans_bekor_v1 = () => ({ ok: true, soni: 1 });
    const r = await post(cookie, { amal: 'veb_bekor', id: other, operation_id: op, p_actor_id: 999, foydalanuvchi_id: 999 });
    expect(await r.json()).toEqual({ ok: true, soni: 1, takror: false });
    expect(rpcCall('t2_veb_seans_bekor_v1')[0].body).toEqual({ p_actor_id: 7, p_joriy_hash: hash, p_id: other, p_operation_id: op });
    expect((await post(cookie, { amal: 'veb_bekor', id: 'nope', operation_id: op })).status).toBe(400);
    expect((await post(cookie, { amal: 'veb_bekor', id: other })).status).toBe(400);
    expect(rpcCall('t2_veb_seans_bekor_v1')).toHaveLength(1);
  });

  it("another user's session and a missing one both answer 404 SEANS_NOT_FOUND; the current one is refused with 409", async () => {
    const { cookie } = await mk();
    rpcs.t2_veb_seans_bekor_v1 = b => ({ ok: false, code: b.p_id === other ? 'SEANS_NOT_FOUND' : 'CURRENT_SESSION' });
    const foreign = await post(cookie, { amal: 'veb_bekor', id: other, operation_id: op });
    expect(foreign.status).toBe(404); expect(await foreign.json()).toEqual({ ok: false, code: 'SEANS_NOT_FOUND' });
    expect((await post(cookie, { amal: 'veb_bekor', id: '00000000-0000-4000-8000-0000000000cc', operation_id: op })).status).toBe(409);
  });

  it('end all others: idempotent, keeps the current one', async () => {
    const { cookie, hash } = await mk();
    rpcs.t2_veb_seans_boshqalar_bekor_v1 = () => ({ ok: true, takror: true });
    expect(await (await post(cookie, { amal: 'veb_boshqalar_bekor', operation_id: op })).json()).toEqual({ ok: true, soni: 0, takror: true });
    expect(rpcCall('t2_veb_seans_boshqalar_bekor_v1')[0].body).toEqual({ p_actor_id: 7, p_joriy_hash: hash, p_operation_id: op });
  });

  it('no session, forged cookie or cross-site POST is refused before any RPC', async () => {
    expect((await onRequestGet(ctx(new Request('https://site.test/api/sessiyalar')))).status).toBe(401);
    const { cookie } = await mk();
    const bad = await onRequestPost(ctx(new Request('https://site.test/api/sessiyalar', { method: 'POST', headers: { Cookie: cookie, Origin: 'https://evil.test' }, body: '{}' })));
    expect(bad.status).toBe(403);
    expect(rpcCall('t2_veb_seans_bekor_v1')).toHaveLength(0);
  });

  it('migration not applied: ending a session is a plain 503, never a silent success', async () => {
    const { cookie } = await mk();
    const r = await post(cookie, { amal: 'veb_bekor', id: other, operation_id: op });
    expect(r.status).toBe(503); expect(await r.json()).toEqual({ ok: false, code: 'SERVER_XATO' });
  });
});

describe('/api/* gate — an ended session is rejected on its next request', () => {
  it('ended web session: 401 SESSIYA_YOQ-style answer with the cookie cleared; the handler never runs', async () => {
    const { cookie } = await mk();
    rpcs.t2_veb_seans_holat_v1 = () => ({ ok: true, bekor: true });
    const c = ctx(new Request('https://site.test/api/sessiya', { headers: { Cookie: cookie } }));
    const r = await (apiMiddleware as any)(c) as Response;
    expect(r.status).toBe(401);
    expect(((await r.json()) as any).code).toBe('SESSIYA_YAROQSIZ');
    expect(r.headers.get('Set-Cookie')).toContain('Max-Age=0');
    expect((c as any).next).not.toHaveBeenCalled();
  });

  it('a live session passes through to the handler', async () => {
    const { cookie } = await mk();
    rpcs.t2_veb_seans_holat_v1 = () => ({ ok: true, bekor: false });
    const c1 = ctx(new Request('https://site.test/api/sessiya', { headers: { Cookie: cookie } }));
    expect((await (apiMiddleware as any)(c1) as Response).status).toBe(200);
    expect((c1 as any).next).toHaveBeenCalled();
  });

  it('the gate does not block a sign-in request that still carries an ended cookie', async () => {
    const { cookie } = await mk();
    rpcs.t2_veb_seans_holat_v1 = () => ({ ok: true, bekor: true });
    const c = ctx(new Request('https://site.test/api/kirish', { method: 'POST', headers: { Cookie: cookie } }));
    expect((await (apiMiddleware as any)(c) as Response).status).toBe(200);
    expect((c as any).next).toHaveBeenCalled();
  });
});
