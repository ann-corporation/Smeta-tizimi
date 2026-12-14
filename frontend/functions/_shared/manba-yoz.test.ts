/** manba-yoz: so'rov (tana yoki cookie yoki ilova sarlavhasi) -> tozalangan yuk -> t2_royxat_manba_yoz_v1; xato ro'yxatni to'smaydi. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { manbaniYoz, manbaYukiOl } from './manba-yoz';

const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_KEY: 'k' };
const req = (h: Record<string, string> = {}) => new Request('https://qurai.uz/api/kirish-google', { method: 'POST', headers: h });
afterEach(() => { vi.unstubAllGlobals(); });

describe('manbaYukiOl', () => {
  it('tanadagi manba ustun; kanal serverda hisoblanadi', () => {
    const y = manbaYukiOl(req(), { manba: { utm_source: 'google', utm_medium: 'cpc', kanal: 'instagram' } });
    expect(y).toMatchObject({ kanal: 'google_ads', utm_source: 'google', platforma: 'veb' });
  });
  it('tana yo\'q bo\'lsa qurai_manba cookie dan', () => {
    const c = encodeURIComponent(JSON.stringify({ klik_turi: 'fbclid', klik_id: 'f1', referrer: 'https://l.facebook.com/l.php?u=1' }));
    expect(manbaYukiOl(req({ Cookie: `sess=1; qurai_manba=${c}` }))).toMatchObject({ kanal: 'facebook', klik_id: 'f1', referrer: 'l.facebook.com/l.php' });
  });
  it('ilova sarlavhasi (Android/Windows) -> ilova', () => {
    expect(manbaYukiOl(req({ 'X-Smeta-Desktop-Version': '1.4.2' }))).toMatchObject({ kanal: 'ilova', platforma: 'ilova' });
  });
  it('hech narsa yo\'q -> direct', () => { expect(manbaYukiOl(req())).toMatchObject({ kanal: 'direct', platforma: 'veb' }); });
});

describe('manbaniYoz', () => {
  it('RPC ga id va tozalangan yukni yuboradi', async () => {
    const f = vi.fn(async (_u: string, init?: RequestInit) => { void init; return Response.json({ ok: true }); });
    vi.stubGlobal('fetch', f);
    expect(await manbaniYoz(env, req(), { manba: { utm_campaign: 'bahor', utm_source: 'a@b.uz' } }, { foydalanuvchi_id: 42 })).toBe(true);
    const [url, init] = f.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('/rest/v1/rpc/t2_royxat_manba_yoz_v1');
    const b = JSON.parse(String(init.body));
    expect(b.p_foydalanuvchi_id).toBe(42); expect(b.p_login).toBeNull();
    expect(b.p_manba.utm_campaign).toBe('bahor'); expect(b.p_manba.utm_source).toBeUndefined();
  });
  it('login bo\'yicha (id yo\'q)', async () => {
    const f = vi.fn(async () => Response.json({ ok: true })); vi.stubGlobal('fetch', f);
    await manbaniYoz(env, req(), {}, { login: 'a@b.uz' });
    const b = JSON.parse(String((f.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(b.p_foydalanuvchi_id).toBeNull(); expect(b.p_login).toBe('a@b.uz');
  });
  it('xato/tarmoq/sozlanmagan - throw qilmaydi (ro\'yxat to\'smaydi)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('tarmoq'); }));
    expect(await manbaniYoz(env, req(), {}, { foydalanuvchi_id: 1 })).toBe(false);
    expect(await manbaniYoz({}, req(), {}, { foydalanuvchi_id: 1 })).toBe(false);
    expect(await manbaniYoz(env, req(), {}, {})).toBe(false);
  });
});
