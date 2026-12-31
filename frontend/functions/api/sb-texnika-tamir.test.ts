import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost as yozish } from './sb-yoz';
import { onRequestPost as oqish } from './sb';
import { imzola } from '../_shared/auth';
import { otaKeshTozala } from '../_shared/ota-kesh';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { ilovaKeshTozala } from '../_shared/ilova-darvoza';

/** Texnika TO/ta'mir (20270303164100): actor sessiyadan, ruxsat, filtr, migratsiya qo'llanmagan holat. */
const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'test-key', SESSIYA_KALIT: 'k'.repeat(32) };
const OP = '22222222-2222-4222-8222-222222222222';
const IZIN: Record<string, string[]> = {
  mexanik: ['company.read', 'object.read', 'document.read', 'machinery.read', 'machinery.write', 'machinery.log', 'warehouse.read'],
  dispetcher: ['company.read', 'object.read', 'document.read', 'logistics.read', 'logistics.dispatch', 'machinery.read', 'machinery.log'],
};
afterEach(() => { vi.unstubAllGlobals(); otaKeshTozala(); vakolatKeshTozala(); ilovaKeshTozala(); });

async function chaqir(yol: 'sb' | 'sb-yoz', body: unknown, { rol = 'mexanik', yoq = false } = {}) {
  otaKeshTozala(); vakolatKeshTozala(); ilovaKeshTozala(); // bitta sinovda ikki rol: vakolat keshi 1-roldan qolmasin
  const rpc: { yol: string; q: URLSearchParams; body: Record<string, unknown> }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
    const url = new URL(String(raw));
    if (url.pathname.endsWith('/rpc/t2_men_v1')) return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, azoliklar: [{ kompaniya_id: 17, rol, faol: true }], context_kompaniyalar: [{ kompaniya_id: 17, effective_role: rol, permissions: IZIN[rol] }] });
    if (url.pathname.endsWith('/rpc/t2_modul_holat_v1')) return Response.json({ ok: true, modullar: [] });
    if (url.pathname.startsWith('/rest/v1/rpc/')) {
      rpc.push({ yol: url.pathname, q: url.searchParams, body: init?.body ? JSON.parse(String(init.body)) : {} });
      return yoq ? new Response('{"code":"PGRST202","message":"Could not find the function"}', { status: 404 }) : Response.json({ ok: true, id: 3 });
    }
    throw new Error('Unexpected upstream ' + url.pathname);
  }));
  const token = await imzola({ rol: rol as never, foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 17, rol }] }, env.SESSIYA_KALIT);
  const res = await (yol === 'sb' ? oqish : yozish)({ request: new Request('https://test/api/' + yol, { method: 'POST', headers: { Cookie: 'sess=' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), env } as never);
  return { res, rpc, json: await res.json() as Record<string, unknown> };
}
const YUK = { amal: 'tr_tamir_yoz_v1', kompaniya_id: 17, operation_id: OP, data: { amal: 'tamir_och', mashina_id: 4, buzilgan_sana: '2027-01-02', tavsif: 'Sinov' }, p_actor_id: 999 };

describe('tr_tamir_yoz_v1', () => {
  it('mexanik yozadi: actor sessiyadan, yuk data ichida', async () => {
    const { res, rpc } = await chaqir('sb-yoz', YUK);
    expect(res.status).toBe(200);
    expect(rpc).toHaveLength(1); expect(rpc[0].yol).toBe('/rest/v1/rpc/t2_tr_tamir_yoz_v1');
    expect(rpc[0].body).toEqual({ p_kompaniya_id: 17, p_actor_id: 7, p_operation_id: OP, p_data: YUK.data });
  });
  it('mexanik parkka mashina ham qo‘sha oladi (mavjud RPC, document.write talab qilinmaydi); dispetcher — yo‘q', async () => {
    const y = { amal: 'transport_mashina_saqla_v1', kompaniya_id: 17, operation_id: OP, data: { nomi: 'Kran S', turi: 'kran' } };
    const { res, rpc } = await chaqir('sb-yoz', y);
    expect([res.status, rpc[0]?.yol]).toEqual([200, '/rest/v1/rpc/t2_tr_mashina_saqla_v1']);
    expect((await chaqir('sb-yoz', y, { rol: 'dispetcher' })).rpc).toHaveLength(0);
  });
  it('machinery.write yo‘q (dispetcher) — RPC chaqirilmaydi', async () => {
    const { res, rpc } = await chaqir('sb-yoz', YUK, { rol: 'dispetcher' });
    expect(res.status).toBeGreaterThanOrEqual(400); expect(rpc).toHaveLength(0);
  });
  it('operation_id yoki data buzuq — RPC chaqirilmaydi', async () => {
    for (const x of [{ ...YUK, operation_id: 'x' }, { ...YUK, data: [] }, { ...YUK, kompaniya_id: 0 }]) expect((await chaqir('sb-yoz', x)).rpc).toHaveLength(0);
  });
  it('migratsiya qo‘llanmagan — 501 FUNKSIYA_YOQ, xom matn chiqmaydi', async () => {
    const { res, json } = await chaqir('sb-yoz', YUK, { yoq: true });
    expect([res.status, json.code]).toEqual([501, 'FUNKSIYA_YOQ']); expect(JSON.stringify(json)).not.toContain('Could not find');
  });
});

describe('tr_tamir_ol_v1', () => {
  it('actor sessiyadan, begona kalit o‘tmaydi; dispetcher ham o‘qiydi', async () => {
    const { json, rpc } = await chaqir('sb', { soro: 'tr_tamir_ol_v1', kompaniya_id: 17, bolim: 'mashina', filtr: { id: 4, x: 1 }, p_actor_id: 999 }, { rol: 'dispetcher' });
    expect(json.ok).toBe(true); expect(rpc[0].yol).toBe('/rest/v1/rpc/t2_tr_tamir_ol_v1');
    expect([rpc[0].q.get('p_actor_id'), rpc[0].q.get('p_kompaniya_id'), rpc[0].q.get('p_bolim'), rpc[0].q.get('p_filtr')]).toEqual(['7', '17', 'mashina', '{"id":4}']);
  });
  it('noma’lum bo‘lim bazaga bormaydi; migratsiya yo‘q — FUNKSIYA_YOQ', async () => {
    expect((await chaqir('sb', { soro: 'tr_tamir_ol_v1', kompaniya_id: 17, bolim: 'pul' })).rpc).toHaveLength(0);
    expect((await chaqir('sb', { soro: 'tr_tamir_ol_v1', kompaniya_id: 17, bolim: 'royxat' }, { yoq: true })).json).toMatchObject({ ok: false, code: 'FUNKSIYA_YOQ' });
  });
});
