// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onRequestGet, kodUrinish, kodXato } from './imzo-kod';
import { kodNormallash } from '../_shared/imzo-ochiq';
import { IMZO_BOSH_XESH, b64uKodla, imzoXabar, imzoXeshi, qisqaKod, tasodifiyToken, type ImzoMazmun } from '../../src/lib/imzo/yadro';

const ENV = { SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_KEY: 'service-key' };
const KALIT_ID = '0b9d1c5e-3a47-4f60-9d4e-2a7c5e8f1b30';
const SHA = 'a'.repeat(64);
const T = 'T'.repeat(22);

function mockFetch(rpcs: Record<string, unknown>) {
  const f = vi.fn(async (url: string, _init?: RequestInit) => {
    const nom = String(url).split('/rpc/')[1];
    if (!(nom in rpcs)) throw new Error('kutilmagan rpc: ' + nom);
    return Response.json(rpcs[nom]);
  });
  vi.stubGlobal('fetch', f);
  return f;
}
const J = (r: Response): Promise<any> => r.json();
const so = (kod: string | null, ip = '1.1.1.1') => onRequestGet({ request: new Request('https://t.example/api/imzo-kod' + (kod === null ? '' : '?kod=' + encodeURIComponent(kod)), { headers: { 'CF-Connecting-IP': ip } }), env: ENV, data: {} } as never);

async function qator(o: Partial<ImzoMazmun> = {}, extra: Record<string, unknown> = {}) {
  const j = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']) as CryptoKeyPair;
  const ochiq = b64uKodla(new Uint8Array(await crypto.subtle.exportKey('raw', j.publicKey) as ArrayBuffer));
  const m: ImzoMazmun = { kompaniya_id: 17, hujjat_id: 42, hujjat_sha256: SHA, mazmun_xesh: SHA, kalit_id: KALIT_ID, foydalanuvchi_id: 7, imzolovchi: 'Test Imzochi', rol: 'pto', usul: 'tizim', tomon: 'pudratchi',
    imzolovchi_kompaniya_id: 21, imzolovchi_kompaniya: 'Pudrat MChJ', nomidan_kompaniya_id: null, nomidan_kompaniya: null, vaqt: '2026-12-18T09:30:00.123Z', nonce: tasodifiyToken(), oldingi_xesh: IMZO_BOSH_XESH, ...o };
  const imzo = b64uKodla(new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, j.privateKey, imzoXabar(m) as BufferSource)));
  return { ...m, id: 1, token: T, xesh: await imzoXeshi(m), imzo, ochiq_kalit: ochiq, kalit_bekor_vaqt: null, shubhali_dan: null, hujjat_holat: 'ozgarmagan', fayl_nomi: 'maxfiy-fayl.xlsx', summa: 123456789, r2_obyekt: 'k/1', ...extra };
}
const javob = (q: unknown) => ({ ok: true, token: T, hujjat: { turi: 'f2', tahrir: '1', sana: '2026-12-18T00:00:00Z', kompaniya: 'Test MChJ', fayl_nomi: 'maxfiy.xlsx', summa: 5 }, imzolar: [q] });

beforeEach(() => { kodUrinish.tozala(); kodXato.tozala(); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('kodNormallash', () => {
  it('katta harf, chiziqcha/bo\'shliq, Crockford (O->0, I/L->1); yaroqsiz - null', () => {
    expect(kodNormallash('04hma-sw9nf')).toBe('04HMA-SW9NF');
    expect(kodNormallash(' 04HMA SW9NF ')).toBe('04HMA-SW9NF');
    expect(kodNormallash('O4HMA-SW9NF')).toBe('04HMA-SW9NF');
    expect(kodNormallash('l1lil-OOOOO')).toBe('11111-00000');
    for (const yomon of [null, undefined, '', 'abc', '04HMA-SW9N', '04HMA-SW9NFF', '04HMA-SW9NU', 'x'.repeat(40), 12345]) expect(kodNormallash(yomon), String(yomon)).toBeNull();
  });
  it('qisqaKod chiqishi har doim normallashtirishdan o\'zgarishsiz o\'tadi', () => {
    for (const x of ['0'.repeat(64), 'f'.repeat(64), '0123456789abcdef'.repeat(4)]) expect(kodNormallash(qisqaKod(x))).toBe(qisqaKod(x));
  });
});

describe('/api/imzo-kod - kirmasdan tekshiruv (qisqa kod)', () => {
  it('haqiqiy imzo: tur/sana/kompaniya/imzolovchi/rol/xesh/holat; summa, token, id, kalit YO\'Q', async () => {
    const q = await qator();
    const f = mockFetch({ t2_imzo_kod_ochiq_v1: javob(q) });
    const kod = qisqaKod(q.xesh);
    const r = await so(kod.toLowerCase().replace('-', ' '));
    expect(r.status).toBe(200);
    expect(JSON.parse(String(f.mock.calls[0][1]!.body))).toEqual({ p_kod: kod });
    const j = await J(r);
    expect(j).toMatchObject({ ok: true, tur: 'imzo', xulosa: 'haqiqiy', hujjat: { turi: 'f2', tahrir: '1', kompaniya: 'Test MChJ' } });
    expect(j.imzolar[0]).toMatchObject({ imzolovchi: 'Test Imzochi', rol: 'pto', imzolovchi_kompaniya: 'Pudrat MChJ', kod, holat: 'haqiqiy', joriy: true, mazmun_xesh: SHA });
    expect(Object.keys(j.hujjat).sort()).toEqual(['kompaniya', 'sana', 'tahrir', 'turi']);
    const matn = JSON.stringify(j);
    for (const taqiq of ['ochiq_kalit', '"imzo":', 'foydalanuvchi_id', 'fayl_nomi', 'maxfiy', 'summa', '123456789', 'r2_obyekt', 'kalit_id', 'hujjat_id', '"token"', 'TTTT', q.ochiq_kalit]) expect(matn, taqiq).not.toContain(taqiq);
    expect(r.headers.get('Cache-Control')).toBe('no-store');
  });

  it('hujjat o\'zgargan bo\'lsa xulosa = hujjat_ozgargan; imzo ustuni buzilsa - imzo_yaroqsiz', async () => {
    const q = await qator({}, { hujjat_holat: 'ozgargan' });
    mockFetch({ t2_imzo_kod_ochiq_v1: javob(q) });
    expect((await J(await so(qisqaKod(q.xesh)))).xulosa).toBe('hujjat_ozgargan');
    const b = await qator({}, {});
    mockFetch({ t2_imzo_kod_ochiq_v1: javob({ ...b, rol: 'boss' }) });
    expect((await J(await so(qisqaKod(b.xesh), '2.2.2.2'))).xulosa).toBe('imzo_yaroqsiz');
  });

  it('«joriy» faqat kod egasi: zanjirda bir nechta imzo bo\'lsa', async () => {
    const a = await qator(); const b = await qator({ oldingi_xesh: a.xesh, vaqt: '2026-12-18T09:31:00.000Z' }, { id: 2, token: 'U'.repeat(22) });
    mockFetch({ t2_imzo_kod_ochiq_v1: { ...javob(a), token: 'U'.repeat(22), imzolar: [a, b] } });
    const j = await J(await so(qisqaKod(b.xesh)));
    expect(j.imzolar.map((x: { joriy: boolean }) => x.joriy)).toEqual([false, true]);
    expect(j.imzolar.every((x: { zanjir_ok: boolean }) => x.zanjir_ok)).toBe(true);
  });

  it('noto\'g\'ri shakl va topilmagan kod - bir xil 404; noto\'g\'ri shaklga RPC chaqirilmaydi', async () => {
    const f = mockFetch({ t2_imzo_kod_ochiq_v1: { ok: false, code: 'TOPILMADI' } });
    const a = await so('ZZZZZ-ZZZZZ', '5.5.5.5'); const b = await so('qisqa', '5.5.5.5'); const c = await so(null, '5.5.5.5');
    for (const r of [a, b, c]) expect(r.status).toBe(404);
    const [ja, jb, jc] = [await J(a), await J(b), await J(c)];
    expect(ja).toEqual(jb); expect(jb).toEqual(jc);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('terib topishga qarshi: topilmagan 10 ta/10 daqiqadan keyin 429 (haqiqiy kod ham o\'sha IP dan bloklanadi)', async () => {
    const q = await qator();
    vi.stubGlobal('fetch', vi.fn(async (_u: string, init?: RequestInit) => Response.json(JSON.parse(String(init?.body)).p_kod === qisqaKod(q.xesh) ? javob(q) : { ok: false, code: 'TOPILMADI' })));
    for (let i = 0; i < 10; i++) expect((await so('ZZZZZ-ZZZZ' + 'ZYXWVTSRQP'[i], '9.9.9.9')).status).toBe(404);
    const r = await so('ZZZZZ-ZZZZZ', '9.9.9.9');
    expect(r.status).toBe(429); expect(r.headers.get('Retry-After')).toBe('60');
    expect((await so(qisqaKod(q.xesh), '8.8.8.8')).status).toBe(200);   // boshqa IP ta'sirlanmaydi
  });

  it('umumiy tezlik: 30/daqiqadan keyin 429; server yangilanmagan - 503; RPC xatosi - 500', async () => {
    const q = await qator();
    mockFetch({ t2_imzo_kod_ochiq_v1: javob(q) });
    for (let i = 0; i < 30; i++) expect((await so(qisqaKod(q.xesh), '7.7.7.7')).status).toBe(200);
    expect((await so(qisqaKod(q.xesh), '7.7.7.7')).status).toBe(429);
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })));
    expect((await so(qisqaKod(q.xesh), '6.6.6.6')).status).toBe(503);
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 500 })));
    expect((await so(qisqaKod(q.xesh), '6.6.6.7')).status).toBe(500);
  });
});
