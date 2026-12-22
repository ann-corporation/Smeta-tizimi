import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ session: { foydalanuvchi_id: 42 } as any }));
vi.mock('../_shared/auth', () => ({ tekshir: async () => m.session }));
import { onRequestGet } from './hujjat-nazorat';
import { WRITE_COMMAND_POLICY } from '../_shared/write-command-policy';
const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'test-service', SESSIYA_KALIT: 'test' };
const req = (qs: string) => onRequestGet({ request: new Request('https://example.test/api/hujjat-nazorat?' + qs), env } as any);
beforeEach(() => { m.session = { foydalanuvchi_id: 42 }; });
afterEach(() => vi.unstubAllGlobals());

it('reestr-bekor-korish: sessiyasiz upstreamga tegmaydi; noto‘g‘ri parametr 400', async () => {
  m.session = null; const f = vi.fn(); vi.stubGlobal('fetch', f);
  expect((await req('amal=reestr-bekor-korish&kompaniya_id=1&akt_id=2')).status).toBe(401);
  m.session = { foydalanuvchi_id: 42 };
  for (const qs of ['kompaniya_id=0&akt_id=2', 'akt_id=2', 'kompaniya_id=1', 'kompaniya_id=1&akt_id=-3']) expect((await req('amal=reestr-bekor-korish&' + qs)).status).toBe(400);
  expect(f).not.toHaveBeenCalled();
});
it('reestr-bekor-korish: aktorni faqat sessiyadan oladi', async () => {
  const f = vi.fn().mockResolvedValue(Response.json({ ok: true, qatorlar: [] })); vi.stubGlobal('fetch', f);
  expect((await req('amal=reestr-bekor-korish&kompaniya_id=7&akt_id=5&actor_id=1')).status).toBe(200);
  expect(f.mock.calls[0][0]).toContain('/rest/v1/rpc/t2_f2_reestr_bekor_korish_v1');
  expect(JSON.parse(f.mock.calls[0][1].body)).toEqual({ p_kompaniya_id: 7, p_actor_id: 42, p_akt_id: 5 });
});
it('funksiya bazada yo‘q bo‘lsa 501 (UI tugmani ko‘rsatmaydi), boshqa kompaniya 403', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ code: 'PGRST202', message: 'Could not find the function' }, { status: 404 })));
  expect((await req('amal=reestr-bekor-korish&kompaniya_id=7&akt_id=5')).status).toBe(501);
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ code: '42501', message: 'COMPANY_ACCESS_DENIED' }, { status: 403 })));
  expect((await req('amal=reestr-bekor-korish&kompaniya_id=99&akt_id=5')).status).toBe(403);
});
it('yozish buyrug‘i reyestrda financial.write bilan (fail-closed emas)', () => {
  expect(WRITE_COMMAND_POLICY.f2_reestr_bekor_v1).toBe('financial.write');
});
