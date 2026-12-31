// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Sess } from '../_shared/auth';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { asbobFiltr, asbobYozuv } from '../_shared/ombor-asbob';
import { onRequestPost } from './ombor-buyruq';

// Faqat sintetik ma'lumot.
const env = { SUPABASE_URL: 'https://synthetic.supabase.co', SUPABASE_KEY: 'synthetic-service', SESSIYA_KALIT: 'k'.repeat(32) };
const mk = (perms: string[]): Sess => ({ rol: 'omborchi', exp: Date.now() + 600000, jti: 'synthetic', foydalanuvchi_id: 7,
  kompaniyalar: [{ kompaniya_id: 1, rol: 'omborchi' }], permissionsByCompany: { 1: perms }, explicitDenialsByCompany: { 1: [] } } as unknown as Sess);
const OP = '00000000-0000-4000-8000-000000000001';
const post = (tana: Record<string, unknown>, sess: Sess | null = mk(['warehouse.write', 'warehouse.read'])) => onRequestPost({
  request: new Request('https://smeta.example/api/ombor-buyruq', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kompaniya_id: 1, sklad_id: 9, ...tana }) }),
  env, data: sess ? { roleAuthority: structuredClone(sess) } : {} } as never);
const BERISH = { amal: 'asbob_yoz', harakat: 'berish', operation_id: OP, yuk: { kadr_id: 3, obyekt_id: 8, sana: '2026-12-01', qaytarish_muddati: '2026-12-10', qatorlar: [{ asbob_id: 5 }, { asbob_id: 6, soni: 20 }] } };

let rpclar: { nom: string; body: Record<string, unknown> }[]; let javob: () => Response;
beforeEach(() => {
  rpclar = []; javob = () => Response.json({ ok: true, qatorlar: [] });
  vi.stubGlobal('fetch', vi.fn(async (url: unknown, init?: RequestInit) => { rpclar.push({ nom: /\/rpc\/([a-z0-9_]+)/.exec(String(url))?.[1] ?? String(url), body: JSON.parse(String(init?.body ?? '{}')) }); return javob(); }));
});
afterEach(() => { vi.unstubAllGlobals(); vakolatKeshTozala(); });

it('har amal o‘z RPC siga boradi; aktor faqat sessiyadan', async () => {
  const oquvchi = mk(['warehouse.read']);
  expect((await post({ amal: 'asbob_royxat', p_actor_id: 99, filtr: { qidir: 'drel', joy: 'kadr', kategoriya: 'x', begona: 1 }, limit: 20 }, oquvchi)).status).toBe(200);
  expect((await post({ amal: 'asbob_kimda' }, oquvchi)).status).toBe(200);
  expect((await post({ amal: 'asbob_tarix', asbob_id: 5 }, oquvchi)).status).toBe(200);
  expect((await post({ amal: 'asbob_tarix', operatsiya_id: 12 }, oquvchi)).status).toBe(200);
  expect((await post(BERISH)).status).toBe(200);
  const baza = { p_actor_id: 7, p_kompaniya_id: 1, p_sklad_id: 9 };
  expect(rpclar).toEqual([
    { nom: 't2_ombor_asbob_royxat_v1', body: { ...baza, p_filtr: { qidir: 'drel', joy: 'kadr' }, p_limit: 20, p_offset: 0 } },
    { nom: 't2_ombor_asbob_kimda_v1', body: baza },
    { nom: 't2_ombor_asbob_tarix_v1', body: { ...baza, p_asbob_id: 5, p_operatsiya_id: null, p_limit: 50, p_offset: 0 } },
    { nom: 't2_ombor_asbob_tarix_v1', body: { ...baza, p_asbob_id: null, p_operatsiya_id: 12, p_limit: 50, p_offset: 0 } },
    { nom: 't2_ombor_asbob_yoz_v1', body: { ...baza, p_amal: 'berish', p_yuk: BERISH.yuk, p_operation_id: OP } },
  ]);
});
it('bitta xodim qo‘lidagilar — ombor tanlanmaydi, HR (hr.read) ham o‘qiydi; document.read ning o‘zi yetmaydi', async () => {
  expect((await post({ amal: 'asbob_kadr', kadr_id: 3, sklad_id: undefined }, mk(['document.read', 'hr.read']))).status).toBe(200);
  expect(rpclar).toEqual([{ nom: 't2_ombor_asbob_kadr_v1', body: { p_actor_id: 7, p_kompaniya_id: 1, p_kadr_id: 3 } }]);
  expect((await post({ amal: 'asbob_kadr', kadr_id: 'x' })).status).toBe(400);
  expect((await post({ amal: 'asbob_kadr', kadr_id: 3 }, mk(['financial.read']))).status).toBe(403);
  expect((await post({ amal: 'asbob_kadr', kadr_id: 3 }, mk(['document.read']))).status).toBe(403);
  expect((await post({ amal: 'asbob_kadr', kadr_id: 3, kompaniya_id: 2 })).status).toBe(403);
  expect(rpclar.length).toBe(1);
});
it('anonim, ko‘ruvchi, begona kompaniya, omborsiz, operation_id siz — baza chaqirilmaydi', async () => {
  expect((await post(BERISH, null)).status).toBe(401); expect((await post(BERISH, mk(['warehouse.read', 'document.read']))).status).toBe(403);
  expect((await post(BERISH, mk(['document.read', 'document.write', 'warehouse.read']))).status).toBe(403); // hujjat yozish asbob berish emas
  expect((await post({ ...BERISH, kompaniya_id: 2 })).status).toBe(403); expect((await post({ ...BERISH, sklad_id: null })).status).toBe(400);
  expect((await post({ ...BERISH, operation_id: 'x' })).status).toBe(400); expect((await post({ ...BERISH, harakat: 'yoq' })).status).toBe(400);
  expect((await post({ amal: 'asbob_tarix', asbob_id: "5' or 1=1" })).status).toBe(400);
  expect(rpclar).toEqual([]);
});
it('prorab (warehouse.receive) yozadi', async () => {
  expect((await post(BERISH, mk(['document.read', 'document.write', 'warehouse.read', 'warehouse.receive']))).status).toBe(200);
});
it('noto‘g‘ri shakl rad etiladi', () => {
  const y = BERISH.yuk;
  for (const x of [{ ...y, qatorlar: [] }, { ...y, qatorlar: 'x' }, { ...y, qatorlar: [{ soni: 1 }] }, { ...y, qatorlar: [{ asbob_id: '5' }] }, { ...y, qatorlar: [{ asbob_id: 5, soni: 1.5 }] }, { ...y, qatorlar: [{ asbob_id: 5, holat: 'yaroqli' }] },
    { ...y, qatorlar: Array.from({ length: 201 }, () => ({ asbob_id: 5 })) }, { ...y, sana: '2026-02-30' }, { ...y, sana: '01.12.2026' }, { ...y, kadr_id: undefined }, { ...y, narx: 100 }, null, []]) expect(asbobYozuv('berish', x), JSON.stringify(x)).toBeNull();
  expect(asbobYozuv('constructor', y)).toBeNull(); expect(asbobYozuv('storno', { harakat_id: 5 })).toBeNull(); expect(asbobYozuv('storno', { harakat_id: 5, sabab: 'Xato', qatorlar: [] })).toBeNull();
  expect(asbobYozuv('qosh', { nom: 'Drel', hisob_turi: 'dona', kategoriya: 'elektr.kabel' })).toBeNull(); expect(asbobYozuv('qosh', { nom: 'Drel', hisob_turi: 'boshqa' })).toBeNull();
  expect(asbobYozuv('chiqarish', { sabab: 'Eskirgan', qatorlar: [{ asbob_id: 5, dan: 'kadr' }] })).toBeNull();
  expect(asbobYozuv('qaytarish', { kadr_id: 3, qatorlar: [{ asbob_id: 5, obyekt_id: null, holat: 'shikastlangan', sabab: 'Singan' }] })).toEqual({ amal: 'qaytarish', yuk: { kadr_id: 3, qatorlar: [{ asbob_id: 5, holat: 'shikastlangan', sabab: 'Singan' }] } });
  expect(asbobYozuv('tahrir', { asbob_id: 5, versiya: 1, inv_raqam: '', qiyoslash_muddat: '' })).toEqual({ amal: 'tahrir', yuk: { asbob_id: 5, versiya: 1, inv_raqam: '', qiyoslash_muddat: '' } }); // bo'sh matn - maydonni tozalash
  expect(asbobFiltr({ belgi: 'kechikkan', joy: "x'", qidir: '' })).toEqual({ belgi: 'kechikkan' });
});
it('migratsiya yo‘q — 501; bazadagi rad sababi tafsiloti bilan o‘tadi', async () => {
  javob = () => Response.json({ code: 'PGRST202' }, { status: 404 });
  for (const x of [BERISH, { amal: 'asbob_royxat' }, { amal: 'asbob_kadr', kadr_id: 3 }]) { const r = await post(x); expect([r.status, (await r.json() as { code: string }).code]).toEqual([501, 'MIGRATSIYA_YOQ']); }
  javob = () => Response.json({ ok: false, code: 'QIYOSLASH_OTGAN', nom: 'Nivelir', muddat: '2026-11-01' });
  const r = await post(BERISH); expect(r.status).toBe(409); expect(await r.json()).toMatchObject({ code: 'QIYOSLASH_OTGAN', nom: 'Nivelir' });
});
