/* /api/foydalanuvchi-sozlama (SINTETIK): actor faqat sessiyadan, yopiq kalit ro'yxati, hajm chegarasi, RPC nomi va parametrlari. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { imzola } from '../_shared/auth';
import { requestPermission, SCOPED_APIS } from '../_shared/permission-policy';
import { onRequestGet, onRequestPost } from './foydalanuvchi-sozlama';

const KALIT = 'k'.repeat(32);
const ENV = { SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_KEY: 'service-key', SESSIYA_KALIT: KALIT };
const cookie = async (id: number | undefined) => 'sess=' + await imzola({ rol: 'boss', foydalanuvchi_id: id, kompaniyalar: [] } as never, KALIT);
const rpcMock = (javob: Record<string, unknown>) => {
  const chaqiruv: { nom: string; yuk: Record<string, unknown> }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    chaqiruv.push({ nom: String(url).split('/rpc/')[1], yuk: JSON.parse(String(init?.body ?? '{}')) });
    return { ok: true, json: async () => javob } as Response;
  }));
  return chaqiruv;
};
const post = async (body: unknown, id: number | undefined = 7) => onRequestPost({ request: new Request('http://x/api/foydalanuvchi-sozlama', { method: 'POST', body: JSON.stringify(body), headers: { Cookie: await cookie(id) } }), env: ENV, data: {} } as never);
afterEach(() => vi.unstubAllGlobals());

describe('permission-policy', () => {
  it('SCOPED_APIS da; shaxs darajasi (kompaniya ruxsati talab qilinmaydi)', () => {
    expect(SCOPED_APIS.has('foydalanuvchi-sozlama')).toBe(true);
    expect(requestPermission('foydalanuvchi-sozlama', 'GET', {}, new URLSearchParams())).toBeNull();
    expect(requestPermission('foydalanuvchi-sozlama', 'POST', { kalit: 'narx_hudud' }, new URLSearchParams())).toBeNull();
  });
});

describe('/api/foydalanuvchi-sozlama', () => {
  it('sessiyasiz 401', async () => {
    rpcMock({ ok: true });
    const r = await onRequestGet({ request: new Request('http://x/api/foydalanuvchi-sozlama'), env: ENV, data: {} } as never);
    expect(r.status).toBe(401);
    expect((await post({ kalit: 'narx_hudud', qiymat: {} }, 0)).status).toBe(401);
  });
  it('GET: actor sessiyadan, so\'rovdagi actor_id e\'tiborsiz', async () => {
    const c = rpcMock({ ok: true, sozlamalar: [] });
    const r = await onRequestGet({ request: new Request('http://x/api/foydalanuvchi-sozlama?actor_id=999', { headers: { Cookie: await cookie(7) } }), env: ENV, data: {} } as never);
    expect(r.status).toBe(200);
    expect(c).toEqual([{ nom: 't2_sozlama_ol_v1', yuk: { p_actor_id: 7 } }]);
  });
  it('POST: actor sessiyadan, body dagi actor_id e\'tiborsiz; operation_id berilmasa yaratiladi', async () => {
    const c = rpcMock({ ok: true, ozgardi: true });
    const r = await post({ kalit: 'oxirgi_obyekt', kompaniya_id: 5, qiymat: { objectId: 9, periodId: null }, actor_id: 999 });
    expect(r.status).toBe(200);
    expect(c).toHaveLength(1);
    expect(c[0].nom).toBe('t2_sozlama_yoz_v1');
    expect(c[0].yuk).toMatchObject({ p_actor_id: 7, p_kompaniya_id: 5, p_kalit: 'oxirgi_obyekt', p_qiymat: { objectId: 9, periodId: null } });
    expect(String(c[0].yuk.p_operation_id)).toMatch(/^[0-9a-f-]{36}$/);
  });
  it('yopiq ro\'yxatdan tashqari kalit, massiv/skalar qiymat, katta qiymat — RPC chaqirilmaydi', async () => {
    const c = rpcMock({ ok: true });
    expect((await post({ kalit: 'boshqa', qiymat: {} })).status).toBe(400);
    expect((await post({ kalit: 'narx_hudud', qiymat: [1] })).status).toBe(400);
    expect((await post({ kalit: 'narx_hudud', qiymat: 'x' })).status).toBe(400);
    expect((await post({ kalit: 'narx_hudud', qiymat: { a: 'x'.repeat(5000) } })).status).toBe(400);
    expect((await post({ kalit: 'narx_hudud', kompaniya_id: -3, qiymat: {} })).status).toBe(400);
    expect(c).toHaveLength(0);
  });
  it('qiymat null — o\'chirish, RPC ga null boradi', async () => {
    const c = rpcMock({ ok: true, ochirildi: true });
    expect((await post({ kalit: 'narx_hudud', qiymat: null })).status).toBe(200);
    expect(c[0].yuk.p_qiymat).toBeNull();
  });
});
