// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Sess } from '../_shared/auth';
import { onRequestPost } from './ombor-buyruq';

// Faqat sintetik ma'lumot.
const env = { SUPABASE_URL: 'https://synthetic.supabase.co', SUPABASE_KEY: 'synthetic-service', SESSIYA_KALIT: 'k'.repeat(32) };
const mk = (perms: string[]): Sess => ({ rol: 'omborchi', exp: Date.now() + 600000, jti: 'synthetic', foydalanuvchi_id: 7,
  kompaniyalar: [{ kompaniya_id: 1, rol: 'omborchi' }], permissionsByCompany: { 1: perms }, explicitDenialsByCompany: { 1: [] } } as unknown as Sess);
const post = (body: unknown, perms = ['warehouse.write']) => onRequestPost({
  request: new Request('https://smeta.example/api/ombor-buyruq', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), env, data: { roleAuthority: structuredClone(mk(perms)) } } as never);
const op = '11111111-1111-4111-8111-111111111111';
const BELGI = { amal: 'kirim_egasi', kompaniya_id: 1, obyekt_id: 5, harakat_ids: [10, 11], egasi: 'buyurtmachi', operation_id: op };
const KIRIM = { amal: 'yoz', kompaniya_id: 1, sklad_id: 9, operatsiya: 'prixod', nomi: 'Sinov sement', birligi: 't', miqdor: '4', operation_id: op, egasi_obyekt_id: 5 };
let chaqiruv: Array<[string, Record<string, unknown>]>, yoq = false;
beforeEach(() => { chaqiruv = []; yoq = false; vi.stubGlobal('fetch', vi.fn(async (url: unknown, init?: RequestInit) => {
  const nom = /\/rpc\/([a-z0-9_]+)/.exec(String(url))?.[1]; if (!nom) return Response.json([]);
  chaqiruv.push([nom, JSON.parse(String(init?.body ?? '{}'))]); return yoq ? Response.json({ code: 'PGRST202' }, { status: 404 }) : Response.json({ ok: true, harakat_id: 55 }); })); });
afterEach(() => vi.unstubAllGlobals());
const yozdi = () => chaqiruv.filter(([n]) => /egasi|prixod|buyurtmachi/.test(n)).map(([n]) => n);

describe('kirim egasi: buyurtmachi bergan material', () => {
  it('belgilash: aktor sessiyadan, obyekt va kirimlar o‘zidek', async () => {
    expect((await post({ ...BELGI, aktor: 99 })).status).toBe(200);
    expect(chaqiruv.find(([n]) => n === 't2_ombor_kirim_egasi_yoz_v1')?.[1]).toMatchObject({ p_actor_id: 7, p_kompaniya_id: 1, p_obyekt_id: 5, p_harakat_ids: [10, 11], p_egasi: 'buyurtmachi', p_operation_id: op });
  });
  it.each([[['warehouse.read']], [['document.write', 'fakt.read']]])('%j yetmaydi: bazaga bormaydi', async (perms) => {
    expect((await post(BELGI, perms)).status).toBe(403); expect((await post(KIRIM, perms)).status).toBe(403); expect(yozdi()).toEqual([]);
  });
  it('project.write belgilay oladi', async () => { expect((await post(BELGI, ['project.write'])).status).toBe(200); });
  it.each([{ harakat_ids: [] }, { harakat_ids: ['x'] }, { harakat_ids: Array.from({ length: 201 }, (_, i) => i + 1) }, { egasi: 'kimdir' }, { obyekt_id: null }, { operation_id: 'x' }])('shakl xatosi %j → 400', async (x) => {
    expect((await post({ ...BELGI, ...x })).status).toBe(400); expect(yozdi()).toEqual([]);
  });
  it('yangi kirim: belgi bilan BITTA RPC, narxli bo‘lsa rad', async () => {
    expect((await post(KIRIM)).status).toBe(200); expect(yozdi()).toEqual(['t2_ombor_prixod_buyurtmachi_v1']);
    expect(chaqiruv[0][1]).toMatchObject({ p_egasi_obyekt_id: 5, p_actor_id: 7 });
    chaqiruv = []; expect((await post({ ...KIRIM, narx: '10', nds_holati: 'nds_siz' })).status).toBe(400); expect(yozdi()).toEqual([]);
  });
  it('server yangilanmagan: oddiy kirimga tushib ketmaydi, aniq aytiladi', async () => {
    yoq = true; expect(await (await post(KIRIM)).json()).toMatchObject({ ok: false, code: 'MIGRATSIYA_YOQ' }); expect(yozdi()).toEqual(['t2_ombor_prixod_buyurtmachi_v1']);
    expect(await (await post(BELGI)).json()).toMatchObject({ ok: false, code: 'MIGRATSIYA_YOQ' });
  });
});
