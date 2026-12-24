// @vitest-environment node
/* ILOVA DOIRASI (xavfsizlik matritsasi, egasi 2026-12-24): Android/Windows ilovasida platforma superadmini ham faqat o'zi a'zo kompaniyalarni
   ko'radi va yozadi; platforma ko'rinishi faqat brauzerdagi pultda. Yo'llar MOBIL_PATH va desktop shlyuzi MANBASIDAN o'qiladi: yangi yo'l
   bu yerga qo'shilmasa test yiqiladi. SINTETIK ma'lumot; Supabase soxta (superadminga HAMMA kompaniyani beradi — haqiqiy baza kabi). */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ai = vi.hoisted(() => ({ hisobli: vi.fn(async () => ({ text: 'Javob', provider: 'openrouter', model: 'm' })) }));
vi.mock('../_shared/agent-hisob', async (load) => ({ ...(await load<typeof import('../_shared/agent-hisob')>()), aiHisobli: ai.hisobli }));
vi.mock('../_shared/ai-hisobli', async (load) => ({ ...(await load<typeof import('../_shared/ai-hisobli')>()), aiHisobli: ai.hisobli }));

import { ANDROID_ORIGIN, DESKTOP_ORIGIN, base64url, deviceHash } from '../_shared/desktop-device';
import { imzola, tekshir } from '../_shared/auth';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { kontekstKeshTozala } from '../_shared/agent-kontekst-kesh';
import { otaKeshTozala } from '../_shared/ota-kesh';
import { hashSifrla, webCookie, webKeshTozala } from '../_shared/mobil-bilet';
import { menToraytir } from '../_shared/azolik-doira';
import { superadminActor } from '../_shared/superadmin';
import { onRequestPost as mobil, MOBIL_PATH } from './mobil/bff';
import { onRequestPost as windows } from './desktop/bff';
import { onRequestPost as ilovaYukla } from './mobil/hujjat-yukla';
import { onRequestPost as lease } from './desktop/lease';
import { onRequest as middleware } from './_middleware';
import { onRequestGet as menGet } from './men';
import { PERMISSIONS } from '../../src/lib/company-authorization/effective-authorization';

const env = { SUPABASE_URL: 'https://sinov.supabase.co', SUPABASE_KEY: 'server-only', SESSIYA_KALIT: 'k'.repeat(32), GAS_URL: 'https://sinov.invalid', GAS_TOKEN: 'x',
  OPENROUTER_API_KEY: 'test', R2_CANONICAL: { get: vi.fn(async () => null), head: vi.fn(async () => null), put: vi.fn(async () => undefined) } };
const A = { k: 501, o: 601 }, B = { k: 502, o: 602 };
const QURILMA = '00000000-0000-4000-8000-000000000001', TOKEN = base64url(new Uint8Array(32).fill(33));
let superadmin = true;
/** Baza begona kompaniya bilan BAJARGAN chaqiruvlar (egasini aniqlash uchun `select=kompaniya_id` o'qishi bunga kirmaydi). */
let begona: string[] = [];

const men = () => {
  const permissions = PERMISSIONS.filter((p) => superadmin || !p.startsWith('control.global'));
  const azo = [{ kompaniya_id: A.k, nom: 'Alfa qurilish' }], hamma = [...azo, { kompaniya_id: B.k, nom: 'BEGONA MChJ' }];
  return { ok: true, platform_role: superadmin ? 'superadmin' : 'none', foydalanuvchi: { id: 7, holat: 'faol', ism: 'Sinov' },
    azoliklar: azo.map((k) => ({ ...k, rol: superadmin ? 'superadmin' : 'boss', faol: true })),
    context_kompaniyalar: (superadmin ? hamma : azo).map((k) => ({ ...k, effective_role: superadmin ? 'superadmin' : 'boss', permissions, explicit_denials: [], modullar_off: [] })) };
};
beforeEach(() => {
  superadmin = true; begona = []; vakolatKeshTozala(); kontekstKeshTozala(); otaKeshTozala(); webKeshTozala();
  vi.stubGlobal('fetch', vi.fn(async (raw: string | URL | Request, init?: RequestInit) => {
    const u = new URL(raw instanceof Request ? raw.url : raw); const nom = u.pathname.split('/').at(-1)!;
    const matn = typeof init?.body === 'string' ? init.body : '';
    if (nom === 't2_men_v1') return Response.json(men());
    if (nom === 't2_desktop_qurilma_tekshir_v2') return Response.json(JSON.parse(matn).p_token_hash === await deviceHash(TOKEN)
      ? { ok: true, device_id: QURILMA, foydalanuvchi_id: 7, tugaydi: Date.now() + 86400_000, sessiya_exp: Date.now() + 86400_000, versiya: 1 } : { ok: false });
    if (u.pathname.includes('/rpc/')) {
      if (/\b(502|602)\b/.test(matn)) begona.push(nom);
      if (nom === 't2_tizim_xaritasi_ruxsat_tekshir_v1') return Response.json({ ok: true, ruxsat: true, superadmin: true });
      return Response.json({ ok: true, foydalanuvchi: 1, ish_joylari: [{ kompaniya_id: A.k, nom: 'Alfa qurilish', turi: 'tashkilot', rol: 'boss' }], ishlar: [], royxat: [], sorovlar: [] });
    }
    const eq = /^eq\.(\d+)$/.exec(u.searchParams.get('id') ?? '')?.[1];
    const egasi = eq && Number(eq) % 100 === 2 ? B.k : A.k;
    if (u.searchParams.get('select') !== 'kompaniya_id' && /\b(502|602)\b/.test(decodeURIComponent(u.search) + matn)) begona.push(nom);
    return Response.json([{ id: Number(eq ?? 1), kompaniya_id: egasi, nom: egasi === B.k ? 'BEGONA obyekt' : 'Yashil bino' }], { headers: { 'Content-Range': '0-0/1' } });
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

type Sorov = [method: 'GET' | 'POST', path: string, body?: unknown];
const ctx = (request: Request) => ({ request, env, data: {}, params: {}, next: vi.fn(), waitUntil: () => undefined }) as never;
const qurilmaSorovi = (yol: string, body: unknown, origin = ANDROID_ORIGIN) => new Request('https://sinov.uz' + yol, { method: 'POST',
  headers: { Authorization: 'Bearer ' + TOKEN, Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const ilova = ([method, path, body]: Sorov) => mobil(ctx(qurilmaSorovi('/api/mobil/bff', { method, path, ...(body === undefined ? {} : { body }) })));
const kompyuter = ([method, path, body]: Sorov) => windows(ctx(qurilmaSorovi('/api/desktop/bff', { method, path, ...(body === undefined ? {} : { body }) }, DESKTOP_ORIGIN)));

const K = `kompaniya_id=${B.k}`, kb = { kompaniya_id: B.k }, op = '11111111-2222-4333-8444-555555555555';
/** Begona raqam bilan chaqiruv: har biri 403 bo'lishi va bazaga begona raqam bilan yetmasligi shart. */
const BEGONA: Record<string, Sorov[]> = {
  'ish-joyi': [['GET', `/api/ish-joyi?bolim=katalog&${K}`], ['GET', `/api/ish-joyi?bolim=ish_stoli&${K}`], ['GET', `/api/ish-joyi?bolim=ish_stoli&kabinet=${B.k}:pudratchi`], ['POST', '/api/ish-joyi', { amal: 'taklif_yarat', ...kb, rol: 'pto' }]],
  modullarim: [['GET', `/api/modullarim?${K}`], ['POST', '/api/modullarim', { ...kb, tanlangan: [], tartib: [], expected_version: 0 }]],
  company: [['GET', `/api/company?profile=${B.k}`], ['GET', `/api/company?audit=${B.k}`], ['GET', `/api/company?audit_jurnal=${B.k}`], ['GET', `/api/company?bolimlar=${B.k}`], ['GET', `/api/company?azolik_ruxsatlari=${B.k}`],
    ['GET', `/api/company?authorize=1&permission=smeta.read&${K}`], ['GET', '/api/company?authorize=1&permission=control.global.read'], ['GET', '/api/company?royxatlar=1'],
    ['POST', '/api/company', { action: 'member_add', ...kb }], ['POST', '/api/company', { action: 'royxat_tasdiqla', royxat_id: 1 }], ['POST', '/api/company', { action: 'create', nom: 'x' }]],
  sb: [['POST', '/api/sb', { jadval: 't2_obyekt', filtr: `kompaniya_id=eq.${B.k}` }], ['POST', '/api/sb', { jadval: 't2_qator_holat', filtr: `obyekt_id=eq.${B.o}` }], ['POST', '/api/sb', { soro: 'modul_holat_v1', ...kb }], ['POST', '/api/sb', { soro: 'token_holat_v1', ...kb }], ['POST', '/api/sb', { soro: 'tizim_xaritasi_v1' }]],
  kesh: [['POST', '/api/kesh', { rpc: 't2_kesh_rahbar_panel_v1', args: { p_kompaniya_id: B.k } }]],
  'sb-yoz': [['POST', '/api/sb-yoz', { amal: 'qator_tahrir', ...kb, qator_id: 1 }], ['POST', '/api/sb-yoz', { amal: 'qator_tahrir', qator_id: B.o }]],
  'obyekt-paket': [['GET', `/api/obyekt-paket?obyekt_id=${B.o}`]], 'obyekt-tugun-summa': [['GET', `/api/obyekt-tugun-summa?obyekt_id=${B.o}`]],
  'hujjat-aylanish': [['GET', `/api/hujjat-aylanish?${K}`], ['POST', '/api/hujjat-aylanish', { amal: 'zanjir_qaror', ...kb, zanjir_id: 1, qaror: 'tasdiqlash' }]],
  'foto-dalil': [['GET', `/api/foto-dalil?${K}&obyekt_id=${B.o}`], ['POST', '/api/foto-dalil', { amal: 'ochir', ...kb, id: 1 }]],
  'kirish-taklif': [['POST', '/api/kirish-taklif', { amal: 'yarat', ...kb, ism: 'Sinov', telefon: '+998900000000', rol: 'pto' }]],
  'ai-savol': [['POST', '/api/ai-savol', { ...kb, savol: 'holat' }], ['POST', '/api/ai-savol', { obyekt_id: B.o, savol: 'holat' }]],
  'agent-ish': [['POST', '/api/agent-ish', { amal: 'kasb_savol', ...kb, savol: 'holat' }], ['POST', '/api/agent-ish', { amal: 'kasb_savol', savol: 'Platforma holati qanday?' }], ['POST', '/api/agent-ish', { amal: 'kasb_savol', kompaniya_id: A.k, obyekt_id: B.o, savol: 'holat' }], ['POST', '/api/agent-ish', { amal: 'suhbat_page', ...kb }]],
  'hujjat-royxat': [['GET', `/api/hujjat-royxat?${K}`], ['GET', `/api/hujjat-royxat?obyekt_id=${B.o}`]], 'hujjat-ol': [['GET', `/api/hujjat-ol?id=${B.o}`]],
  'hujjat-nazorat': [['GET', `/api/hujjat-nazorat?amal=nakopitelniy&obyekt_id=${B.o}`], ['GET', `/api/hujjat-nazorat?amal=pto-qarz&${K}`], ['GET', `/api/hujjat-nazorat?amal=akt-rekvizit&${K}&akt_id=1`]],
  'hujjat-maydoni': [['GET', `/api/hujjat-maydoni?amal=royxat&${K}`], ['GET', `/api/hujjat-maydoni?amal=registry_joy&registry_id=${B.o}`], ['POST', '/api/hujjat-maydoni', { amal: 'papka_yarat', ...kb, nom: 'x' }]],
  'hujjat-buyruq': [['POST', '/api/hujjat-buyruq', { nom: 'fayl_royxat', args: { ...kb } }]], 'hujjat-yarat': [['POST', '/api/hujjat-yarat', { amal: 'yarat', tur: 'm29', ...kb }], ['POST', '/api/hujjat-yarat', { amal: 'yarat', tur: 'm29', obyekt_id: B.o }]],
  tomon: [['GET', `/api/tomon?bolim=taqdimlar&${K}`], ['POST', '/api/tomon', { amal: 'izoh', ...kb, matn: 'x' }]],
  'ombor-buyruq': [['POST', '/api/ombor-buyruq', { amal: 'kontekst', ...kb }]], 'ombor-ovoz': [['POST', '/api/ombor-ovoz', { ...kb, audio_b64: 'AAAA' }]],
  'f2-buyruq': [['POST', '/api/f2-buyruq', { amal: 'vosita', ...kb, vosita: 'f2_holat', args: { obyekt_id: B.o } }], ['POST', '/api/f2-buyruq', { amal: 'vosita', kompaniya_id: A.k, vosita: 'f2_holat', args: { obyekt_id: B.o } }]],
  'hujjat-paket': [['GET', `/api/hujjat-paket?amal=ol&${K}`], ['POST', '/api/hujjat-paket', { amal: 'baho', ...kb }]], tekshiruv: [['GET', `/api/tekshiruv?amal=akt&akt_id=${B.o}`], ['POST', '/api/tekshiruv', { amal: 'qaror', ...kb, taklif_id: 1 }]],
  'yuk-tashish': [['POST', '/api/yuk-tashish', { amal: 'saqla', ...kb }], ['POST', '/api/yuk-tashish', { amal: 'saqla', data: { ...kb } }]], logistika: [['POST', '/api/logistika', { amal: 'doska', ...kb }]],
  kutilmoqda: [['GET', `/api/kutilmoqda?${K}`]], 'kompaniya-sozlama': [['GET', `/api/kompaniya-sozlama?${K}`], ['POST', '/api/kompaniya-sozlama', { amal: 'modul', ...kb }]],
  'system-control': [['GET', `/api/system-control?${K}`], ['POST', '/api/system-control', { action: 'capability_override_set', scope: 'company', ...kb }]],
  laboratoriya: [['GET', `/api/laboratoriya?bolim=royxat&${K}`], ['POST', '/api/laboratoriya', { amal: 'natija', ...kb }]], 'kompaniya-taklif': [['GET', `/api/kompaniya-taklif?bolim=royxat&${K}`], ['POST', '/api/kompaniya-taklif', { amal: 'yarat', ...kb }]],
  mutaxassis: [['GET', `/api/mutaxassis?bolim=kelgan&${K}`], ['POST', '/api/mutaxassis', { amal: 'taklif_javob', ...kb }]], bitim: [['GET', `/api/bitim?${K}`], ['POST', '/api/bitim', { amal: 'karta', ...kb }]],
  'tender-p1': [['POST', '/api/tender-p1', { amal: 'bayonnoma', ...kb }]], loyihachi: [['GET', `/api/loyihachi?bolim=royxat&${K}`], ['POST', '/api/loyihachi', { amal: 'bekor', ...kb }]],
  grafik: [['GET', `/api/grafik?obyekt_id=${B.o}`]], imzo: [['GET', `/api/imzo?amal=nazorat&${K}`]], 'suhbat-bog': [['POST', '/api/suhbat-bog', { amal: 'royxat', ...kb }]],
};
/** Kompaniya raqami olmaydigan (o'z hisobi) yo'llar: javobda begona kompaniya va platforma belgisi chiqmasligi shart. */
const OZIM: Record<string, Sorov[]> = {
  sessiya: [['GET', '/api/sessiya']], men: [['GET', '/api/men'], ['GET', `/api/men?${K}`]], company: [['GET', '/api/company?me=1']], 'ish-joyi': [['GET', '/api/ish-joyi?bolim=joylarim'], ['GET', '/api/ish-joyi?bolim=ish_stoli']],
  profil: [['GET', '/api/profil']], sessiyalar: [['GET', '/api/sessiyalar']], qulf: [['GET', '/api/qulf']], telegram: [['GET', '/api/telegram']], 'hujjat-maydoni-ol': [['GET', '/api/hujjat-maydoni-ol?id=1']], 'qr-holat': [['GET', '/api/qr-holat?t=x']],
};
const WINDOWS_BEGONA: Record<string, Sorov[]> = { ...Object.fromEntries(['obyekt-paket', 'sb', 'kesh', 'company', 'sb-yoz'].map((k) => [k, BEGONA[k]])), gas: [['POST', '/api/gas', { amal: 'x' }]] };

const manba = (f: string) => readFileSync(fileURLToPath(new URL(f, import.meta.url).href), 'utf8');
describe('yo‘llar ro‘yxati shlyuz manbasidan: doira holatisiz yangi yo‘l — xato', () => {
  it('Android (MOBIL_PATH)', () => {
    const yollar = /\\\/api\\\/\(([^)]+)\)/.exec(MOBIL_PATH.source)![1].split('|');
    expect(yollar.length).toBeGreaterThan(40);
    expect(yollar.filter((y) => !BEGONA[y] && !OZIM[y])).toEqual([]);
  });
  it('Windows (desktop/bff)', () => {
    const yollar = [...manba('./desktop/bff.ts').matchAll(/^ {2}'\/api\/([a-z-]+)': \{/gm)].map((m) => m[1]);
    expect(yollar.length).toBeGreaterThan(8);
    expect(yollar.filter((y) => !WINDOWS_BEGONA[y] && !OZIM[y])).toEqual([]);
  });
  it('qurilma va Mini App uchun imzolangan har cookie doirani olib yuradi', () => {
    for (const f of ['./mobil/bff.ts', './mobil/yukla.ts', './mobil/yuk-dalil.ts', './desktop/bff.ts', './telegram/miniapp.ts', '../_shared/mobil-bilet.ts']) {
      const chaqiruv = [...manba(f).matchAll(/imzola\(\{[^}]*\}/g)].map((m) => m[0]);
      expect(chaqiruv.length, f).toBeGreaterThan(0);
      for (const c of chaqiruv) expect(c, f).toContain('doira');
    }
  });
});

const tekis = (o: Record<string, Sorov[]>) => Object.values(o).flat().map((s): [string, Sorov] => [`${s[0]} ${s[1]} ${s[2] ? JSON.stringify(s[2]) : ''}`, s]);
describe('superadmin ilovada: begona kompaniya/obyekt raqami — 403, bazaga yetmaydi', () => {
  it.each(tekis(BEGONA))('Android %s', async (_n, s) => {
    const r = await ilova(s);
    expect(r.status, await r.clone().text()).toBe(403); expect(begona).toEqual([]);
  });
  it.each(tekis(WINDOWS_BEGONA))('Windows %s', async (_n, s) => {
    const r = await kompyuter(s);
    expect(r.status, await r.clone().text()).toBe(403); expect(begona).toEqual([]);
  });
  it.each(tekis(OZIM))('o‘z ma’lumoti begonasiz: %s', async (_n, s) => {
    const matn = await (await ilova(s)).text();
    expect(begona).toEqual([]); expect(matn).not.toMatch(/BEGONA|\b502\b|"platform_role":"superadmin"|"superadmin":true/);
  });
  it('fayl yuklash (Disk) va oflayn ruxsat ham', async () => {
    const f = new FormData(); f.set('kompaniya_id', String(B.k)); f.set('operation_id', op); f.set('fayl', new File(['x'], 'a.txt', { type: 'text/plain' }));
    const r = await ilovaYukla(ctx(new Request('https://sinov.uz/api/mobil/hujjat-yukla', { method: 'POST', headers: { Authorization: 'Bearer ' + TOKEN, Origin: ANDROID_ORIGIN }, body: f })));
    expect(r.status).toBe(403);
    expect((await lease(ctx(qurilmaSorovi('/api/desktop/lease', { kompaniya_id: B.k, obyekt_idlar: [B.o] }, DESKTOP_ORIGIN)))).status).toBe(403);
    expect(begona).toEqual([]);
  });
});

describe('o‘z kompaniyasi ochiq, oddiy foydalanuvchi o‘zgarishsiz', () => {
  it('superadmin o‘z kompaniyasida ishlaydi; me — a’zolik va to‘liq kompaniya huquqlari bilan', async () => {
    const me = await (await ilova(['GET', '/api/company?me=1'])).json() as ReturnType<typeof men>;
    expect(me.context_kompaniyalar.map((k) => [k.kompaniya_id, k.effective_role])).toEqual([[A.k, 'boss']]);
    expect(me.context_kompaniyalar[0].permissions).toContain('f2.approve');
    for (const s of [['GET', `/api/kutilmoqda?kompaniya_id=${A.k}`], ['GET', `/api/modullarim?kompaniya_id=${A.k}`], ['POST', '/api/sb', { jadval: 't2_obyekt', filtr: `kompaniya_id=eq.${A.k}` }]] as Sorov[]) expect((await ilova(s)).status, s[1]).toBe(200);
  });
  it('oddiy a’zo: me javobi aynan bazadagidek, darvoza unga tegmaydi', async () => {
    superadmin = false;
    expect(await (await ilova(['GET', '/api/company?me=1'])).json()).toMatchObject(men());
    expect((await ilova(['GET', `/api/modullarim?kompaniya_id=${B.k}`])).status).toBe(200);   // begonani avvalgidek baza (RPC) rad etadi
    expect(begona).toEqual(['t2_modul_tanlov_oqi_v1']);
    expect(menToraytir(men(), { doira: 'azolik' })).toEqual(men());
  });
});

describe('brauzerdagi pult o‘zgarmagan; ilova ichidagi WebView va Mini App — a’zolik doirasida', () => {
  const sayt = async (cookie: string, yol: string, handler: (c: never) => unknown = () => Response.json({ ok: true })) => {
    const c = { request: new Request('https://sinov.uz' + yol, { headers: { Cookie: cookie } }), env, data: {}, waitUntil: () => undefined, next: async () => handler(c as never) };
    return await middleware(c as never) as Response;
  };
  const brauzer = async () => 'sess=' + await imzola({ rol: 'superadmin', foydalanuvchi_id: 7, email: 'sinov' }, env.SESSIYA_KALIT);
  it('brauzer: superadmin hamma kompaniyani ko‘radi, pult va begona kompaniya ochiq', async () => {
    const c = await brauzer();
    const m = await (await sayt(c, '/api/men', menGet as never)).json() as { men: ReturnType<typeof men>; tizim_ruxsat: unknown; sessiya: { rol: string } };
    expect(m.men.platform_role).toBe('superadmin'); expect(m.sessiya.rol).toBe('superadmin'); expect(m.tizim_ruxsat).toEqual({ ruxsat: true, superadmin: true });
    expect(m.men.context_kompaniyalar.map((k) => k.kompaniya_id)).toEqual([A.k, B.k]);
    for (const y of ['/api/boshqaruv', '/api/system-control', `/api/kutilmoqda?${K}`, `/api/modullarim?${K}`, `/api/obyekt-paket?obyekt_id=${B.o}`]) expect((await sayt(c, y)).status, y).toBe(200);
    expect(await superadminActor(new Request('https://sinov.uz/api/db-hajm', { headers: { Cookie: c } }), env)).toEqual({ id: 7 });
  });
  it.each(['WebView', 'Mini App'])('%s: pult yopiq, begona kompaniya 403', async (tur) => {
    const c = tur === 'WebView' ? (await webCookie({ rol: 'rahbar', u: 7, d: QURILMA, wh: await hashSifrla(await deviceHash(TOKEN), env.SESSIYA_KALIT), wi: Date.now() }, env.SESSIYA_KALIT)).split(';')[0]
      : 'sess=' + await imzola({ rol: 'superadmin', foydalanuvchi_id: 7, email: 'sinov', kompaniyalar: [], doira: 'azolik' }, env.SESSIYA_KALIT);
    expect((await tekshir(c, env.SESSIYA_KALIT))?.doira).toBe('azolik');
    for (const y of ['/api/boshqaruv', '/api/system-control', `/api/kutilmoqda?${K}`, `/api/modullarim?${K}`, `/api/obyekt-paket?obyekt_id=${B.o}`]) expect((await sayt(c, y)).status, y).toBe(403);
    expect((await sayt(c, `/api/kutilmoqda?kompaniya_id=${A.k}`)).status).toBe(200);
    expect(await superadminActor(new Request('https://sinov.uz/api/db-hajm', { headers: { Cookie: c } }), env)).toMatchObject({ status: 403 });
  });
});
