// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Sess } from '../_shared/auth';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { narxDinamikaRuxsatiBormi } from '../_shared/narx-dinamika-ruxsat';
import { requestPermission, SCOPED_APIS } from '../_shared/permission-policy';
import { onRequestPost } from './narx-dinamika';

// Faqat sintetik ma'lumot: haqiqiy summa, nom, INN yo'q.
const env = { SUPABASE_URL: 'https://synthetic.supabase.co', SUPABASE_KEY: 'synthetic-service', SESSIYA_KALIT: 'k'.repeat(32) };
const mk = (perms: string[], denials: string[] = [], kompaniyalar = [{ kompaniya_id: 1, rol: 'rahbar' }]): Sess => ({ rol: 'rahbar', exp: Date.now() + 600000, jti: 'synthetic', foydalanuvchi_id: 7,
  kompaniyalar, permissionsByCompany: { 1: perms, 2: perms }, explicitDenialsByCompany: { 1: denials } } as unknown as Sess);
const OQISH = ['company.read', 'smeta.read', 'f2.read', 'narx.read'];
const TOLIQ = mk(OQISH);
const RAHBAR = mk([...OQISH, 'financial.read']);
const post = (body: unknown, sess: Sess | null = TOLIQ, headers: Record<string, string> = {}) => onRequestPost({
  request: new Request('https://smeta.example/api/narx-dinamika', { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify({ kompaniya_id: 1, ...(body as object) }) }),
  env, data: sess ? { roleAuthority: structuredClone(sess) } : {},
} as never);

type Chaqiruv = { nom: string; body: Record<string, any> };
let ch: Chaqiruv[]; let rpcJavob: { status: number; body: unknown };
beforeEach(() => {
  ch = []; rpcJavob = { status: 200, body: { ok: true, kesh: 'toza' } };
  vi.stubGlobal('fetch', vi.fn(async (url: unknown, init?: RequestInit) => {
    const u = String(url); const nom = /\/rpc\/([a-z0-9_]+)/.exec(u)?.[1];
    if (nom) { ch.push({ nom, body: JSON.parse(String(init?.body ?? '{}')) }); return Response.json(rpcJavob.body, { status: rpcJavob.status }); }
    // tenant tekshiruvi: faqat (id=5, kompaniya=1) mavjud
    if (u.includes('/rest/v1/t2_obyekt?')) return Response.json(u.includes('kompaniya_id=eq.1') && u.includes('id=eq.5') ? [{ id: 5 }] : []);
    return Response.json([]);
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vakolatKeshTozala(); });

it('anonim 401; begona kompaniya 403 (hech narsa chaqirilmaydi); actor_id va cross-site rad', async () => {
  expect((await post({ amal: 'oqish', obyekt_id: 5 }, null)).status).toBe(401);
  const r = await onRequestPost({ request: new Request('https://smeta.example/api/narx-dinamika', { method: 'POST', body: JSON.stringify({ amal: 'oqish', obyekt_id: 5, kompaniya_id: 2 }) }), env, data: { roleAuthority: structuredClone(TOLIQ) } } as never);
  expect(r.status).toBe(403);
  expect((await post({ amal: 'oqish', obyekt_id: 5, actor_id: 99 })).status).toBe(400);
  expect((await post({ amal: 'oqish', obyekt_id: 5 }, TOLIQ, { 'Sec-Fetch-Site': 'cross-site' })).status).toBe(403);
  expect(ch.length).toBe(0);
});

it('kompaniya izolyatsiyasi: begona kompaniya obyekti — bir xil 404, RPC chaqirilmaydi (o‘qish ham, yangilash ham)', async () => {
  const ikki = mk(OQISH, [], [{ kompaniya_id: 1, rol: 'rahbar' }, { kompaniya_id: 2, rol: 'rahbar' }]);
  const r = await onRequestPost({ request: new Request('https://smeta.example/api/narx-dinamika', { method: 'POST', body: JSON.stringify({ amal: 'oqish', obyekt_id: 5, kompaniya_id: 2 }) }), env, data: { roleAuthority: structuredClone(ikki) } } as never);
  expect(r.status).toBe(404); // obyekt 5 — 1-kompaniyaniki
  expect((await post({ amal: 'oqish', obyekt_id: 6 })).status).toBe(404);
  expect((await post({ amal: 'yangila', obyekt_id: 6 })).status).toBe(404);
  expect(ch.length).toBe(0);
});

it('capability: smeta.read+f2.read+narx.read yetarli; birortasi yetmasa yoki aniq rad etilsa 403', async () => {
  for (const kam of OQISH.filter((p) => p !== 'company.read')) {
    expect((await post({ amal: 'oqish', obyekt_id: 5 }, mk(OQISH.filter((p) => p !== kam)))).status).toBe(403);
  }
  expect((await post({ amal: 'oqish', obyekt_id: 5 }, mk(OQISH, ['narx.read']))).status).toBe(403);
  expect((await post({ amal: 'oqish', obyekt_id: 5 }, mk(OQISH, ['narx.dinamika.read']))).status).toBe(403);
  expect((await post({ amal: 'yangila', obyekt_id: 5 }, mk(['smeta.read']))).status).toBe(403);
  expect(ch.length).toBe(0);
  expect((await post({ amal: 'oqish', obyekt_id: 5 })).status).toBe(200);
});

it('ruxsat xaritasi yo‘q — yopiq (503)', async () => {
  const s = { ...TOLIQ, permissionsByCompany: undefined } as unknown as Sess;
  expect((await post({ amal: 'oqish', obyekt_id: 5 }, s)).status).toBe(503);
});

it('oqish: RPC ga aktor sessiyadan, standart sana/limit; kat va limit chegaralanadi', async () => {
  rpcJavob = { status: 200, body: { ok: true, obyekt_id: 5, kesh: 'eskirgan', paket: { ok: true } } };
  const r = await post({ amal: 'oqish', obyekt_id: 5 });
  expect(r.status).toBe(200);
  expect(r.headers.get('Cache-Control')).toBe('no-store');
  expect((await r.json() as any).kesh).toBe('eskirgan');
  expect(ch).toEqual([{ nom: 't2_narx_dinamika_v1', body: { p_kompaniya_id: 1, p_actor_id: 7, p_obyekt_id: 5, p_sana: null, p_kat: null, p_resurs_limit: 50 } }]);
  ch.length = 0;
  await post({ amal: 'oqish', obyekt_id: 5, sana: '2026-12-03', kat: ' МАТ ', resurs_limit: 9999 });
  expect(ch[0].body).toMatchObject({ p_sana: '2026-12-03', p_kat: 'МАТ', p_resurs_limit: 300 });
});

it('sana formati tekshiriladi (SQL ga noto‘g‘ri sana bormaydi)', async () => {
  for (const sana of ['2026-13-40', '03.12.2026', 'bugun', 20261203]) expect((await post({ amal: 'oqish', obyekt_id: 5, sana })).status).toBe(400);
  expect(ch.length).toBe(0);
});

it('yangila: F4 RPC, majbur faqat aniq true; band/yangi natijalari o‘tadi', async () => {
  rpcJavob = { status: 200, body: { ok: true, yangilandi: false, sabab: 'yangi', hisob_sana: '2026-12-03' } };
  const r = await post({ amal: 'yangila', obyekt_id: 5, majbur: 'ha' });
  expect(await r.json()).toMatchObject({ yangilandi: false, sabab: 'yangi' });
  expect(ch[0]).toEqual({ nom: 't2_narx_dinamika_yangila_v1', body: { p_kompaniya_id: 1, p_actor_id: 7, p_obyekt_id: 5, p_sana: null, p_majbur: false, p_baza_sana: null } });
  ch.length = 0;
  await post({ amal: 'yangila', obyekt_id: 5, majbur: true, sana: '2026-12-01' });
  expect(ch[0].body).toMatchObject({ p_majbur: true, p_sana: '2026-12-01' });
});

it('rahbar: financial.read ham kerak; kompaniya yig‘indisi RPC si, aktor sessiyadan', async () => {
  expect((await post({ amal: 'rahbar' }, TOLIQ)).status).toBe(403);
  expect((await post({ amal: 'rahbar' }, mk([...OQISH, 'financial.read'], ['financial.read']))).status).toBe(403);
  expect(ch.length).toBe(0);
  rpcJavob = { status: 200, body: { ok: true, toza_soni: 1, jami: null } };
  expect((await post({ amal: 'rahbar', limit: 5 }, RAHBAR)).status).toBe(200);
  expect(ch).toEqual([{ nom: 't2_narx_dinamika_rahbar_v1', body: { p_kompaniya_id: 1, p_actor_id: 7, p_sana: null, p_limit: 5 } }]);
});

it('RPC xatolari: 42501 -> 403, funksiya yo‘q -> 501, OBYEKT_NOT_FOUND -> 404, boshqa ok:false -> 409, server xatosi -> 502; noma‘lum amal 400', async () => {
  rpcJavob = { status: 403, body: { code: '42501' } };
  expect((await post({ amal: 'oqish', obyekt_id: 5 })).status).toBe(403);
  rpcJavob = { status: 404, body: { code: 'PGRST202' } };
  expect((await post({ amal: 'oqish', obyekt_id: 5 })).status).toBe(501);
  rpcJavob = { status: 200, body: { ok: false, code: 'OBYEKT_NOT_FOUND' } };
  expect((await post({ amal: 'oqish', obyekt_id: 5 })).status).toBe(404);
  rpcJavob = { status: 200, body: { ok: false, code: 'SANA_NOTOGRI' } };
  expect(await (await post({ amal: 'oqish', obyekt_id: 5 })).json()).toMatchObject({ ok: false, code: 'SANA_NOTOGRI' });
  rpcJavob = { status: 500, body: null };
  expect((await post({ amal: 'oqish', obyekt_id: 5 })).status).toBe(502);
  expect((await post({ amal: 'yoq' })).status).toBe(400);
});

it('darvoza: api SCOPED, middleware ruxsati o‘qish — smeta.read, rahbar — financial.read; capability yig‘indisi', () => {
  expect(SCOPED_APIS.has('narx-dinamika')).toBe(true);
  const q = new URLSearchParams();
  expect(requestPermission('narx-dinamika', 'POST', { amal: 'oqish' }, q)).toBe('smeta.read');
  expect(requestPermission('narx-dinamika', 'POST', { amal: 'yangila' }, q)).toBe('smeta.read');
  expect(requestPermission('narx-dinamika', 'POST', { amal: 'rahbar' }, q)).toBe('financial.read');
  expect(narxDinamikaRuxsatiBormi(['narx.dinamika.read'], [])).toBe(true); // DB keyinchalik to'g'ridan bersa ham qabul
  expect(narxDinamikaRuxsatiBormi(['smeta.read', 'f2.read'], [])).toBe(false);
  expect(narxDinamikaRuxsatiBormi(undefined, undefined)).toBe(false);
});
