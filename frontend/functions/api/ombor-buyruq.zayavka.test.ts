// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Sess } from '../_shared/auth';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { onRequestPost } from './ombor-buyruq';

// Faqat sintetik ma'lumot.
const env = { SUPABASE_URL: 'https://synthetic.supabase.co', SUPABASE_KEY: 'synthetic-service', SESSIYA_KALIT: 'k'.repeat(32) };
const mk = (perms: string[]): Sess => ({ rol: 'omborchi', exp: Date.now() + 600000, jti: 'synthetic', foydalanuvchi_id: 7,
  kompaniyalar: [{ kompaniya_id: 1, rol: 'omborchi' }], permissionsByCompany: { 1: perms }, explicitDenialsByCompany: { 1: [] } } as unknown as Sess);
const OP = '00000000-0000-4000-8000-000000000001';
const BER = { amal: 'zayavka_ber', zayavka_id: 4, nomi: 'Sement', birligi: 'tn', miqdor: '2,5', operation_id: OP };
const post = (tana: Record<string, unknown>, sess: Sess = mk(['warehouse.write'])) => onRequestPost({
  request: new Request('https://smeta.example/api/ombor-buyruq', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kompaniya_id: 1, sklad_id: 3, ...tana }) }),
  env, data: { roleAuthority: structuredClone(sess) } } as never);
let rpclar: { nom: string; body: Record<string, unknown> }[]; let javob: () => Response;
beforeEach(() => {
  rpclar = []; javob = () => Response.json({ ok: true });
  vi.stubGlobal('fetch', vi.fn(async (url: unknown, init?: RequestInit) => { rpclar.push({ nom: /\/rpc\/([a-z0-9_]+)/.exec(String(url))?.[1] ?? String(url), body: JSON.parse(String(init?.body ?? '{}')) }); return javob(); }));
});
afterEach(() => { vi.unstubAllGlobals(); vakolatKeshTozala(); });
const baza = { p_actor_id: 7, p_kompaniya_id: 1, p_sklad_id: 3 };

it('uch amal — uch RPC; aktor sessiyadan, mijoz yuborgan obyekt o‘tmaydi', async () => {
  for (const x of [{ amal: 'zayavkalar', p_actor_id: 99 }, { ...BER, obyekt_id: 5 }, { amal: 'hujjat_bogla', document_id: 8, harakatlar: [1, 2] }]) expect((await post(x)).status).toBe(200);
  expect(rpclar).toEqual([
    { nom: 't2_ombor_zayavka_navbat_v1', body: baza },
    { nom: 't2_ombor_zayavka_berdim_v1', body: { ...baza, p_zayavka_id: 4, p_nomi: 'Sement', p_birligi: 'tn', p_miqdor: 2.5, p_qabul_qiluvchi: null, p_operation_id: OP } },
    { nom: 't2_ombor_kirim_hujjat_v1', body: { ...baza, p_document_id: 8, p_harakatlar: [1, 2] } },
  ]);
});
it('faqat ko‘rish huquqi yoki noto‘g‘ri shakl — baza chaqirilmaydi', async () => {
  for (const x of [{ amal: 'zayavkalar' }, BER, { amal: 'hujjat_bogla', document_id: 8, harakatlar: [1] }]) expect((await post(x, mk(['warehouse.read']))).status).toBe(403);
  for (const x of [{ ...BER, miqdor: 0 }, { ...BER, nomi: ' ' }, { ...BER, operation_id: 'x' }, { ...BER, zayavka_id: null }, { amal: 'hujjat_bogla', document_id: 8, harakatlar: [] }, { amal: 'hujjat_bogla', document_id: 8, harakatlar: ['x'] }]) expect((await post(x)).status).toBe(400);
  expect(rpclar).toEqual([]);
});
it('migratsiya yo‘q — 501; bazadagi rad sababi o‘tadi', async () => {
  javob = () => Response.json({ code: 'PGRST202' }, { status: 404 }); expect((await post(BER)).status).toBe(501); expect((await post({ amal: 'zayavkalar' })).status).toBe(501);
  javob = () => Response.json({ ok: false, code: 'QOLDIQ_YETMAYDI', qoldiq: 1 }); const r = await post(BER); expect([r.status, (await r.json() as { code: string }).code]).toEqual([409, 'QOLDIQ_YETMAYDI']);
});
