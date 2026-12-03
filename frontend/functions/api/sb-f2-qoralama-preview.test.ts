import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost as oqish } from './sb';
import { imzola } from '../_shared/auth';
import { otaKeshTozala } from '../_shared/ota-kesh';
import { vakolatKeshTozala } from '../_shared/role-authority';

const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'test-key', SESSIYA_KALIT: 'k'.repeat(32) };
afterEach(() => { vi.unstubAllGlobals(); otaKeshTozala(); vakolatKeshTozala(); });

async function chaqir(body: unknown) {
  const calls: Array<{ path: string; method: string; prefer: string | null; body: unknown }> = [];
  vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
    const url = new URL(String(raw));
    if (url.pathname.endsWith('/rpc/t2_men_v1')) return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, azoliklar: [{ kompaniya_id: 17, rol: 'boss', faol: true }], context_kompaniyalar: [{ kompaniya_id: 17, effective_role: 'boss' }] });
    if (url.pathname === '/rest/v1/t2_obyekt') return Response.json([{ kompaniya_id: 17 }]);
    if (url.pathname.startsWith('/rest/v1/rpc/')) {
      calls.push({ path: url.pathname + url.search, method: init?.method ?? 'GET', prefer: new Headers(init?.headers).get('Prefer'), body: init?.body ? JSON.parse(String(init.body)) : null });
      return Response.json({ ok: true, saqlanmagan: true, paket: { qqs_bilan: 112, ustamali: 100, ustamasiz: 80 } });
    }
    throw new Error('Unexpected upstream ' + url.pathname);
  }));
  const token = await imzola({ rol: 'boss' as never, foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 17, rol: 'boss' }] }, env.SESSIYA_KALIT);
  const res = await oqish({ request: new Request('https://test/api/sb', { method: 'POST', headers: { Cookie: 'sess=' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), env } as never);
  return { res, calls };
}
const qator = { qatorId: 5, certifiedQuantity: 2.5, certifiedUnitPrice: 1000, certifiedAmount: 2500, priceIntentionallyAbsent: false, rawSnapshot: { foo: 'x', stornoOf: 9 } };

describe('sb soro f2_qoralama_preview_v1 (saqlanmagan qoralama, faqat o\'qish)', () => {
  it('nomli RPC, actor sessiyadan, body tozalangan, tx=rollback', async () => {
    const { res, calls } = await chaqir({ soro: 'f2_qoralama_preview_v1', obyekt_id: 3, akt_id: 11, qatorlar: [qator], p_actor_id: 999 });
    expect(res.status).toBe(200);
    expect(calls).toHaveLength(1);
    expect(calls[0].path).toBe('/rest/v1/rpc/t2_f2_qoralama_preview_v1');
    expect(calls[0].method).toBe('POST');
    expect(calls[0].prefer).toBe('tx=rollback');
    expect(calls[0].body).toEqual({ p_obyekt_id: 3, p_akt_id: 11, p_actor_id: 7, p_qatorlar: [{ qator_id: 5, certified_quantity: 2.5, certified_unit_price: 1000, certified_amount: 2500, price_intentionally_absent: false, raw_snapshot: { stornoOf: '9' } }] });
  });
  it('akt yo\'q (yangi qoralama): p_akt_id null; narxsiz qator narx/summa null (0 emas)', async () => {
    const { calls } = await chaqir({ soro: 'f2_qoralama_preview_v1', obyekt_id: 3, qatorlar: [{ qatorId: 6, certifiedQuantity: 4, priceIntentionallyAbsent: true }] });
    const b = calls[0].body as { p_akt_id: unknown; p_qatorlar: Array<Record<string, unknown>> };
    expect(b.p_akt_id).toBeNull();
    expect(b.p_qatorlar[0]).toMatchObject({ qator_id: 6, certified_quantity: 4, certified_unit_price: null, certified_amount: null, price_intentionally_absent: true });
  });
  it.each([
    [{ qatorlar: 'x' }], [{ qatorlar: [{ qatorId: 0, certifiedQuantity: 1 }] }], [{ qatorlar: [{ qatorId: 1 }] }],
    [{ qatorlar: [{ qatorId: 1, certifiedQuantity: 'a' }] }], [{ qatorlar: [], akt_id: -1 }],
  ])('noto\'g\'ri kirish RPC ga yetmaydi %#', async (extra) => {
    const { calls } = await chaqir({ soro: 'f2_qoralama_preview_v1', obyekt_id: 3, ...extra });
    expect(calls).toHaveLength(0);
  });
});
