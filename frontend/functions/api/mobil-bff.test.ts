// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { base64url, deviceHash, ANDROID_ORIGIN, DESKTOP_ORIGIN } from '../_shared/desktop-device';
import { sessiyaOl } from '../_shared/auth';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { otaKeshTozala } from '../_shared/ota-kesh';
import { onRequestPost as gateway, MOBIL_PATH, yolRuxsat } from './mobil/bff';

const env = { SUPABASE_URL: 'https://synthetic.supabase.co', SUPABASE_KEY: 'synthetic-only', SESSIYA_KALIT: 'synthetic-only'.repeat(3),
  GAS_URL: 'https://synthetic.invalid', GAS_TOKEN: 'synthetic' };
const deviceId = '00000000-0000-4000-8000-000000000001';
const token = base64url(new Uint8Array(32).fill(33));
let expires = 0;
let calls: { path: string; body: any }[] = [];
beforeEach(() => {
  expires = Date.now() + 7 * 86400_000; calls = [];
  vakolatKeshTozala(); otaKeshTozala();
  vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
    const u = new URL(String(raw));
    const b = init?.body ? JSON.parse(String(init.body)) : {};
    calls.push({ path: u.pathname, body: b });
    if (u.pathname.endsWith('/t2_ish_joylarim_v1')) return Response.json({ ok: true, ish_joylari: [], ishlar: [] });
    if (u.pathname.endsWith('/t2_desktop_qurilma_tekshir_v2')) return Response.json(b.p_token_hash === await deviceHash(token) ?
      { ok: true, device_id: deviceId, foydalanuvchi_id: 7, tugaydi: expires, sessiya_exp: expires, versiya: 1 } : { ok: false });
    if (u.pathname.endsWith('/t2_men_v1')) return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' },
      context_kompaniyalar: [{ kompaniya_id: 8, effective_role: 'pto', permissions: ['company.read', 'document.read'] }] });
    if (u.pathname.endsWith('/t2_jarvis_suhbat_mutate_v1')) return Response.json({ ok: true, id: 'test', etag: 'b'.repeat(32) });
    throw new Error('Unexpected synthetic upstream: ' + u.pathname);
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vakolatKeshTozala(); otaKeshTozala(); });
function native(body: unknown, origin = ANDROID_ORIGIN, bearer = token) {
  return new Request('https://site.test/api/mobil/bff', { method: 'POST', headers: { Authorization: 'Bearer ' + bearer, Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
}
const ctx = (request: Request) => ({ request, env, data: {}, next: vi.fn() } as never);
const bff = (path: string, method = 'GET', body?: unknown) => gateway(ctx(native({ path, method, ...(body == null ? {} : { body }) })));

describe('mobil BFF (Android native)', () => {
  it('rejects a recovered Jarvis batch from another device before invoking the handler', async () => {
    const r = await bff('/api/agent-ish', 'POST', { amal: 'suhbat_mutate', harakat: 'append',
      jarvis_device_id: '00000000-0000-4000-8000-000000000002', kompaniya_id: 8, klient_id: 'test' });
    expect(r.status).toBe(403);
    expect(await r.json()).toMatchObject({ code: 'JARVIS_DEVICE_SCOPE' });
    expect(calls.some(c => c.path.endsWith('/t2_jarvis_suhbat_mutate_v1'))).toBe(false);
  });
  it('replays a batch only as the verified device actor and keeps the original operation ID', async () => {
    const operation = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
    const r = await bff('/api/agent-ish', 'POST', { amal: 'suhbat_mutate', harakat: 'append',
      jarvis_device_id: deviceId, kompaniya_id: 8, klient_id: 'test', etag: 'a'.repeat(32),
      operation_id: operation, xabarlar: [{ r: 'user', m: 'Synthetic question' }] });
    expect(r.status).toBe(200);
    expect(calls.find(c => c.path.endsWith('/t2_jarvis_suhbat_mutate_v1'))?.body).toEqual({
      p_actor_id: 7, p_kompaniya_id: 8, p_klient_id: 'test', p_amal: 'append', p_etag: 'a'.repeat(32),
      p_operation_id: operation, p_sarlavha: null, p_xabarlar: [{ r: 'user', m: 'Synthetic question' }],
    });
  });
  it('rejects an unknown device token with 401', async () => {
    const bad = base64url(new Uint8Array(32).fill(9));
    const res = await gateway(ctx(native({ path: '/api/sessiya', method: 'GET' }, ANDROID_ORIGIN, bad)));
    expect(res.status).toBe(401);
  });
  it.each(['https://smeta-tizimi.pages.dev', 'app://qurai-android.evil', 'null', ''])('rejects wrong origin %s', async origin => {
    expect(await sessiyaOl(native({}, origin), env)).toBeNull();
    expect((await gateway(ctx(native({ path: '/api/sessiya', method: 'GET' }, origin)))).status).toBe(401);
  });
  it('accepts the Android origin only with a verified bearer; desktop origin keeps working', async () => {
    expect(await sessiyaOl(native({}, ANDROID_ORIGIN), env)).toMatchObject({ foydalanuvchi_id: 7 });
    expect(await sessiyaOl(native({}, DESKTOP_ORIGIN), env)).toMatchObject({ foydalanuvchi_id: 7 });
    const cookieOnly = new Request('https://site.test/api/sessiya', { headers: { Origin: ANDROID_ORIGIN } });
    expect(await sessiyaOl(cookieOnly, env)).toBeNull();
  });
  it.each([
    { path: 'https://evil.test/api/sessiya', method: 'GET' }, { path: '/api/kirish', method: 'POST' },
    { path: '/api/gas', method: 'POST' }, { path: '/api/desktop/lease', method: 'POST' },
    { path: '/api/sessiya', method: 'DELETE' }, { path: '/api/sessiya', method: 'POST' },
    { path: '/api/sessiya', method: 'GET', headers: { Cookie: 'forged' } }, { path: '/api/ai-savol', method: 'GET' },
  ])('refuses non-allowlisted target %j', async body => {
    expect((await gateway(ctx(native(body)))).status).toBe(400);
  });
  it('happy path: /sessiya passes through with live authority, no cookie leak; role never from token', async () => {
    const r = await bff('/api/sessiya');
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ foydalanuvchi_id: 7, rol: 'pto', tugaydi: expires });
    expect(r.headers.get('Set-Cookie')).toBeNull();
    expect(r.headers.get('Cache-Control')).toBe('no-store');
    expect(calls.some(c => c.path.endsWith('/t2_men_v1'))).toBe(true);
  });
  it('workplace read with any section is dispatched with the device actor', async () => {
    const res = await bff('/api/ish-joyi?bolim=joylarim');
    expect(res.status).toBe(200);
    expect(calls.find(c => c.path.endsWith('/t2_ish_joylarim_v1'))?.body).toEqual({ p_actor_id: 7 });
  });
  it('dispatches approval decisions (hujjat-aylanish POST) and photo linking (foto-dalil POST) as the device actor', async () => {
    const r = await bff('/api/hujjat-aylanish', 'POST', { amal: 'zanjir_qaror', kompaniya_id: 8, zanjir_id: 3, qaror: 'tasdiqlash' });
    expect(r.status).not.toBe(400);
    const f = await bff('/api/foto-dalil', 'POST', { amal: 'ochir', id: 1 });
    expect(f.status).not.toBe(400);
  });
  it('allows invite-code join (ish-joyi POST) and module picks (modullarim) as the device actor, never a client actor', async () => {
    const j = await bff('/api/ish-joyi', 'POST', { amal: 'qoshil', kod: 'ABCD' });
    const notTarget = async (r: Response) => expect(((await r.json().catch(() => ({}))) as { code?: string }).code).not.toBe('TARGET_INVALID');
    await notTarget(j);
    await notTarget(await bff('/api/modullarim?kompaniya_id=8'));
    const m = await bff('/api/modullarim', 'POST', { kompaniya_id: 8, tanlangan: [], tartib: [], expected_version: 0 });
    await notTarget(m);
    expect((await bff('/api/kirish-taklif', 'POST', {})).status).toBe(400);
  });
  it('bounds body size to 2 MB', async () => {
    expect((await gateway(ctx(native({ path: '/api/sb', method: 'POST', body: 'a'.repeat(2 * 1024 * 1024) })))).status).toBe(413);
  });
  it('refuses a GET with body and a malformed envelope', async () => {
    expect((await gateway(ctx(native({ path: '/api/sessiya', method: 'GET', body: {} })))).status).toBe(400);
    expect((await gateway(ctx(native({ path: '/api/sessiya', method: 'GET', extra: 1 })))).status).toBe(400);
  });
});

describe('mobil BFF: warehouse (Ombor) paths reach the unchanged sb / sb-yoz handlers', () => {
  const kompaniya_id = 8;
  const opId = '3f2b8c1e-5a4d-4e6f-9a7b-1c2d3e4f5a6b';
  // Re-stub fetch so the synthetic upstream also answers the warehouse RPCs; everything else keeps the shared behaviour.
  const stubWarehouse = () => {
    const base = globalThis.fetch as unknown as (raw: string, init?: RequestInit) => Promise<Response>;
    vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
      const u = new URL(String(raw));
      if (/\/(t2_sklad_markaziy_qoldiq_v1|t2_sklad_markaziy_berdim_v1|t2_skladga_yozish)$/.test(u.pathname)) {
        calls.push({ path: u.pathname, body: init?.body ? JSON.parse(String(init.body)) : {} });
        return Response.json({ ok: true, qatorlar: [], takror: false });
      }
      return base(raw, init);
    }));
  };
  it('the allowlist accepts the warehouse read and write targets (no new path is needed)', async () => {
    stubWarehouse();
    for (const [path, body] of [
      ['/api/sb', { soro: 'sklad_markaziy_qoldiq_v1', kompaniya_id, sklad_id: 7, qidir: '', limit: 200 }],
      ['/api/sb-yoz', { amal: 'sklad_berdim_v1', kompaniya_id, sklad_id: 7, obyekt_id: 101, nomi: 'S', birligi: 'qop', miqdor: '12.5', sana: '2026-11-15', operation_id: opId }],
      ['/api/sb-yoz', { amal: 'skladga_yozish', kompaniya_id, operatsiya: 'prixod', obyekt_id: 101, turi: 'mat', sana: '2026-11-15', nomi: 'S', birligi: 'qop', obyomi: 12.5, operation_id: opId }],
    ] as const) {
      const res = await bff(path, 'POST', body);
      expect(res.status, path + ' ' + body[('amal' in body ? 'amal' : 'soro') as never]).not.toBe(400);   // 400 = TARGET_INVALID from the gateway
    }
  });
  it('refuses a warehouse call on a path outside the allowlist', async () => {
    expect((await gateway(ctx(native({ path: '/api/sklad', method: 'POST', body: {} })))).status).toBe(400);
  });
});

describe('mobil BFF: obuna (egasi 18.12) — 2 o\'qish (sb) + 2 yozish (sb-yoz), actor sessiyadan, javob tozalangan', () => {
  const kompaniya_id = 8;
  const opId = '3f2b8c1e-5a4d-4e6f-9a7b-1c2d3e4f5a6c';
  const urls: URL[] = [];
  const stubObuna = () => {
    const base = globalThis.fetch as unknown as (raw: string, init?: RequestInit) => Promise<Response>;
    vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
      const u = new URL(String(raw));
      if (/\/t2_obuna_holat_v1$/.test(u.pathname)) {
        urls.push(u);
        return Response.json({ ok: true, balans: 9, obuna: { reja_kod: 'pro', nom: 'Pro', daraja: 'shaxsiy', davr: 'oylik', tugaydi: 'T', ortiqcha_ruxsat: false, ortiqcha_kim: 'shaxsiy', boshqara_oladi: true, limit_5soat: 1000 },
          oyna_5soat: { foiz: 42, tiklanadi: 'T', sarf: 420 }, hafta: null, sorov: null });
      }
      if (/\/t2_obuna_rejalar_v1$/.test(u.pathname)) { urls.push(u); return Response.json({ ok: true, qqs_foiz: 12, rejalar: [{ kod: 'pro', nom: 'Pro', daraja: 'shaxsiy', narx_belgilandi: false, oylik_som: null, yillik_som: null, imkoniyatlar: [], limit_hafta: 5 }] }); }
      if (/\/(t2_obuna_sorov_v1|t2_obuna_ortiqcha_v1)$/.test(u.pathname)) {
        calls.push({ path: u.pathname, body: init?.body ? JSON.parse(String(init.body)) : {} });
        return Response.json({ ok: true, holat: 'kutilmoqda' });
      }
      return base(raw, init);
    }));
  };
  it('o\'qish: obuna_holat_v1 / obuna_rejalar_v1 yetadi; limit soni va oyna sarfi javobda yo\'q', async () => {
    stubObuna();
    for (const soro of ['obuna_holat_v1', 'obuna_rejalar_v1']) {
      const res = await bff('/api/sb', 'POST', { soro, kompaniya_id });
      expect(res.status, soro).not.toBe(400);
      expect(JSON.stringify(await res.json()), soro).not.toMatch(/limit_|"sarf"/);
    }
    expect(urls.map((x) => x.searchParams.get('p_kompaniya_id'))).toEqual(['8', '8']);
    expect(urls.every((x) => Number(x.searchParams.get('p_actor_id')) > 0)).toBe(true);
  });
  it('yozish: obuna_sorov_v1 / obuna_ortiqcha_v1 yetadi; actor sessiyadan (tanadagi actor e\'tiborsiz)', async () => {
    stubObuna();
    const r1 = await bff('/api/sb-yoz', 'POST', { amal: 'obuna_sorov_v1', kompaniya_id, reja_kod: 'pro', davr: 'oylik', orinlar: 1, operation_id: opId, p_actor_id: 1 });
    const r2 = await bff('/api/sb-yoz', 'POST', { amal: 'obuna_ortiqcha_v1', kompaniya_id, ruxsat: true, operation_id: opId });
    expect([r1.status, r2.status], await r1.clone().text()).not.toContain(400);
    const yuk = calls.filter((c) => /t2_obuna_(sorov|ortiqcha)_v1$/.test(c.path)).map((c) => c.body as Record<string, unknown>);
    expect(yuk, `${r1.status} ${await r1.clone().text()} | ${r2.status} ${await r2.clone().text()}`).toHaveLength(2);
    expect(yuk[0]).toMatchObject({ p_kompaniya_id: kompaniya_id, p_reja_kod: 'pro', p_davr: 'oylik', p_orinlar: 1, p_operation_id: opId });
    expect(yuk[1]).toMatchObject({ p_kompaniya_id: kompaniya_id, p_ruxsat: true, p_operation_id: opId });
    expect(yuk.every((b) => Number(b.p_actor_id) > 1)).toBe(true);
  });
  it('noto\'g\'ri yuk shlyuzda rad etiladi (davr, ruxsat turi)', async () => {
    stubObuna();
    expect((await bff('/api/sb-yoz', 'POST', { amal: 'obuna_sorov_v1', kompaniya_id, reja_kod: 'pro', davr: 'kunlik', operation_id: opId })).status).toBe(400);
    expect((await bff('/api/sb-yoz', 'POST', { amal: 'obuna_ortiqcha_v1', kompaniya_id, ruxsat: 'ha', operation_id: opId })).status).toBe(400);
  });
});

describe('mobil BFF: kompaniya yuki -> oylik USD (obuna_yuk_hisob_v1, o\'qish) — actor sessiyadan, javob tozalangan', () => {
  it('o\'qish yetadi; limit/ichki maydonlar javobda yo\'q; actor va kompaniya serverda qo\'yiladi', async () => {
    const urls: URL[] = [];
    const base = globalThis.fetch as unknown as (raw: string, init?: RequestInit) => Promise<Response>;
    vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
      const u = new URL(String(raw));
      if (/\/t2_obuna_yuk_hisob_v1$/.test(u.pathname)) {
        urls.push(u);
        return Response.json({ ok: true, reja_kod: 'jamoa_oddiy', nom: 'Jamoa Oddiy', obuna_faol: false, baza_usd: 15, baza_som: 150000, yuk: { azo: 4, obyekt: 6, disk_mb: 1200, oylik_sarf: 300 }, kvota: { azo: 3, obyekt: 5, disk_mb: 1000, oylik_sarf: 20000 },
          qoshimcha: [{ ulchov: 'azo', nom: 'Qo\u2018shimcha a\u2019zo', ortiqcha: 1, qadam: 1, birlik_soni: 1, qadam_usd: 4, usd: 4, qadam_som: 40000, som: 40000, tannarx: 1 }], jami_usd: 19, jami_som: 190000, qqs_foiz: 12, limit_hafta: 99, keshdan: true });
      }
      return base(raw, init);
    }));
    const res = await bff('/api/sb', 'POST', { soro: 'obuna_yuk_hisob_v1', kompaniya_id: 8 });
    expect(res.status).not.toBe(400);
    const txt = JSON.stringify(await res.json());
    expect(txt).toMatch(/jami_som/);
    expect(txt).not.toMatch(/limit_|tannarx|keshdan|usd/);   // mijozga FAQAT so‘m (egasi 18.12)
    expect(urls.map((x) => x.searchParams.get('p_kompaniya_id'))).toEqual(['8']);
    expect(urls.every((x) => Number(x.searchParams.get('p_actor_id')) > 0)).toBe(true);
  });
});
describe('mobil BFF: @username (profil) and Jarvis (ai-savol)', () => {
  const notTarget = async (r: Response) => expect(((await r.json().catch(() => ({}))) as { code?: string }).code).not.toBe('TARGET_INVALID');
  it.each(['username_ol', 'username_tekshir', 'username_belgila', 'username_sozlama', 'qidir', 'kompaniyadosh_qidir', 'username_ommaviy', 'taklif_royxat', 'taklif_javob', 'yangila'])
    ('allows the profil action %s', async amal => { await notTarget(await bff('/api/profil', 'POST', { amal })); });
  it.each(['parol', 'google_ulash', 'google_uzish', 'hisob_birlashtir', 'usul_uz', 'birlashtir_email_kod', 'usullar', '', undefined])
    ('refuses the account-security / unknown profil action %s', async amal => {
      expect((await bff('/api/profil', 'POST', { amal })).status).toBe(400);
    });
  it('allows the read-only GET /api/profil, refuses a profil POST without a body', async () => {
    await notTarget(await bff('/api/profil'));
    expect((await bff('/api/profil', 'POST')).status).toBe(400);
  });
});

describe('mobil BFF: P10 profile, sessions, texnadzor, notification preferences', () => {
  const notTarget = async (r: Response) => expect(((await r.json().catch(() => ({}))) as { code?: string }).code).not.toBe('TARGET_INVALID');
  it('boshqa_sessiyalar_chiqish re-enrols THIS device and returns the new token (Set-Cookie never leaks)', async () => {
    const base = globalThis.fetch as unknown as (raw: string, init?: RequestInit) => Promise<Response>;
    const seen: { path: string; body: any }[] = [];
    vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
      const u = new URL(String(raw)); const b = init?.body ? JSON.parse(String(init.body)) : {};
      if (u.pathname.endsWith('/t2_sessiya_bekor_v1')) return Response.json({ ok: true, sessiya_bekor_dan: new Date().toISOString() });
      if (u.pathname.endsWith('/t2_desktop_qurilma_yarat_v2')) { seen.push({ path: u.pathname, body: b }); return Response.json({ ok: true, device_id: b.p_device_id, tugaydi: b.p_sessiya_exp }); }
      if (u.pathname.endsWith('/t2_desktop_qurilma_bekor_v1')) { seen.push({ path: u.pathname, body: b }); return Response.json({ ok: true }); }
      return base(raw, init);
    }));
    const r = await bff('/api/profil', 'POST', { amal: 'boshqa_sessiyalar_chiqish', qurilma_nomi: 'Pixel', os: 'Android 14', ilova_versiya: '0.1.10' });
    expect(r.status).toBe(200);
    expect(r.headers.get('Set-Cookie')).toBeNull();
    const j = await r.json() as { ok: boolean; qurilma: { device_id: string; token: string; tugaydi: number } | null };
    expect(j.ok).toBe(true);
    expect(j.qurilma?.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(j.qurilma?.device_id).not.toBe(deviceId);
    const created = seen.find(s => s.path.endsWith('/t2_desktop_qurilma_yarat_v2'))!.body;
    expect(created).toMatchObject({ p_actor_id: 7, p_qurilma_nomi: 'Pixel', p_os: 'Android 14', p_ilova_versiya: '0.1.10' });
    expect(created.p_token_hash).toBe(await deviceHash(j.qurilma!.token));
    expect(seen.find(s => s.path.endsWith('/t2_desktop_qurilma_bekor_v1'))!.body).toMatchObject({ p_actor_id: 7, p_device_id: deviceId });
  });
  it('texnadzor reads: only the nazorat sections are reachable', async () => {
    for (const bolim of ['nazorat_uy', 'taqdimlar', 'nazorat_holat', 'f2_tekshiruv']) await notTarget(await bff(`/api/tomon?bolim=${bolim}&kompaniya_id=8`));
    for (const bolim of ['grant_saqla', 'qidir', 'tolovlar', 'sub_akt', '']) expect((await bff(`/api/tomon?bolim=${bolim}&kompaniya_id=8`)).status).toBe(400);
    expect((await bff('/api/tomon?kompaniya_id=8')).status).toBe(400);
  });
  it('subpudrat kabinetlari: faqat sub_* o\'qish bo\'limlari va yozish amallari; sub_topshir egasi ruxsati bilan ochiq (2026-12-28)', async () => {
    for (const bolim of ['sub_ishlarim', 'sub_boshqaruv', 'sub_aktlar', 'sub_tolov', 'sub_kun_navbat', 'sub_oy_xulosa']) await notTarget(await bff(`/api/tomon?bolim=${bolim}&kompaniya_id=8`));
    for (const amal of ['sub_topshir', 'sub_akt_yoz', 'sub_akt_yubor', 'sub_akt_qaytar', 'sub_qaror', 'sub_topshiriq_bekor', 'sub_kun_hisobot', 'sub_kun_qaror', 'sub_akt_qabulli']) await notTarget(await bff('/api/tomon', 'POST', { amal, kompaniya_id: 8 }));
    expect((await bff('/api/tomon?bolim=sub_akt&kompaniya_id=8')).status).toBe(400); // bitta akt tafsiloti qurilmaga ochilmaydi
    for (const amal of ['sub_grant', 'sub_']) expect((await bff('/api/tomon', 'POST', { amal, kompaniya_id: 8 })).status).toBe(400);
    expect((await bff('/api/tomon?bolim=sub_topshir&kompaniya_id=8')).status).toBe(400);
  });
  it('tender-p1: faqat native Ochiq tender amallari (POST) + o\'qish `bayonnoma`; ogohlantirish va GET yopiq', async () => {
    for (const amal of ['lot_smetadan', 'korsatish', 'aloqa', 'narx_manba', 'ish_qadam']) await notTarget(await bff('/api/tender-p1', 'POST', { amal, kompaniya_id: 8, data: {}, operation_id: 'op' }));
    // native Excel bayonnoma: faqat o'qish (operation_id yo'q), sayt bilan bir xil tana
    await notTarget(await bff('/api/tender-p1', 'POST', { amal: 'bayonnoma', kompaniya_id: 8, data: { rfq_id: 4 } }));
    for (const amal of ['ogohlantirish', 'x', '']) expect((await bff('/api/tender-p1', 'POST', { amal, kompaniya_id: 8, data: {} })).status).toBe(400);
    expect((await bff('/api/tender-p1')).status).toBe(400);
    expect(MOBIL_PATH.test('/api/tender-p1')).toBe(true);
    expect(MOBIL_PATH.test('/api/tender-p1-x')).toBe(false);
    expect(MOBIL_PATH.test('/api/tender-ochiq')).toBe(false);
  });
  it('texnadzor decisions: nazorat_qaror (+ remark) allowed; grants, payments, invites refused', async () => {
    await notTarget(await bff('/api/tomon', 'POST', { amal: 'nazorat_qaror', kompaniya_id: 8, taqdim_id: 3, qaror: 'rad', izoh: 'Armatura qadami noto\'g\'ri' }));
    for (const amal of ['taklif', 'kod_qabul', 'grant_saqla', 'tolov_qaror', 'taqdim_yarat', 'vakolat_ber', 'qaror', 'ichki_qaror', 'murojaat_hujjat', '']) expect((await bff('/api/tomon', 'POST', { amal })).status).toBe(400);
  });
  it('bitim cabinets: taqdimlar / murojaatlar read sections and write actions are reachable, the rest of /api/tomon is not', async () => {
    for (const bolim of ['taqdimlar', 'taqdim', 'aloqalar', 'murojaatlar', 'murojaat', 'murojaat_turlari', 'obyektlar']) await notTarget(await bff(`/api/tomon?bolim=${bolim}&kompaniya_id=8`));
    for (const amal of ['taqdim_qaytar', 'murojaat_yarat', 'murojaat_javob', 'murojaat_qaror', 'murojaat_bekor']) await notTarget(await bff('/api/tomon', 'POST', { amal, kompaniya_id: 8 }));
  });
  it('kompaniya-taklif + laboratoriya sorov_yarat: reachable through the gateway; qabul / korish / tekshiruv stay closed', async () => {
    for (const bolim of ['royxat', 'tomonlar']) await notTarget(await bff(`/api/kompaniya-taklif?bolim=${bolim}&kompaniya_id=8`));
    for (const amal of ['yarat', 'bekor']) await notTarget(await bff('/api/kompaniya-taklif', 'POST', { amal, kompaniya_id: 8 }));
    for (const amal of ['qabul', 'korish', 'tekshiruv_qaror']) expect((await bff('/api/kompaniya-taklif', 'POST', { amal })).status).toBe(400);
    expect((await bff('/api/kompaniya-taklif?bolim=tekshiruv')).status).toBe(400);
    await notTarget(await bff('/api/laboratoriya', 'POST', { amal: 'sorov_yarat', kompaniya_id: 8, aloqa_id: 3, sinov_turi: 'beton_kub' }));
  });
  it('loyihachi: chizma reads + the five native writes only; edit / link / PTO decision stay web-only', async () => {
    for (const bolim of ['royxat', 'takliflar', 'taasir', 'bugun']) await notTarget(await bff(`/api/loyihachi?bolim=${bolim}&kompaniya_id=8`));
    for (const amal of ['toplam_saqla', 'revizya_yarat', 'taklif_yoz', 'chiqar', 'bekor']) await notTarget(await bff('/api/loyihachi', 'POST', { amal, kompaniya_id: 8 }));
    for (const amal of ['revizya_tahrir', 'boglash', 'taklif_pto', 'qaror', '']) expect((await bff('/api/loyihachi', 'POST', { amal, kompaniya_id: 8 })).status).toBe(400);
    expect((await bff('/api/loyihachi?bolim=x&kompaniya_id=8')).status).toBe(400);
    expect(MOBIL_PATH.test('/api/loyihachi?bolim=royxat&kompaniya_id=8')).toBe(true);
  });
  it('hujjat-paket: baho/yig POST va amal=ol GET faqat', async () => {
    await notTarget(await bff('/api/hujjat-paket', 'POST', { amal: 'baho', kompaniya_id: 8 }));
    await notTarget(await bff('/api/hujjat-paket', 'POST', { amal: 'yig', kompaniya_id: 8, yetkazish: 'havola' }));
    await notTarget(await bff('/api/hujjat-paket?amal=ol&k=paket%2Fu1%2Fx'));
    for (const amal of ['', 'x', 'ol']) expect((await bff('/api/hujjat-paket', 'POST', { amal })).status).toBe(400);
    expect((await bff('/api/hujjat-paket?amal=baho')).status).toBe(400);
    expect(MOBIL_PATH.test('/api/hujjat-paket')).toBe(true);
  });
  it('notification preferences: telegram status read + sozlama only', async () => {
    await notTarget(await bff('/api/telegram'));
    await notTarget(await bff('/api/telegram', 'POST', { amal: 'sozlama', bildirishnoma: { topshiriq: true } }));
    for (const amal of ['kod', 'uz', 'admin_holat', 'admin_ornat', '']) expect((await bff('/api/telegram', 'POST', { amal })).status).toBe(400);
  });
  it('MOBIL_PATH covers exactly the new paths', () => {
    expect(MOBIL_PATH.test('/api/tomon?bolim=nazorat_uy&kompaniya_id=8')).toBe(true);
    expect(MOBIL_PATH.test('/api/telegram')).toBe(true);
    expect(MOBIL_PATH.test('/api/telegram/webhook')).toBe(false);
    expect(MOBIL_PATH.test('/api/tomon-x')).toBe(false);
  });
});

describe('mobil BFF: ombor-buyruq (omborchi matn/ovoz buyrug\'i)', () => {
  // Regressiya: relizda /api/ombor-buyruq BFF ro'yxatida yo'q edi — Android'da matn ham, ovoz ham TARGET_INVALID bilan rad etilardi.
  let rpcs: { nom: string; body: Record<string, unknown> }[];
  beforeEach(() => {
    rpcs = [];
    const base = globalThis.fetch as typeof fetch;
    vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
      const u = new URL(String(raw));
      if (u.pathname.endsWith('/t2_men_v1')) return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' },
        context_kompaniyalar: [{ kompaniya_id: 8, effective_role: 'omborchi', permissions: ['warehouse.read', 'warehouse.write'] }] });
      const nom = /\/rpc\/([a-z0-9_]+)/.exec(u.pathname)?.[1];
      if (nom && nom.startsWith('t2_ombor_')) {
        rpcs.push({ nom, body: JSON.parse(String(init?.body ?? '{}')) });
        return Response.json(nom === 't2_ombor_qoldiq_v2' ? { ok: true, jami: 0, limit: 6, offset: 0, turlar: [], qatorlar: [] } : { ok: true, takror: false, harakat_id: 41 });
      }
      if (nom === 't2_audit_yoz') return Response.json(null);
      return base(raw, init);
    }));
  });
  it('MOBIL_PATH ombor-ovoz (Jarvis ovozli kiritish) ni o\'tkazadi, qo\'shnilarini emas', () => {
    expect(MOBIL_PATH.test('/api/ombor-ovoz')).toBe(true);
    expect(MOBIL_PATH.test('/api/ombor-ovoz-x')).toBe(false);
    expect(MOBIL_PATH.test('/api/ombor-ovozX')).toBe(false);
    expect(MOBIL_PATH.test('/api/ombor-ovoz/x')).toBe(false);
  });
  it('MOBIL_PATH ombor-buyruq ni o\'tkazadi, qo\'shnilarini emas', () => {
    expect(MOBIL_PATH.test('/api/ombor-buyruq')).toBe(true);
    expect(MOBIL_PATH.test('/api/ombor-buyruqX')).toBe(false);
    expect(MOBIL_PATH.test('/api/ombor-buyruq-x')).toBe(false);
    expect(MOBIL_PATH.test('/api/ombor-eksport')).toBe(false);
  });
  it('matn: tahlil → preview + token → tasdiq → RPC (aktor sessiyadan, qurilma tokenidan)', async () => {
    const t1 = await bff('/api/ombor-buyruq', 'POST', { amal: 'tahlil', kompaniya_id: 8, sklad_id: 3, til: 'uz', matn: '50 kg mix keldi' });
    expect(t1.status).toBe(200);
    const j = await t1.json() as { ok: boolean; holat: string; token: string; preview: Record<string, unknown> };
    expect(j).toMatchObject({ ok: true, holat: 'tasdiq_kerak' });
    expect(j.preview).toMatchObject({ tur: 'prixod', miqdor: 50 });
    expect(rpcs.some(r => r.nom === 't2_ombor_prixod_v1')).toBe(false); // preview hech narsa yozmaydi
    const t2 = await bff('/api/ombor-buyruq', 'POST', { amal: 'tasdiq', kompaniya_id: 8, sklad_id: 3, token: j.token });
    expect(t2.status).toBe(200);
    const yoz = rpcs.find(r => r.nom === 't2_ombor_prixod_v1')!;
    expect(yoz.body).toMatchObject({ p_actor_id: 7, p_kompaniya_id: 8, p_sklad_id: 3, p_miqdor: '50' });
  });
  it('ombor lug\'ati: lugat_royxat / lugat_tahrir BFF orqali (sayt bilan bir xil RPC; aktor qurilmadan, kompaniya tekshiruvi serverda); alias/eksport yopiq', async () => {
    expect((await bff('/api/ombor-buyruq', 'POST', { amal: 'lugat_royxat', kompaniya_id: 8, sklad_id: 3 })).status).not.toBe(400);
    expect(rpcs.find(r => r.nom === 't2_ombor_lugat_royxat_v1')!.body).toMatchObject({ p_actor_id: 7, p_kompaniya_id: 8, p_sklad_id: 3 });
    expect((await bff('/api/ombor-buyruq', 'POST', { amal: 'lugat_tahrir', kompaniya_id: 8, sklad_id: 3, lugat_amal: 'qosh', yuk: { tur: 'material', ibora: 'mix', kanonik: 'Mix 20 kg' } })).status).not.toBe(400);
    expect(rpcs.find(r => r.nom === 't2_ombor_lugat_yoz_v1')!.body).toMatchObject({ p_actor_id: 7, p_kompaniya_id: 8, p_amal: 'qosh' });
    for (const amal of ['alias', 'eksport', 'eksport_reja']) expect((await bff('/api/ombor-buyruq', 'POST', { amal, kompaniya_id: 8, sklad_id: 3 })).status).toBe(400);
  });
  it('eslatma (autocomplete) va ostatka o\'qish BFF orqali ishlaydi', async () => {
    expect((await bff('/api/ombor-buyruq', 'POST', { amal: 'eslatma', kompaniya_id: 8, sklad_id: 3, q: 'sem' })).status).not.toBe(400);
    const q = await bff('/api/ombor-buyruq', 'POST', { amal: 'qoldiq', kompaniya_id: 8, sklad_id: 3 });
    expect(q.status).toBe(200);
    expect(rpcs.find(r => r.nom === 't2_ombor_qoldiq_v2')!.body.p_actor_id).toBe(7);
  });
  it('ideal sikl: taklif, hisobot va Jarvis vositasi (vosita) BFF dan o\'tadi (TARGET_INVALID emas); ombor_tasdiq tasdiqlayman siz yozmaydi', async () => {
    for (const body of [{ amal: 'taklif', q: 'sem' }, { amal: 'hisobot', filtr: { davr: 'oy' } }, { amal: 'qoldiq', sana: '2026-11-01' }, { amal: 'vosita', nom: 'ombor_qoldiq', args: {} }]) {
      const r = await bff('/api/ombor-buyruq', 'POST', { kompaniya_id: 8, sklad_id: 3, ...body });
      expect(((await r.json().catch(() => ({}))) as { code?: string }).code).not.toBe('TARGET_INVALID');
    }
    const yozishdan = rpcs.length;
    const t = await bff('/api/ombor-buyruq', 'POST', { amal: 'vosita', nom: 'ombor_tasdiq', kompaniya_id: 8, sklad_id: 3, args: { token: 'a.b' } });
    expect(t.status).toBe(400);
    expect(rpcs.slice(yozishdan).some(r => /^t2_ombor_(prixod|chiqim)/.test(r.nom))).toBe(false);
  });
  it('ovoz: JSON audio_b64 BFF dan o\'tadi va STT bosqichigacha yetadi (multipart kerak emas)', async () => {
    const r = await bff('/api/ombor-buyruq', 'POST', { amal: 'tahlil', kompaniya_id: 8, sklad_id: 3, til: 'uz', mime: 'audio/mp4', audio_b64: btoa('synthetic-audio') });
    const code = ((await r.json()) as { code?: string }).code;
    expect(code).toBe('VOICE_NOT_CONFIGURED'); // sintetik env da STT kaliti yo'q; TARGET_INVALID / BODY_INVALID / AUDIO_INVALID emas
  });
  it('eksport va alias qurilmaga ochilmaydi; GET rad', async () => {
    for (const amal of ['eksport', 'eksport_reja', 'alias', '']) expect((await bff('/api/ombor-buyruq', 'POST', { amal, kompaniya_id: 8, sklad_id: 3 })).status).toBe(400);
    expect((await bff('/api/ombor-buyruq')).status).toBe(400);
  });
});
describe('mobil BFF: kirish-taklif / jarvis', () => {
  const notTarget = async (r: Response) => expect(((await r.json().catch(() => ({}))) as { code?: string }).code).not.toBe('TARGET_INVALID');
  it('kirish-taklif: only the director-side yarat action is reachable (qabul/ulash/royxat/bekor are refused)', async () => {
    await notTarget(await bff('/api/kirish-taklif', 'POST', { amal: 'yarat', kompaniya_id: 8, ism: 'Test', telefon: '+998900000000', rol: 'pto' }));
    for (const amal of ['qabul', 'ulash', 'royxat', 'bekor']) expect((await bff('/api/kirish-taklif', 'POST', { amal })).status).toBe(400);
    expect((await bff('/api/kirish-taklif')).status).toBe(400);
  });
  it('dispatches a Jarvis question to ai-savol (POST only) as the device actor', async () => {
    await notTarget(await bff('/api/ai-savol', 'POST', { savol: 'salom' }));
    expect((await bff('/api/ai-savol', 'GET')).status).toBe(400);
  });
});
describe('mobil BFF: Jarvis chat (agent-ish) is allowlisted by action', () => {
  const notTarget = async (r: Response) => expect(((await r.json().catch(() => ({}))) as { code?: string }).code).not.toBe('TARGET_INVALID');
  it.each(['kasb_savol', 'suhbat_royxat', 'suhbat_ol', 'suhbat_saqla', 'suhbat_ochir'])('allows %s', async amal => {
    await notTarget(await bff('/api/agent-ish', 'POST', { amal, kompaniya_id: 8, savol: 'salom' }));
  });
  it.each(['model_tanla', 'byudjet_belgila', 'ustama_belgila', 'model_openrouterdan_qosh', 'buyruq_yubor', 'bilim_yoz', 'harakat_qaror', '', undefined])('refuses admin action %s', async amal => {
    expect((await bff('/api/agent-ish', 'POST', { amal, kompaniya_id: 8 })).status).toBe(400);
  });
  it('refuses GET and a body-less POST', async () => {
    expect((await bff('/api/agent-ish', 'GET')).status).toBe(400);
    expect((await bff('/api/agent-ish', 'POST')).status).toBe(400);
  });
});
describe('mobil BFF: documents (hujjat-royxat list + hujjat-ol binary download)', () => {
  const bytes = new TextEncoder().encode('%PDF-1.4 synthetic');
  const stubDocs = () => {
    const base = globalThis.fetch as unknown as (raw: string, init?: RequestInit) => Promise<Response>;
    vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
      const u = new URL(String(raw));
      const b = init?.body ? JSON.parse(String(init.body)) : {};
      if (u.pathname.endsWith('/t2_document_registry_v1')) { calls.push({ path: u.pathname, body: b }); return Response.json({ ok: true, documents: [], health: [], jami: 0, drive_replica_failed: 0 }); }
      if (u.pathname.endsWith('/t2_document_canonical_get_v1')) {
        calls.push({ path: u.pathname, body: b });
        return Response.json({ ok: true, r2_key: 'k', blob_key: 'k', mime_type: 'application/pdf', original_filename: 'f2.pdf', size_bytes: bytes.length, sha256: 'x' });
      }
      if (u.pathname.includes('t2_document_registry')) return Response.json([]);
      if (u.pathname.endsWith('/t2_obyekt')) return Response.json([{ kompaniya_id: 8 }]);
      if (u.pathname.endsWith('/t2_men_v1')) return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, context_kompaniyalar: [{ kompaniya_id: 8, effective_role: 'pto', permissions: ['company.read', 'document.read'] }] });
      return base(raw, init);
    }));
  };
  it('lists the registry as the device actor', async () => {
    stubDocs();
    const r = await bff('/api/hujjat-royxat?kompaniya_id=8&obyekt_id=5&limit=100');
    expect(r.status).toBe(200);
    expect(calls.find(c => c.path.endsWith('/t2_document_registry_v1'))?.body).toMatchObject({ p_actor_id: 7, p_kompaniya_id: 8, p_obyekt_id: 5 });
  });
  it('streams the file bytes through the gateway (binary, no-store, no cookie leak)', async () => {
    stubDocs();
    const e = { ...env, R2_CANONICAL: { get: async () => ({ body: bytes, size: bytes.length }) } };
    const res = await gateway({ request: native({ path: '/api/hujjat-ol?id=12', method: 'GET' }), env: e, data: {}, next: vi.fn() } as never);
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('application/pdf');
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(res.headers.get('Set-Cookie')).toBeNull();
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(bytes);
    expect(calls.find(c => c.path.endsWith('/t2_document_canonical_get_v1'))?.body).toEqual({ p_actor_id: 7, p_document_id: 12 });
  });
  it('refuses POST and a body on the document paths', async () => {
    expect((await bff('/api/hujjat-ol?id=1', 'POST', {})).status).toBe(400);
    expect((await bff('/api/hujjat-royxat?kompaniya_id=8', 'POST', {})).status).toBe(400);
  });
  it('routes the unified document engine (hujjat-yarat POST) through the same gates; GET is not exposed', async () => {
    stubDocs();
    const r = await bff('/api/hujjat-yarat', 'POST', { amal: 'royxat', kompaniya_id: 8 });
    expect(r.status).toBe(400);
    expect((await r.json() as { code: string }).code).toBe('PARAMETR_YOQ'); // handler reached after middleware (document.read for company 8)
    expect((await bff('/api/hujjat-yarat', 'GET')).status).toBe(400);
  });
});

describe('MOBIL_PATH allow-list: per-node sums', () => {
  it('obyekt-tugun-summa (GET, obyekt_id) is reachable; look-alikes are not', () => {
    expect(MOBIL_PATH.test('/api/obyekt-tugun-summa?obyekt_id=4')).toBe(true);
    expect(MOBIL_PATH.test('/api/obyekt-tugun-summa-x?obyekt_id=4')).toBe(false);
    expect(MOBIL_PATH.test('/api/obyekt-tugun')).toBe(false);
  });
});

describe('mobil BFF: sinov (bepul sinov, 1000 token) /api/company', () => {
  let rpcs: { nom: string; body: Record<string, unknown> }[];
  beforeEach(() => {
    rpcs = [];
    const base = globalThis.fetch as typeof fetch;
    vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
      const u = new URL(String(raw));
      const nom = /\/rpc\/([a-z0-9_]+)/.exec(u.pathname)?.[1];
      if (nom && nom.startsWith('t2_sinov_')) {
        rpcs.push({ nom, body: JSON.parse(String(init?.body ?? '{}')) });
        if (nom === 't2_sinov_holat_v1') return Response.json({ ok: true, boshlangan: false, kompaniya_id: null, haqiqiy: false, boshlash_mumkin: true, demo_obyekt_id: null, demo_mavjud: false, balans: null });
        if (nom === 't2_sinov_boshlash_v1') return Response.json({ ok: true, kompaniya_id: 31, bonus_token: 1000, balans: 1000 });
        return Response.json({ ok: true, kompaniya_id: 31, demo_obyekt_id: 77 });
      }
      if (nom === 't2_audit_yoz') return Response.json(null);
      return base(raw, init);
    }));
  });
  it('MOBIL_PATH keeps the ?sinov=1 query on /api/company', () => {
    expect(MOBIL_PATH.test('/api/company?sinov=1')).toBe(true);
    expect(MOBIL_PATH.test('/api/company-x?sinov=1')).toBe(false);
  });
  it('GET ?sinov=1 reads the trial state as the device actor', async () => {
    const r = await bff('/api/company?sinov=1');
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ ok: true, boshlash_mumkin: true });
    expect(rpcs.map(x => x.nom)).toEqual(['t2_sinov_holat_v1']);
    expect(rpcs[0].body).toMatchObject({ p_actor_id: 7 });
  });
  it.each([['sinov_boshlash', 't2_sinov_boshlash_v1'], ['sinov_demo', 't2_sinov_demo_v1']])('POST %s reaches %s with the device actor', async (action, rpc) => {
    const r = await bff('/api/company', 'POST', { action, operation_id: '11111111-1111-4111-8111-111111111111' });
    expect(r.status).toBe(200);
    expect(rpcs.map(x => x.nom)).toContain(rpc);
    expect(rpcs.find(x => x.nom === rpc)?.body).toMatchObject({ p_actor_id: 7 });
  });
});
describe('mobil BFF: yuk-tashish (Logistika yuk birjasi)', () => {
  let rpcs: { nom: string; body: Record<string, unknown> }[];
  beforeEach(() => {
    rpcs = [];
    const base = globalThis.fetch as typeof fetch;
    vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
      const u = new URL(String(raw));
      const nom = /\/rpc\/([a-z0-9_]+)/.exec(u.pathname)?.[1];
      if (nom && nom.startsWith('t2_yb_')) { rpcs.push({ nom, body: JSON.parse(String(init?.body ?? '{}')) }); return Response.json({ ok: true, reyslar: [] }); }
      return base(raw, init);
    }));
  });
  it('MOBIL_PATH yuk-tashish ni o\'tkazadi, qo\'shnilarini emas', () => {
    expect(MOBIL_PATH.test('/api/yuk-tashish')).toBe(true);
    expect(MOBIL_PATH.test('/api/yuk-tashish-x')).toBe(false);
    expect(MOBIL_PATH.test('/api/yuk-marshrut')).toBe(false);
  });
  it('oq ro\'yxatdagi amal web handleriga yetadi: aktor qurilma sessiyasidan (tanadagi aktor e\'tiborga olinmaydi)', async () => {
    const r = await bff('/api/yuk-tashish', 'POST', { amal: 'reys', p_actor_id: 999, actor_id: 999 });
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ ok: true });
    expect(rpcs.map(x => x.nom)).toEqual(['t2_yb_p2_reys_v1']);
    expect(rpcs[0].body.p_actor_id).toBe(7);
  });
  it('noma\'lum amal, amalsiz tana va GET serverga yetmasdan rad etiladi', async () => {
    for (const body of [{ amal: 'admin_hammasi' }, { amal: 'constructor' }, {}, { amal: 5 }]) {
      expect((await bff('/api/yuk-tashish', 'POST', body)).status).toBe(400);
    }
    expect((await bff('/api/yuk-tashish', 'GET')).status).toBe(400);
    expect(rpcs).toHaveLength(0);
  });
});
describe('mobil BFF: logistika markazi (faqat o\'qish)', () => {
  const u = new URL('/api/logistika', 'https://site.test');
  it('qurilmaga faqat joylar_ol va doska; bekat/muddat/joy yozuvlari va noma\'lum amal yopiq', async () => {
    expect(MOBIL_PATH.test('/api/logistika')).toBe(true);
    expect(MOBIL_PATH.test('/api/logistika-x')).toBe(false);
    for (const amal of ['joylar_ol', 'doska']) expect(yolRuxsat(u, 'POST', { amal, kompaniya_id: 8 })).toBe(true);
    for (const body of [{ amal: 'bekat_saqla' }, { amal: 'kerak_saqla' }, { amal: 'joy_saqla' }, { amal: 'admin_hammasi' }, { amal: 'constructor' }, { amal: '' }, { amal: 5 }, {}, 'not json']) {
      expect(yolRuxsat(u, 'POST', body)).toBe(false);
      expect((await bff('/api/logistika', 'POST', body)).status).toBe(400);
    }
    expect(yolRuxsat(u, 'GET', undefined)).toBe(false);
    expect((await bff('/api/logistika', 'GET')).status).toBe(400);
  });
});

describe('mobil BFF: tekshiruv (PTO texnadzor takliflari)', () => {
  const notTarget = async (r: Response) => expect(((await r.json().catch(() => ({}))) as { code?: string }).code).not.toBe('TARGET_INVALID');
  const refused = async (r: Response) => expect(((await r.json().catch(() => ({}))) as { code?: string }).code).toBe('TARGET_INVALID');
  it('reaches exactly GET amal=akt and POST amal=qaror (the endpoint itself enforces the session / PTO right)', async () => {
    await notTarget(await bff('/api/tekshiruv?amal=akt&kompaniya_id=8&akt_id=5'));
    await notTarget(await bff('/api/tekshiruv', 'POST', { amal: 'qaror', taklif_id: 3, qaror: 'qabul' }));
    expect(MOBIL_PATH.test('/api/tekshiruv?amal=akt&kompaniya_id=8&akt_id=5')).toBe(true);
    expect(MOBIL_PATH.test('/api/tekshiruv-x')).toBe(false);
  });
  it('everything else of /api/tekshiruv stays web-only', async () => {
    await refused(await bff('/api/tekshiruv?token=' + 'a'.repeat(43)));                 // token reading (texnadzor panel)
    await refused(await bff('/api/tekshiruv?amal=akt&token=' + 'a'.repeat(43)));
    await refused(await bff('/api/tekshiruv?amal=boshqa'));
    for (const amal of ['saqla', 'holat', 'qidir', 'kod_ber', 'kod_ol', 'bog', 'hujjat', 'import', '']) await refused(await bff('/api/tekshiruv', 'POST', { amal }));
    await refused(await bff('/api/tekshiruv', 'PUT', { amal: 'qaror' }));
  });
});describe('mobil BFF: nakopitelniy (hujjat-nazorat GET amal=nakopitelniy only)', () => {
  it('is on the path allow-list', () => { expect(MOBIL_PATH.test('/api/hujjat-nazorat?amal=nakopitelniy&obyekt_id=5')).toBe(true); });
  it('refuses POST (writes) and every other amal', async () => {
    expect((await bff('/api/hujjat-nazorat', 'POST', { amal: 'ozgarish-yarat', obyekt_id: 5 })).status).toBe(400);
    for (const q of ['', '?amal=workbench&obyekt_id=5', '?amal=closeout&obyekt_id=5', '?amal=ozgarish-royxat&obyekt_id=5'])
      expect((await bff('/api/hujjat-nazorat' + q)).status).toBe(400);
  });
  it('skaner: akt-rekvizit is read only and needs company and act ids', async () => {
    expect((await bff('/api/hujjat-nazorat', 'POST', { amal: 'akt-rekvizit', kompaniya_id: 8, akt_id: 5 })).status).toBe(400);
    for (const q of ['?amal=akt-rekvizit', '?amal=akt-rekvizit&kompaniya_id=8', '?amal=akt-rekvizit&akt_id=5'])
      expect((await bff('/api/hujjat-nazorat' + q)).status).toBe(400);
    expect((await bff('/api/hujjat-nazorat?amal=akt-rekvizit&kompaniya_id=8&akt_id=5')).status).not.toBe(400);
  });
  it('PTO debt: GET amal=pto-qarz needs a company id, writes and synonym reads stay refused', async () => {
    expect((await bff('/api/hujjat-nazorat?amal=pto-qarz&kompaniya_id=8')).status).not.toBe(400);
    expect((await bff('/api/hujjat-nazorat?amal=pto-qarz')).status).toBe(400);
    expect((await bff('/api/hujjat-nazorat?amal=obyekt-sinonim&kompaniya_id=8')).status).toBe(400);
    for (const amal of ['pto-qarz', 'juft-belgi', 'sinonim-yoz'])
      expect((await bff('/api/hujjat-nazorat?amal=pto-qarz&kompaniya_id=8', 'POST', { amal, kompaniya_id: 8 })).status).toBe(400);
  });
  it('routes GET amal=nakopitelniy to the handler as the device actor', async () => {
    const base = globalThis.fetch as unknown as (raw: string, init?: RequestInit) => Promise<Response>;
    vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
      const u = new URL(String(raw));
      if (u.pathname.endsWith('/t2_obyekt')) return Response.json([{ kompaniya_id: 8 }]);
      if (u.pathname.endsWith('/t2_men_v1')) return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, context_kompaniyalar: [{ kompaniya_id: 8, effective_role: 'pto', permissions: ['company.read', 'document.read', 'f2.read'] }] });
      if (u.pathname.endsWith('/t2_kesh_nakopitelniy_v1')) { calls.push({ path: u.pathname, body: JSON.parse(String(init?.body)) }); return Response.json({ ok: true, qatorlar: [], keyingi_offset: null }); }
      return base(raw, init);
    }));
    const r = await bff('/api/hujjat-nazorat?amal=nakopitelniy&obyekt_id=5&davr=2026-11-01&limit=500&offset=0');
    expect(r.status).toBe(200);
    expect(calls.find(c => c.path.endsWith('/t2_kesh_nakopitelniy_v1'))?.body).toMatchObject({ p_obyekt_id: 5, p_actor_id: 7, p_davr: '2026-11-01' });
  });
});

describe('mobil BFF: kutilmoqda (qobiq Bosh)', () => {
  it('MOBIL_PATH /api/kutilmoqda ni (so\'rov qismi bilan) o\'tkazadi, qo\'shnilarini emas', () => {
    expect(MOBIL_PATH.test('/api/kutilmoqda?kompaniya_id=7&limit=50')).toBe(true);
    expect(MOBIL_PATH.test('/api/kutilmoqda')).toBe(true);
    expect(MOBIL_PATH.test('/api/kutilmoqda-x')).toBe(false);
  });
});

describe('mobil BFF: Qurilish maydoni (Android) — grafik GET va eslatmalar o\'qish', () => {
  const u = (p: string) => new URL(p, 'https://x.test');
  it('MOBIL_PATH /api/grafik ni o\'tkazadi, qo\'shnilarini emas', () => {
    expect(MOBIL_PATH.test('/api/grafik?kompaniya_id=8&obyekt_id=5')).toBe(true);
    expect(MOBIL_PATH.test('/api/grafik-x?obyekt_id=5')).toBe(false);
    expect(MOBIL_PATH.test('/api/grafikx')).toBe(false);
  });
  it('grafik: faqat GET obyekt_id bilan; sozlama (POST) va tomon ko\'rinishi ochilmaydi', async () => {
    expect(yolRuxsat(u('/api/grafik?kompaniya_id=8&obyekt_id=5'), 'GET', undefined)).toBe(true);
    expect(yolRuxsat(u('/api/grafik?kompaniya_id=8'), 'GET', undefined)).toBe(false);
    expect(yolRuxsat(u('/api/grafik?kompaniya_id=8&obyekt_id=5&beruvchi_kompaniya_id=9'), 'GET', undefined)).toBe(false);
    for (const amal of ['sozlama', '']) expect(yolRuxsat(u('/api/grafik'), 'POST', { amal })).toBe(false);
    expect((await bff('/api/grafik', 'POST', { amal: 'sozlama', kompaniya_id: 8, obyekt_id: 5, razdel_id: 0 })).status).toBe(400);
  });
  it('tomon: eslatmalar o\'qiladi; yozuvlar ro\'yxati o\'zgarmadi', () => {
    expect(yolRuxsat(u('/api/tomon?bolim=eslatmalar&kompaniya_id=8&obyekt_id=5'), 'GET', undefined)).toBe(true);
    expect(yolRuxsat(u('/api/tomon?bolim=eslatma_yoz&kompaniya_id=8'), 'GET', undefined)).toBe(false);
    for (const amal of ['taqdim_yarat', 'qaror', 'sub_akt', 'vakolat_ber', 'grant_saqla', 'tolov_qaror']) expect(yolRuxsat(u('/api/tomon'), 'POST', { amal })).toBe(false);
  });
});

describe('mobil BFF: bitim (native Bitim ekrani)', () => {
  const u = (p: string) => new URL(p, 'https://x.test');
  it('o\'qish ochiq; yozishda faqat karta va karta_amal', () => {
    expect(MOBIL_PATH.test('/api/bitim?kompaniya_id=8&bitim_id=3&suhbat=1')).toBe(true);
    expect(MOBIL_PATH.test('/api/bitim-x')).toBe(false);
    expect(yolRuxsat(u('/api/bitim?kompaniya_id=8'), 'GET', undefined)).toBe(true);
    for (const amal of ['karta', 'karta_amal']) expect(yolRuxsat(u('/api/bitim'), 'POST', { amal })).toBe(true);
    for (const amal of ['yangi', 'taklif', 'taklif_bekor', 'mehmon_chiqar', 'talab', 'uk_topshir', '']) expect(yolRuxsat(u('/api/bitim'), 'POST', { amal })).toBe(false);
  });
});

describe('mobil BFF: kompaniya bolimi (native)', () => {
  const u = (p: string) => new URL(p, 'https://x.test');
  it('MOBIL_PATH kompaniya-sozlama va system-control ni o\'tkazadi, qo\'shnilarini emas', () => {
    expect(MOBIL_PATH.test('/api/kompaniya-sozlama?kompaniya_id=7')).toBe(true);
    expect(MOBIL_PATH.test('/api/system-control?kompaniya_id=7')).toBe(true);
    expect(MOBIL_PATH.test('/api/system-control-x')).toBe(false);
    expect(MOBIL_PATH.test('/api/kompaniya-sozlama-x')).toBe(false);
  });
  it('system-control: faqat kompaniya o\'qish + kompaniya modul yoqish/o\'chirish; global o\'qish va boshqa buyruqlar yopiq', () => {
    expect(yolRuxsat(u('/api/system-control?kompaniya_id=7'), 'GET', undefined)).toBe(true);
    expect(yolRuxsat(u('/api/system-control'), 'GET', undefined)).toBe(false);
    expect(yolRuxsat(u('/api/system-control'), 'POST', { action: 'capability_override_set', scope: 'company', kod: 'narx' })).toBe(true);
    expect(yolRuxsat(u('/api/system-control'), 'POST', { action: 'capability_override_set', scope: 'global', kod: 'narx' })).toBe(false);
    expect(yolRuxsat(u('/api/system-control'), 'POST', { action: 'capability_killswitch', scope: 'company' })).toBe(false);
    expect(yolRuxsat(u('/api/system-control'), 'POST', { action: 'job_control' })).toBe(false);
    expect(yolRuxsat(u('/api/system-control'), 'POST', 'not json')).toBe(false);
  });
  it('kompaniya-sozlama: GET kompaniya_id bilan, POST ochiq (ruxsat bazada)', () => {
    expect(yolRuxsat(u('/api/kompaniya-sozlama?kompaniya_id=7'), 'GET', undefined)).toBe(true);
    expect(yolRuxsat(u('/api/kompaniya-sozlama'), 'GET', undefined)).toBe(false);
    expect(yolRuxsat(u('/api/kompaniya-sozlama'), 'POST', { kompaniya_id: 7 })).toBe(true);
  });
  it('mutaxassis: faqat kompaniya tomoni (kelgan/mutaxassislar o\'qish, taklif_javob/ochiq_profil yozish); mutaxassisning o\'z profili yopiq', () => {
    expect(MOBIL_PATH.test('/api/mutaxassis?bolim=kelgan&kompaniya_id=7')).toBe(true);
    expect(MOBIL_PATH.test('/api/mutaxassis-x')).toBe(false);
    for (const b of ['kelgan', 'mutaxassislar']) expect(yolRuxsat(u(`/api/mutaxassis?bolim=${b}&kompaniya_id=7`), 'GET', undefined)).toBe(true);
    for (const b of ['profil', 'yuborilgan', 'topish', '']) expect(yolRuxsat(u(`/api/mutaxassis?bolim=${b}`), 'GET', undefined)).toBe(false);
    for (const amal of ['taklif_javob', 'ochiq_profil']) expect(yolRuxsat(u('/api/mutaxassis'), 'POST', { amal, kompaniya_id: 7 })).toBe(true);
    for (const amal of ['profil_saqla', 'taklif_yubor', 'taklif_bekor', '']) expect(yolRuxsat(u('/api/mutaxassis'), 'POST', { amal })).toBe(false);
  });
  it('tomon: faoliyat (katalog) o\'qish va faoliyat_saqla yozish ochiq; katalog qidiruvi va hamkor yozuvlari yopiq', () => {
    expect(yolRuxsat(u('/api/tomon?bolim=faoliyat&kompaniya_id=7'), 'GET', undefined)).toBe(true);
    expect(yolRuxsat(u('/api/tomon'), 'POST', { amal: 'faoliyat_saqla', kompaniya_id: 7 })).toBe(true);
    for (const b of ['katalog', 'hamkorlar', 'tomon_profil']) expect(yolRuxsat(u(`/api/tomon?bolim=${b}&kompaniya_id=7`), 'GET', undefined)).toBe(false);
    for (const amal of ['hamkor', 'taklif']) expect(yolRuxsat(u('/api/tomon'), 'POST', { amal })).toBe(false);
  });
});describe('mobil BFF: bitim kabinetlari (nazorat / zakazchik / laboratoriya)', () => {
  const k = (p: string) => new URL(p, 'https://site.test');
  it('tomon: obyektlar o\'qish va tekshiruv_yoz / tolov_xabar yozish ochiq; buyurtmachi `qaror` va boshqalar yopiq', () => {
    expect(yolRuxsat(k('/api/tomon?bolim=obyektlar&kompaniya_id=8'), 'GET', undefined)).toBe(true);
    for (const amal of ['tekshiruv_yoz', 'tolov_xabar', 'tolov_xabar_bekor', 'nazorat_qaror']) expect(yolRuxsat(k('/api/tomon'), 'POST', { amal })).toBe(true);
    for (const amal of ['qaror', 'taklif', 'grant_saqla', 'tolov_qaror', 'vakolat_ber', 'ichki_qaror', 'taqdim_yarat', '']) expect(yolRuxsat(k('/api/tomon'), 'POST', { amal })).toBe(false);
  });
  it('tomon: obyekt imzochilari (AOSR) — imzochilar o\'qish va imzochi_saqla yozish ochiq; tarix va boshqa darajadagi/tomon yozuvlari yopiq qoladi', () => {
    expect(yolRuxsat(k('/api/tomon?bolim=imzochilar&kompaniya_id=8&obyekt_id=3'), 'GET', undefined)).toBe(true);
    expect(yolRuxsat(k('/api/tomon'), 'POST', { amal: 'imzochi_saqla', kompaniya_id: 8, obyekt_id: 3, rol: 'texnadzor', daraja: 'obyekt' })).toBe(true);
    expect(yolRuxsat(k('/api/tomon?bolim=imzochi_tarix&kompaniya_id=8'), 'GET', undefined)).toBe(false);
    for (const amal of ['imzochi_saqla_x', 'imzochi', 'vakolat_ber', 'grant_saqla']) expect(yolRuxsat(k('/api/tomon'), 'POST', { amal })).toBe(false);
  });
  it('laboratoriya: faqat royxat/tafsilot/natija_royxat/turlar/stol/obyektlar o\'qish va natija/protokol_yukla/protokol_qayta_yubor/sorov_yarat yozish', () => {
    expect(MOBIL_PATH.test('/api/laboratoriya?bolim=royxat&kompaniya_id=8')).toBe(true);
    for (const bolim of ['royxat', 'tafsilot', 'natija_royxat', 'turlar', 'stol', 'obyektlar']) expect(yolRuxsat(k('/api/laboratoriya?bolim=' + bolim), 'GET', undefined)).toBe(true);
    for (const bolim of ['natija_tafsilot', 'aosr_lab', 'aosr_holat', '']) expect(yolRuxsat(k('/api/laboratoriya?bolim=' + bolim), 'GET', undefined)).toBe(false);
    for (const amal of ['natija', 'protokol_yukla', 'protokol_qayta_yubor', 'sorov_yarat']) expect(yolRuxsat(k('/api/laboratoriya'), 'POST', { amal })).toBe(true);
    for (const amal of ['sorov_bekor', 'natija_tahrir', '', 'x']) expect(yolRuxsat(k('/api/laboratoriya'), 'POST', { amal })).toBe(false);
    expect(yolRuxsat(k('/api/laboratoriya'), 'POST', 'not json')).toBe(false);
  });
  it('kompaniya-taklif (A\'zolar kartasi): faqat royxat/tomonlar o\'qish va yarat/bekor yozish; qabul/korish/tekshiruv yopiq', () => {
    expect(MOBIL_PATH.test('/api/kompaniya-taklif?bolim=royxat&kompaniya_id=8')).toBe(true);
    expect(MOBIL_PATH.test('/api/kompaniya-taklif-x')).toBe(false);
    for (const bolim of ['royxat', 'tomonlar']) expect(yolRuxsat(k('/api/kompaniya-taklif?bolim=' + bolim + '&kompaniya_id=8'), 'GET', undefined)).toBe(true);
    for (const bolim of ['tekshiruv', '']) expect(yolRuxsat(k('/api/kompaniya-taklif?bolim=' + bolim), 'GET', undefined)).toBe(false);
    for (const amal of ['yarat', 'bekor']) expect(yolRuxsat(k('/api/kompaniya-taklif'), 'POST', { amal, kompaniya_id: 8 })).toBe(true);
    for (const amal of ['korish', 'qabul', 'tekshiruv_qaror', '']) expect(yolRuxsat(k('/api/kompaniya-taklif'), 'POST', { amal })).toBe(false);
    expect(yolRuxsat(k('/api/kompaniya-taklif'), 'POST', 'not json')).toBe(false);
  });
});

describe('mobil BFF: imzo (native Imzolarim / Imzo nazorati)', () => {
  const k = (p: string) => new URL(p, 'https://site.test');
  it('faqat GET amal=mening va nazorat; kalit, hujjat, ochish, qayta va hamma POST yopiq', async () => {
    expect(MOBIL_PATH.test('/api/imzo?amal=mening')).toBe(true);
    expect(MOBIL_PATH.test('/api/imzo-kod?kod=1')).toBe(false);
    expect(MOBIL_PATH.test('/api/imzo-ochiq?token=1')).toBe(false);
    for (const q of ['?amal=mening', '?amal=nazorat&kompaniya_id=8']) expect(yolRuxsat(k('/api/imzo' + q), 'GET', undefined)).toBe(true);
    for (const q of ['', '?amal=kalitlar', '?amal=hujjat&hujjat_id=1', '?amal=ochish&token=x', '?amal=qayta&kompaniya_id=8']) expect(yolRuxsat(k('/api/imzo' + q), 'GET', undefined)).toBe(false);
    for (const amal of ['kalit_yarat', 'kalit_bekor', 'tayyorla', 'yoz', 'nashr_tayyor', 'mening']) expect((await bff('/api/imzo', 'POST', { amal })).status).toBe(400);
  });
});
