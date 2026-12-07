import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ session: { foydalanuvchi_id: 42 } as any }));
vi.mock('../_shared/auth', () => ({ tekshir: async () => m.session }));
import { onRequestGet } from './hujjat-nazorat';
const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'test-service', SESSIYA_KALIT: 'test' };
const req = (qs: string) => onRequestGet({ request: new Request('https://example.test/api/hujjat-nazorat?' + qs), env } as any);
beforeEach(() => { m.session = { foydalanuvchi_id: 42 }; });
afterEach(() => vi.unstubAllGlobals());

it('sessiyasiz upstreamga tegmaydi', async () => {
  m.session = null; const f = vi.fn(); vi.stubGlobal('fetch', f);
  expect((await req('amal=pto-nazorat&kompaniya_id=1&obyekt_id=2')).status).toBe(401);
  expect(f).not.toHaveBeenCalled();
});
it.each(['kompaniya_id=0&obyekt_id=2', 'obyekt_id=2', 'kompaniya_id=1', 'kompaniya_id=1.5&obyekt_id=2', 'kompaniya_id=1&obyekt_id=-3'])('noto‘g‘ri parametr %s → 400', async (qs) => {
  const f = vi.fn(); vi.stubGlobal('fetch', f);
  expect((await req('amal=pto-nazorat&' + qs)).status).toBe(400);
  expect(f).not.toHaveBeenCalled();
});
it('aktorni faqat sessiyadan oladi (so‘rovdagi actor e’tiborsiz), limit 1..200 ga siqiladi', async () => {
  const f = vi.fn().mockResolvedValue(Response.json({ ok: true, jami: 0 })); vi.stubGlobal('fetch', f);
  expect((await req('amal=pto-nazorat&kompaniya_id=17&obyekt_id=5&limit=9999&actor_id=1&p_actor_id=1')).status).toBe(200);
  expect(f.mock.calls[0][0]).toContain('/rest/v1/rpc/t2_pto_nazorat_v1');
  expect(JSON.parse(f.mock.calls[0][1].body)).toEqual({ p_kompaniya_id: 17, p_actor_id: 42, p_obyekt_id: 5, p_limit: 200 });
});
it('boshqa kompaniya a’zosi — baza rad etganda 403, ma’lumot qaytmaydi', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ code: '42501', message: 'COMPANY_ACCESS_DENIED' }, { status: 403 })));
  const r = await req('amal=pto-nazorat&kompaniya_id=99&obyekt_id=5');
  expect(r.status).toBe(403);
  expect(JSON.stringify(await r.json())).not.toContain('bolimlar');
});
