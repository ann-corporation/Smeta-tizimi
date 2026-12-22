// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { base64url, deviceHash, ANDROID_ORIGIN } from '../_shared/desktop-device';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { otaKeshTozala } from '../_shared/ota-kesh';
import { onRequestPost as gateway, MOBIL_YUK_DALIL_MAX_BYTES } from './mobil/yuk-dalil';
import { MOBIL_PATH } from './mobil/bff';

/* Haqiqiy /api/yuk-dalil handleri ishlaydi (mock yo'q): faqat R2 soxta. Kalit aktor prefiksida (yb/u7/) bo'lishi — qurilma boshqa odam nomidan yoza olmasligi isboti. */
const puts: { kalit: string; tur: string | undefined; hajm: number }[] = [];
const R2 = { put: vi.fn(async (kalit: string, q: ArrayBuffer, o?: { httpMetadata?: { contentType?: string } }) => { puts.push({ kalit, tur: o?.httpMetadata?.contentType, hajm: q.byteLength }); return {}; }) };
const env = { SUPABASE_URL: 'https://synthetic.supabase.co', SUPABASE_KEY: 'synthetic-only', SESSIYA_KALIT: 'synthetic-only'.repeat(3),
  GAS_URL: 'https://synthetic.invalid', GAS_TOKEN: 'synthetic', R2_CANONICAL: R2 };
const deviceId = '00000000-0000-4000-8000-000000000001';
const token = base64url(new Uint8Array(32).fill(33));
const OP = '11111111-2222-4333-8444-555555555555';
const BOUNDARY = 'qurai-yuk-dalil';
beforeEach(() => {
  puts.length = 0; R2.put.mockClear();
  vakolatKeshTozala(); otaKeshTozala();
  vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
    const u = new URL(String(raw));
    const b = init?.body ? JSON.parse(String(init.body)) : {};
    if (u.pathname.endsWith('/t2_desktop_qurilma_tekshir_v2')) return Response.json(b.p_token_hash === await deviceHash(token) ?
      { ok: true, device_id: deviceId, foydalanuvchi_id: 7, tugaydi: Date.now() + 86400_000, sessiya_exp: Date.now() + 86400_000, versiya: 1 } : { ok: false });
    if (u.pathname.endsWith('/t2_men_v1')) return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, context_kompaniyalar: [] });
    throw new Error('Unexpected synthetic upstream: ' + u.pathname);
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vakolatKeshTozala(); otaKeshTozala(); });

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
function multipart(fayl: Uint8Array, op = OP, tur = 'image/jpeg') {
  const enc = new TextEncoder();
  const a = enc.encode(`--${BOUNDARY}\r\nContent-Disposition: form-data; name="operation_id"\r\n\r\n${op}\r\n--${BOUNDARY}\r\nContent-Disposition: form-data; name="fayl"; filename="d.jpg"\r\nContent-Type: ${tur}\r\n\r\n`);
  const z = enc.encode(`\r\n--${BOUNDARY}--\r\n`);
  const out = new Uint8Array(a.length + fayl.length + z.length);
  out.set(a); out.set(fayl, a.length); out.set(z, a.length + fayl.length);
  return out;
}
function yubor(o: { body?: Uint8Array; bearer?: string; origin?: string; type?: string; query?: string } = {}) {
  const body = o.body ?? multipart(JPEG);
  const req = new Request('https://site.test/api/mobil/yuk-dalil' + (o.query ?? ''), {
    method: 'POST', body,
    headers: { Authorization: 'Bearer ' + (o.bearer ?? token), Origin: o.origin ?? ANDROID_ORIGIN, 'Content-Type': o.type ?? `multipart/form-data; boundary=${BOUNDARY}`, 'Content-Length': String(body.byteLength) },
  });
  return gateway({ request: req, env, data: {}, next: vi.fn(), waitUntil: vi.fn() } as never);
}

describe('mobil/yuk-dalil (Android haydovchi: yetkazish fotosi va imzo)', () => {
  it('noma\'lum qurilma tokeni va begona origin — 401, R2 ga hech narsa yozilmaydi', async () => {
    expect((await yubor({ bearer: base64url(new Uint8Array(32).fill(9)) })).status).toBe(401);
    expect((await yubor({ origin: 'https://evil.test' })).status).toBe(401);
    expect(puts).toHaveLength(0);
  });
  it('multipart bo\'lmagan tana va so\'rov qatori (query) rad etiladi', async () => {
    expect((await yubor({ type: 'application/json' })).status).toBe(400);
    expect((await yubor({ query: '?kalit=yb/u8/x' })).status).toBe(400);
    expect(puts).toHaveLength(0);
  });
  it('tana chegarasi: 2 MiB + sarlavha zaxirasi; ortig\'i 413', async () => {
    expect(MOBIL_YUK_DALIL_MAX_BYTES).toBe(2 * 1024 * 1024 + 64 * 1024);
    expect((await yubor({ body: new Uint8Array(MOBIL_YUK_DALIL_MAX_BYTES + 1) })).status).toBe(413);
    expect(puts).toHaveLength(0);
  });
  it('foto mavjud handler orqali FAQAT qurilma aktori prefiksiga yoziladi; javobda kalit va sha256, cookie qaytmaydi', async () => {
    const r = await yubor();
    expect(r.status).toBe(200);
    expect(r.headers.get('Set-Cookie')).toBeNull();
    expect(r.headers.get('Cache-Control')).toBe('no-store');
    const j = await r.json() as { ok: boolean; r2_kalit: string; sha256: string };
    expect(j.ok).toBe(true);
    expect(j.r2_kalit).toBe(`yb/u7/${OP}.jpg`);
    expect(j.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(puts).toEqual([{ kalit: `yb/u7/${OP}.jpg`, tur: 'image/jpeg', hajm: JPEG.byteLength }]);
  });
  it('handler qoidalari o\'zgarmagan: rasm bo\'lmagan tur va operation_id siz fayl rad etiladi', async () => {
    expect((await yubor({ body: multipart(JPEG, OP, 'application/pdf') })).status).toBe(400);
    expect((await yubor({ body: multipart(JPEG, 'not-a-uuid') })).status).toBe(400);
    expect(puts).toHaveLength(0);
  });
  it('JSON shlyuz (MOBIL_PATH) o\'zgarmagan: multipart u orqali o\'tmaydi', () => {
    expect(MOBIL_PATH.test('/api/yuk-dalil')).toBe(false);
    expect(MOBIL_PATH.test('/api/yuk-tashish')).toBe(true);
  });
});
