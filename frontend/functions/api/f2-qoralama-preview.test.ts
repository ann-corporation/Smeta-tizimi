/** /api/f2-qoralama-preview: faqat o'qish, actor sessiyadan, tenant + f2.read, tezlik chegarasi, yagona RPC. Sintetik ma'lumot. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost, tezlikTozala, TEZLIK_MAKS } from './f2-qoralama-preview';
import { imzola } from '../_shared/auth';
import { otaKeshTozala } from '../_shared/ota-kesh';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { requestPermission, SCOPED_APIS } from '../_shared/permission-policy';

const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'test-key', SESSIYA_KALIT: 'k'.repeat(32) };
const OK = ['company.read', 'f2.read'];
beforeEach(() => tezlikTozala());
afterEach(() => { vi.unstubAllGlobals(); otaKeshTozala(); vakolatKeshTozala(); });

type Call = { path: string; method: string; prefer: string | null; body: unknown };
async function chaqir(body: unknown, o: { rights?: string[]; objectCompany?: number; authed?: boolean; raw?: string } = {}) {
  const calls: Call[] = [];
  const rights = o.rights ?? OK;
  vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
    const url = new URL(String(raw));
    if (url.pathname.endsWith('/rpc/t2_men_v1')) return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, azoliklar: [{ kompaniya_id: 17, rol: 'pto', faol: true }], context_kompaniyalar: [{ kompaniya_id: 17, effective_role: 'pto', permissions: rights }] });
    if (url.pathname === '/rest/v1/t2_obyekt') return Response.json([{ kompaniya_id: o.objectCompany ?? 17 }]);
    if (url.pathname.startsWith('/rest/v1/rpc/')) {
      calls.push({ path: url.pathname + url.search, method: init?.method ?? 'GET', prefer: new Headers(init?.headers).get('Prefer'), body: init?.body ? JSON.parse(String(init.body)) : null });
      return Response.json({ ok: true, saqlanmagan: true, paket: { qqs_bilan: 112, ustamali: 100, ustamasiz: 80 } });
    }
    throw new Error('Unexpected upstream ' + url.pathname);
  }));
  const headers = new Headers({ 'Content-Type': 'application/json' });
  if (o.authed !== false) headers.set('Cookie', 'sess=' + await imzola({ rol: 'pto' as never, foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 17, rol: 'pto' }] }, env.SESSIYA_KALIT));
  const res = await onRequestPost({ request: new Request('https://test/api/f2-qoralama-preview', { method: 'POST', headers, body: o.raw ?? JSON.stringify(body) }), env, data: {} } as never);
  return { res, calls };
}
const qator = { qatorId: 5, certifiedQuantity: 2.5, certifiedUnitPrice: 1000, certifiedAmount: 2500, priceIntentionallyAbsent: false, rawSnapshot: { foo: 'x', stornoOf: 9 } };

describe('/api/f2-qoralama-preview (saqlanmagan qoralama, faqat o\'qish)', () => {
  it('yagona nomli RPC, actor sessiyadan, body tozalangan, tx=rollback, javob {ok,natija}', async () => {
    const { res, calls } = await chaqir({ obyekt_id: 3, akt_id: 11, qatorlar: [qator], p_actor_id: 999, soro: 'sql_yoz' });
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(await res.json()).toMatchObject({ ok: true, natija: { ok: true, saqlanmagan: true } });
    expect(calls).toHaveLength(1);
    expect(calls[0].path).toBe('/rest/v1/rpc/t2_f2_qoralama_preview_v1');
    expect(calls[0].method).toBe('POST');
    expect(calls[0].prefer).toBe('tx=rollback');
    expect(calls[0].body).toEqual({ p_obyekt_id: 3, p_akt_id: 11, p_actor_id: 7, p_qatorlar: [{ qator_id: 5, certified_quantity: 2.5, certified_unit_price: 1000, certified_amount: 2500, price_intentionally_absent: false, raw_snapshot: { stornoOf: '9' } }] });
  });
  it('akt yo\'q: p_akt_id null; narxsiz qator narx/summa null (0 emas)', async () => {
    const { calls } = await chaqir({ obyekt_id: 3, qatorlar: [{ qatorId: 6, certifiedQuantity: 4, priceIntentionallyAbsent: true }] });
    const b = calls[0].body as { p_akt_id: unknown; p_qatorlar: Array<Record<string, unknown>> };
    expect(b.p_akt_id).toBeNull();
    expect(b.p_qatorlar[0]).toMatchObject({ qator_id: 6, certified_quantity: 4, certified_unit_price: null, certified_amount: null, price_intentionally_absent: true });
  });
  it('sessiyasiz 401; RPC chaqirilmaydi', async () => {
    const { res, calls } = await chaqir({ obyekt_id: 3, qatorlar: [] }, { authed: false });
    expect(res.status).toBe(401); expect(calls).toHaveLength(0);
  });
  it('begona kompaniya obyekti 403 (tenant); RPC chaqirilmaydi', async () => {
    const { res, calls } = await chaqir({ obyekt_id: 3, qatorlar: [qator] }, { objectCompany: 99 });
    expect(res.status).toBe(403); expect(calls).toHaveLength(0);
  });
  it('f2.read yo\'q bo\'lsa 403; RPC chaqirilmaydi', async () => {
    const { res, calls } = await chaqir({ obyekt_id: 3, qatorlar: [qator] }, { rights: ['company.read', 'smeta.read'] });
    expect(res.status).toBe(403); expect(calls).toHaveLength(0);
  });
  it.each([
    [{ qatorlar: 'x' }], [{ qatorlar: [{ qatorId: 0, certifiedQuantity: 1 }] }], [{ qatorlar: [{ qatorId: 1 }] }],
    [{ qatorlar: [{ qatorId: 1, certifiedQuantity: 'a' }] }], [{ qatorlar: [], akt_id: -1 }], [{ obyekt_id: 'x', qatorlar: [] }],
  ])('noto\'g\'ri kirish 400, RPC ga yetmaydi %#', async (extra) => {
    const { res, calls } = await chaqir({ obyekt_id: 3, ...extra });
    expect(res.status).toBe(400); expect(calls).toHaveLength(0);
  });
  it('JSON bo\'lmagan tana 400', async () => {
    const { res, calls } = await chaqir(null, { raw: '{not json' });
    expect(res.status).toBe(400); expect(calls).toHaveLength(0);
  });
  it('tezlik chegarasi: TEZLIK_MAKS dan keyin 429 + Retry-After', async () => {
    let oxirgi: Response | null = null;
    for (let i = 0; i <= TEZLIK_MAKS; i++) oxirgi = (await chaqir({ obyekt_id: 3, qatorlar: [qator] })).res;
    expect(oxirgi!.status).toBe(429);
    expect(oxirgi!.headers.get('Retry-After')).toBeTruthy();
  });
  it('ruxsat siyosati: SCOPED + f2.read', () => {
    expect(SCOPED_APIS.has('f2-qoralama-preview')).toBe(true);
    expect(requestPermission('f2-qoralama-preview', 'POST', { obyekt_id: 3 }, new URLSearchParams())).toBe('f2.read');
  });
});
