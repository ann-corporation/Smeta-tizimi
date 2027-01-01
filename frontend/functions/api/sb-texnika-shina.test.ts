import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost as yozish } from './sb-yoz';
import { onRequestPost as oqish } from './sb';
import { imzola } from '../_shared/auth';
import { otaKeshTozala } from '../_shared/ota-kesh';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { ilovaKeshTozala } from '../_shared/ilova-darvoza';

/** Shina hisobi (20270304110200): actor sessiyadan, ruxsat, filtr, migratsiya qo'llanmagan holat. */
const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'test-key', SESSIYA_KALIT: 'k'.repeat(32) };
const OP = '22222222-2222-4222-8222-222222222222';
const IZIN: Record<string, string[]> = { mexanik: ['company.read', 'object.read', 'document.read', 'machinery.read', 'machinery.write', 'warehouse.read'], dispetcher: ['company.read', 'object.read', 'document.read', 'logistics.read', 'logistics.dispatch', 'machinery.read'] };
const tozala = () => { otaKeshTozala(); vakolatKeshTozala(); ilovaKeshTozala(); };
afterEach(() => { vi.unstubAllGlobals(); tozala(); });

async function chaqir(yol: 'sb' | 'sb-yoz', body: unknown, { rol = 'mexanik', yoq = false } = {}) {
  tozala();
  const rpc: { yol: string; q: URLSearchParams; body: Record<string, unknown> }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
    const url = new URL(String(raw));
    if (url.pathname.endsWith('/rpc/t2_men_v1')) return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, azoliklar: [{ kompaniya_id: 17, rol, faol: true }], context_kompaniyalar: [{ kompaniya_id: 17, effective_role: rol, permissions: IZIN[rol] }] });
    if (url.pathname.endsWith('/rpc/t2_modul_holat_v1')) return Response.json({ ok: true, modullar: [] });
    if (!url.pathname.startsWith('/rest/v1/rpc/')) throw new Error('Unexpected upstream ' + url.pathname);
    rpc.push({ yol: url.pathname, q: url.searchParams, body: init?.body ? JSON.parse(String(init.body)) : {} });
    return yoq ? new Response('{"code":"PGRST202","message":"Could not find the function"}', { status: 404 }) : Response.json({ ok: true, id: 3 });
  }));
  const token = await imzola({ rol: rol as never, foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 17, rol }] }, env.SESSIYA_KALIT);
  const res = await (yol === 'sb' ? oqish : yozish)({ request: new Request('https://test/api/' + yol, { method: 'POST', headers: { Cookie: 'sess=' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), env } as never);
  return { res, rpc, json: await res.json() as Record<string, unknown> };
}
const YUK = { amal: 'tr_shina_yoz_v1', kompaniya_id: 17, operation_id: OP, data: { amal: 'qosh', olcham: '315/80' }, p_actor_id: 999 };

describe('shina hisobi: shlyuz', () => {
  it('mexanik yozadi, actor sessiyadan; dispetcher yozolmaydi', async () => {
    const { res, rpc } = await chaqir('sb-yoz', YUK); expect([res.status, rpc[0].yol]).toEqual([200, '/rest/v1/rpc/t2_tr_shina_yoz_v1']);
    expect(rpc[0].body).toEqual({ p_kompaniya_id: 17, p_actor_id: 7, p_operation_id: OP, p_data: YUK.data });
    expect((await chaqir('sb-yoz', YUK, { rol: 'dispetcher' })).rpc).toHaveLength(0);
  });
  it('o‘qish: faqat ma’lum bo‘lim va qidiruv o‘tadi', async () => {
    const { rpc } = await chaqir('sb', { soro: 'tr_shina_ol_v1', kompaniya_id: 17, bolim: 'chiqimlar', filtr: { qidir: ' shina ', x: 1 }, p_actor_id: 999 }, { rol: 'dispetcher' });
    expect([rpc[0].yol, rpc[0].q.get('p_actor_id'), rpc[0].q.get('p_bolim'), rpc[0].q.get('p_filtr')]).toEqual(['/rest/v1/rpc/t2_tr_shina_ol_v1', '7', 'chiqimlar', '{"qidir":"shina"}']);
    expect((await chaqir('sb', { soro: 'tr_shina_ol_v1', kompaniya_id: 17, bolim: 'pul' })).rpc).toHaveLength(0);
  });
  it('migratsiya qo‘llanmagan: FUNKSIYA_YOQ, xom matn chiqmaydi', async () => {
    const y = await chaqir('sb-yoz', YUK, { yoq: true }); expect([y.res.status, y.json.code]).toEqual([501, 'FUNKSIYA_YOQ']); expect(JSON.stringify(y.json)).not.toContain('Could not find');
    expect((await chaqir('sb', { soro: 'tr_shina_ol_v1', kompaniya_id: 17, bolim: 'royxat' }, { yoq: true })).json).toMatchObject({ ok: false, code: 'FUNKSIYA_YOQ' });
  });
});
