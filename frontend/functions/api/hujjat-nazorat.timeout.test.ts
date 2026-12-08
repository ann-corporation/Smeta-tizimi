import { afterEach, expect, it, vi } from 'vitest';
vi.mock('../_shared/auth', () => ({ tekshir: async () => ({ foydalanuvchi_id: 42 }) }));
import { onRequestGet } from './hujjat-nazorat';
const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'k', SESSIYA_KALIT: 'test' };
const req = (qs: string) => onRequestGet({ request: new Request('https://example.test/api/hujjat-nazorat?' + qs), env } as any);
afterEach(() => vi.unstubAllGlobals());

it('RPC vaqt chegarasidan oshsa 502 emas, aniq 504 TIMEOUT (nakopitelniy 60 s hodisasi, 2026-12-08)', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(Object.assign(new Error('t'), { name: 'TimeoutError' })));
  const r = await req('amal=nakopitelniy&obyekt_id=153&limit=1');
  expect(r.status).toBe(504);
  expect(((await r.json()) as { code: string }).code).toBe('TIMEOUT');
});
it('bir vaqtdagi bir xil o‘qish bitta RPC ga birlashadi', async () => {
  const f = vi.fn(() => new Promise<Response>((h) => setTimeout(() => h(Response.json({ ok: true })), 20)));
  vi.stubGlobal('fetch', f);
  const rs = await Promise.all([1, 2, 3].map(() => req('amal=nakopitelniy&obyekt_id=153&limit=1')));
  expect(rs.every((r) => r.status === 200)).toBe(true);
  expect(f).toHaveBeenCalledTimes(1);
});
