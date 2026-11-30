import { afterEach, expect, it, vi } from 'vitest';
import { onRequestGet } from './soglik';

afterEach(() => { vi.unstubAllGlobals(); });

it.each([[522, 'unknown'], [403, 'anon_or_low']])('HTTP %i DB diagnozida %s sifatida qaytadi', async (status, role) => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status })));
  const r = await onRequestGet({
    env: { SUPABASE_URL: 'https://db.example', SUPABASE_KEY: 'test-only' },
  } as never);
  expect(r.status).toBe(503);
  expect(await r.json()).toMatchObject({ ok: false, canonical_rpc_http_status: status, supabase_key_role: role });
});
