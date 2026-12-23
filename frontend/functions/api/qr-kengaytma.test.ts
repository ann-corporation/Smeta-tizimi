// @vitest-environment node
/** QR kengaytmasi: /tekshir QR skaner bilan bir xil xulosa beradi; nazorat/reja shlyuzi; mobil yo'l; davr manbasi. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { imzola } from '../_shared/auth';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { holatUrinish, onRequestGet as qrGet } from './qr-holat';
import { kodUrinish, kodXato, onRequestGet as kodGet } from './imzo-kod';
import { nazoratUrinish, onRequestGet as imzoGet } from './imzo';
import { MOBIL_PATH, yolRuxsat } from './mobil/bff';
import { davrManbasi } from '../../src/lib/imzo/nashr';
import { holatJavobi, SABAB_MATNI } from '../../src/lib/imzo/qr-holat';
import { turiKaliti } from '../../src/lib/imzo/turi';

const ENV = { SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_KEY: 'k', SESSIYA_KALIT: 'sinov-kalit-0123456789-0123456789' };
const T = 'T'.repeat(22); const N = 'N'.repeat(22);
const J = (r: Response): Promise<any> => r.json();
const rpc = (m: Record<string, unknown>) => {
  const f = vi.fn(async (url: string, _i?: RequestInit) => { const n = String(url).split('/rpc/')[1]; if (!n || !(n in m)) throw new Error('kutilmagan: ' + url); return Response.json(m[n]); });
  vi.stubGlobal('fetch', f); return f;
};
const req = (yol: string, cookie?: string) => ({ request: new Request('https://t.example' + yol, { headers: { 'CF-Connecting-IP': '1.1.1.1', ...(cookie ? { Cookie: cookie } : {}) } }), env: ENV, data: {} }) as never;
const HOLAT = { ok: true, xulosa: 'bekor', sabab: 'bekor_qilingan', joriy_token: null, hujjat: { turi: 'f2', raqam: '7', oy: '2027-01-01', kompaniya: 'SINOV' }, dalil: { mazmun_xesh: 'a'.repeat(64), manba_mos: true, ozgargan: [] }, korish: 'ochiq', tomon: null };
const IMZO = { ok: true, token: T, hujjat: { turi: 'f2', kompaniya: 'SINOV' }, imzolar: [{ token: T, imzolovchi: 'x', xesh: 'b'.repeat(64), mazmun_xesh: 'a'.repeat(64), vaqt: '2027-01-15T05:00:00.000Z' }] };

beforeEach(() => { holatUrinish.tozala(); kodUrinish.tozala(); kodXato.tozala(); nazoratUrinish.tozala(); vakolatKeshTozala(); });
afterEach(() => { vi.unstubAllGlobals(); });

describe('/tekshir/<kod> = QR skaner', () => {
  const m = { t2_imzo_kod_ochiq_v1: IMZO, t2_imzo_ochiq_v1: IMZO, t2_nashr_imzodan_v1: { ok: true, nashr_token: N }, t2_nashr_holat_v1: HOLAT };
  it('bitta hisob: xulosa, sabab, hujjat, dalil bir xil; bekor hujjat kod bilan ham «bekor»', async () => {
    rpc(m); const k = await J(await kodGet(req('/api/imzo-kod?kod=04HMA-SW9NF'))); const q = await J(await qrGet(req('/api/qr-holat?token=' + T)));
    const { imzolar: _i, ...qr } = q; expect(k.ok).toBe(true); expect(k.qr).toEqual(qr); expect(k.qr.xulosa).toBe('bekor'); expect(JSON.stringify(k)).not.toContain(N);
  });
  it('holat o\'qilmasa: imzo javobi bor, qr yo\'q (yolg\'on xulosa chiqmaydi)', async () => {
    rpc({ ...m, t2_nashr_holat_v1: { ok: true } }); const r = await kodGet(req('/api/imzo-kod?kod=04HMA-SW9NF')); const k = await J(r); expect([r.status, k.ok, 'qr' in k]).toEqual([200, true, false]);
  });
});

describe('/api/imzo nazorat va qayta', () => {
  it('sessiyasiz - 401, bazaga bormaydi', async () => { const f = rpc({}); expect((await imzoGet(req('/api/imzo?amal=nazorat&kompaniya_id=1'))).status).toBe(401); expect(f).not.toHaveBeenCalled(); });
  it('aktor sessiyadan (so\'rovdan emas); noto\'g\'ri kompaniya 400; ruxsatsiz 403; eski server 404; reja alohida RPC', async () => {
    const MEN = { ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, azoliklar: [{ kompaniya_id: 17, rol: 'boss', faol: true }], context_kompaniyalar: [{ kompaniya_id: 17, effective_role: 'boss' }] };
    const cookie = 'sess=' + await imzola({ rol: 'boss', email: 'sinov', foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 17, rol: 'boss' }] } as never, ENV.SESSIYA_KALIT);
    const so = (qs: string) => imzoGet(req('/api/imzo?' + qs, cookie));
    const f = rpc({ t2_men_v1: MEN, t2_imzo_nazorat_v1: { ok: false, code: 'RUXSAT_YOQ' }, t2_nashr_qayta_reja_v1: { ok: false, code: 'SERVER_YANGILANMAGAN' } });
    expect((await so('amal=nazorat&kompaniya_id=17&p_actor_id=99&dan=5')).status).toBe(403);
    expect(JSON.parse(String(f.mock.calls.find(([u]) => String(u).endsWith('t2_imzo_nazorat_v1'))?.[1]?.body))).toEqual({ p_actor_id: 7, p_kompaniya_id: 17, p_dan: 5 });
    expect((await so('amal=qayta&kompaniya_id=17')).status).toBe(404);
    for (const qs of ['amal=nazorat', 'amal=nazorat&kompaniya_id=-1', 'amal=nazorat&kompaniya_id=17&dan=x']) expect((await so(qs)).status, qs).toBe(400);
  });
});

describe('mobil shlyuz', () => {
  it('/api/qr-holat: faqat GET', () => {
    expect(MOBIL_PATH.test('/api/qr-holat?token=' + T)).toBe(true); expect(MOBIL_PATH.test('/api/qr-holat-x')).toBe(false);
    expect(yolRuxsat(new URL('https://t.example/api/qr-holat?token=' + T), 'GET', null)).toBe(true); expect(yolRuxsat(new URL('https://t.example/api/qr-holat'), 'POST', {})).toBe(false);
  });
});

describe('manba turlari', () => {
  const sql = readFileSync(resolve(process.cwd(), '../supabase/migrations/20270215120000_t2_qr_kengaytma_v1.sql'), 'utf8');
  it('davr manbasi: SQL kutgan kalit; noto\'g\'ri davr - null', () => {
    expect(davrManbasi('hisobot_m29', 100, '2027-01-01')).toEqual({ jadval: 'hisobot_m29', id: 100202701 }); expect(davrManbasi('hr_tabel', 1, '2027-12')).toEqual({ jadval: 'hr_tabel', id: 1202712 });
    for (const [i, d] of [[100, '2027-13'], [100, ''], [0, '2027-01'], [NaN, '2027-01'], [9_007_199_255, '2027-01']] as const) expect(davrManbasi('hisobot_m29', i, d)).toBeNull();
  });
  it('SQL dagi har sabab, o\'zgargan qism va turning mijozda matni bor', () => {
    for (const s of ['hisobot_mos', 'yozuv_mos']) { expect(sql).toContain(`'${s}'`); expect(SABAB_MATNI[s]).toBeTruthy(); }
    const qismlar = [...sql.matchAll(/'qismlar', jsonb_build_object\(([\s\S]*?)\);/g)].flatMap((x) => [...x[1].matchAll(/(?:^|, |\s)'([a-z]+)', (?:v_|case|public)/g)].map((y) => y[1]));
    expect(qismlar.length).toBeGreaterThan(20);
    const h = holatJavobi({ ok: true, xulosa: 'ozgargan', sabab: 'mazmun_ozgargan', korish: 'ochiq', dalil: { ozgargan: [...new Set(qismlar)] } }, T); expect(h?.dalil.ozgargan.map((x) => x.kalit)).toEqual([...new Set(qismlar)]);
    for (const x of ['shartnoma', 'shartnoma_ds', 'naryad', 'spisaniya_akti', 'kadr_hujjati', 'tabel', 'm29', 'nakopitelniy', 'zamena_akti']) expect(turiKaliti(x)).toBe(x);
  });
});
