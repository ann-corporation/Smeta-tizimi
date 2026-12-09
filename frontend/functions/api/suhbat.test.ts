/** SUHBAT M1 — /api/suhbat BFF: aktor faqat sessiyadan, Worker'ga faqat faol kompaniyalar, ruxsat RPC'dan, CSRF, binding yo'q → 503. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { imzola } from '../_shared/auth';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { faollikKeshTozala, onRequestPost } from './suhbat';
import { onRequestGet as wsGet } from './suhbat-ws';

const BAZA = { SESSIYA_KALIT: 'k'.repeat(32), SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_KEY: 'service-key' };
const MEN = {
  ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' },
  azoliklar: [{ kompaniya_id: 17, rol: 'pto', faol: true }], context_kompaniyalar: [{ kompaniya_id: 17, effective_role: 'pto' }],
};
type Rpcs = Record<string, unknown | ((b: any) => unknown)>;
function mockFetch(rpcs: Rpcs) {
  const f = vi.fn(async (url: string, init?: RequestInit) => {
    const nom = String(url).split('/rpc/')[1];
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    if (nom === 't2_men_v1') return Response.json(MEN);
    if (!(nom in rpcs)) throw new Error('kutilmagan rpc: ' + nom);
    const v = rpcs[nom];
    return Response.json(typeof v === 'function' ? (v as (b: unknown) => unknown)(body) : v);
  });
  vi.stubGlobal('fetch', f);
  return f;
}
const chaqiruv = (f: ReturnType<typeof mockFetch>, nom: string) =>
  f.mock.calls.filter(c => String(c[0]).endsWith('/rpc/' + nom)).map(c => JSON.parse(String((c[1] as RequestInit).body)));

/** Worker o'rnini bosuvchi: kelgan so'rovlarni yozadi va berilgan javobni qaytaradi. */
function workerMock(javob: (r: Request) => unknown = () => ({ ok: true }), status = 200) {
  const kelgan: Request[] = [];
  return { kelgan, SUHBAT: { fetch: vi.fn(async (r: Request) => { kelgan.push(r); return Response.json(javob(r), { status }); }) } };
}

async function cookie(kompaniyalar = [{ kompaniya_id: 17, rol: 'pto' }]) {
  return 'sess=' + await imzola({ rol: 'pto', email: 'sinov', foydalanuvchi_id: 7, kompaniyalar } as never, BAZA.SESSIYA_KALIT);
}
async function post(env: object, body: unknown, o: { login?: boolean; origin?: string } = {}) {
  const h: Record<string, string> = { 'Content-Type': 'application/json' };
  if (o.login !== false) h.Cookie = await cookie();
  if (o.origin) h.Origin = o.origin;
  return onRequestPost({ request: new Request('https://qurai.uz/api/suhbat', { method: 'POST', headers: h, body: JSON.stringify(body) }), env: { ...BAZA, ...env }, data: {} } as never);
}
const J = (r: Response): Promise<any> => r.json();

beforeEach(() => { vakolatKeshTozala(); faollikKeshTozala(); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('/api/suhbat', () => {
  it('Worker binding yo\'q → 503 SUHBAT_OCHIQ_EMAS (UI yashiradi)', async () => {
    mockFetch({});
    const r = await post({}, { amal: 'royxat' });
    expect([r.status, (await J(r)).code]).toEqual([503, 'SUHBAT_OCHIQ_EMAS']);
  });

  it('sessiyasiz → 401, begona origin → 403; Worker chaqirilmaydi', async () => {
    const f = mockFetch({});
    const w = workerMock();
    expect((await post(w, { amal: 'royxat' }, { login: false })).status).toBe(401);
    expect((await post(w, { amal: 'royxat' }, { origin: 'https://yomon.example' })).status).toBe(403);
    expect(w.SUHBAT.fetch).not.toHaveBeenCalled();
    expect(f).not.toHaveBeenCalled();
  });

  it('aktor faqat sessiyadan: tanadagi actor/kompaniyaga ishonilmaydi, kompaniyalar DB vakolatidan', async () => {
    mockFetch({ t2_suhbat_profillar_v1: { ok: true, profillar: {} } });
    const w = workerMock(() => ({ ok: true, royxat: [] }));
    await post(w, { amal: 'royxat', actor_id: 1, kompaniya_id: 99, kompaniyalar: [99] });
    const r = w.kelgan[0];
    expect(new URL(r.url).pathname).toBe('/v1/royxat');
    expect([r.headers.get('x-suhbat-u'), r.headers.get('x-suhbat-k')]).toEqual(['7', '17']);
  });

  it('royxat: hamroh va oxirgi muallif ismlari profillar RPC dan', async () => {
    const f = mockFetch({ t2_suhbat_profillar_v1: { ok: true, profillar: { 9: { id: 9, ism: 'Ali' } } } });
    const w = workerMock(() => ({ ok: true, royxat: [{ suhbat: 'dm-7-9', hamroh: 9, oxirgi_muallif: 9 }, { suhbat: 'g-' + '0'.repeat(8) + '-0000-4000-8000-' + '0'.repeat(12), hamroh: null, oxirgi_muallif: 7 }] }));
    const j = await J(await post(w, { amal: 'royxat' }));
    expect(j).toMatchObject({ ok: true, men: 7, profillar: { 9: { ism: 'Ali' } } });
    expect(chaqiruv(f, 't2_suhbat_profillar_v1')[0]).toEqual({ p_actor_id: 7, p_idlar: [9, 7] });
  });

  it('dm: ruxsat RPC rad etsa 403 va suhbat yaratilmaydi', async () => {
    mockFetch({ t2_suhbat_hamroh_ruxsat_v1: { ok: true, ruxsat: [], profillar: {} } });
    const w = workerMock();
    const r = await post(w, { amal: 'dm', hamroh: 9 });
    expect([r.status, (await J(r)).code]).toEqual([403, 'RUXSAT_YOQ']);
    expect(w.SUHBAT.fetch).not.toHaveBeenCalled();
    expect((await post(w, { amal: 'dm', hamroh: 7 })).status).toBe(400); // o'zi bilan
  });

  it('dm: kompaniyadosh — Worker /v1/dm ga ketadi', async () => {
    const f = mockFetch({ t2_suhbat_hamroh_ruxsat_v1: { ok: true, ruxsat: [9], profillar: { 9: { id: 9, ism: 'Ali' } } } });
    const w = workerMock(() => ({ ok: true, yangi: true, info: { id: 'dm-7-9' } }));
    const j = await J(await post(w, { amal: 'dm', hamroh: 9 }));
    expect(j).toMatchObject({ ok: true, info: { id: 'dm-7-9' }, profillar: { 9: { ism: 'Ali' } } });
    expect(chaqiruv(f, 't2_suhbat_hamroh_ruxsat_v1')[0]).toEqual({ p_actor_id: 7, p_idlar: [9], p_kompaniya_id: null });
    expect(await w.kelgan[0].json()).toEqual({ hamroh: 9 });
  });

  it('guruh: begona kompaniya yoki ruxsatsiz a\'zo → 403', async () => {
    mockFetch({ t2_suhbat_hamroh_ruxsat_v1: (b: any) => ({ ok: true, ruxsat: b.p_idlar.filter((x: number) => x !== 13), profillar: {} }) });
    const w = workerMock(() => ({ ok: true }));
    const klient_id = '00000000-0000-4000-8000-000000000001';
    expect((await post(w, { amal: 'guruh', klient_id, nom: 'X', azolar: [9], kompaniya_id: 99 })).status).toBe(403);
    expect((await post(w, { amal: 'guruh', klient_id, nom: 'X', azolar: [9, 13], kompaniya_id: 17 })).status).toBe(403);
    expect(w.SUHBAT.fetch).not.toHaveBeenCalled();
    expect((await post(w, { amal: 'guruh', klient_id, nom: 'Obyekt-7', azolar: [9, 7], kompaniya_id: 17 })).status).toBe(200);
    expect(await w.kelgan[0].json()).toEqual({ klient_id, nom: 'Obyekt-7', azolar: [9], kompaniya_id: 17 });
  });

  it('yubor/tarix/oqildi: Worker yo\'li va xato kodi o\'tkaziladi; noto\'g\'ri suhbat id → 400', async () => {
    mockFetch({ t2_suhbat_yozish_mumkin_v1: { ok: true, mumkin: true } });
    const w = workerMock(r => (new URL(r.url).pathname.endsWith('/xabar') ? { ok: false, kod: 'AZO_EMAS' } : { ok: true }), 403);
    const r = await post(w, { amal: 'yubor', suhbat: 'dm-7-9', klient_id: '00000000-0000-4000-8000-000000000002', matn: 'salom' });
    expect([r.status, (await J(r)).code]).toEqual([403, 'AZO_EMAS']);
    await post(w, { amal: 'tarix', suhbat: 'dm-7-9', oldin: 40, limit: 20 });
    expect(w.kelgan[1].url).toBe('https://suhbat.ichki/v1/suhbat/dm-7-9/xabarlar?oldin=40&limit=20');
    expect((await post(w, { amal: 'tarix', suhbat: '../royxat' })).status).toBe(400);
    expect((await post(w, { amal: 'oqildi', suhbat: 'dm-7-9', seq: 0 })).status).toBe(400);
    expect((await post(w, { amal: 'nomalum' })).status).toBe(400);
  });

  it('yubor: blok keyin qo\'yilgan DM — 403, Worker chaqirilmaydi', async () => {
    mockFetch({ t2_suhbat_yozish_mumkin_v1: { ok: true, mumkin: false } });
    const w = workerMock();
    const r = await post(w, { amal: 'yubor', suhbat: 'dm-7-9', klient_id: '00000000-0000-4000-8000-000000000002', matn: 'salom' });
    expect([r.status, (await J(r)).code]).toEqual([403, 'RUXSAT_YOQ']);
    expect(w.SUHBAT.fetch).not.toHaveBeenCalled();
  });

  it('guruh (umumiy): maxfiylik tufayli qo\'shilmaganlar taklif_kerak ga tushadi, qolganlar bilan guruh ochiladi', async () => {
    const f = mockFetch({ t2_suhbat_guruh_ruxsat_v1: { ok: true, ruxsat: [9], taklif_kerak: [13], profillar: { 9: { id: 9, ism: 'Ali' } } } });
    const w = workerMock(() => ({ ok: true, info: { id: 'g-x' } }));
    const klient_id = '00000000-0000-4000-8000-000000000001';
    const j = await J(await post(w, { amal: 'guruh', klient_id, nom: 'X', azolar: [9, 13], kompaniya_id: null }));
    expect(j).toMatchObject({ ok: true, taklif_kerak: [13] });
    expect(await w.kelgan[0].json()).toEqual({ klient_id, nom: 'X', azolar: [9], kompaniya_id: null });
    expect(chaqiruv(f, 't2_suhbat_guruh_ruxsat_v1')[0]).toEqual({ p_actor_id: 7, p_idlar: [9, 13] });
  });

  it('guruh (umumiy): hech kim qo\'shilmasa 403 + taklif_kerak, Worker chaqirilmaydi', async () => {
    mockFetch({ t2_suhbat_guruh_ruxsat_v1: { ok: true, ruxsat: [], taklif_kerak: [13], profillar: {} } });
    const w = workerMock();
    const r = await post(w, { amal: 'guruh', klient_id: '00000000-0000-4000-8000-000000000001', nom: 'X', azolar: [13] });
    expect([r.status, (await J(r))]).toEqual([403, { ok: false, code: 'RUXSAT_YOQ', taklif_kerak: [13] }]);
    expect(w.SUHBAT.fetch).not.toHaveBeenCalled();
  });

  it('qidir: aktor sessiyadan, natija RPC dan; qisqa so\'z 400; LIMIT 429', async () => {
    const f = mockFetch({ t2_suhbat_odam_qidir_v1: (b: any) => (b.p_soz === 'ab' ? { ok: false, code: 'SOZ_QISQA' } : b.p_soz === 'lim' ? { ok: false, code: 'LIMIT' } : { ok: true, royxat: [{ id: 9, ism: 'Ali', username: 'ali', avatar_rang: null, umumiy_kompaniya: false }] }) });
    const w = workerMock(() => ({ ok: true, royxat: [{ suhbat: 'dm-7-9', hamroh: 9 }, { suhbat: 'g-x', hamroh: null }] }));
    const j = await J(await post(w, { amal: 'qidir', soz: 'ali', actor: 99, p_actor_id: 99 }));
    expect(j.royxat[0]).toEqual({ id: 9, ism: 'Ali', username: 'ali', avatar_rang: null, umumiy_kompaniya: false });
    expect(JSON.stringify(j)).not.toMatch(/telefon|email/);
    expect(chaqiruv(f, 't2_suhbat_odam_qidir_v1')[0]).toEqual({ p_actor_id: 7, p_soz: 'ali', p_limit: 20, p_chat_idlar: [9] });
    expect((await post(w, { amal: 'qidir', soz: 'ab' })).status).toBe(400);
    expect((await post(w, { amal: 'qidir', soz: 'lim' })).status).toBe(429);
    expect((await post(w, { amal: 'qidir', soz: 5 })).status).toBe(400);
  });

  it('sozlama/blok/kontakt/telefon/faollik: aktor sessiyadan, kirish tekshiriladi', async () => {
    const f = mockFetch({
      t2_suhbat_sozlama_ol_v1: { ok: true, sozlama: { yozish: { m: 'hamma' } }, bloklangan: [], kontaktlar: [] },
      t2_suhbat_sozlama_yoz_v1: (b: any) => (b.p_s.yozish?.m === 'x' ? { ok: false, code: 'SOZLAMA_NOTOGRI' } : { ok: true }),
      t2_suhbat_blok_v1: { ok: true }, t2_suhbat_kontakt_v1: { ok: true },
      t2_suhbat_telefon_korish_v1: { ok: true, telefon: null }, t2_suhbat_faollik_korish_v1: { ok: true, korinadi: [9] },
    });
    const w = workerMock();
    expect(await J(await post(w, { amal: 'sozlama' }))).toMatchObject({ ok: true, sozlama: { yozish: { m: 'hamma' } } });
    expect((await post(w, { amal: 'sozlama_yoz', sozlama: { yozish: { m: 'hech' } } })).status).toBe(200);
    expect((await post(w, { amal: 'sozlama_yoz', sozlama: { yozish: { m: 'x' } } })).status).toBe(400);
    expect((await post(w, { amal: 'sozlama_yoz', sozlama: [] })).status).toBe(400);
    expect((await post(w, { amal: 'blok', id: 9, yoq: true })).status).toBe(200);
    expect(chaqiruv(f, 't2_suhbat_blok_v1')[0]).toEqual({ p_actor_id: 7, p_id: 9, p_yoq: true });
    expect((await post(w, { amal: 'blok', id: 9 })).status).toBe(400);
    expect((await post(w, { amal: 'kontakt', id: 9, yoq: false })).status).toBe(200);
    expect(await J(await post(w, { amal: 'telefon', id: 9 }))).toEqual({ ok: true, telefon: null });
    expect(await J(await post(w, { amal: 'faollik', idlar: [9, 9, 0] }))).toMatchObject({ ok: true, korinadi: [9] });
    expect(chaqiruv(f, 't2_suhbat_faollik_korish_v1')[0]).toEqual({ p_actor_id: 7, p_idlar: [9] });
  });

  const GID = 'g-00000000-0000-4000-8000-000000000001';
  const guruhInfo = (rol: string, kompaniya: number | null = null) => () => ({ ok: true, info: { id: GID, kompaniya_id: kompaniya, azolar: [{ u: 7, rol }, { u: 9, rol: 'azo' }] } });

  it('havola: faqat guruh egasi/admini; kompaniya guruhi va oddiy a\'zo rad; yaratish RPC ga ketadi', async () => {
    const f = mockFetch({
      t2_suhbat_havola_ol_v1: { ok: true, kod: null },
      t2_suhbat_havola_yarat_v1: { ok: true, kod: 'a'.repeat(32), tugaydi: null },
    });
    expect((await post(workerMock(guruhInfo('azo')), { amal: 'havola', suhbat: GID, yaratish: true })).status).toBe(403);
    expect((await post(workerMock(guruhInfo('egasi', 17)), { amal: 'havola', suhbat: GID, yaratish: true })).status).toBe(403);
    expect(chaqiruv(f, 't2_suhbat_havola_yarat_v1')).toHaveLength(0);
    const j = await J(await post(workerMock(guruhInfo('admin')), { amal: 'havola', suhbat: GID, yaratish: true, soat: 24 }));
    expect(j).toMatchObject({ ok: true, kod: 'a'.repeat(32), url: 'https://qurai.uz/suhbat?havola=' + 'a'.repeat(32) });
    expect(chaqiruv(f, 't2_suhbat_havola_yarat_v1')[0]).toEqual({ p_actor_id: 7, p_suhbat: GID, p_soat: 24 });
    expect((await post(workerMock(guruhInfo('egasi')), { amal: 'havola', suhbat: 'dm-7-9' })).status).toBe(400);
    expect((await post(workerMock(guruhInfo('egasi')), { amal: 'havola', suhbat: GID, yaratish: true, soat: -1 })).status).toBe(400);
  });

  it('taklif_yubor: yozishga ruxsat bergan odamga 1:1 xabar, qolganiga havola nusxalash uchun', async () => {
    mockFetch({
      t2_suhbat_havola_ol_v1: { ok: true, kod: 'b'.repeat(32) },
      t2_suhbat_hamroh_ruxsat_v1: { ok: true, ruxsat: [9], profillar: {} },
    });
    const w = workerMock(r => (new URL(r.url).pathname === '/v1/suhbat/' + GID ? guruhInfo('egasi')() : { ok: true }));
    const j = await J(await post(w, { amal: 'taklif_yubor', suhbat: GID, idlar: [9, 13] }));
    expect(j).toMatchObject({ ok: true, yuborildi: [9], nusxa: [13], url: 'https://qurai.uz/suhbat?havola=' + 'b'.repeat(32) });
    const xabar = w.kelgan.find(r => new URL(r.url).pathname === '/v1/suhbat/dm-7-9/xabar');
    expect(((await xabar!.json()) as { matn: string }).matn).toBe(j.url);
    expect(w.kelgan.some(r => new URL(r.url).pathname.includes('13'))).toBe(false);
  });

  it('havola_kirish: RPC tasdiqlasa Worker /qosh; yaroqsiz havola 404; aktor sessiyadan', async () => {
    const f = mockFetch({
      t2_suhbat_havola_kirish_v1: (b: any) => (b.p_kod === 'c'.repeat(32) ? { ok: true, suhbat: GID } : { ok: false, code: 'HAVOLA_YOQ' }),
      t2_suhbat_profillar_v1: { ok: true, profillar: {} },
    });
    const w = workerMock(() => ({ ok: true, yangi: true, info: { id: GID, azolar: [{ u: 7 }] } }));
    expect(await J(await post(w, { amal: 'havola_kirish', kod: 'c'.repeat(32) }))).toMatchObject({ ok: true, yangi: true });
    expect(new URL(w.kelgan[0].url).pathname).toBe('/v1/suhbat/' + GID + '/qosh');
    expect(chaqiruv(f, 't2_suhbat_havola_kirish_v1')[0]).toEqual({ p_actor_id: 7, p_kod: 'c'.repeat(32) });
    const bad = await post(workerMock(), { amal: 'havola_kirish', kod: 'x' });
    expect([bad.status, (await J(bad)).code]).toEqual([404, 'HAVOLA_YOQ']);
  });

  it('royxat/yubor/ws: oxirgi faollik RPC chaqiriladi; faollik amali holat xaritasini qaytaradi', async () => {
    const f = mockFetch({
      t2_suhbat_faollik_yoz_v1: { ok: true }, t2_suhbat_profillar_v1: { ok: true, profillar: {} },
      t2_suhbat_faollik_korish_v1: { ok: true, korinadi: [], holat: { 9: { k: 'taxminan', b: 'yaqinda' } } },
    });
    await post(workerMock(() => ({ ok: true, royxat: [] })), { amal: 'royxat' });
    expect(chaqiruv(f, 't2_suhbat_faollik_yoz_v1')[0]).toEqual({ p_actor_id: 7 });
    expect((await J(await post(workerMock(), { amal: 'faollik', idlar: [9] }))).holat).toEqual({ 9: { k: 'taxminan', b: 'yaqinda' } });
  });

  it('KAM-SOROV: bir foydalanuvchi uchun faollik yozuvi 60 s ichida bir marta (royxat takrori RPC ni qayta chaqirmaydi)', async () => {
    const f = mockFetch({ t2_suhbat_faollik_yoz_v1: { ok: true }, t2_suhbat_profillar_v1: { ok: true, profillar: {} } });
    for (let i = 0; i < 5; i++) await post(workerMock(() => ({ ok: true, royxat: [] })), { amal: 'royxat' });
    expect(chaqiruv(f, 't2_suhbat_faollik_yoz_v1')).toHaveLength(1);
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(Date.now() + 61_000);
    try { await post(workerMock(() => ({ ok: true, royxat: [] })), { amal: 'royxat' }); } finally { vi.useRealTimers(); }
    expect(chaqiruv(f, 't2_suhbat_faollik_yoz_v1')).toHaveLength(2);
  });
});

describe('/api/suhbat-ws', () => {
  const ws = async (env: object, h: Record<string, string>) =>
    wsGet({ request: new Request('https://qurai.uz/api/suhbat-ws', { headers: h }), env: { ...BAZA, ...env }, data: {} } as never);

  it('Upgrade shart, begona origin rad, aktor sarlavhalari Worker\'ga', async () => {
    mockFetch({});
    const w = workerMock(() => ({ ok: true }));
    const c = await cookie();
    expect((await ws(w, { Cookie: c })).status).toBe(426);
    expect((await ws(w, { Cookie: c, Upgrade: 'websocket', Origin: 'https://yomon.example' })).status).toBe(403);
    expect((await ws(w, { Upgrade: 'websocket' })).status).toBe(401);
    expect(w.SUHBAT.fetch).not.toHaveBeenCalled();
    await ws(w, { Cookie: c, Upgrade: 'websocket', Origin: 'https://qurai.uz' });
    const r = w.kelgan[0];
    expect([new URL(r.url).pathname, r.headers.get('Upgrade'), r.headers.get('x-suhbat-u'), r.headers.get('x-suhbat-k')]).toEqual(['/v1/ws', 'websocket', '7', '17']);
  });
});
