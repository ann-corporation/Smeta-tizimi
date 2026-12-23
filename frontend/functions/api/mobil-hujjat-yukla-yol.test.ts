// @vitest-environment node
/**
 * Ilovadan Diskka yuklash TO'LIQ yo'l bilan: haqiqiy `/api/_middleware` -> haqiqiy handler (Pages'dagidek).
 * `mobil-hujjat-yukla.test.ts` handlerni bevosita chaqiradi, shuning uchun middleware so'rovni to'xtatib qo'yganini ko'rmagan.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ANDROID_ORIGIN, base64url, deviceHash } from '../_shared/desktop-device';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { onRequest as middleware } from './_middleware';
import { onRequestPost as mobilDisk } from './mobil/hujjat-yukla';
import { onRequestPost as vebYukla } from './hujjat-yukla';

const token = base64url(new Uint8Array(32).fill(41));
const put = vi.fn(async () => undefined);
const env = { SUPABASE_URL: 'https://synthetic.supabase.co', SUPABASE_KEY: 'synthetic-only', SESSIYA_KALIT: 'synthetic-only'.repeat(3), R2_CANONICAL: { put, get: vi.fn(async () => null), head: vi.fn(), delete: vi.fn() } };

beforeEach(() => {
  vakolatKeshTozala(); vi.clearAllMocks();
  vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
    const u = new URL(String(raw)); const b = init?.body ? JSON.parse(String(init.body)) : {};
    if (u.pathname.endsWith('/t2_desktop_qurilma_tekshir_v2')) return Response.json(b.p_token_hash === await deviceHash(token)
      ? { ok: true, device_id: '00000000-0000-4000-8000-000000000001', foydalanuvchi_id: 7, tugaydi: Date.now() + 86400_000, sessiya_exp: Date.now() + 86400_000, versiya: 1 } : { ok: false });
    if (u.pathname.endsWith('/t2_men_v1')) return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, context_kompaniyalar: [{ kompaniya_id: 8, effective_role: 'boss', permissions: ['company.read', 'document.write'] }] });
    if (u.pathname.endsWith('/t2_hm_yuklash_reserve_v1')) return Response.json({ ok: true, fayl_id: 1, versiya_id: 9, raqam: 1, r2_kalit: 'docs/8/0/0/f1/r1', yangi: true });
    return Response.json({ ok: true, fayl_id: 1, raqam: 1 });
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vakolatKeshTozala(); });

function yubor(yol: string, handler: unknown, bearer: string | null = token) {
  const f = new FormData(); f.set('fayl', new File([new Uint8Array(20)], 'foto.jpg', { type: 'image/jpeg' })); f.set('operation_id', '11111111-2222-4333-8444-555555555555'); f.set('kompaniya_id', '8');
  const request = new Request('https://s.test' + yol, { method: 'POST', headers: { Origin: ANDROID_ORIGIN, ...(bearer ? { Authorization: 'Bearer ' + bearer } : {}) }, body: f });
  const ctx = { request, env, data: {}, params: {}, waitUntil: () => undefined } as Record<string, unknown>;
  ctx.next = () => (handler as (c: unknown) => Promise<Response>)(ctx);
  return (middleware as unknown as (c: unknown) => Promise<Response>)(ctx);
}

describe('ilovadan Diskka yuklash: middleware + handler', () => {
  it('tasdiqlangan qurilma fayl yuklaydi (401 bo‘lsa ilova odamni hisobidan ham chiqarib yuboradi)', async () => {
    const r = await yubor('/api/mobil/hujjat-yukla', mobilDisk);
    expect(r.status).toBe(200);
    expect(put).toHaveBeenCalledTimes(1);
  });
  it('tokensiz yoki begona token rad etiladi, hech narsa yozilmaydi', async () => {
    expect((await yubor('/api/mobil/hujjat-yukla', mobilDisk, null)).status).toBe(401);
    expect((await yubor('/api/mobil/hujjat-yukla', mobilDisk, base64url(new Uint8Array(32).fill(9)))).status).toBe(401);
    expect(put).not.toHaveBeenCalled();
  });
  it('sayt yo‘li o‘zgarmagan: qurilma tokeni /api/hujjat-yukla ni ochmaydi', async () => {
    expect((await yubor('/api/hujjat-yukla', vebYukla)).status).toBe(401);
    expect((await yubor('/api/boshqa/hujjat-yukla', vebYukla)).status).toBe(401);
    expect(put).not.toHaveBeenCalled();
  });
});
