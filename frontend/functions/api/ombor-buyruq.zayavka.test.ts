// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Sess } from '../_shared/auth';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { onRequestPost } from './ombor-buyruq';

/** Omborchi «Keldi»: kirim so'rovga o'z ruxsati bilan tushadi (avval kompaniya egasi ruxsatini talab qiladigan erp_amal chaqirilardi). Faqat sintetik ma'lumot. */
const env = { SUPABASE_URL: 'https://synthetic.supabase.co', SUPABASE_KEY: 'synthetic-service', SESSIYA_KALIT: 'k'.repeat(32) };
const mk = (perms: string[]): Sess => ({ rol: 'omborchi', exp: Date.now() + 600000, jti: 'synthetic', foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 1, rol: 'omborchi' }],
  permissionsByCompany: { 1: perms }, explicitDenialsByCompany: { 1: [] } } as unknown as Sess);
const post = (body: unknown, perms = ['warehouse.write', 'warehouse.read']) => onRequestPost({
  request: new Request('https://smeta.example/api/ombor-buyruq', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), env, data: { roleAuthority: mk(perms) } } as never);
let rpc: Array<{ nom: string; body: Record<string, unknown> }>; let status = 200; let javob: unknown;
beforeEach(() => {
  rpc = []; status = 200; javob = { ok: true, status: 'delivered', delivered_qty: 10 };
  vi.stubGlobal('fetch', vi.fn(async (u: unknown, i?: RequestInit) => { rpc.push({ nom: String(u).split('/').pop()!, body: JSON.parse(String(i?.body ?? '{}')) }); return Response.json(javob, { status }); }));
});
afterEach(() => { vi.unstubAllGlobals(); vakolatKeshTozala(); });
const KELDI = { amal: 'zayavka_keldi', kompaniya_id: 1, sklad_id: 9, harakat_id: 77, zayavka_id: 5, miqdor: 999, p_actor_id: 1 };

it('omborchi: faqat yozuv va so‘rov raqami ketadi, aktor sessiyadan', async () => {
  const r = await post(KELDI); expect(await r.json()).toMatchObject({ ok: true, status: 'delivered' });
  expect(rpc).toEqual([{ nom: 't2_ombor_zayavka_keldi_v1', body: { p_actor_id: 7, p_kompaniya_id: 1, p_sklad_id: 9, p_harakat_id: 77, p_zayavka_id: 5 } }]);
});
it('faqat o‘qiydigan va begona kompaniya — 403, bazaga chaqiruv yo‘q', async () => {
  expect((await post(KELDI, ['warehouse.read'])).status).toBe(403); expect((await post({ ...KELDI, kompaniya_id: 2 })).status).toBe(403); expect(rpc).toHaveLength(0);
});
it('migratsiya qo‘llanmagan — MIGRATSIYA_YOQ; qaytarish eski funksiyada qoladi', async () => {
  status = 404; javob = { code: 'PGRST202' }; const r = await post(KELDI); expect(r.status).toBe(501); expect(await r.json()).toMatchObject({ ok: false, code: 'MIGRATSIYA_YOQ' });
  status = 200; javob = { ok: true, status: 'ordered' }; await post({ ...KELDI, amal: 'zayavka_qaytar' }); expect(rpc.at(-1)!.nom).toBe('t2_ombor_zayavka_qaytar_v1');
});
