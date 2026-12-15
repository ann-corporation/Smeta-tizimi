import { afterEach, describe, expect, it, vi } from 'vitest';
import { kanalAniqla, paketVersiyalari, rozilikYukiOl, rozilikniYoz, rozilikniYozAgarBor } from './rozilik';
import { rozilikAmali, rozilikHolatJavobi } from './rozilik-api';

const ENV = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_KEY: 'k' };
const TOLIQ = { shartlar: true, maxfiylik: true, shaxsiy_malumot: true };
const req = (h: Record<string, string> = {}) => new Request('https://qurai.uz/api/profil', { method: 'POST', headers: h });

afterEach(() => vi.unstubAllGlobals());

describe('rozilik yuki (clickwrap)', () => {
  it('uchala katakcha ANIQ true bo\'lmasa yuk yo\'q', () => {
    expect(rozilikYukiOl({})).toBeNull();
    expect(rozilikYukiOl({ rozilik: { ...TOLIQ, maxfiylik: false } })).toBeNull();
    expect(rozilikYukiOl({ rozilik: { ...TOLIQ, shartlar: 'true' } })).toBeNull();
    expect(rozilikYukiOl({ rozilik: { shartlar: true, maxfiylik: true } })).toBeNull();
  });
  it('to\'liq bo\'lsa versiyalar: mijoz bergan yoki paketdagi joriy', () => {
    expect(rozilikYukiOl({ rozilik: TOLIQ })?.versiyalar).toEqual(paketVersiyalari());
    expect(rozilikYukiOl({ rozilik: { ...TOLIQ, versiyalar: { shartlar: '2020-01-01', maxfiylik: 'zzz' } } })?.versiyalar)
      .toEqual({ ...paketVersiyalari(), shartlar: '2020-01-01' });
  });
  it('kanal mijoz so\'zidan emas, sarlavhadan aniqlanadi', () => {
    expect(kanalAniqla(req())).toBe('web');
    expect(kanalAniqla(req({ 'X-Smeta-Desktop-Version': '1', 'User-Agent': 'okhttp Android 14' }))).toBe('android');
    expect(kanalAniqla(req({ 'X-Smeta-Desktop-Version': '1', 'User-Agent': 'Windows' }))).toBe('windows');
  });
});

describe('rozilik yozish', () => {
  const fetchSoxta = (javob: unknown, status = 200) => {
    const chaqiruv: { url: string; body: Record<string, unknown> }[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => { chaqiruv.push({ url, body: JSON.parse(String(init.body)) }); return new Response(JSON.stringify(javob), { status }); }));
    return chaqiruv;
  };
  it('IP xesh qilinadi, kanal/rejim serverda, UA qisqartiriladi, matn xeshi yuborilmaydi', async () => {
    const c = fetchSoxta({ ok: true, yozildi: 3 });
    const r = await rozilikniYoz(ENV, new Request('https://qurai.uz/x', { headers: { 'CF-Connecting-IP': '203.0.113.9', 'User-Agent': 'U'.repeat(500) } }), { foydalanuvchi_id: 7 }, { versiyalar: paketVersiyalari() }, '00000000-0000-4000-8000-000000000001');
    expect(r.ok).toBe(true);
    const b = c[0].body;
    expect(c[0].url).toContain('/rpc/t2_royxat_rozilik_yoz_v1');
    expect(b.p_foydalanuvchi_id).toBe(7); expect(b.p_kanal).toBe('web'); expect(b.p_rejim).toBe('sinov');
    expect(String(b.p_ip_belgi)).toMatch(/^[0-9a-f]{16}$/); expect(JSON.stringify(b)).not.toContain('203.0.113.9');
    expect(String(b.p_user_agent).length).toBe(160);
    expect(b).not.toHaveProperty('p_matn_hash');
  });
  it('yangi hisob: login bo\'yicha yoziladi; foydalanuvchi ham login ham yo\'q bo\'lsa - yozilmaydi', async () => {
    const c = fetchSoxta({ ok: true });
    await rozilikniYoz(ENV, req(), { login: 'a@b.uz' }, { versiyalar: paketVersiyalari() });
    expect(c[0].body.p_login).toBe('a@b.uz'); expect(c[0].body.p_foydalanuvchi_id).toBeNull();
    const r = await rozilikniYoz(ENV, req(), {}, { versiyalar: paketVersiyalari() });
    expect(r.code).toBe('FOYDALANUVCHI_KERAK'); expect(c.length).toBe(1);
  });
  it('rozilikniYozAgarBor: katakcha belgilanmagan bo\'lsa hech narsa yozilmaydi (darvoza keyin so\'raydi)', async () => {
    const c = fetchSoxta({ ok: true });
    await rozilikniYozAgarBor(ENV, req(), { amal: 'tasdiqla' }, { foydalanuvchi_id: 7 });
    expect(c.length).toBe(0);
    await rozilikniYozAgarBor(ENV, req(), { rozilik: TOLIQ }, { foydalanuvchi_id: 7 });
    expect(c.length).toBe(1);
  });
  it('baza xatosi throw qilmaydi (ro\'yxatni to\'smaydi)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('tarmoq'); }));
    await expect(rozilikniYoz(ENV, req(), { foydalanuvchi_id: 7 }, { versiyalar: paketVersiyalari() })).resolves.toMatchObject({ ok: false });
  });
});

describe('rozilik-api (profil orqali)', () => {
  it('holat: migratsiya yo\'q (404) -> kerak:false, nomalum:true (darvoza qulflamaydi)', async () => {
    fetchSoxtaHolat(404, { message: 'not found' });
    const j = await (await rozilikHolatJavobi(ENV, 7)).json() as { kerak: boolean; nomalum?: boolean };
    expect(j.kerak).toBe(false); expect(j.nomalum).toBe(true);
  });
  it('holat: yetishmaydi -> kerak:true + sahifa havolalari', async () => {
    fetchSoxtaHolat(200, { ok: true, kerak: true, yetishmaydi: ['shartlar'], joriy: [{ hujjat: 'shartlar', versiya: '2026-12-16', hash: 'h' }] });
    const j = await (await rozilikHolatJavobi(ENV, 7)).json() as { kerak: boolean; joriy: { sahifa: string }[] };
    expect(j.kerak).toBe(true); expect(j.joriy[0].sahifa).toBe('/sinov-shartlar');
  });
  it('qabul: katakchasiz 400; VERSIYA_ESKIRGAN 409; qaytar -> /hisobni-ochirish', async () => {
    expect((await rozilikAmali(ENV, req(), 7, { amal: 'rozilik_qabul' })).status).toBe(400);
    fetchSoxtaHolat(200, { ok: false, code: 'VERSIYA_ESKIRGAN' });
    expect((await rozilikAmali(ENV, req(), 7, { amal: 'rozilik_qabul', rozilik: TOLIQ })).status).toBe(409);
    fetchSoxtaHolat(200, { ok: true, yozildi: 3 });
    const q = await (await rozilikAmali(ENV, req(), 7, { amal: 'rozilik_qaytar' })).json() as { ok: boolean; keyingi: string };
    expect(q.ok).toBe(true); expect(q.keyingi).toBe('/hisobni-ochirish');
  });
});

function fetchSoxtaHolat(status: number, tana: unknown) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(tana), { status })));
}
