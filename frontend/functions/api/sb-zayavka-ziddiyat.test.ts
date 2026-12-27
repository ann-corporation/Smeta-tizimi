import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost as yozish } from './sb-yoz';
import { imzola } from '../_shared/auth';
import { otaKeshTozala } from '../_shared/ota-kesh';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { ilovaKeshTozala } from '../_shared/ilova-darvoza';

/** Zayavka o'tishidagi versiya ziddiyati: 409 CONFLICT, bazaga BIR marta (qayta urinish yo'q). */
const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'test-key', SESSIYA_KALIT: 'k'.repeat(32) };
afterEach(() => { vi.unstubAllGlobals(); otaKeshTozala(); vakolatKeshTozala(); ilovaKeshTozala(); });

async function chaqir(status: number, body: unknown) {
  let rpc = 0;
  vi.stubGlobal('console', { ...console, error: () => undefined });
  vi.stubGlobal('fetch', vi.fn(async (raw: string) => {
    const url = new URL(String(raw));
    if (url.pathname.endsWith('/rpc/t2_men_v1')) return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, azoliklar: [{ kompaniya_id: 17, rol: 'boss', faol: true }], context_kompaniyalar: [{ kompaniya_id: 17, effective_role: 'boss' }] });
    if (url.pathname.endsWith('/rpc/t2_modul_holat_v1')) return Response.json({ ok: true, modullar: [{ kod: 'module.xarid', holat: 'on' }] });
    if (url.pathname.endsWith('/rpc/t2_erp_amal')) { rpc++; return Response.json(body, { status }); }
    if (url.pathname.startsWith('/rest/v1/t2_')) return Response.json([{ id: 9, kompaniya_id: 17 }]);
    throw new Error('Unexpected upstream ' + url.pathname);
  }));
  const token = await imzola({ rol: 'boss' as never, foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 17, rol: 'boss' }] } as never, env.SESSIYA_KALIT);
  const yuk = { amal: 'erp_amal', kompaniya_id: 17, operatsiya: 'zayavka_holat', payload: { id: 9, status: 'procurement', kutilgan_versiya: 1, operation_id: '11111111-1111-4111-8111-111111111111' } };
  const res = await yozish({ request: new Request('https://test/api/sb-yoz', { method: 'POST', headers: { Cookie: 'sess=' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(yuk) }), env } as never);
  return { res, rpc, json: await res.json() as Record<string, unknown> };
}

describe('zayavka_holat: versiya ziddiyati', () => {
  it('PT409 -> 409 CONFLICT «boshqa joyda o‘zgargan», bitta chaqiruv', async () => {
    const { res, rpc, json } = await chaqir(409, { code: 'PT409', message: 'version conflict: expected 1, actual 4' });
    expect(res.status).toBe(409);
    expect(json.code).toBe('CONFLICT');
    expect(String(json.error)).toMatch(/boshqa joyda o‘zgargan/);
    expect(rpc).toBe(1);
  });
});
