import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost } from './royxat-email-kod';

const ENV = { SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_KEY: 'service-key', SESSIYA_KALIT: 'a'.repeat(32), RESEND_API_KEY: 're_test', EMAIL_FROM: 'QURAI <noreply@example.com>' };
const ctx = (body: unknown, env = ENV) => ({ request: new Request('https://x/api/royxat-email-kod', { method: 'POST', headers: { 'CF-Connecting-IP': '192.0.2.1' }, body: JSON.stringify(body) }), env }) as any;

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('royxat-email-kod', () => {
  it('kod xeshi RPCga boradi, kod esa faqat Resendga boradi', async () => {
    const fetchMock = vi.fn(async (url: string, init?: { body?: string }) => {
      if (url.includes('t2_royxat_email_kod_yarat_v1')) return { ok: true, json: async () => ({ ok: true, tasdiqlash_id: '11111111-1111-4111-8111-111111111111' }) };
      if (url === 'https://api.resend.com/emails') { expect(init?.body).toContain('123400'); return { ok: true, json: async () => ({ id: 'mail' }) }; }
      if (url.includes('t2_royxat_email_kod_yuborildi_v1')) return { ok: true, json: async () => ({ ok: true }) };
      throw new Error(url);
    });
    vi.stubGlobal('fetch', fetchMock);
    // yangiKod() crypto RNG + rejection sampling ishlatadi: birinchi qiymat chegarada
    // (4772 * 900000) — rad etilishi shart; ikkinchisi 23400 → kod 100000 + 23400.
    const qiymat = (n: number) => <T,>(a: T): T => { (a as unknown as Uint32Array)[0] = n; return a; };
    const rng = vi.spyOn(crypto, 'getRandomValues')
      .mockImplementationOnce(qiymat(4772 * 900_000))
      .mockImplementationOnce(qiymat(23_400));
    const r = await onRequestPost(ctx({ email: 'Aziz@Gmail.com' }));
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ ok: true, tasdiqlash_id: '11111111-1111-4111-8111-111111111111' });
    expect(rng).toHaveBeenCalledTimes(2);
    expect(rng.mock.calls[0][0]).toBeInstanceOf(Uint32Array);
    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual([
      expect.stringContaining('t2_royxat_email_kod_yarat_v1'),
      'https://api.resend.com/emails',
      expect.stringContaining('t2_royxat_email_kod_yuborildi_v1'),
    ]);
    const mailBody = JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
    expect(mailBody.to).toEqual(['aziz@gmail.com']);
    expect(mailBody.text).toContain('kodi: 123400\n');
    const rpcBody = String(fetchMock.mock.calls[0][1]?.body);
    expect(rpcBody).not.toContain('123400');
    expect(JSON.parse(rpcBody).p_email).toBe('aziz@gmail.com');
    expect(JSON.parse(rpcBody).p_kod_xesh).toMatch(/^[0-9a-f]{64}$/);
    expect(String(fetchMock.mock.calls[2][1]?.body)).not.toContain('123400');
  });

  it('email xizmati sozlanmagan bo‘lsa kod yaratmaydi', async () => {
    const fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock);
    const r = await onRequestPost(ctx({ email: 'aziz@gmail.com' }, { ...ENV, RESEND_API_KEY: '' }));
    expect(r.status).toBe(503); expect(fetchMock).not.toHaveBeenCalled();
  });

  it('EMAIL_FROM berilmasa Resend sinov manzili ishlatiladi; Resend 403 → EMAIL_SINOV_REJIMI (aniq xabar)', async () => {
    let from = '';
    const fetchMock = vi.fn(async (url: string, init?: { body?: string }) => {
      if (url.includes('t2_royxat_email_kod_yarat_v1')) return { ok: true, json: async () => ({ ok: true, tasdiqlash_id: '11111111-1111-4111-8111-111111111111' }) };
      if (url === 'https://api.resend.com/emails') { from = JSON.parse(String(init?.body)).from; return { ok: false, status: 403, json: async () => ({}) }; }
      throw new Error(url);
    });
    vi.stubGlobal('fetch', fetchMock);
    const r = await onRequestPost(ctx({ email: 'boshqa@gmail.com' }, { ...ENV, EMAIL_FROM: '' }));
    expect(from).toBe('QURAI <onboarding@resend.dev>');
    expect(r.status).toBe(503);
    expect(((await r.json()) as { code?: string }).code).toBe('EMAIL_SINOV_REJIMI');
    expect(fetchMock.mock.calls.some((c) => String(c[0]).includes('t2_royxat_email_kod_yuborildi_v1'))).toBe(false);
  });
});

describe('royxat-email-kod: Turnstile (TURNSTILE_SECRET bilan yoqiladi)', () => {
  it('sir yo\'q: token talab qilinmaydi (eski ilovalar ishlaydi)', async () => {
    const f = vi.fn(async (u: string) => String(u).includes('resend') ? Response.json({ id: 'x' }) : Response.json({ ok: true, tasdiqlash_id: 'v1' }));
    vi.stubGlobal('fetch', f);
    const r = await onRequestPost(ctx({ email: 'a@b.uz' }));
    expect(r.status).toBe(200);
  });
  it('sir bor, token yo\'q: 403 TURNSTILE_KERAK, ilovani yangilash xabari, kod yaratilmaydi', async () => {
    const f = vi.fn(); vi.stubGlobal('fetch', f);
    const r = await onRequestPost(ctx({ email: 'a@b.uz' }, { ...ENV, TURNSTILE_SECRET: 's' } as any));
    expect(r.status).toBe(403);
    const d = await r.json() as { code: string; xabar: string };
    expect(d.code).toBe('TURNSTILE_KERAK'); expect(d.xabar).toContain('yangilang');
    expect(f).not.toHaveBeenCalled();
  });
  it('sir bor, token bor (mobil ilova): siteverify ga yuboriladi va kod yuboriladi', async () => {
    const f = vi.fn(async (u: string) => String(u).includes('siteverify') ? Response.json({ success: true })
      : String(u).includes('resend') ? Response.json({ id: 'x' }) : Response.json({ ok: true, tasdiqlash_id: 'v1' }));
    vi.stubGlobal('fetch', f);
    const r = await onRequestPost(ctx({ email: 'a@b.uz', turnstile_token: 'tok' }, { ...ENV, TURNSTILE_SECRET: 's' } as any));
    expect(r.status).toBe(200);
    expect(f.mock.calls.some((c) => String(c[0]).includes('siteverify'))).toBe(true);
  });
});
