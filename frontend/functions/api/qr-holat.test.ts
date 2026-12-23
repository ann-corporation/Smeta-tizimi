// @vitest-environment node
// /api/qr-holat: kim ko'rayotgani SERVERDA hal qilinadi; server xatosi «topilmadi» emas; chala javob «haqiqiy» emas; ichki ma'lumot sizmaydi. Sintetik ma'lumot.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { imzola } from '../_shared/auth';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { holatUrinish, onRequestGet } from './qr-holat';
import { onRequestGet as ochiqGet, ochiqUrinish } from './imzo-ochiq';
import { onRequestPost as imzoPost, nashrUrinish } from './imzo';

const ENV = { SESSIYA_KALIT: 'k'.repeat(32), SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_KEY: 'service-key' };
const MEN = { ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, azoliklar: [{ kompaniya_id: 17, rol: 'pto', faol: true }], context_kompaniyalar: [{ kompaniya_id: 17, effective_role: 'pto' }] };
const T = 'N'.repeat(22), Y = 'M'.repeat(22), SHA = 'a'.repeat(64);
type Rpcs = Record<string, unknown>;
function rpc(r: Rpcs) {
  const f = vi.fn(async (url: string, init?: RequestInit) => {
    const nom = String(url).split('/rpc/')[1];
    if (nom === 't2_men_v1') return Response.json(MEN);
    const v = r[nom];
    if (v === undefined) return new Response('{}', { status: 404 });
    if (v === 500) return new Response('{}', { status: 500 });
    return Response.json(typeof v === 'function' ? (v as (b: unknown) => unknown)(JSON.parse(String(init?.body))) : v);
  });
  vi.stubGlobal('fetch', f);
  return (nom: string) => f.mock.calls.filter((c) => String(c[0]).endsWith('/rpc/' + nom)).map((c) => JSON.parse(String(c[1]!.body)));
}
const cookie = async () => 'sess=' + await imzola({ rol: 'pto', email: 'sinov', foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 17, rol: 'pto' }] } as never, ENV.SESSIYA_KALIT);
const get = async (token: string, c?: string, ip = '7.7.7.7') => onRequestGet({ request: new Request('https://t.example/api/qr-holat?token=' + token, { headers: { 'CF-Connecting-IP': ip, ...(c ? { Cookie: c } : {}) } }), env: ENV, data: {} } as never);
const J = (r: Response): Promise<any> => r.json();

const YOQ = { ok: false, code: 'TOPILMADI' };
const NASHR = { ok: true, nashr: { turi: 'f2', sana: '2027-01-02T00:00:00Z', kompaniya: 'Pudrat MChJ', joriy: true, joriy_token: null, mazmun_xesh: SHA }, imzolar: [] };
const holat = (o: Record<string, unknown> = {}) => ({ ok: true, xulosa: 'amalda', sabab: 'mos', joriy_token: null, hujjat: { turi: 'f2', raqam: '7', sana: null, oy: '2027-01-01', kompaniya: 'Pudrat MChJ', ikkinchi_tomon: 'Buyurtmachi MChJ', chiqarilgan: '2027-01-02T00:00:00Z' },
  dalil: { mazmun_xesh: SHA, manba_mos: true, ozgargan: [], tekshirildi: '2027-01-03T00:00:00Z' }, korish: 'ochiq', tomon: null, ...o });
const TOMON = { egasi: true, rol: 'pto', chiqargan: 'Sinov Pto', ichki_holat: 'approved', zanjir: { holat: 'jarayonda', raund: 1, qadamlar: [{ tartib: 1, rol: 'pto', kompaniya: 'Pudrat MChJ', holat: 'navbat', sizniki: true }] },
  tekshiruvlar: [], yetishmaydi: ['skan', 'nomalum_kalit'], bogliq: [{ tur: 'forma3', raqam: '3-1', sana: '2027-01-31', holat: 'tayyor' }], nusxa_bor: true,
  amallar: [{ kalit: 'zanjir_qaror', id: 55 }, { kalit: 'yangi_kalit' }, { kalit: 'f2_yakunla' }], manba: { jadval: 't2_akt', id: 41, obyekt_id: 9 }, MAXFIY: 1 };

beforeEach(() => { vakolatKeshTozala(); holatUrinish.tozala(); ochiqUrinish.tozala(); nashrUrinish.tozala(); vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('/api/qr-holat', () => {
  it('kirmagan: actor null, xulosa va qog\'ozdagi ma\'lumot; tomon va ichki id yo\'q (SQL adashib qaytarsa ham)', async () => {
    const ch = rpc({ t2_imzo_ochiq_v1: YOQ, t2_nashr_ochiq_v1: NASHR, t2_nashr_holat_v1: holat({ tomon: TOMON, MAXFIY_SUMMA: 777 }) });
    const r = await get(T); const j = await J(r);
    expect(r.status).toBe(200); expect(r.headers.get('Cache-Control')).toBe('no-store');
    expect(ch('t2_nashr_holat_v1')).toEqual([{ p_token: T, p_actor_id: null }]);
    expect(j).toMatchObject({ ok: true, tur: 'nashr', xulosa: 'amalda', rang: 'yashil', sarlavha: 'Haqiqiy va amalda', korish: 'ochiq', tomon: null, amallar: [], hujjat: { turi: 'f2', raqam: '7' }, imzolar: [] });
    for (const x of ['MAXFIY', '777', 'Sinov Pto', '"id"', '41', '55']) expect(JSON.stringify(j).replaceAll(SHA, ''), x).not.toContain(x);
  });
  it('kirgan tomon: actor sessiyadan (so\'rovdan emas); amal -> tugma va ekran; notanish kalitlar tashlanadi', async () => {
    const ch = rpc({ t2_imzo_ochiq_v1: YOQ, t2_nashr_ochiq_v1: NASHR, t2_nashr_holat_v1: holat({ korish: 'tomon', tomon: TOMON }) });
    const j = await J(await get(T + '&p_actor_id=99&actor=99', await cookie()));
    expect(ch('t2_nashr_holat_v1')[0].p_actor_id).toBe(7);
    expect(j.amallar.map((a: any) => [a.kalit, a.havola])).toEqual([['zanjir_qaror', '/admin/hujjat-aylanish?zanjir=55'], ['f2_yakunla', '/admin/f2-tayyorlash?obyekt=9&akt=41']]);
    expect(j.tomon).toMatchObject({ egasi: true, chiqargan: 'Sinov Pto', yetishmaydi: [{ kalit: 'skan', nom: 'Imzolangan skan biriktirilmagan' }], kutilmaydi: false }); expect(JSON.stringify(j)).not.toContain('MAXFIY');
  });
  it('yaroqsiz sessiya - xato emas, ochiq ko\'rinish', async () => {
    const ch = rpc({ t2_imzo_ochiq_v1: YOQ, t2_nashr_ochiq_v1: NASHR, t2_nashr_holat_v1: holat() });
    expect((await get(T, 'sess=buzilgan.token')).status).toBe(200); expect(ch('t2_nashr_holat_v1')[0].p_actor_id).toBeNull();
  });
  it('eskirgan: joriy nusxa havolasi; bekor va o\'zgargan - sababi bilan', async () => {
    rpc({ t2_imzo_ochiq_v1: YOQ, t2_nashr_ochiq_v1: NASHR, t2_nashr_holat_v1: holat({ xulosa: 'yangi_tahrir', sabab: 'yangi_nashr', joriy_token: Y }) });
    expect(await J(await get(T))).toMatchObject({ xulosa: 'yangi_tahrir', joriy_havola: '/t/' + Y, amallar: [{ kalit: 'joriy_nusxa', havola: '/t/' + Y }] });
    rpc({ t2_imzo_ochiq_v1: YOQ, t2_nashr_ochiq_v1: NASHR, t2_nashr_holat_v1: holat({ xulosa: 'ozgargan', sabab: 'mazmun_ozgargan', dalil: { ozgargan: ['qatorlar', 'raqam', 'x'], manba_mos: false } }) });
    expect((await J(await get(T))).dalil).toMatchObject({ manba_mos: false, ozgargan: [{ kalit: 'qatorlar' }, { kalit: 'raqam' }] });
  });
  it('soxta token va shakli noto\'g\'ri token - bir xil 404', async () => {
    rpc({ t2_imzo_ochiq_v1: YOQ, t2_nashr_ochiq_v1: YOQ, t2_nashr_holat_v1: YOQ });
    const a = await get(T), b = await get('../x'); expect([a.status, b.status]).toEqual([404, 404]); const j = await J(a); expect(j).toMatchObject({ code: 'TOPILMADI', xulosa: 'topilmadi' }); expect(await J(b)).toEqual(j);
  });
  it('server xatosi va chala javob: 500, hech qachon «soxta» yoki «haqiqiy» emas', async () => {
    for (const r of [{ t2_imzo_ochiq_v1: 500 }, { t2_imzo_ochiq_v1: { ok: true } }, { t2_imzo_ochiq_v1: YOQ, t2_nashr_ochiq_v1: 500, t2_nashr_holat_v1: holat() }, { t2_imzo_ochiq_v1: YOQ, t2_nashr_ochiq_v1: { ok: true }, t2_nashr_holat_v1: { ok: true } },
      { t2_imzo_ochiq_v1: YOQ, t2_nashr_ochiq_v1: NASHR, t2_nashr_holat_v1: { ok: true } }, { t2_imzo_ochiq_v1: YOQ, t2_nashr_ochiq_v1: NASHR, t2_nashr_holat_v1: 500 }, { t2_imzo_ochiq_v1: { ok: true, imzolar: [] }, t2_nashr_imzodan_v1: 500 }] as Rpcs[]) {
      rpc(r); const x = await get(T); expect(x.status, JSON.stringify(r)).toBe(500); expect((await J(x)).code).toBe('SERVER_XATO');
    }
  });
  it('yangi SQL hali yo\'q: eski ma\'lumot, lekin «amalda» deyilmaydi; nashr ham yo\'q - 503', async () => {
    rpc({ t2_imzo_ochiq_v1: YOQ, t2_nashr_ochiq_v1: { ...NASHR, nashr: { ...NASHR.nashr, turi: 'familiyasinov' } } });
    expect(await J(await get(T))).toMatchObject({ xulosa: 'kuzatilmaydi', sabab: 'server_yangilanmagan', hujjat: { turi: 'hujjat', kompaniya: 'Pudrat MChJ' } });
    rpc({}); expect((await get(T)).status).toBe(503);
  });
  it('imzo QR i: buzilgan imzo «haqiqiy» xulosani bekor qiladi va qaror tugmasini olib tashlaydi; nashr bo\'lmasa ham ishonch yo\'q', async () => {
    const buzuq = { token: T, imzo: 'x', xesh: SHA, ochiq_kalit: 'x', imzolovchi: 'Sinov', rol: 'pto', vaqt: '2027-01-02T00:00:00.000Z', mazmun_xesh: SHA, hujjat_holat: 'ozgarmagan', foydalanuvchi_id: 7 };
    rpc({ t2_imzo_ochiq_v1: { ok: true, hujjat: { turi: 'f2', kompaniya: 'Pudrat MChJ' }, imzolar: [buzuq] }, t2_nashr_imzodan_v1: { ok: true, nashr_token: Y }, t2_nashr_holat_v1: holat({ korish: 'tomon', tomon: TOMON }) });
    expect(await J(await get(T, await cookie()))).toMatchObject({ tur: 'imzo', xulosa: 'imzo_yaroqsiz', amallar: [], tomon: { kutilmaydi: true } });
    rpc({ t2_imzo_ochiq_v1: { ok: true, hujjat: { turi: 'f2', kompaniya: 'Pudrat MChJ' }, imzolar: [buzuq] }, t2_nashr_imzodan_v1: { ok: true, nashr_token: null } });
    const j = await J(await get(T)); expect(j).toMatchObject({ xulosa: 'imzo_yaroqsiz', korish: 'ochiq' }); expect(JSON.stringify(j)).not.toContain('foydalanuvchi_id');
  });
  it('tezlik cheklovi: 31-so\'rov 429', async () => {
    rpc({ t2_imzo_ochiq_v1: YOQ, t2_nashr_ochiq_v1: YOQ }); for (let i = 0; i < 30; i++) await get('x', undefined, '1.1.1.1');
    expect((await get('x', undefined, '1.1.1.1')).status).toBe(429);
  });
});

describe('eski yo\'llardagi xatolar', () => {
  const ochiq = () => ochiqGet({ request: new Request('https://t.example/api/imzo-ochiq?token=' + T), env: ENV, data: {} } as never);
  it('imzo-ochiq: nashr o\'qilmasa 500/503 (404 emas); erkin matnli tur chiqmaydi', async () => {
    rpc({ t2_imzo_ochiq_v1: YOQ, t2_nashr_ochiq_v1: 500 }); expect((await ochiq()).status).toBe(500);
    rpc({ t2_imzo_ochiq_v1: YOQ }); expect((await ochiq()).status).toBe(503);
    rpc({ t2_imzo_ochiq_v1: YOQ, t2_nashr_ochiq_v1: YOQ }); expect((await ochiq()).status).toBe(404);
    rpc({ t2_imzo_ochiq_v1: YOQ, t2_nashr_ochiq_v1: { ...NASHR, nashr: { ...NASHR.nashr, turi: 'familiyasinov' } } }); expect((await J(await ochiq())).nashr.turi).toBe('hujjat');
  });
  it('nashr_manba: actor sessiyadan; rad kodlari; {ok:true} dan boshqa narsa kerak emas', async () => {
    const post = async (b: unknown) => imzoPost({ request: new Request('https://t.example/api/imzo', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: await cookie() }, body: JSON.stringify(b) }), env: ENV, data: {} } as never);
    const y = { amal: 'nashr_manba', token: T, jadval: 't2_akt', id: 41 };
    const ch = rpc({ t2_nashr_manba_v1: { ok: true } });
    expect(await J(await post({ ...y, p_actor_id: 99 }))).toEqual({ ok: true, yangi: false }); expect(ch('t2_nashr_manba_v1')).toEqual([{ p_actor_id: 7, p_token: T, p_jadval: 't2_akt', p_id: 41 }]);
    for (const x of [{ ...y, token: 'x' }, { ...y, id: 0 }, { ...y, jadval: 5 }]) expect((await post(x)).status).toBe(400);
    rpc({ t2_nashr_manba_v1: { ok: false, code: 'RUXSAT_YOQ' } }); expect((await post(y)).status).toBe(403);
    rpc({}); expect((await J(await post(y))).code).toBe('SERVER_YANGILANMAGAN');
  });
});
