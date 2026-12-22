// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { imzola, SESSIYA_MUDDAT_MS } from './auth';
import { bindBffDevice } from './desktop-device';
import { VEB_XATO_QAYTA_MS, VEB_KESH_MS, VEB_YOQ_KESH_MS, qurilmaSozlari, seansHash, vebKeshTozala, vebSeansTekshir } from './veb-seans';

const env = { SUPABASE_URL: 'https://synthetic.supabase.co', SUPABASE_KEY: 'synthetic-only', SESSIYA_KALIT: 'synthetic-only'.repeat(3) };
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
let calls: { nom: string; body: any }[] = [];
let javob: (b: any) => Response = () => Response.json({ ok: true, bekor: false, yangi: false });

const sess = async (extra: Record<string, unknown> = {}) => 'sess=' + await imzola({ rol: 'pto', foydalanuvchi_id: 7, ...extra } as never, env.SESSIYA_KALIT);
const req = (cookie: string | null, path = '/api/sessiya', extra: Record<string, string> = {}) =>
  new Request('https://site.test' + path, { headers: { ...(cookie ? { Cookie: cookie } : {}), 'User-Agent': UA, ...extra } });

beforeEach(() => {
  calls = []; vebKeshTozala(); vi.useRealTimers();
  javob = () => Response.json({ ok: true, bekor: false, yangi: false });
  vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
    const nom = new URL(String(raw)).pathname.split('/rpc/')[1]; const body = JSON.parse(String(init?.body ?? '{}'));
    calls.push({ nom, body }); return javob(body);
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); vebKeshTozala(); });

describe('qurilmaSozlari', () => {
  it('turns a User-Agent into plain words', () => {
    expect(qurilmaSozlari(UA)).toEqual({ brauzer: 'Chrome', os: 'Windows' });
    expect(qurilmaSozlari('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit Version/17.0 Mobile Safari/604.1')).toEqual({ brauzer: 'Safari', os: 'iOS' });
    expect(qurilmaSozlari('curl/8')).toEqual({ brauzer: null, os: null });
    expect(qurilmaSozlari(null)).toEqual({ brauzer: null, os: null });
  });
});

describe('vebSeansTekshir', () => {
  it('registers the session once and sends only a hash, never the jti or the cookie', async () => {
    const cookie = await sess();
    expect(await vebSeansTekshir(req(cookie), env)).toBe('ok');
    expect(calls).toHaveLength(1);
    const b = calls[0].body;
    expect(calls[0].nom).toBe('t2_veb_seans_holat_v1');
    expect(b).toMatchObject({ p_actor_id: 7, p_brauzer: 'Chrome', p_os: 'Windows' });
    expect(b.p_seans_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(b.p_exp - b.p_iat).toBe(SESSIYA_MUDDAT_MS);
    const jti = JSON.parse(atob(cookie.slice(5).split('.')[0])).jti as string;
    expect(JSON.stringify(b)).not.toContain(jti);
    expect(JSON.stringify(b)).not.toContain(cookie.slice(5));
    expect(b.p_seans_hash).toBe(await seansHash(jti));
  });

  it('asks the database at most once per cache window per session, however many requests arrive', async () => {
    const cookie = await sess();
    await Promise.all([1, 2, 3, 4, 5].map(() => vebSeansTekshir(req(cookie), env)));
    expect(calls).toHaveLength(1); // single-flight
    for (let i = 0; i < 20; i++) await vebSeansTekshir(req(cookie), env);
    expect(calls).toHaveLength(1); // cached
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(Date.now() + VEB_KESH_MS + 1000);
    await vebSeansTekshir(req(cookie), env);
    expect(calls).toHaveLength(2);
  });

  it('an ended session is rejected, and stays rejected from cache', async () => {
    javob = () => Response.json({ ok: true, bekor: true });
    const cookie = await sess();
    expect(await vebSeansTekshir(req(cookie), env)).toBe('bekor');
    expect(await vebSeansTekshir(req(cookie), env)).toBe('bekor');
    expect(calls).toHaveLength(1);
  });

  it('a session ended elsewhere is noticed within the cache window; vebKeshTozala makes it immediate in the same isolate', async () => {
    const cookie = await sess();
    expect(await vebSeansTekshir(req(cookie), env)).toBe('ok');
    javob = () => Response.json({ ok: true, bekor: true });
    expect(await vebSeansTekshir(req(cookie), env)).toBe('ok'); // still cached: bounded staleness
    vebKeshTozala(7);
    expect(await vebSeansTekshir(req(cookie), env)).toBe('bekor');
    vebKeshTozala(8); // another user's purge does not touch this one
    expect(calls).toHaveLength(2);
  });

  it('another session of the same user is not affected (checked by its own hash)', async () => {
    const a = await sess(); const b = await sess();
    javob = body => Response.json({ ok: true, bekor: body.p_seans_hash === calls[0].body.p_seans_hash });
    expect(await vebSeansTekshir(req(a), env)).toBe('bekor');
    expect(await vebSeansTekshir(req(b), env)).toBe('ok');
  });

  it('no-migration fallback: a missing function (404) changes nothing and is not asked again for 5 minutes', async () => {
    javob = () => new Response('{"code":"PGRST202"}', { status: 404 });
    const cookie = await sess();
    expect(await vebSeansTekshir(req(cookie), env)).toBe('ok');
    expect(await vebSeansTekshir(req(await sess()), env)).toBe('ok');
    expect(calls).toHaveLength(1);
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(Date.now() + VEB_YOQ_KESH_MS + 1000);
    await vebSeansTekshir(req(cookie), env);
    expect(calls).toHaveLength(2);
  });

  it('a database failure never locks users out: the session stays valid and is re-asked shortly; a known-ended session stays ended', async () => {
    const cookie = await sess();
    javob = () => new Response('boom', { status: 500 });
    expect(await vebSeansTekshir(req(cookie), env)).toBe('ok');
    const n = calls.length;
    expect(await vebSeansTekshir(req(cookie), env)).toBe('ok');
    expect(calls).toHaveLength(n); // failing database is not hammered
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(Date.now() + VEB_XATO_QAYTA_MS + 1000);
    javob = () => Response.json({ ok: true, bekor: true });
    expect(await vebSeansTekshir(req(cookie), env)).toBe('bekor'); // asked again soon, not after the full cache time
    javob = () => new Response('boom', { status: 500 });
    vi.setSystemTime(Date.now() + 3_600_000);
    expect(await vebSeansTekshir(req(cookie), env)).toBe('bekor'); // an ended session is never revived by an outage
  });

  it('a malformed database answer never counts as "ended" and never opens anything', async () => {
    javob = () => Response.json([1, 2, 3]);
    expect(await vebSeansTekshir(req(await sess()), env)).toBe('ok');
    vebKeshTozala();
    javob = () => Response.json({ ok: false, code: 'ACTOR' });
    expect(await vebSeansTekshir(req(await sess()), env)).toBe('ok'); // account decisions stay with roleAuthority
  });

  it('skips what it must not touch: no cookie, forged cookie, native bearer, WebView ticket, login paths', async () => {
    expect(await vebSeansTekshir(req(null), env)).toBe('ok');
    expect(await vebSeansTekshir(req('sess=abc.def'), env)).toBe('ok');
    expect(await vebSeansTekshir(req(await sess(), '/api/sessiya', { Authorization: 'Bearer x' }), env)).toBe('ok');
    expect(await vebSeansTekshir(req(await sess({ wd: '00000000-0000-4000-8000-000000000001' })), env)).toBe('ok');
    const internal = req(await sess()); bindBffDevice(internal, '00000000-0000-4000-8000-000000000001'); // native BFF's server-minted cookie
    expect(await vebSeansTekshir(internal, env)).toBe('ok');
    for (const p of ['/api/kirish', '/api/kirish-google', '/api/chiqish', '/api/ilova-kirish', '/api/mobil/bff']) expect(await vebSeansTekshir(req(await sess(), p), env)).toBe('ok');
    expect(calls).toHaveLength(0);
  });

  it('a cookie signed with another key is never registered (signature is checked before anything is written)', async () => {
    const forged = 'sess=' + await imzola({ rol: 'admin', foydalanuvchi_id: 7 } as never, 'another-key-another-key-123');
    expect(await vebSeansTekshir(req(forged), env)).toBe('ok');
    expect(calls).toHaveLength(0);
  });
});
