import { afterEach, describe, expect, it, vi } from 'vitest';
import { imzola } from '../_shared/auth';
import { onRequestGet } from './company';

const ENV = { SESSIYA_KALIT: 'k'.repeat(32), SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_KEY: 'service-key' };
const MEN = { ok: true, foydalanuvchi: { id: 7, holat: 'faol' }, azoliklar: [], jami: 0, onboarding_kerak: true };

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

async function get() {
  const t = await imzola({ rol: 'pto', email: 'a', foydalanuvchi_id: 7, kompaniyalar: [] } as never, ENV.SESSIYA_KALIT);
  return onRequestGet({ request: new Request('https://t.example/api/company?me=1', { headers: { Cookie: 'sess=' + t } }), env: ENV, data: {} } as never);
}

describe('GET /api/company?me=1 (KAM-SOROV)', () => {
  it('parallel so\'rovlar bitta t2_men_v1 chaqiruviga birlashadi, ketma-ket so\'rov esa yangidan o\'qiydi', async () => {
    const f = vi.fn(async (_url: string, _init?: RequestInit) => { await new Promise(r => setTimeout(r, 20)); return Response.json(MEN); });
    vi.stubGlobal('fetch', f);
    const menSoni = () => f.mock.calls.filter(c => String(c[0]).endsWith('/rpc/t2_men_v1')).length;
    const rs = await Promise.all([get(), get(), get()]);
    expect(rs.map(r => r.status)).toEqual([200, 200, 200]);
    expect(((await rs[2].json()) as { ok: boolean }).ok).toBe(true);
    expect(menSoni()).toBe(1);
    await get();
    expect(menSoni()).toBe(2);
  });
});
