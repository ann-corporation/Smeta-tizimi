import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestGet } from './obyekt-paket';
import { imzola } from '../_shared/auth';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { otaKeshTozala } from '../_shared/ota-kesh';
import { paketR2Kalit } from '../_shared/obyekt-paket-r2';

const A = 'W/"t2-paket-1-' + 'a'.repeat(32) + '"';
const B = 'W/"t2-paket-1-' + 'b'.repeat(32) + '"';
const base = { SUPABASE_URL: 'https://fixture.supabase.co', SUPABASE_KEY: 'synthetic', SESSIYA_KALIT: 'k'.repeat(32), OBYEKT_PAKET_ETAG: '1' };
const rights = ['company.read', 'smeta.read', 'f2.read', 'narx.read'];
afterEach(() => { vi.unstubAllGlobals(); vakolatKeshTozala(); otaKeshTozala(); });

/** Xotiradagi R2 o'xshatmasi: get/put chaqiruvlari yoziladi. */
function bucket(boshlang?: { kalit: string; tana: string; muhr: string }) {
  const store = new Map<string, { tana: string; muhr?: string }>();
  if (boshlang) store.set(boshlang.kalit, { tana: boshlang.tana, muhr: boshlang.muhr });
  const get = vi.fn(async (k: string) => {
    const v = store.get(k);
    if (!v) return null;
    return { customMetadata: v.muhr ? { muhr: v.muhr } : {}, body: new Response(v.tana).body };
  });
  const put = vi.fn(async (k: string, v: ArrayBuffer, o: { customMetadata?: Record<string, string> }) => {
    store.set(k, { tana: new TextDecoder().decode(v), muhr: o.customMetadata?.muhr });
    return {};
  });
  return { store, get, put, b: { get, put } as unknown as R2Bucket };
}

function fixture(opts: { probe?: unknown; bodyTag?: string; rights?: string[] } = {}) {
  const calls: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (raw: string) => {
    const u = new URL(String(raw)); calls.push(u.pathname + u.search);
    if (u.pathname.endsWith('/rpc/t2_men_v1')) return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' },
      azoliklar: [{ kompaniya_id: 8, rol: 'pto', faol: true }], context_kompaniyalar: [{ kompaniya_id: 8, effective_role: 'pto', permissions: opts.rights ?? rights }] });
    if (u.pathname === '/rest/v1/t2_obyekt') return Response.json([{ kompaniya_id: 8 }]);
    if (u.pathname.endsWith('/rpc/t2_obyekt_paket_muhr_v1')) return Response.json(opts.probe ?? A);
    if (u.pathname.endsWith('/rpc/t2_obyekt_paket_etag_v1')) return new Response('FRESH_PACKET', { headers: { ETag: opts.bodyTag ?? A } });
    if (u.pathname.endsWith('/rpc/t2_obyekt_paket_v1')) return new Response('LEGACY_PACKET');
    throw new Error('Unexpected upstream ' + u.pathname);
  }));
  return calls;
}

async function request(env: Record<string, unknown>, tag?: string) {
  const headers = new Headers();
  headers.set('Cookie', 'sess=' + await imzola({ rol: 'pto', foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 8, rol: 'pto' }] }, base.SESSIYA_KALIT));
  if (tag) headers.set('If-None-Match', tag);
  const kutish: Promise<unknown>[] = [];
  const r = await onRequestGet({ request: new Request('https://fixture/api/obyekt-paket?obyekt_id=4', { headers }),
    env: { ...base, ...env }, data: {}, waitUntil: (p: Promise<unknown>) => { kutish.push(p); } } as never);
  return { r, fon: () => Promise.all(kutish) };
}

describe('PR1c obyekt paketi R2 keshi', () => {
  it('hit: muhr aynan mos — tana R2 dan, og‘ir RPC chaqirilmaydi', async () => {
    const calls = fixture();
    const k = bucket({ kalit: paketR2Kalit(4), tana: 'CACHED_PACKET', muhr: A });
    const { r } = await request({ OBYEKT_PAKET_R2: '1', PAKET_KESH_R2: k.b });
    expect(r.status).toBe(200);
    expect(await r.text()).toBe('CACHED_PACKET');
    expect(r.headers.get('ETag')).toBe(A);
    expect(r.headers.get('X-Paket-Kesh')).toBe('r2');
    expect(r.headers.get('Cache-Control')).toBe('no-store');
    expect(calls.some((x) => x.includes('paket_etag_v1'))).toBe(false);
    expect(calls.find((x) => x.includes('paket_muhr_v1'))).toContain('p_actor_id=7');
  });

  it('miss: muhr boshqa — bazadan olinadi va fonda tananing O‘Z muhri bilan yoziladi', async () => {
    const calls = fixture({ probe: A, bodyTag: B });
    const k = bucket({ kalit: paketR2Kalit(4), tana: 'OLD_PACKET', muhr: 'W/"t2-paket-1-' + 'c'.repeat(32) + '"' });
    const { r, fon } = await request({ OBYEKT_PAKET_R2: '1', PAKET_KESH_R2: k.b });
    expect(await r.text()).toBe('FRESH_PACKET');
    expect(r.headers.get('ETag')).toBe(B);
    expect(r.headers.has('X-Paket-Kesh')).toBe(false);
    await fon();
    expect(calls.some((x) => x.includes('paket_etag_v1'))).toBe(true);
    expect(k.store.get(paketR2Kalit(4))).toEqual({ tana: 'FRESH_PACKET', muhr: B });
  });

  it('bo‘sh R2: yoziladi, keyingi so‘rov keshdan', async () => {
    fixture();
    const k = bucket();
    const birinchi = await request({ OBYEKT_PAKET_R2: '1', PAKET_KESH_R2: k.b });
    expect(await birinchi.r.text()).toBe('FRESH_PACKET');
    await birinchi.fon();
    const calls = fixture();
    const ikkinchi = await request({ OBYEKT_PAKET_R2: '1', PAKET_KESH_R2: k.b });
    expect(await ikkinchi.r.text()).toBe('FRESH_PACKET');
    expect(ikkinchi.r.headers.get('X-Paket-Kesh')).toBe('r2');
    expect(calls.some((x) => x.includes('paket_etag_v1'))).toBe(false);
  });

  it('If-None-Match mos — 304 R2 ga ham tegmaydi', async () => {
    fixture();
    const k = bucket({ kalit: paketR2Kalit(4), tana: 'CACHED_PACKET', muhr: A });
    const { r } = await request({ OBYEKT_PAKET_R2: '1', PAKET_KESH_R2: k.b }, A);
    expect(r.status).toBe(304);
    expect(k.get).not.toHaveBeenCalled();
  });

  it('ruxsat yetmasa — muhr ham, R2 ham o‘qilmaydi', async () => {
    const calls = fixture({ rights: ['company.read', 'smeta.read'] });
    const k = bucket({ kalit: paketR2Kalit(4), tana: 'CACHED_PACKET', muhr: A });
    const { r } = await request({ OBYEKT_PAKET_R2: '1', PAKET_KESH_R2: k.b });
    expect(r.status).toBe(403);
    expect(k.get).not.toHaveBeenCalled();
    expect(calls.some((x) => x.includes('paket_muhr_v1'))).toBe(false);
  });

  it('R2 xatosi — oddiy bazaviy yo‘l (kesh ixtiyoriy)', async () => {
    fixture();
    const get = vi.fn(async () => { throw new Error('r2 down'); });
    const put = vi.fn(async () => { throw new Error('r2 down'); });
    const { r, fon } = await request({ OBYEKT_PAKET_R2: '1', PAKET_KESH_R2: { get, put } as unknown as R2Bucket });
    expect(r.status).toBe(200);
    expect(await r.text()).toBe('FRESH_PACKET');
    await expect(fon()).resolves.toBeDefined();
  });

  it('bayroq o‘chiq yoki binding yo‘q — aynan avvalgidek (birinchi GET probe qilmaydi)', async () => {
    for (const env of [{ OBYEKT_PAKET_R2: '0', PAKET_KESH_R2: bucket().b }, { OBYEKT_PAKET_R2: '1' }]) {
      const calls = fixture();
      const { r } = await request(env);
      expect(await r.text()).toBe('FRESH_PACKET');
      expect(calls.some((x) => x.includes('paket_muhr_v1'))).toBe(false);
    }
  });

  it('delta yoqilgan bo‘lsa R2 ishlatilmaydi', async () => {
    const calls = fixture();
    vi.stubGlobal('fetch', vi.fn(async (raw: string) => {
      const u = new URL(String(raw)); calls.push(u.pathname);
      if (u.pathname.endsWith('/rpc/t2_men_v1')) return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' },
        azoliklar: [{ kompaniya_id: 8, rol: 'pto', faol: true }], context_kompaniyalar: [{ kompaniya_id: 8, effective_role: 'pto', permissions: rights }] });
      if (u.pathname === '/rest/v1/t2_obyekt') return Response.json([{ kompaniya_id: 8 }]);
      if (u.pathname.endsWith('/rpc/t2_obyekt_paket_toliq_v1')) return new Response('TOLIQ', { headers: { ETag: A } });
      throw new Error('Unexpected upstream ' + u.pathname);
    }));
    const k = bucket({ kalit: paketR2Kalit(4), tana: 'CACHED_PACKET', muhr: A });
    const { r } = await request({ OBYEKT_PAKET_R2: '1', OBYEKT_PAKET_DELTA: '1', PAKET_KESH_R2: k.b });
    expect(await r.text()).toBe('TOLIQ');
    expect(k.get).not.toHaveBeenCalled();
  });
});
