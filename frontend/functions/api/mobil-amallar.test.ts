// @vitest-environment node
/**
 * Egasi 2026-12-28 da ruxsat bergan ilova amallari: ombor ko'chirish, sub_topshir, buyurtmachi hajm/sverka, qator_izoh_hal va o'zi yuklagan surat.
 * Har biri saytdagi bilan BIR XIL RPC va ruxsatdan o'tadi. Rol ruxsatlari t2_role_permissions_v2 dan. Faqat sintetik ma'lumot.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost as gateway } from './mobil/bff';
import { base64url, deviceHash, ANDROID_ORIGIN } from '../_shared/desktop-device';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { otaKeshTozala } from '../_shared/ota-kesh';
import { vebKeshTozala } from '../_shared/veb-seans';

const HAYDOVCHI = ['company.read', 'self.work.read', 'self.work.write', 'logistics.trip', 'machinery.log'];
const OP = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const token = base64url(new Uint8Array(32).fill(33));
const bayt = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2]);
const env = { SUPABASE_URL: 'https://synthetic.supabase.co', SUPABASE_KEY: 'synthetic-only', SESSIYA_KALIT: 'synthetic-only'.repeat(3), GAS_URL: 'https://synthetic.invalid', GAS_TOKEN: 's',
  R2_CANONICAL: { get: async () => ({ body: bayt, size: bayt.length }) } };

type Hujjat = { id: number; kompaniya_id: number; actor_id: number; document_type: string; mime_type: string };
let kompaniyalar: { kompaniya_id: number; permissions: string[]; explicit_denials?: string[] }[] = [];
let hujjatlar: Hujjat[] = [];
/** Obyekt va aktlarning egasi: sukutda chaqiruvchining o'z kompaniyasi (8). */
let egasi = 8;
let rpclar: { nom: string; body: Record<string, unknown> }[] = [];
let rpcJavob: (nom: string) => Response | null = () => null;

beforeEach(() => {
  kompaniyalar = [{ kompaniya_id: 8, permissions: ['company.read', 'document.read', 'document.write'] }];
  hujjatlar = []; egasi = 8; rpclar = []; rpcJavob = () => null;
  vakolatKeshTozala(); otaKeshTozala(); vebKeshTozala();
  vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
    const u = new URL(String(raw)); const b = init?.body ? JSON.parse(String(init.body)) : {};
    const nom = u.pathname.split('/rpc/')[1];
    if (nom === 't2_desktop_qurilma_tekshir_v2') return Response.json(b.p_token_hash === await deviceHash(token)
      ? { ok: true, device_id: '00000000-0000-4000-8000-000000000001', foydalanuvchi_id: 7, tugaydi: Date.now() + 86400_000, sessiya_exp: Date.now() + 86400_000, versiya: 1 } : { ok: false });
    if (nom === 't2_men_v1') return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' },
      context_kompaniyalar: kompaniyalar.map((k) => ({ effective_role: 'pto', ...k })) });
    if (u.pathname.endsWith('/rest/v1/t2_document_registry')) {
      const id = Number(u.searchParams.get('id')?.slice(3)); const actor = u.searchParams.get('actor_id');
      return Response.json(hujjatlar.filter((d) => d.id === id && (!actor || actor === 'eq.' + d.actor_id)));
    }
    if (/\/rest\/v1\/t2_(obyekt|akt|qator)$/.test(u.pathname)) return Response.json([{ kompaniya_id: egasi }]);
    if (nom) {
      rpclar.push({ nom, body: b });
      const j = rpcJavob(nom); if (j) return j;
      if (nom === 't2_document_canonical_get_v1') return Response.json({ ok: true, document_id: b.p_document_id, r2_key: 'k', blob_key: 'k', mime_type: 'image/jpeg', original_filename: 'surat.jpg', size_bytes: bayt.length, sha256: 'x' });
      return Response.json({ ok: true, qatorlar: [] });
    }
    return Response.json([]);
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vakolatKeshTozala(); otaKeshTozala(); vebKeshTozala(); });

const bff = (path: string, method = 'GET', body?: unknown) => gateway({
  request: new Request('https://site.test/api/mobil/bff', { method: 'POST', headers: { Authorization: 'Bearer ' + token, Origin: ANDROID_ORIGIN, 'Content-Type': 'application/json' }, body: JSON.stringify({ path, method, ...(body == null ? {} : { body }) }) }),
  env, data: {}, next: vi.fn(), waitUntil: vi.fn() } as never);
const domen = () => rpclar.filter((r) => /kochirish|zakazchik|sub_topshir|izoh_hal|hujjat_ol|canonical_get/.test(r.nom));

/** Migratsiyadagi funksiya argumentlari nomi. */
const sqlArg = (fayl: string, fn: string): string[] => {
  const s = readFileSync(resolve(process.cwd(), '../supabase/migrations/' + fayl), 'utf8');
  const m = new RegExp(`create or replace function public\\.${fn}\\s*\\(([\\s\\S]*?)\\)\\s*returns`, 'i').exec(s);
  return [...m![1].matchAll(/\b(p_[a-z_0-9]+)\s/g)].map((x) => x[1]);
};

describe('ombor: obyektdan obyektga ko‘chirish', () => {
  const YOZ = { amal: 'kochirish_yoz', kompaniya_id: 8, beruvchi_obyekt_id: 1, qabul_obyekt_id: 2, sana: '2026-12-31', sabab: 'Kerak', qatorlar: [{ nomi: 'Beton', birligi: 'm3', miqdor: '2.5' }], operation_id: OP };
  it('sayt bilan bir xil uch RPC; aktor qurilmadan; argumentlar migratsiyadagidek', async () => {
    kompaniyalar = [{ kompaniya_id: 8, permissions: ['company.read', 'warehouse.read', 'warehouse.write'] }];
    expect((await bff('/api/ombor-buyruq', 'POST', { amal: 'kochirish_royxat', kompaniya_id: 8, p_actor_id: 99 })).status).toBe(200);
    expect((await bff('/api/ombor-buyruq', 'POST', YOZ)).status).toBe(200);
    expect((await bff('/api/ombor-buyruq', 'POST', { amal: 'kochirish_bekor', kompaniya_id: 8, kochirish_id: 5, sabab: 'Xato' })).status).toBe(200);
    expect(domen().map((r) => r.nom)).toEqual(['t2_sklad_kochirish_royxat_v1', 't2_sklad_kochirish_yoz_v1', 't2_sklad_kochirish_bekor_v1']);
    for (const r of domen()) {
      expect(r.body).toMatchObject({ p_actor_id: 7, p_kompaniya_id: 8 });
      expect(sqlArg('20270218140000_t2_bux_kuchli_v1.sql', r.nom)).toEqual(expect.arrayContaining(Object.keys(r.body)));
    }
  });
  it('yozish huquqisiz va begona kompaniya — rad, baza chaqirilmaydi', async () => {
    kompaniyalar = [{ kompaniya_id: 8, permissions: ['company.read', 'warehouse.read'] }];
    expect((await bff('/api/ombor-buyruq', 'POST', YOZ)).status).toBe(403);
    expect((await bff('/api/ombor-buyruq', 'POST', { ...YOZ, amal: 'kochirish_bekor', kochirish_id: 5 })).status).toBe(403);
    expect((await bff('/api/ombor-buyruq', 'POST', { amal: 'kochirish_royxat', kompaniya_id: 9 })).status).toBe(403);
    expect(domen()).toEqual([]);
  });
  it('qo‘shni ombor amallari yopiqligicha', async () => {
    for (const amal of ['eksport', 'alias', 'narx_paket', 'narx_juft_yoz', 'zayavka_qaytar']) expect((await bff('/api/ombor-buyruq', 'POST', { amal, kompaniya_id: 8, sklad_id: 3 })).status).toBe(400);
  });
});

describe('tomon: sub_topshir, qator_izoh_hal, buyurtmachi hajm va sverka', () => {
  const TOPSHIR = { amal: 'sub_topshir', kompaniya_id: 8, aloqa_id: 2, obyekt_id: 3, qatorlar: [{ qator_id: 4, hajm: 1.5, narx: null }], shartnoma_id: null };
  it('yozishlar: RPC va argumentlar migratsiyadagidek, aktor qurilmadan', async () => {
    expect((await bff('/api/tomon', 'POST', TOPSHIR)).status).toBe(200);
    expect((await bff('/api/tomon', 'POST', { amal: 'qator_izoh_hal', kompaniya_id: 8, izoh_id: 6, versiya: 2, hal: true, operation_id: OP })).status).toBe(200);
    const [t, h] = domen();
    expect(t).toMatchObject({ nom: 't2_sub_topshir_v1', body: { p_actor_id: 7, p_kompaniya_id: 8, p_aloqa_id: 2, p_obyekt_id: 3, p_qatorlar: [{ qator_id: 4, hajm: 1.5, narx: null }] } }); // narx noma'lum: null, 0 emas
    expect(h).toMatchObject({ nom: 't2_izoh_hal_v1', body: { p_actor_id: 7, p_izoh_id: 6, p_kutilgan_versiya: 2, p_hal: true } });
    expect(sqlArg('20261216300000_t2_subpudratchi_v1.sql', t.nom)).toEqual(expect.arrayContaining(Object.keys(t.body)));
    expect(sqlArg('20261108100000_t2_izoh_v1.sql', h.nom)).toEqual(expect.arrayContaining(Object.keys(h.body)));
  });
  it('o‘qishlar: hajm va sverka argumentlari migratsiyadagidek', async () => {
    expect((await bff('/api/tomon?bolim=hajm&kompaniya_id=8&aloqa_id=1&obyekt_id=3&limit=100&offset=0')).status).toBe(200);
    expect((await bff('/api/tomon?bolim=sverka&kompaniya_id=8&aloqa_id=1&obyekt_id=3')).status).toBe(200);
    expect(domen().map((r) => r.nom)).toEqual(['t2_zakazchik_hajm_v1', 't2_zakazchik_sverka_v1']);
    for (const r of domen()) {
      expect(r.body).toMatchObject({ p_actor_id: 7, p_kompaniya_id: 8, p_aloqa_id: 1, p_obyekt_id: 3 });
      expect(sqlArg('20270302150000_t2_zakazchik_hajm_sverka_v1.sql', r.nom)).toEqual(expect.arrayContaining(Object.keys(r.body)));
    }
  });
  // Obyekt/akt QARSHI tomonniki bo'lganda nima ochilishini ilova emas, umumiy darvoza hal qiladi (bitta ro'yxat). Bu yerda faqat har qanday ro'yxatda ham yopiq turishi shart bo'lgani.
  it('yozuv boshqa kompaniyaniki: ish ajratish, begona yoki noaniq kompaniya va ruxsatsiz a’zo — rad', async () => {
    egasi = 9; kompaniyalar = [{ kompaniya_id: 8, permissions: ['company.read', 'document.read', 'document.write', 'fakt.read', 'smeta.read'] }];
    expect((await bff('/api/tomon', 'POST', TOPSHIR)).status).toBe(403);
    expect((await bff('/api/tomon?bolim=sub_boshqaruv&kompaniya_id=8&obyekt_id=3')).status).toBe(403);
    expect((await bff('/api/sb', 'POST', { jadval: 't2_qator', filtr: 'obyekt_id=eq.3' })).status).toBe(403);
    // Pudratchi kompaniyasi (9) nomidan so'rash, ikki kompaniya yoki kompaniyasiz so'rov.
    expect((await bff('/api/tomon?bolim=hajm&kompaniya_id=9&aloqa_id=1&obyekt_id=3')).status).toBe(403);
    expect((await bff('/api/tomon?bolim=hajm&kompaniya_id=8&kompaniya_id=9&aloqa_id=1&obyekt_id=3')).status).toBe(403);
    expect((await bff('/api/tomon?bolim=hajm&aloqa_id=1&obyekt_id=3')).status).toBe(403);
    // Boshqa kompaniya raqami qo'shib yuborilsa ham o'sha kompaniyada ruxsat so'raladi.
    expect((await bff('/api/tomon?bolim=hajm&kompaniya_id=8&company_id=9&aloqa_id=1&obyekt_id=3')).status).toBe(403);
    vakolatKeshTozala(); kompaniyalar = [{ kompaniya_id: 8, permissions: HAYDOVCHI }];
    for (const s of ['bolim=hajm&obyekt_id=3', 'bolim=sverka&obyekt_id=3', 'bolim=izohlar&akt_id=5']) expect((await bff(`/api/tomon?${s}&kompaniya_id=8&aloqa_id=1`)).status, s).toBe(403);
    expect(rpclar.filter((r) => /zakazchik|izohlar|sub_/.test(r.nom))).toEqual([]);
  });
  it('uch o‘qishning RPC lari aloqa va egalikni o‘zi tekshiradi (migratsiya manbasi)', () => {
    const o = (f: string) => readFileSync(resolve(process.cwd(), '../supabase/migrations/' + f), 'utf8');
    const zk = o('20270302150000_t2_zakazchik_hajm_sverka_v1.sql'); const iz = o('20261108100000_t2_izoh_v1.sql');
    for (const fn of ['t2_zakazchik_hajm_v1', 't2_zakazchik_sverka_v1']) {
      const t = zk.slice(zk.indexOf(`function public.${fn}`)); const oxiri = t.indexOf('end $$');
      expect(t.slice(0, oxiri)).toMatch(/_t2_tomon_azo\(p_actor_id, p_kompaniya_id, 'korish'\);\s*v_eg := public\._t2_zakazchik_egasi_v1\(p_kompaniya_id, p_aloqa_id, p_obyekt_id\);\s*if v_eg is null then return/);
    }
    const t = iz.slice(iz.indexOf('function public.t2_izohlar_v1'));
    expect(t.slice(0, t.indexOf('end $$'))).toMatch(/_t2_tomon_azo\(p_actor_id, p_kompaniya_id, 'korish'\)[\s\S]*v_egasi <> p_kompaniya_id and public\._t2_izoh_taqdim\([^)]*\) is null then\s*return/);
  });
  it('begona kompaniya va ruxsatsiz a’zo — rad, baza chaqirilmaydi; bazadagi rad 403 bo‘lib o‘tadi', async () => {
    kompaniyalar = [{ kompaniya_id: 9, permissions: ['company.read', 'document.read'] }];
    expect((await bff('/api/tomon', 'POST', TOPSHIR)).status).toBe(403);
    expect((await bff('/api/tomon?bolim=hajm&kompaniya_id=8&aloqa_id=1&obyekt_id=3')).status).toBe(403);
    vakolatKeshTozala(); kompaniyalar = [{ kompaniya_id: 8, permissions: HAYDOVCHI }];
    expect((await bff('/api/tomon', 'POST', TOPSHIR)).status).toBe(403);
    expect((await bff('/api/tomon?bolim=sverka&kompaniya_id=8&aloqa_id=1&obyekt_id=3')).status).toBe(403);
    expect(domen()).toEqual([]);
    vakolatKeshTozala(); kompaniyalar = [{ kompaniya_id: 8, permissions: ['company.read', 'document.read'] }];
    rpcJavob = (nom) => nom === 't2_sub_topshir_v1' ? Response.json({ code: '42501', message: 'TOMON_ROL_YETARLI_EMAS' }, { status: 403 }) : null;
    const r = await bff('/api/tomon', 'POST', TOPSHIR);
    expect([r.status, (await r.json() as { code: string }).code]).toEqual([403, 'ROL_YETARLI_EMAS']);
  });
  it('buyurtmachi hajmlari javobida narx va summa maydoni yo‘q (migratsiya manbasi)', () => {
    const s = readFileSync(resolve(process.cwd(), '../supabase/migrations/20270302150000_t2_zakazchik_hajm_sverka_v1.sql'), 'utf8');
    const hajm = s.slice(s.indexOf('function public.t2_zakazchik_hajm_v1'), s.indexOf('function public.t2_zakazchik_sverka_v1'));
    const kalitlar = [...hajm.matchAll(/'([a-z_]+)',\s/g)].map((m) => m[1]);
    expect(kalitlar).toContain('smeta_hajm');
    expect(kalitlar.filter((k) => /narx|summa|koef|ustama/.test(k))).toEqual([]);
  });
  it('ruxsat berilmagan amal va bo‘limlar yopiqligicha', async () => {
    for (const amal of ['taqdim_yarat', 'qaror', 'grant_saqla', 'tolov_qaror', 'sub_qamrov_saqla', 'texnika_ijara_yarat']) expect((await bff('/api/tomon', 'POST', { amal, kompaniya_id: 8 })).status).toBe(400);
    for (const bolim of ['sub_akt', 'tolovlar', 'nazorat_qabul', 'sub_qamrov']) expect((await bff(`/api/tomon?bolim=${bolim}&kompaniya_id=8`)).status).toBe(400);
  });
});

describe('hujjat-ol: faqat O‘ZI yuklagan surat', () => {
  const H = (o: Partial<Hujjat> = {}): Hujjat => ({ id: 50, kompaniya_id: 8, actor_id: 7, document_type: 'foto_dalil', mime_type: 'image/jpeg', ...o });
  beforeEach(() => { kompaniyalar = [{ kompaniya_id: 8, permissions: HAYDOVCHI }]; });
  const ol = (id = 50) => bff('/api/hujjat-ol?id=' + id);
  it('haydovchi o‘z suratini ochadi', async () => {
    hujjatlar = [H()];
    const r = await ol();
    expect(r.status).toBe(200); expect(new Uint8Array(await r.arrayBuffer())).toEqual(bayt);
    expect(domen()).toEqual([{ nom: 't2_document_canonical_get_v1', body: { p_actor_id: 7, p_document_id: 50 } }]);
  });
  it.each([
    ['boshqa odamniki', H({ actor_id: 77 })], ['boshqa tur (F-2)', H({ document_type: 'f2_hujjat' })], ['surat emas', H({ mime_type: 'application/pdf' })],
    ['SVG', H({ mime_type: 'image/svg+xml' })], ['a’zo bo‘lmagan kompaniya', H({ kompaniya_id: 9 })],
  ])('%s — 403, hujjat o‘qilmaydi', async (_n, h) => {
    hujjatlar = [h]; expect((await ol()).status).toBe(403); expect(domen()).toEqual([]);
  });
  it('yo‘q hujjat, o‘z ishi huquqi yo‘q va shaxsan yopilgan document.read — 403', async () => {
    expect((await ol(51)).status).toBe(403);
    hujjatlar = [H()];
    vakolatKeshTozala(); kompaniyalar = [{ kompaniya_id: 8, permissions: ['company.read'] }]; expect((await ol()).status).toBe(403);
    vakolatKeshTozala(); kompaniyalar = [{ kompaniya_id: 8, permissions: HAYDOVCHI, explicit_denials: ['document.read'] }]; expect((await ol()).status).toBe(403);
    expect(domen()).toEqual([]);
  });
  it('istisno boshqa hujjat yo‘llariga tarqalmaydi', async () => {
    hujjatlar = [H()];
    expect((await bff('/api/hujjat-royxat?kompaniya_id=8&obyekt_id=5&limit=10')).status).toBe(403);
    expect((await bff('/api/hujjat-ol?id=50', 'POST', {})).status).toBe(400);
  });
});

describe('namuna obyekt: ilovalar jamiga kirmasligi uchun belgi o‘qishi (Kotlin: Namuna.kt, Approvals.kt)', () => {
  const kt = (f: string) => readFileSync(resolve(process.cwd(), '../android-native/shared/src/main/kotlin/uz/anncorp/smeta/core/data/' + f), 'utf8');
  /** Bazaga ketgan jadval so'rovlari. */
  const bazaga = (jadval: string) => vi.mocked(fetch).mock.calls.map(([u]) => decodeURIComponent(String(u))).filter((u) => u.includes(`/rest/v1/${jadval}?`));
  it('belgi va qoralama sanog‘i qurilma darvozasidan o‘tadi, filtr bazaga o‘zgarmay yetadi; ustun main migratsiyasida', async () => {
    kompaniyalar = [{ kompaniya_id: 8, permissions: ['company.read', 'object.read', 'smeta.read', 'f2.read', 'fakt.read', 'document.read'] }];
    expect(kt('Namuna.kt')).toContain('"kompaniya_id=eq.$companyId&namuna=is.true"');
    expect(kt('Approvals.kt')).toContain('&obyekt_id=not.in.(${namuna.sorted().joinToString(",")})');
    expect((await bff('/api/sb', 'POST', { jadval: 't2_obyekt', filtr: 'kompaniya_id=eq.8&namuna=is.true', ustunlar: 'id,namuna', limit: 200 })).status).toBe(200);
    expect(bazaga('t2_obyekt').some((u) => u.includes('namuna=is.true') && u.includes('kompaniya_id=eq.8'))).toBe(true);
    for (const tur of ['f2', 'fakt']) {
      expect((await bff('/api/sb', 'POST', { jadval: 't2_akt', filtr: `kompaniya_id=eq.8&tur=eq.${tur}&lifecycle_status=eq.draft&obyekt_id=not.in.(5,9)`, ustunlar: 'id', limit: 1000 })).status, tur).toBe(200);
      const urls = bazaga('t2_akt').filter((u) => u.includes(`tur=eq.${tur}&`));
      expect(urls.length, tur).toBeGreaterThan(0); expect(urls.every((u) => u.includes('obyekt_id=not.in.(5,9)') && u.includes('kompaniya_id=eq.8')), tur).toBe(true);
    }
    expect(readFileSync(resolve(process.cwd(), '../supabase/migrations/20270212004960_t2_faollashtirish_v1.sql'), 'utf8')).toMatch(/alter table public\.t2_obyekt add column if not exists namuna boolean not null default false/);
  });
  it('begona kompaniya belgisi o‘qilmaydi', async () => {
    kompaniyalar = [{ kompaniya_id: 8, permissions: ['company.read', 'object.read', 'smeta.read', 'document.read'] }];
    expect((await bff('/api/sb', 'POST', { jadval: 't2_obyekt', filtr: 'kompaniya_id=eq.9&namuna=is.true', ustunlar: 'id,namuna', limit: 200 })).status).toBe(403);
    expect(bazaga('t2_obyekt')).toEqual([]);
  });
});
