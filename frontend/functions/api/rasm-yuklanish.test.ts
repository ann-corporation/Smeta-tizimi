// @vitest-environment node
// Ilova ichidagi sahifada rasmlar yuklanmasligi: (1) bir sahifadagi 40 rasm bitta qurilma tekshiruvini baham ko'radi, (2) baza javob bermasa 401 emas 503
// (401 bo'lsa ilova sahifani qaytadan ochadi), (3) rasm ekranda ochiladi, xavfli turlar faqat yuklab olinadi. Sintetik ma'lumot.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { imzola } from '../_shared/auth';
import { base64url, deviceHash } from '../_shared/desktop-device';
import { hashSifrla, webCookie, webGate, webKeshTozala } from '../_shared/mobil-bilet';
import { onRequest as middleware } from './_middleware';
import { onRequestGet as hujjatOl } from './hujjat-ol';

const env = { SUPABASE_URL: 'https://synthetic.supabase.co', SUPABASE_KEY: 'synthetic-only', SESSIYA_KALIT: 'synthetic-only'.repeat(3) };
const d = '00000000-0000-4000-8000-000000000001';
let soni = 0; let rejim: 'ok' | 'bekor' | 'xato' | 'bir_xato' = 'ok';
beforeEach(() => {
  soni = 0; rejim = 'ok'; webKeshTozala();
  vi.stubGlobal('fetch', vi.fn(async () => {
    soni++; await new Promise((r) => setTimeout(r, 5));
    if (rejim === 'xato' || (rejim === 'bir_xato' && soni === 1)) return new Response('x', { status: 500 });
    return Response.json(rejim === 'bekor' ? { ok: false } : { ok: true, device_id: d, foydalanuvchi_id: 7, tugaydi: Date.now() + 86400_000 });
  }));
});
afterEach(() => vi.unstubAllGlobals());
const cookie = async () => (await webCookie({ rol: 'pto', u: 7, d, wh: await hashSifrla(await deviceHash(base64url(new Uint8Array(32).fill(3))), env.SESSIYA_KALIT), wi: Date.now() }, env.SESSIYA_KALIT)).split(';')[0];
const sorov = (c: string) => new Request('https://site.test/api/hujjat-ol?id=1', { headers: { Cookie: c } });

it('bir vaqtdagi 40 rasm - bazaga BITTA qurilma so\'rovi', async () => {
  const c = await cookie();
  const r = await Promise.all(Array.from({ length: 40 }, () => webGate(sorov(c), env as never)));
  expect(r.every((x) => x && x.deny === false)).toBe(true); expect(soni).toBe(1);
});
it('bitta baza uzilishi rasmni yiqitmaydi; ikkalasi ham xato - rad, lekin «bekor qilingan» emas', async () => {
  const c = await cookie();
  rejim = 'bir_xato'; expect(await webGate(sorov(c), env as never)).toMatchObject({ deny: false }); expect(soni).toBe(2);
  webKeshTozala(); rejim = 'xato'; expect(await webGate(sorov(c), env as never)).toEqual({ deny: true, xato: true });
  webKeshTozala(); rejim = 'bekor'; expect(await webGate(sorov(c), env as never)).toEqual({ deny: true });
});
it('middleware: baza xatosi 503 (kirish yopiq qoladi), bekor qilingan qurilma 401', async () => {
  const c = await cookie(); const next = vi.fn(async () => Response.json({ ok: true }));
  const yubor = () => middleware({ request: new Request('https://site.test/api/kirish-google', { headers: { Cookie: c } }), env, data: {}, next } as never);
  rejim = 'xato'; const x = await yubor(); expect(x.status).toBe(503); expect(((await x.json()) as { code: string }).code).toBe('AUTHORITY_UNAVAILABLE'); expect(next).not.toHaveBeenCalled();
  webKeshTozala(); rejim = 'bekor'; expect((await yubor()).status).toBe(401); expect(next).not.toHaveBeenCalled();
});
it('hujjat-ol: rasm faqat &korish=1 bilan ekranda; SVG, HTML va PDF doim yuklab olinadi', async () => {
  const c = 'sess=' + await imzola({ rol: 'pto', foydalanuvchi_id: 7 } as never, env.SESSIYA_KALIT);
  const ol = async (mime: string, q: string) => {
    vi.stubGlobal('fetch', vi.fn(async (u: string) => Response.json(String(u).endsWith('/t2_document_canonical_get_v1') ? { ok: true, r2_key: 'k', mime_type: mime, original_filename: 'a', size_bytes: 1 } : [])));
    const r = await hujjatOl({ request: new Request('https://site.test/api/hujjat-ol?id=1' + q, { headers: { Cookie: c } }), env: { ...env, R2_CANONICAL: { get: async () => ({ body: new Uint8Array([1]) }) } }, data: {} } as never);
    expect(r.headers.get('X-Content-Type-Options')).toBe('nosniff');
    return r.headers.get('Content-Disposition')!.split(';')[0];
  };
  expect([await ol('image/jpeg', '&korish=1'), await ol('image/jpeg', ''), await ol('image/svg+xml', '&korish=1'), await ol('text/html', '&korish=1'), await ol('application/pdf', '&korish=1')])
    .toEqual(['inline', 'attachment', 'attachment', 'attachment', 'attachment']);
});
