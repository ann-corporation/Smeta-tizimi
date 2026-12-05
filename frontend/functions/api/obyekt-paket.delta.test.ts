import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestGet } from './obyekt-paket';
import { imzola } from '../_shared/auth';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { otaKeshTozala } from '../_shared/ota-kesh';

const A = 'W/"t2-paket-1-' + 'a'.repeat(32) + '"';
const B = 'W/"t2-paket-1-' + 'b'.repeat(32) + '"';
const KOD = 'c'.repeat(32);
const env = { SUPABASE_URL: 'https://fixture.supabase.co', SUPABASE_KEY: 'synthetic', SESSIYA_KALIT: 'k'.repeat(32), OBYEKT_PAKET_ETAG: '1', OBYEKT_PAKET_DELTA: '1' };
const rights = ['company.read', 'smeta.read', 'f2.read', 'narx.read'];
afterEach(() => { vi.unstubAllGlobals(); vakolatKeshTozala(); otaKeshTozala(); });

function fixture(opts: { deltaTag?: string | null; deltaStatus?: number; xmin?: string } = {}) {
  const calls: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (raw: string) => {
    const u = new URL(String(raw)); calls.push(u.pathname + u.search);
    if (u.pathname.endsWith('/rpc/t2_men_v1')) return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' },
      azoliklar: [{ kompaniya_id: 8, rol: 'pto', faol: true }], context_kompaniyalar: [{ kompaniya_id: 8, effective_role: 'pto', permissions: rights }] });
    if (u.pathname === '/rest/v1/t2_obyekt') return Response.json([{ kompaniya_id: 8 }]);
    if (u.pathname.endsWith('/rpc/t2_obyekt_paket_muhr_v1')) return Response.json(A);
    if (u.pathname.endsWith('/rpc/t2_obyekt_paket_delta_v1')) {
      const h: Record<string, string> = { 'X-Paket-Xmin': opts.xmin ?? '12345', 'X-Paket-Kod': KOD };
      if (opts.deltaTag !== null) h.ETag = opts.deltaTag ?? B;
      return new Response('UNPARSED_DELTA_STREAM', { status: opts.deltaStatus ?? 200, headers: h });
    }
    if (u.pathname.endsWith('/rpc/t2_obyekt_paket_toliq_v1')) return new Response('UNPARSED_FULL', { headers: { ETag: B, 'X-Paket-Xmin': '777', 'X-Paket-Kod': KOD } });
    if (u.pathname.endsWith('/rpc/t2_obyekt_paket_etag_v1')) return new Response('ETAG_ONLY', { headers: { ETag: B } });
    throw new Error('Unexpected upstream ' + u.pathname);
  }));
  return calls;
}
async function request(qs: string, flags: Partial<typeof env> = {}, tag?: string) {
  const headers = new Headers();
  headers.set('Cookie', 'sess=' + await imzola({ rol: 'pto', foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 8, rol: 'pto' }] }, env.SESSIYA_KALIT));
  if (tag) headers.set('If-None-Match', tag);
  return onRequestGet({ request: new Request('https://fixture/api/obyekt-paket?obyekt_id=4' + qs, { headers }), env: { ...env, ...flags }, data: {} } as never);
}

describe('obyekt paketi delta shlyuzi', () => {
  it('delta: RPC argumentlari sessiyadan + gorizont, tana parse qilinmaydi, gorizont sarlavhalari o‘tadi', async () => {
    const calls = fixture();
    const r = await request('&dan_xmin=12000&kod=' + KOD + '&p_actor_id=999');
    expect(r.status).toBe(200); expect(await r.text()).toBe('UNPARSED_DELTA_STREAM');
    const c = calls.find((x) => x.includes('paket_delta_v1'))!;
    expect(c).toContain('p_actor_id=7'); expect(c).not.toContain('999');
    expect(c).toContain('p_dan_xmin=12000'); expect(c).toContain('p_kod=' + KOD);
    expect(r.headers.get('ETag')).toBe(B); expect(r.headers.get('X-Paket-Xmin')).toBe('12345'); expect(r.headers.get('X-Paket-Kod')).toBe(KOD);
    expect(r.headers.get('Cache-Control')).toBe('no-store');
  });
  it('304: If-None-Match mos bo‘lsa delta RPC chaqirilmaydi', async () => {
    const calls = fixture();
    const r = await request('&dan_xmin=12000&kod=' + KOD, {}, A);
    expect(r.status).toBe(304); expect(calls.some((x) => x.includes('paket_delta_v1'))).toBe(false);
  });
  it('toliq_kerak javobi (ETag yo‘q) 502 emas, o‘tkaziladi', async () => {
    fixture({ deltaTag: null });
    const r = await request('&dan_xmin=1&kod=' + KOD);
    expect(r.status).toBe(200); expect(r.headers.has('ETag')).toBe(false); expect(r.headers.get('X-Paket-Xmin')).toBe('12345');
  });
  it('to‘liq so‘rov (dan_xmin yo‘q) gorizont beradigan wrapperni chaqiradi', async () => {
    const calls = fixture();
    const r = await request('');
    expect(await r.text()).toBe('UNPARSED_FULL'); expect(r.headers.get('X-Paket-Xmin')).toBe('777'); expect(r.headers.get('ETag')).toBe(B);
    expect(calls.some((x) => x.includes('paket_toliq_v1'))).toBe(true);
  });
  it.each(['&dan_xmin=abc&kod=' + KOD, '&dan_xmin=1', '&dan_xmin=1&kod=zz', '&dan_xmin=123456789012345678901&kod=' + KOD, '&dan_xmin=1;drop&kod=' + KOD])('noto‘g‘ri parametr 400: %s', async (qs) => {
    const calls = fixture();
    const r = await request(qs);
    expect(r.status).toBe(400); expect(calls.some((x) => x.includes('paket_delta_v1'))).toBe(false);
  });
  it('bayroq o‘chiq: dan_xmin e‘tiborsiz, eski yo‘l', async () => {
    const calls = fixture();
    const r = await request('&dan_xmin=1&kod=' + KOD, { OBYEKT_PAKET_DELTA: '0' });
    expect(await r.text()).toBe('ETAG_ONLY'); expect(r.headers.has('X-Paket-Xmin')).toBe(false);
    expect(calls.some((x) => x.includes('delta') || x.includes('toliq'))).toBe(false);
  });
  it('ETAG bayrog‘isiz delta ham yo‘q', async () => {
    const calls = fixture();
    await request('&dan_xmin=1&kod=' + KOD, { OBYEKT_PAKET_ETAG: '0' });
    expect(calls.some((x) => x.includes('delta'))).toBe(false);
  });
  it('yaroqsiz gorizont sarlavhasi uzatilmaydi', async () => {
    fixture({ xmin: 'x"y' });
    const r = await request('&dan_xmin=1&kod=' + KOD);
    expect(r.headers.has('X-Paket-Xmin')).toBe(false); expect(r.headers.get('X-Paket-Kod')).toBe(KOD);
  });
  it('baza xatosi: sir oqmaydi, delta 502', async () => {
    fixture({ deltaStatus: 500 });
    const r = await request('&dan_xmin=1&kod=' + KOD);
    expect(r.status).toBe(502);
  });
});
