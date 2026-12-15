import { describe, expect, it } from 'vitest';
import { narxJavobi, narxOchiq } from './narx-ochiq';

const qator = (kod: string, token: number, narx: number, placeholder: boolean) => ({ kod, nom: kod, token, narx_som: narx, placeholder, tartib: 1 });
const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_KEY: 'srv' };

describe('narxJavobi', () => {
  it('placeholder=true bo\'lsa raqam QAYTMAYDI', () => {
    expect(narxJavobi([qator('p500', 500, 50000, true), qator('p1100', 1100, 100000, true)])).toEqual({ ok: true, placeholder: true, paketlar: [] });
  });
  it('bittasi ham placeholder bo\'lsa — hammasi yopiq', () => {
    expect(narxJavobi([qator('a', 500, 50000, false), qator('b', 1100, 100000, true)]).paketlar).toEqual([]);
  });
  it('bo\'sh, noma\'lum yoki placeholder belgisi yo\'q (null/undefined) — yopiq', () => {
    expect(narxJavobi([]).placeholder).toBe(true);
    expect(narxJavobi(null).placeholder).toBe(true);
    expect(narxJavobi([{ kod: 'a', token: 5, narx_som: 5 }]).placeholder).toBe(true);
  });
  it('hammasi tasdiqlangan — faqat oq ro\'yxat maydonlari', () => {
    const j = narxJavobi([{ ...qator('p500', 500, 50000, false), ichki: 'x' }]);
    expect(j).toEqual({ ok: true, placeholder: false, paketlar: [{ kod: 'p500', nom: 'p500', token: 500, narx_som: 50000 }] });
  });
  it('noto\'g\'ri son — yopiq', () => {
    expect(narxJavobi([qator('a', 0, 50000, false)]).placeholder).toBe(true);
  });
});

describe('narxOchiq', () => {
  it('t2_token_paket ni service kalit bilan o\'qiydi va keshlanadigan javob beradi', async () => {
    let url = ''; let auth = '';
    const f = (async (u: string, init: RequestInit) => { url = u; auth = String((init.headers as Record<string, string>).Authorization); return Response.json([qator('p500', 500, 50000, false)]); }) as unknown as typeof fetch;
    const r = await narxOchiq(env, f);
    expect(url).toContain('/rest/v1/t2_token_paket?');
    expect(url).toContain('faol=eq.true');
    expect(auth).toBe('Bearer srv');
    expect(r.headers.get('Cache-Control')).toContain('s-maxage');
    expect((await r.json() as { placeholder: boolean }).placeholder).toBe(false);
  });
  it('baza xatosi — 502, keshlanmaydi, raqamsiz', async () => {
    const r = await narxOchiq(env, (async () => new Response('x', { status: 400 })) as unknown as typeof fetch);
    expect(r.status).toBe(502);
    expect(r.headers.get('Cache-Control')).toBe('no-store');
  });
  it('sozlama yo\'q — 503', async () => {
    expect((await narxOchiq({})).status).toBe(503);
  });
});
