import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Sess } from '../_shared/auth';

const sess: Sess = { rol: 'pto', foydalanuvchi_id: 7, jti: 't', exp: Date.now() + 3_600_000, kompaniyalar: [{ kompaniya_id: 17, rol: 'pto' }] };
vi.mock('../_shared/auth', async (orig) => ({ ...(await orig<object>()), tekshir: vi.fn(async () => sess) }));
vi.mock('../_shared/sessiya-javob', () => ({ sessiyaJavob: () => ({ ok: true }) }));
import { vakolatKeshTozala } from '../_shared/role-authority';
import { onRequestGet } from './men';

const env = { SESSIYA_KALIT: 'k', SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'server-only' };
const osilgan = () => new Promise<Response>(() => {});
const ctx = (data: Record<string, unknown> = {}) => ({ env, data, request: new Request('https://x.test/api/men?kompaniya_id=17', { headers: { Cookie: 'sess=x' } }) }) as any;

beforeEach(() => { vi.useFakeTimers(); vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); vi.restoreAllMocks(); vakolatKeshTozala(); });

describe('/api/men timeout', () => {
  it('vakolat o\'qilmasa (DB osilgan) → 503 AUTHORITY_UNAVAILABLE, hech qachon 200/ruxsat', async () => {
    vi.stubGlobal('fetch', vi.fn(osilgan));
    const p = onRequestGet(ctx());
    await vi.advanceTimersByTimeAsync(10_000);
    const res = await p as Response;
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ code: 'AUTHORITY_UNAVAILABLE' });
  });
  it('bo\'laklar osilsa ham javob ~7 s ichida, osilgan bo\'laklar null (klient eski endpointga qaytadi)', async () => {
    vi.stubGlobal('fetch', vi.fn(osilgan));
    const authority = { ...sess, permissionsByCompany: { 17: ['company.read'] } };
    const p = onRequestGet(ctx({ roleAuthority: authority }));
    await vi.advanceTimersByTimeAsync(7_000);
    const res = await p as Response;
    expect(res.status).toBe(200);
    const b = await res.json();
    expect(b).toMatchObject({ ok: true, men: null, tizim_ruxsat: null, modullar: null, tanlov: null });
  });
});
