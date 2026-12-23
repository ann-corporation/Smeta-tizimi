import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost as kesh } from '../api/kesh';
import { MOBIL_PATH } from '../api/mobil/bff';
import { soroIlovasi } from '../../src/lib/ilova/ilovalar';
import { imzola } from './auth';
import { otaKeshTozala } from './ota-kesh';
import { dataPermission } from './permission-policy';
import { vakolatKeshTozala } from './role-authority';
import { keshArgs, keshAsl, keshFunksiyaYoqmi, keshRpcmi, type KeshRpc } from './kesh-rpc';

const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'test-key', SESSIYA_KALIT: 'k'.repeat(32) };
afterEach(() => { vi.unstubAllGlobals(); otaKeshTozala(); vakolatKeshTozala(); });
const T = 't2_kesh_pul_taminot_v1', M = 't2_kesh_pul_taminot_material_v1', Y = 't2_kesh_pul_yopilgan_narx_v1', F = 't2_kesh_pul_f2_narx_v1';
const QATOR = { ref: 5, nomi: 'Sement', birligi: 'tn', hajm: 2, narx: 10, tur: 'rs', kat: 'МАТ' };

async function chaqir(body: unknown, upstream: Response) {
  const rpc: { nom: string; body: unknown }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
    const url = new URL(String(raw));
    if (url.pathname.endsWith('/rpc/t2_men_v1')) return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, azoliklar: [{ kompaniya_id: 17, rol: 'boss', faol: true }], context_kompaniyalar: [{ kompaniya_id: 17, effective_role: 'boss' }] });
    if (url.pathname.endsWith('/rpc/t2_modul_holat_v1')) return Response.json({ ok: true, modullar: [] });
    rpc.push({ nom: url.pathname.split('/').pop()!, body: JSON.parse(String(init?.body ?? '{}')) });
    return upstream;
  }));
  const token = await imzola({ rol: 'boss' as never, foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 17, rol: 'boss' }] }, env.SESSIYA_KALIT);
  const res = await kesh({ request: new Request('https://test/api/kesh', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: 'sess=' + token }, body: JSON.stringify(body) }), env } as never);
  return { res, rpc };
}

describe('/api/kesh: ta’minot nazorati va F-2 narx signali', () => {
  it.each([[T, 't2_sklad_harakat'], [M, 't2_sklad_harakat'], [Y, 't2_akt'], [F, 't2_narx_kuzatuv']] as [KeshRpc, string][])('%s: darvoza qarori sahifa ilgari o‘qigan %s bilan bir xil', (n, jadval) => {
    expect(keshRpcmi(n)).toBe(true); expect(keshAsl(n)).toBe(jadval);
    expect(dataPermission(keshAsl(n), false)).toBe({ t2_sklad_harakat: 'document.read', t2_akt: 'f2.read', t2_narx_kuzatuv: 'narx.read' }[jadval]);
    expect(soroIlovasi(keshAsl(n))).toBe(soroIlovasi(jadval)); expect(keshArgs(n, {}).ok).toBe(false); expect(keshFunksiyaYoqmi(n, 404, 'PGRST202')).toBe(true);
  });
  it.each([[T, {}, {}], [T, { davr: 'hammasi', obyekt_id: 5, limit: 30 }, { p_davr: 'hammasi', p_obyekt_id: 5, p_limit: 30 }],
    [M, { kalit: 'sement|tn', katalog: [{ narx: 5, chorak: '2026-Q3', begona: 1 }] }, { p_kalit: 'sement|tn', p_katalog: [{ narx: 5, chorak: '2026-Q3' }] }],
    [Y, { obyekt_id: 5 }, { p_obyekt_id: 5 }], [F, { akt_id: 9 }, { p_akt_id: 9 }], [F, { oy: '2026-12-01', qatorlar: [{ ...QATOR, begona: 'x' }] }, { p_oy: '2026-12', p_qatorlar: [QATOR] }]])('%s %j: actor sessiyadan, faqat tekshirilgan argumentlar', async (n, qosh, kutilgan) => {
    const { res, rpc } = await chaqir({ rpc: n, kompaniya_id: 17, p_actor_id: 999, ...qosh }, Response.json({ ok: true }));
    expect(res.status).toBe(200); expect(rpc).toEqual([{ nom: n, body: { p_kompaniya_id: 17, ...kutilgan, p_actor_id: 7 } }]);
  });
  it('noto‘g‘ri argument bazaga yetmaydi', () => {
    const rad = (n: KeshRpc, b: Record<string, unknown>) => expect(keshArgs(n, { kompaniya_id: 17, ...b })).toMatchObject({ ok: false });
    for (const davr of ['5', 12, ['12']]) rad(T, { davr }); for (const limit of [0, -1, 1.5, 5001]) rad(T, { limit }); rad(T, { obyekt_id: 'x' });
    rad(M, {}); rad(M, { kalit: '' }); rad(M, { kalit: 'x'.repeat(1001) });
    for (const katalog of ['x', [{ narx: 0, chorak: '2026-Q1' }], [{ narx: 1, chorak: '2026-Q5' }], [null]]) rad(M, { kalit: 'a|b', katalog });
    rad(F, {}); rad(F, { akt_id: -1 }); rad(F, { oy: '2026-12' }); rad(F, { oy: '2026-12', qatorlar: [] }); rad(F, { oy: 'x', qatorlar: [QATOR] });
    for (const q of [{ ref: 0 }, { nomi: null }, { hajm: '2' }, { narx: '10' }, { birligi: 5 }, { hajm: null }]) rad(F, { oy: '2026-12', qatorlar: [{ ...QATOR, ...q }] });
    expect(keshArgs(F, { kompaniya_id: 17, oy: '2026-12', qatorlar: [{ ...QATOR, narx: null }] })).toMatchObject({ ok: true });
  });
  it.each([[T, {}], [M, { kalit: 'a|b' }], [Y, {}], [F, { akt_id: 9 }]] as [KeshRpc, object][])('%s: begona kompaniya RPC ga yetmaydi; funksiya yo‘q — FUNKSIYA_YOQ; ichki xato matni chiqmaydi', async (n, qosh) => {
    const a = await chaqir({ rpc: n, kompaniya_id: 99, ...qosh }, Response.json({ ok: true })); expect(a.res.status).toBe(403); expect(a.rpc).toHaveLength(0);
    const b = await chaqir({ rpc: n, kompaniya_id: 17, ...qosh }, new Response('{"code":"PGRST202"}', { status: 404 })); expect(b.res.status).toBe(501); expect(await b.res.json()).toMatchObject({ code: 'FUNKSIYA_YOQ' });
    const c = await chaqir({ rpc: n, kompaniya_id: 17, ...qosh }, new Response('maxfiy', { status: 500 })); expect(c.res.status).toBe(502); expect(JSON.stringify(await c.res.json())).not.toContain('maxfiy');
  });
  it('ilova shlyuzida shu yagona yo‘l ochiq', () => expect(MOBIL_PATH.test('/api/kesh')).toBe(true));
});
