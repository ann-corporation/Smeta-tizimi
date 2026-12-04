import { afterEach, describe, expect, it, vi } from 'vitest';
import { imzola } from '../_shared/auth';
import { onRequestPost } from './sb-yoz';
import { writeCommandPermission } from '../_shared/write-command-policy';
const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'test-key', SESSIYA_KALIT: 'k'.repeat(32) };
const op = '11111111-1111-4111-8111-111111111111';
const asos = { amal: 'bux_ish_haqi_hujjat_yoz_v1', kompaniya_id: 17, tur: 'tolov', kadr_id: 5, oy: '2026-03-01', sana: '2026-03-31', summa: 100, operation_id: op };
async function run(body: Record<string, unknown>) {
  const rpc: { name: string; body: Record<string, unknown> }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
    const url = new URL(String(raw));
    if (url.pathname.endsWith('/rpc/t2_men_v1')) return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, context_kompaniyalar: [{ kompaniya_id: 17, effective_role: 'bugalter' }] });
    if (url.pathname.endsWith('/rpc/t2_actor_kompaniya_azo_tekshir')) return Response.json('bugalter');
    if (url.pathname.startsWith('/rest/v1/rpc/')) { rpc.push({ name: url.pathname.split('/').pop()!, body: JSON.parse(String(init?.body || '{}')) }); return Response.json({ ok: true }); }
    if (url.pathname.startsWith('/rest/v1/')) return Response.json([{ id: 5, kompaniya_id: 17 }]);
    throw new Error('Unexpected upstream ' + url.pathname);
  }));
  const token = await imzola({ rol: 'bugalter', foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 17, rol: 'bugalter' }] }, env.SESSIYA_KALIT);
  const res = await onRequestPost({ request: new Request('https://test/api/sb-yoz', { method: 'POST', headers: { Cookie: 'sess=' + token }, body: JSON.stringify(body) }), env } as never);
  return { res, rpc: rpc.filter((r) => r.name === 't2_bux_ish_haqi_hujjat_yoz_v1') };
}
afterEach(() => vi.unstubAllGlobals());
describe('bux_ish_haqi_hujjat_yoz_v1: hisob (4 raqam) tekshiruvi', () => {
  it('hisob 6710 qabul qilinadi va RPC ga p_hisob 6710 ketadi', async () => {
    const { res, rpc } = await run({ ...asos, hisob: '6710' });
    expect(res.status).toBe(200); expect(rpc).toHaveLength(1); expect(rpc[0].body.p_hisob).toBe('6710');
  });
  it.each([['tushirib qoldirilgan', undefined], ['null', null]])('hisob %s qabul qilinadi (p_hisob null)', async (_n, hisob) => {
    const { res, rpc } = await run(hisob === undefined ? { ...asos } : { ...asos, hisob });
    expect(res.status).toBe(200); expect(rpc).toHaveLength(1); expect(rpc[0].body.p_hisob).toBeNull();
  });
  it.each(['dddd', '671', '67100'])('noto‘g‘ri hisob %s — 400, RPC chaqirilmaydi', async (hisob) => {
    const { res, rpc } = await run({ ...asos, hisob });
    expect(res.status).toBe(400); expect(rpc).toHaveLength(0);
  });
});
describe('ish haqi hujjati — BFF ruxsati (payroll.write)', () => {
  it('ikkala amal payroll.write talab qiladi', () => {
    expect(writeCommandPermission('bux_ish_haqi_hujjat_yoz_v1')).toBe('payroll.write');
    expect(writeCommandPermission('bux_ish_haqi_hujjat_bekor_v1')).toBe('payroll.write');
  });
  /* Rad etish middleware'da (permission-middleware.test.ts: payroll.write yo'q → 403). */
});
