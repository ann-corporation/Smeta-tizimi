import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost as yozish } from './sb-yoz';
import { imzola } from '../_shared/auth';
import { otaKeshTozala } from '../_shared/ota-kesh';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { ilovaKeshTozala } from '../_shared/ilova-darvoza';

/** Operator tasdiqlagan oldingi hajm shlyuzdan o'tishi: faqat tanlangan qator, faqat ikki maydon, faqat musbat son. */
const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'test-key', SESSIYA_KALIT: 'k'.repeat(32) };
const OP = '33333333-3333-4333-8333-333333333333';
afterEach(() => { vi.unstubAllGlobals(); otaKeshTozala(); vakolatKeshTozala(); ilovaKeshTozala(); });

async function chaqir(body: unknown) {
  const rpc: Array<{ yol: string; q: URLSearchParams; body: Record<string, unknown>; metod: string }> = [];
  vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
    const url = new URL(String(raw));
    if (url.pathname.endsWith('/rpc/t2_men_v1')) return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, azoliklar: [{ kompaniya_id: 17, rol: 'pto', faol: true }], context_kompaniyalar: [{ kompaniya_id: 17, effective_role: 'pto', permissions: ['company.read', 'object.read', 'document.read', 'document.write', 'fakt.read', 'fakt.write'] }] });
    if (url.pathname.endsWith('/rpc/t2_modul_holat_v1')) return Response.json({ ok: true, modullar: [] });
    if (url.pathname === '/rest/v1/t2_obyekt') return Response.json([{ id: 7, kompaniya_id: 17 }]);
    if (url.pathname === '/rest/v1/t2_qator') return Response.json([3, 4, 9].map((id) => ({ id, obyekt_id: 7, kompaniya_id: 17 })));
    if (url.pathname.startsWith('/rest/v1/rpc/')) {
      rpc.push({ yol: url.pathname.split('/').pop()!, q: url.searchParams, body: init?.body ? JSON.parse(String(init.body)) : {}, metod: init?.method ?? 'GET' });
      return Response.json({ ok: true, yaratildi: [], otkazildi: [] });
    }
    throw new Error('Unexpected upstream ' + url.pathname);
  }));
  const token = await imzola({ rol: 'pto', foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 17, rol: 'pto' }] }, env.SESSIYA_KALIT);
  const so = { request: new Request('https://test/api/sb-yoz', { method: 'POST', headers: { Cookie: 'sess=' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), env } as never;
  const res = await yozish(so);
  return { res, rpc, json: await res.json() as Record<string, unknown> };
}
const ASOS = { amal: 'aosr_asos_qoralama_v1', kompaniya_id: 17, obyekt_id: 7, qator_ids: [3, 4], operation_id: OP };
const yuk = (r: Awaited<ReturnType<typeof chaqir>>) => r.rpc.find((x) => x.yol === 't2_aosr_asos_qoralama_v1')?.body;

describe('aosr_asos_qoralama_v1 — oldingi hajm', () => {
  it('hajmsiz chaqiruv o‘zgarmagan', async () => { const b = yuk(await chaqir(ASOS))!; expect(b.p_qator_ids).toEqual([3, 4]); expect('p_hajm' in b).toBe(false); });
  it('faqat ruxsat etilgan maydon va tanlangan qator o‘tadi', async () => {
    const r = await chaqir({ ...ASOS, hajm: { 3: { oldingi_hajm: 2.5, hajm: 999 }, 4: { oldingi_natural: 16, oldingi_hajm: -1 }, 5: { oldingi_hajm: 1 } } });
    expect(yuk(r)!.p_hajm).toEqual({ 3: { oldingi_hajm: 2.5 }, 4: { oldingi_natural: 16 } });
  });
  it.each([['nol', { 3: { oldingi_hajm: 0 } }], ['satr', { 3: { oldingi_hajm: '5' } }], ['begona qator', { 9: { oldingi_hajm: 5 } }]])('%s — rad, RPC chaqirilmaydi', async (_n, hajm) => {
    const r = await chaqir({ ...ASOS, hajm }); expect(r.json.ok).toBe(false); expect(yuk(r)).toBeUndefined();
  });
});
