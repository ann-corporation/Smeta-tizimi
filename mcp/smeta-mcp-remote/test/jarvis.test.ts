import { beforeEach, describe, expect, it, vi } from 'vitest';
import { imzola, type Sess } from '../../../frontend/functions/_shared/auth';
import { roleAuthority } from '../../../frontend/functions/_shared/role-authority';
import { SMETA_MCP_PERMISSIONS, SMETA_MCP_READS, MAX_JARVIS_MCP_TOOLS } from '../../../frontend/src/lib/jarvis/mcp-contract';
import { mockHovuz } from '../../smeta-mcp/test/mock';
import type { Env } from '../src/env';
import * as siyosat from '../src/siyosat';
import { SOROV_MAX } from '../src/mcp';
import worker from '../src/worker';
import { clearMcpDiscoveryCache, smetaMcpClient } from '../../../frontend/functions/_shared/jarvis/mcp-client';
import { jarvisBelgiTekshir, jarvisBelgiYasa } from '../../../frontend/functions/_shared/jarvis/mcp-belgi';

vi.mock('cloudflare:workers', () => ({ WorkerEntrypoint: class {}, env: {} }));
vi.mock('../../../frontend/functions/_shared/role-authority', async orig => ({
  ...await orig<typeof import('../../../frontend/functions/_shared/role-authority')>(), roleAuthority: vi.fn(),
}));
const pool = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('../src/hovuz', () => ({ hyperdriveHovuz: () => pool.get() }));
const secret = 'synthetic-jarvis-sso-secret';
const company = { kompaniya_id: 17, rol: 'pto' };
let cookie: string, live: Sess, h: ReturnType<typeof mockHovuz>, pending: Promise<unknown>[];
const env = { SESSIYA_KALIT: secret, HYPERDRIVE: { connectionString: 'mock-only' },
  MCP_RATE: { limit: vi.fn(async () => ({ success: true })) } } as unknown as Env;
async function rpc(method: string, params?: unknown, headers: Record<string, string> = {}, id: number | null = 1) {
  return worker.fetch(new Request('https://mcp.test/jarvis/mcp', { method: 'POST', headers: {
    Cookie: cookie, 'X-Jarvis-Company': '17', 'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': '2025-06-18', ...headers,
  }, body: JSON.stringify({ jsonrpc: '2.0', ...(id === null ? {} : { id }), method, params }) }), env,
  { waitUntil: (p: Promise<unknown>) => pending.push(p) } as never);
}
beforeEach(async () => {
  vi.restoreAllMocks(); vi.clearAllMocks(); clearMcpDiscoveryCache(); pending = [];
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  cookie = `sess=${await imzola({ rol: 'superadmin', foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 99, rol: 'admin' }] }, secret)}`;
  live = { rol: 'pto', foydalanuvchi_id: 7, exp: Date.now() + 10000, jti: 'db', kompaniyalar: [company, { kompaniya_id: 99, rol: 'pto' }],
    permissionsByCompany: { 17: [...SMETA_MCP_PERMISSIONS, 'company.read'] }, explicitDenialsByCompany: { 17: [] }, modullarOffByCompany: { 17: [] } };
  vi.mocked(roleAuthority).mockImplementation(async s => ({ ...s, ...live }));
  vi.mocked(env.MCP_RATE.limit).mockResolvedValue({ success: true });
  h = mockHovuz(() => []); pool.get.mockReturnValue(h);
});
describe('existing worker SSO read-only MCP (real SDK, mocked SQL/roleAuthority)', () => {
  it('real Jarvis client discovers the existing SDK tools/rules and calls through scoped SSO', async () => {
    const service = { fetch: (request: Request) => worker.fetch(request, env, {
      waitUntil: (p: Promise<unknown>) => pending.push(p),
    } as never) };
    const client = smetaMcpClient(service, new Request('https://app.test/api/agent-ish', { headers: { Cookie: cookie } }), 17)!;
    expect((await client.open()).tools).toHaveLength(MAX_JARVIS_MCP_TOOLS);
    const answer = await client.call('obyektlar', {});
    expect(answer.javob.length).toBeGreaterThan(0);
    expect(answer.dalil).toEqual({ tur: 'smeta-mcp', vosita: 'obyektlar', kompaniya_id: 17 });
    expect(pool.get).toHaveBeenCalled();
    expect(h.sorovlar.some(q => q.params.some(p => Array.isArray(p) && p.includes(17) && !p.includes(99)))).toBe(true);
    await Promise.all(pending);
  });
  it('JARVIS_MCP_KALIT belgisi: Worker bosh SESSIYA_KALIT siz ishlaydi, vakolat bazadan', async () => {
    const jkalit = 'synthetic-jarvis-mcp-belgi-kalit-0123456789';
    const workerEnv = { ...env, SESSIYA_KALIT: undefined, JARVIS_MCP_KALIT: jkalit } as unknown as Env;
    const service = { fetch: (request: Request) => worker.fetch(request, workerEnv, {
      waitUntil: (p: Promise<unknown>) => pending.push(p),
    } as never) };
    const client = smetaMcpClient(service, new Request('https://app.test/api/agent-ish', { headers: { Cookie: cookie } }), 17,
      undefined, { sessiya: secret, jarvis: jkalit })!;
    expect((await client.open()).tools).toHaveLength(MAX_JARVIS_MCP_TOOLS);
    expect(vi.mocked(roleAuthority).mock.calls[0][0]).toMatchObject({ foydalanuvchi_id: 7 });
    // Belgi yo'q (kalit bermagan sayt) yoki noto'g'ri kalit — 401, cookie'ga qaytilmaydi.
    clearMcpDiscoveryCache();
    const plain = smetaMcpClient({ fetch: r2 => service.fetch(r2) }, new Request('https://app.test/api/agent-ish', { headers: { Cookie: cookie } }), 17)!;
    await expect(plain.open()).rejects.toThrow();
    const yot = await jarvisBelgiYasa({ foydalanuvchi_id: 7, exp: Date.now() + 60_000 }, 'boshqa-kalit-boshqa-kalit-boshqa-kalit-0');
    const r = await worker.fetch(new Request('https://mcp.test/jarvis/mcp', { method: 'POST', headers: {
      Cookie: cookie, 'X-Jarvis-Company': '17', 'X-Jarvis-Belgi': yot!, 'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': '2025-06-18' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) }), { ...env, JARVIS_MCP_KALIT: jkalit } as unknown as Env,
      { waitUntil: (p: Promise<unknown>) => pending.push(p) } as never);
    expect(r.status).toBe(401);
    await Promise.all(pending);
  });
  it('belgi: muddat, imzo va tuzilma tekshiriladi', async () => {
    const k = 'synthetic-jarvis-mcp-belgi-kalit-0123456789';
    const now = 1_000_000_000_000;
    const b = (await jarvisBelgiYasa({ foydalanuvchi_id: 7, exp: now + 3_600_000 }, k, now))!;
    expect(await jarvisBelgiTekshir(b, k, now)).toMatchObject({ u: 7 });
    expect(await jarvisBelgiTekshir(b, k, now + 3 * 60_000)).toBeNull();
    expect(await jarvisBelgiTekshir(b + '0', k, now)).toBeNull();
    expect(await jarvisBelgiTekshir(b, 'qisqa', now)).toBeNull();
    expect(await jarvisBelgiYasa({ foydalanuvchi_id: 7, exp: now - 1 }, k, now)).toBeNull();
    expect(await jarvisBelgiYasa({ foydalanuvchi_id: 7, exp: now + 1000 }, 'qisqa', now)).toBeNull();
  });
  it('fails closed without config, cookie, valid signature or unexpired session', async () => {
    const saved = env.SESSIYA_KALIT; delete env.SESSIYA_KALIT;
    try { expect((await rpc('tools/list')).status).toBe(503); } finally { env.SESSIYA_KALIT = saved; }
    for (const Cookie of ['', 'sess=invalid', `sess=${await imzola({ rol: 'pto', foydalanuvchi_id: 7 }, secret, 0)}`])
      expect((await rpc('tools/list', {}, { Cookie })).status).toBe(401);
    expect(roleAuthority).not.toHaveBeenCalled(); expect(pool.get).not.toHaveBeenCalled();
  });
  it('does not turn a model-supplied price override into verified money evidence', async () => {
    const result = await (await rpc('tools/call', { name: 'yoyilma', arguments: {
      obyekt_idlar: [5], narx_override: { '11': 999 },
    } })).json();
    expect(result.result.isError).toBe(true); expect(pool.get).not.toHaveBeenCalled();
    await Promise.all(pending);
  });
  it.each(['revoked', 'other company', 'invalid company', 'missing permission', 'explicit deny'])('%s denies before SQL', async kind => {
    if (kind === 'revoked') vi.mocked(roleAuthority).mockResolvedValue(null);
    if (kind === 'missing permission') live.permissionsByCompany![17] = ['smeta.read'];
    if (kind === 'explicit deny') live.explicitDenialsByCompany = { 17: ['f2.read'] };
    expect((await rpc('tools/list', {}, { 'X-Jarvis-Company': kind === 'other company' ? '88' : kind === 'invalid company' ? '0' : '17' })).status).toBe(403);
    expect(pool.get).not.toHaveBeenCalled();
  });
  it.each([undefined, { 17: ['module.hr', 'module.narx'] }])('read availability follows existing module policy (%j)', async off => {
    live.modullarOffByCompany = off;
    expect((await (await rpc('tools/call', { name: 'obyektlar', arguments: {} })).json()).result.isError).not.toBe(true);
    expect(pool.get).toHaveBeenCalled(); await Promise.all(pending);
  });
  it('2025-06-18 initialize, initialized 202, list and resource read use real stateless JSON transport', async () => {
    const init = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'jarvis-test', version: '1' } });
    expect(init.headers.get('content-type')).toContain('application/json'); expect((await init.json()).result.protocolVersion).toBe('2025-06-18');
    expect((await rpc('notifications/initialized', undefined, {}, null)).status).toBe(202);
    const list = (await (await rpc('tools/list')).json()).result.tools;
    expect(list.filter((t: { name: string }) => !['search', 'fetch'].includes(t.name)).map((t: { name: string }) => t.name).sort())
      .toEqual(SMETA_MCP_READS.filter(n => n !== 'search' && n !== 'fetch').slice().sort());
    expect(list).toHaveLength(SMETA_MCP_READS.length); expect(list.every((t: { annotations: { readOnlyHint: boolean } }) => t.annotations.readOnlyHint)).toBe(true);
    const resource = await (await rpc('resources/read', { uri: 'smeta://qoidalar' })).json();
    expect(resource.result.contents[0]).toMatchObject({ uri: 'smeta://qoidalar', mimeType: 'text/markdown' });
    expect(resource.result.contents[0].text.length).toBeGreaterThan(0); expect(pool.get).not.toHaveBeenCalled();
    expect(pending).toHaveLength(4); await Promise.all(pending);
  });
  it.each([...siyosat.YOZISH.map(t => t.nom), ...siyosat.TAQIQLANGAN, 'unknown_tool'])('%s cannot execute or reach SQL', async name => {
    const j = await (await rpc('tools/call', { name, arguments: { dry_run: false, tasdiq: true, actor_id: 999 } })).json();
    expect(Boolean(j.error || j.result?.isError)).toBe(true); expect(pool.get).not.toHaveBeenCalled();
  });
  it('forwards original cookie to authority, verified actor and exactly current company to existing tools/SQL', async () => {
    const call = vi.spyOn(siyosat, 'masofaviyChaqir'); const close = vi.spyOn(h, 'end');
    expect((await (await rpc('tools/call', { name: 'obyektlar', arguments: {} })).json()).result.isError).not.toBe(true);
    expect(roleAuthority).toHaveBeenCalledWith(await (await import('../../../frontend/functions/_shared/auth')).tekshir(cookie, secret), env);
    const v = call.mock.calls[0][2]; expect(v.foydalanuvchiId).toBe(7); expect(v.kompaniyalar).toEqual([company]); expect(v.sess.kompaniyalar).toEqual([company]);
    expect(h.sorovlar.find(q => q.sql.includes('from public.t2_obyekt o left join'))?.params[3]).toEqual([17]);
    expect(h.sorovlar.some(q => q.params.includes('mcp:actor:7'))).toBe(true); await Promise.all(pending); expect(close).toHaveBeenCalled();
  });
  it('preserves rate/body limits before authority and SQL', async () => {
    vi.mocked(env.MCP_RATE.limit).mockResolvedValueOnce({ success: false }); expect((await rpc('tools/list')).status).toBe(429);
    expect((await rpc('tools/list', { padding: 'x'.repeat(SOROV_MAX) })).status).toBe(413);
    expect(roleAuthority).not.toHaveBeenCalled(); expect(pool.get).not.toHaveBeenCalled();
  });
});

it('current-main OAuth admin/file tools stay absent from Jarvis SSO even for a live superadmin', async () => {
 live = { ...live, rol: 'superadmin' };
 const list = (await (await rpc('tools/list')).json()).result.tools.map((t: { name: string }) => t.name);
 expect(list).toHaveLength(SMETA_MCP_READS.length);expect(list).toContain('transport_tekshir');expect(list).toContain('f2_jami');
 for(const name of ['sql_oqish','sxema','f2_fayl','hujjat_paket']) {
  expect(list).not.toContain(name);const result=await (await rpc('tools/call',{name,arguments:{}})).json();
  expect(Boolean(result.error || result.result?.isError)).toBe(true);
 }
 expect(pool.get).not.toHaveBeenCalled();await Promise.all(pending);
});

it('hides normativ_qidir on server discovery and blocks call when company.read permission is missing', async () => {
  live.permissionsByCompany![17] = [...SMETA_MCP_PERMISSIONS];
  const list = (await (await rpc('tools/list')).json()).result.tools.map((t: { name: string }) => t.name);
  expect(list).not.toContain('normativ_qidir');
  const res = await (await rpc('tools/call', { name: 'normativ_qidir', arguments: { qidir: 'beton' } })).json();
  expect(Boolean(res.error || res.result?.isError)).toBe(true);
  expect(pool.get).not.toHaveBeenCalled();
  await Promise.all(pending);
});
