// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Sess } from '../_shared/auth';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { keshArgs, keshAsl, keshFunksiyaYoqmi, keshRpcmi } from '../_shared/kesh-rpc';
import { dataPermission } from '../_shared/permission-policy';
import { onRequestPost } from './ombor-buyruq';

// Faqat sintetik ma'lumot.
const env = { SUPABASE_URL: 'https://synthetic.supabase.co', SUPABASE_KEY: 'synthetic-service', SESSIYA_KALIT: 'k'.repeat(32) };
const mk = (perms: string[]): Sess => ({ rol: 'omborchi', exp: Date.now() + 600000, jti: 'synthetic', foydalanuvchi_id: 7,
  kompaniyalar: [{ kompaniya_id: 1, rol: 'omborchi' }], permissionsByCompany: { 1: perms }, explicitDenialsByCompany: { 1: [] } } as unknown as Sess);
const OP = '00000000-0000-4000-8000-000000000001';
const Q = [{ nomi: 'Beton', birligi: 'm3', miqdor: '2.5' }];
const YOZ = { amal: 'kochirish_yoz', beruvchi_obyekt_id: 1, qabul_obyekt_id: 2, sana: '2026-12-01', sabab: 'Kerak', qatorlar: Q, operation_id: OP };
const post = (tana: Record<string, unknown>, sess: Sess = mk(['warehouse.write'])) => onRequestPost({
  request: new Request('https://smeta.example/api/ombor-buyruq', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kompaniya_id: 1, ...tana }) }),
  env, data: { roleAuthority: structuredClone(sess) } } as never);

let rpclar: { nom: string; body: Record<string, unknown> }[]; let javob: () => Response;
beforeEach(() => {
  rpclar = []; javob = () => Response.json({ ok: true, raqam: 1, qatorlar: [] });
  vi.stubGlobal('fetch', vi.fn(async (url: unknown, init?: RequestInit) => { rpclar.push({ nom: /\/rpc\/([a-z0-9_]+)/.exec(String(url))?.[1] ?? String(url), body: JSON.parse(String(init?.body ?? '{}')) }); return javob(); }));
});
afterEach(() => { vi.unstubAllGlobals(); vakolatKeshTozala(); });

it('aktor sessiyadan; uch amal — uch RPC', async () => {
  expect((await post({ amal: 'kochirish_royxat', p_actor_id: 99 }, mk(['warehouse.read']))).status).toBe(200);
  expect((await post(YOZ)).status).toBe(200); expect((await post({ amal: 'kochirish_bekor', kochirish_id: 5, sabab: 'Xato' })).status).toBe(200);
  expect(rpclar).toEqual([
    { nom: 't2_sklad_kochirish_royxat_v1', body: { p_actor_id: 7, p_kompaniya_id: 1, p_limit: 50 } },
    { nom: 't2_sklad_kochirish_yoz_v1', body: { p_actor_id: 7, p_kompaniya_id: 1, p_beruvchi_obyekt_id: 1, p_qabul_obyekt_id: 2, p_sana: '2026-12-01', p_qatorlar: Q, p_sabab: 'Kerak', p_operation_id: OP } },
    { nom: 't2_sklad_kochirish_bekor_v1', body: { p_actor_id: 7, p_kompaniya_id: 1, p_kochirish_id: 5, p_sabab: 'Xato' } },
  ]);
});
it('ko‘rish huquqi, begona kompaniya va noto‘g‘ri shakl — baza chaqirilmaydi', async () => {
  expect((await post(YOZ, mk(['warehouse.read']))).status).toBe(403); expect((await post({ ...YOZ, kompaniya_id: 2 })).status).toBe(403);
  for (const x of [{ qatorlar: [] }, { qatorlar: 'x' }, { sana: '01.12.2026' }, { qabul_obyekt_id: null }, { operation_id: 'x' }, { sabab: 1 }]) expect((await post({ ...YOZ, ...x })).status).toBe(400);
  expect((await post({ amal: 'kochirish_bekor', kochirish_id: 5 })).status).toBe(400); expect(rpclar).toEqual([]);
});
it('migratsiya yo‘q — 501; bazadagi rad sababi o‘tadi', async () => {
  javob = () => Response.json({ code: 'PGRST202' }, { status: 404 }); const r = await post(YOZ); expect([r.status, (await r.json() as { code: string }).code]).toEqual([501, 'MIGRATSIYA_YOQ']);
  javob = () => Response.json({ ok: false, code: 'QOLDIQ_YETMAYDI', yetmaydi: [{ nomi: 'Beton', kerak: 9, bor: 1 }] }); const x = await post(YOZ); expect(x.status).toBe(409); expect(await x.json()).toMatchObject({ code: 'QOLDIQ_YETMAYDI', yetmaydi: [{ bor: 1 }] });
});
it.each(['t2_kesh_pul_uch_foyda_v1', 't2_kesh_pul_davr_tekshir_v1'] as const)('/api/kesh: %s moliya darvozasi bilan', (n) => {
  expect(keshRpcmi(n)).toBe(true); expect(dataPermission(keshAsl(n), false)).toBe('financial.read'); expect(keshArgs(n, {}).ok).toBe(false); expect(keshFunksiyaYoqmi(n, 404, 'PGRST202')).toBe(true);
});
it('oy: faqat YYYY-MM, oy boshiga keltiriladi', () => {
  expect(keshArgs('t2_kesh_pul_davr_tekshir_v1', { kompaniya_id: 1, oy: '2026-11' })).toEqual({ ok: true, args: { p_kompaniya_id: 1, p_oy: '2026-11-01' }, kompaniyaId: 1 });
  for (const oy of [undefined, '11.2026', "2026-11'--", 202611]) expect(keshArgs('t2_kesh_pul_davr_tekshir_v1', { kompaniya_id: 1, oy }).ok).toBe(false);
});
