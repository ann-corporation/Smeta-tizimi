// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Sess } from '../_shared/auth';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { onRequestPost } from './ombor-buyruq';

// Faqat sintetik ma'lumot.
const env = { SUPABASE_URL: 'https://synthetic.supabase.co', SUPABASE_KEY: 'synthetic-service', SESSIYA_KALIT: 'k'.repeat(32) };
const mk = (perms: string[]): Sess => ({ rol: 'omborchi', exp: Date.now() + 600000, jti: 'synthetic', foydalanuvchi_id: 7,
  kompaniyalar: [{ kompaniya_id: 1, rol: 'omborchi' }], permissionsByCompany: { 1: perms }, explicitDenialsByCompany: { 1: [] } } as unknown as Sess);
const OP = '00000000-0000-4000-8000-000000000001', MANBA = { kelib: 'keyin', hujjat_raqam: 'SF-1' };
const S = (id: number, o: object = {}) => ({ harakat_id: id, narx: 100, nds_holati: 'nds_siz', moslik: 'aniq', ...o });
const post = (o: Record<string, unknown>, sess: Sess = mk(['warehouse.write', 'warehouse.read'])) => onRequestPost({
  request: new Request('https://smeta.example/api/ombor-buyruq', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ amal: 'narx_paket', kompaniya_id: 1, operation_id: OP, manba: MANBA, qatorlar: [S(1)], ...o }) }),
  env, data: { roleAuthority: structuredClone(sess) } } as never);

let rpclar: { nom: string; body: Record<string, unknown> }[]; let rpcYoq: boolean;
beforeEach(() => {
  rpclar = []; rpcYoq = false;
  vi.stubGlobal('fetch', vi.fn(async (url: unknown, init?: RequestInit) => {
    rpclar.push({ nom: /\/rpc\/([a-z0-9_]+)/.exec(String(url))?.[1] ?? String(url), body: JSON.parse(String(init?.body ?? '{}')) });
    return rpcYoq ? Response.json({ code: 'PGRST202' }, { status: 404 }) : Response.json({ ok: true, yozildi: 1, hujjat: 0, takror: 0, otkazildi: [] });
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vakolatKeshTozala(); });
const kod = async (o: Record<string, unknown>, sess?: Sess) => { const r = await post(o, sess); return [r.status, (await r.json() as { code: string }).code]; };

it('yagona kirish: aktor sessiyadan, manba va qatorlar o\'zgarmay bitta RPC ga ketadi', async () => {
  expect((await post({ p_actor_id: 99 })).status).toBe(200);
  expect(rpclar).toEqual([{ nom: 't2_haqiqiy_narx_yoz_v1', body: { p_actor_id: 7, p_kompaniya_id: 1, p_operation_id: OP, p_manba: MANBA, p_qatorlar: [S(1)] } }]);
});
it('ruxsat va shakl: baza chaqirilmaydi; QQS holati tanlanmagan narx rad', async () => {
  expect((await post({}, mk(['warehouse.read']))).status).toBe(403); expect((await post({ kompaniya_id: 2 })).status).toBe(403);
  expect(await kod({ operation_id: 'x' })).toEqual([400, 'OPERATION_ID_REQUIRED']);
  for (const o of [{ qatorlar: [] }, { qatorlar: 'x' }, { manba: null }, { manba: [] }, { qatorlar: Array.from({ length: 201 }, (_, i) => S(i + 1)) }]) expect(await kod(o)).toEqual([400, 'INVALID_INPUT']);
  for (const q of [[null], [S(1, { nds_holati: undefined })]]) expect(await kod({ qatorlar: q })).toEqual([400, 'NDS_REQUIRED']);
  expect(rpclar).toEqual([]);
});
it('migratsiya yo\'q — 501, chetlab o\'tuvchi eski yo\'l yo\'q', async () => {
  rpcYoq = true; expect(await kod({})).toEqual([501, 'MIGRATSIYA_YOQ']); expect(rpclar).toHaveLength(1);
});
