// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Sess } from '../_shared/auth';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { SCOPED_APIS, requestPermission } from '../_shared/permission-policy';
import { onRequestPost, ZANJIR_RUXSAT } from './zanjir';

// Faqat sintetik ma'lumot.
const env = { SUPABASE_URL: 'https://synthetic.supabase.co', SUPABASE_KEY: 'synthetic-service', SESSIYA_KALIT: 'k'.repeat(32) };
const mk = (perms: string[], denials: string[] = []): Sess => ({ rol: 'pto', exp: Date.now() + 600000, jti: 'synthetic', foydalanuvchi_id: 7,
  kompaniyalar: [{ kompaniya_id: 1, rol: 'pto' }], permissionsByCompany: { 1: perms }, explicitDenialsByCompany: { 1: denials } } as unknown as Sess);
const TOLIQ = mk(['f2.read', 'warehouse.read', 'warehouse.write']);
const post = (body: unknown, sess: Sess | null = TOLIQ, headers: Record<string, string> = {}) => onRequestPost({
  request: new Request('https://smeta.example/api/zanjir', { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify({ kompaniya_id: 1, ...(body as object) }) }),
  env, data: sess ? { roleAuthority: structuredClone(sess) } : {},
} as never);
const OP = '11111111-2222-4333-8444-555555555555';

type Chaqiruv = { nom: string; body: Record<string, unknown> };
let ch: Chaqiruv[]; let javob: { status: number; body: unknown };
beforeEach(() => {
  ch = []; javob = { status: 200, body: { ok: true } };
  vi.stubGlobal('fetch', vi.fn(async (url: unknown, init?: RequestInit) => {
    const nom = /\/rpc\/([a-z0-9_]+)/.exec(String(url))?.[1];
    if (nom) { ch.push({ nom, body: JSON.parse(String(init?.body ?? '{}')) }); return Response.json(javob.body, { status: javob.status }); }
    return Response.json([]);
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vakolatKeshTozala(); });

it('anonim 401; actor_id, cross-site va noma’lum amal rad; begona kompaniya 403', async () => {
  expect((await post({ amal: 'qator', akt_qator_id: 5 }, null)).status).toBe(401);
  expect((await post({ amal: 'qator', akt_qator_id: 5, actor_id: 9 })).status).toBe(400);
  expect((await post({ amal: 'qator', akt_qator_id: 5 }, TOLIQ, { 'Sec-Fetch-Site': 'cross-site' })).status).toBe(403);
  expect((await post({ amal: 'boshqa' })).status).toBe(400);
  expect((await post({ amal: 'qator', akt_qator_id: 5, kompaniya_id: 2 })).status).toBe(403);
  expect(ch).toHaveLength(0);
});

it('qator: f2.read kerak; aktor sessiyadan', async () => {
  expect((await post({ amal: 'qator', akt_qator_id: 5 }, mk(['warehouse.read']))).status).toBe(403);
  expect((await post({ amal: 'qator', akt_qator_id: 5 }, mk(['f2.read'], ['f2.read']))).status).toBe(403);
  expect((await post({ amal: 'qator' })).status).toBe(400);
  const r = await post({ amal: 'qator', akt_qator_id: 5 });
  expect(r.status).toBe(200);
  expect(ch[0]).toEqual({ nom: 't2_zanjir_qator_v1', body: { p_actor_id: 7, p_kompaniya_id: 1, p_akt_qator_id: 5 } });
});

it('navbat va fakturalar: warehouse.read; limit chegarada', async () => {
  expect((await post({ amal: 'navbat' }, mk(['f2.read']))).status).toBe(403);
  await post({ amal: 'navbat', obyekt_id: 10, limit: 99999 });
  await post({ amal: 'fakturalar' });
  expect(ch.map((c) => [c.nom, c.body.p_obyekt_id, c.body.p_limit])).toEqual([['t2_zanjir_navbat_v1', 10, 500], ['t2_zanjir_fakturalar_v1', null, 200]]);
  expect((await post({ amal: 'navbat', obyekt_id: 'x' })).status).toBe(400);
});

it('yoz: warehouse.write yoki procurement.write; operation_id, tur, yuk tekshiriladi', async () => {
  expect((await post({ amal: 'yoz', operation_id: OP, tur: 'raqam', yuk: { kirim_id: 1, raqam: '6' } }, mk(['warehouse.read']))).status).toBe(403);
  expect((await post({ amal: 'yoz', tur: 'raqam', yuk: {} })).status).toBe(400);
  expect((await post({ amal: 'yoz', operation_id: OP, tur: 'ochir', yuk: {} })).status).toBe(400);
  expect((await post({ amal: 'yoz', operation_id: OP, tur: 'raqam', yuk: [] })).status).toBe(400);
  const r = await post({ amal: 'yoz', operation_id: OP, tur: 'teg', yuk: { kalit: 'kirim:1', obyekt_id: 10 } }, mk(['procurement.write']));
  expect(r.status).toBe(200);
  expect(ch.at(-1)).toEqual({ nom: 't2_zanjir_yoz_v1', body: { p_actor_id: 7, p_kompaniya_id: 1, p_operation_id: OP, p_amal: 'teg', p_yuk: { kalit: 'kirim:1', obyekt_id: 10 } } });
});

it('RPC xatolari: funksiya yo‘q -> 501, 42501 -> 403, TOPILMADI -> 404, boshqa ok:false -> 409, server -> 502', async () => {
  javob = { status: 404, body: { code: 'PGRST202' } };
  let r = await post({ amal: 'qator', akt_qator_id: 5 });
  expect(r.status).toBe(501); expect(((await r.json()) as { code?: string }).code).toBe('ZANJIR_RPC_YOQ');
  javob = { status: 400, body: { code: '42501' } };
  expect((await post({ amal: 'qator', akt_qator_id: 5 })).status).toBe(403);
  javob = { status: 200, body: { ok: false, code: 'TOPILMADI' } };
  expect((await post({ amal: 'qator', akt_qator_id: 5 })).status).toBe(404);
  javob = { status: 200, body: { ok: false, code: 'RAQAM_NOTOGRI' } };
  expect((await post({ amal: 'yoz', operation_id: OP, tur: 'raqam', yuk: { kirim_id: 1 } })).status).toBe(409);
  javob = { status: 500, body: null };
  expect((await post({ amal: 'navbat' })).status).toBe(502);
});

it('{ok:true} yolg‘iz javob o‘zgarmasdan uzatiladi (mijoz chegarada tekshiradi)', async () => {
  const r = await post({ amal: 'fakturalar' });
  expect(r.status).toBe(200);
  expect(await r.json()).toEqual({ ok: true });
});

it('umumiy darvoza ostida: middleware va handler bir xil huquq so‘raydi', () => {
  expect(SCOPED_APIS.has('zanjir')).toBe(true);
  for (const amal of Object.keys(ZANJIR_RUXSAT) as (keyof typeof ZANJIR_RUXSAT)[])
    expect(requestPermission('zanjir', 'POST', { amal }, new URLSearchParams())).toBe(ZANJIR_RUXSAT[amal].join('|'));
});
