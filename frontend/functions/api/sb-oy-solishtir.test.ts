import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost as oqish } from './sb';
import { imzola } from '../_shared/auth';
import { otaKeshTozala } from '../_shared/ota-kesh';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { ilovaKeshTozala } from '../_shared/ilova-darvoza';

/** Tannarx va jurnal solishtiruvi (20270304110300): actor sessiyadan, oy qat'iy, moliya huquqi, migratsiya qo'llanmagan holat. */
const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'test-key', SESSIYA_KALIT: 'k'.repeat(32) };
const IZIN: Record<string, string[]> = { bugalter: ['company.read', 'object.read', 'document.read', 'financial.read', 'accounting.read'], prorab: ['company.read', 'object.read', 'document.read', 'fakt.read', 'fakt.write'] };
const tozala = () => { otaKeshTozala(); vakolatKeshTozala(); ilovaKeshTozala(); };
afterEach(() => { vi.unstubAllGlobals(); tozala(); });

async function chaqir(qosh: Record<string, unknown>, { rol = 'bugalter', yoq = false } = {}) {
  tozala();
  const rpc: { yol: string; q: URLSearchParams }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (raw: string) => {
    const url = new URL(String(raw));
    if (url.pathname.endsWith('/rpc/t2_men_v1')) return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, azoliklar: [{ kompaniya_id: 17, rol, faol: true }], context_kompaniyalar: [{ kompaniya_id: 17, effective_role: rol, permissions: IZIN[rol] }] });
    if (url.pathname.endsWith('/rpc/t2_modul_holat_v1')) return Response.json({ ok: true, modullar: [] });
    rpc.push({ yol: url.pathname, q: url.searchParams });
    return yoq ? new Response('{"code":"PGRST202"}', { status: 404 }) : Response.json({ ok: true, obyektlar: [], bandlar: [] });
  }));
  const token = await imzola({ rol: rol as never, foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 17, rol }] }, env.SESSIYA_KALIT);
  const res = await oqish({ request: new Request('https://test/api/sb', { method: 'POST', headers: { Cookie: 'sess=' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ soro: 'bux_oy_solishtir_v1', kompaniya_id: 17, ...qosh }) }), env } as never);
  return { res, rpc, json: await res.json() as Record<string, unknown> };
}

describe('bux_oy_solishtir_v1', () => {
  it('actor sessiyadan olinadi, oy birinchi kunga aylanadi', async () => {
    const { json, rpc } = await chaqir({ oy: '2026-11', actor_id: 999 });
    expect(json.ok).toBe(true); expect(rpc).toHaveLength(1); expect(rpc[0].yol).toContain('t2_bux_oy_solishtir_v1');
    expect(Object.fromEntries(rpc[0].q)).toEqual({ p_kompaniya_id: '17', p_actor_id: '7', p_oy: '2026-11-01' });
  });
  it.each([undefined, '', '2026-13', '2026-11-01', "2026-11'--", 202611])('oy noto‘g‘ri: %s', async (oy) => {
    const { json, rpc } = await chaqir({ oy }); expect(json.ok).toBe(false); expect(rpc).toHaveLength(0);
  });
  it('moliya huquqi yo‘q rol bazagacha yetmaydi', async () => {
    const { res, rpc } = await chaqir({ oy: '2026-11' }, { rol: 'prorab' }); expect(res.status).toBe(403); expect(rpc).toHaveLength(0);
  });
  it('migratsiya qo‘llanmagan: FUNKSIYA_YOQ', async () => { expect((await chaqir({ oy: '2026-11' }, { yoq: true })).json.code).toBe('FUNKSIYA_YOQ'); });
});
