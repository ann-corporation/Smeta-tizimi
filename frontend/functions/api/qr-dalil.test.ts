// @vitest-environment node
// /api/qr-holat `imzo_yoli`: actor sessiyadan; dalil o'qilmasa xulosa baribir chiqadi va sababi aytiladi; imzo QR i nashr dalilini oladi. Sintetik ma'lumot.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { imzola } from '../_shared/auth';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { holatUrinish, onRequestGet } from './qr-holat';

const ENV = { SESSIYA_KALIT: 'k'.repeat(32), SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_KEY: 'service-key' };
const MEN = { ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, azoliklar: [{ kompaniya_id: 17, rol: 'pto', faol: true }], context_kompaniyalar: [{ kompaniya_id: 17, effective_role: 'pto' }] };
const T = 'N'.repeat(22), Y = 'M'.repeat(22), SHA = 'a'.repeat(64); const YOQ = { ok: false, code: 'TOPILMADI' };
const NASHR = { ok: true, nashr: { turi: 'f2', sana: '2027-01-02T00:00:00Z', kompaniya: 'Pudrat MChJ', joriy: true, joriy_token: null, mazmun_xesh: SHA }, imzolar: [] };
const HOLAT = { ok: true, xulosa: 'amalda', sabab: 'mos', joriy_token: null, hujjat: { turi: 'f2', raqam: '7', kompaniya: 'Pudrat MChJ', chiqarilgan: '2027-01-02T00:00:00Z' }, dalil: { mazmun_xesh: SHA, manba_mos: true, ozgargan: [] }, korish: 'ochiq', tomon: null };
const DALIL = { ok: true, boglangan: true, yoli: [{ tur: 'tasdiqladi', holat: 'bajarildi', usul: 'hisob', kim: null, rol: 'boss', tashkilot: 'Pudrat MChJ', vaqt: '2027-02-03T07:15:00Z' }], yol: [], summa: null, chiqargan: { kim: null, tashkilot: 'Pudrat MChJ', vaqt: '2027-01-02T00:00:00Z' } };
function rpc(r: Record<string, unknown>) {
  const f = vi.fn(async (url: string) => { const n = String(url).split('/rpc/')[1]; if (n === 't2_men_v1') return Response.json(MEN); const v = r[n]; return v === undefined ? new Response('{}', { status: 404 }) : v === 500 ? new Response('{}', { status: 500 }) : Response.json(v); });
  vi.stubGlobal('fetch', f);
  return (n: string) => (f.mock.calls as unknown as [string, RequestInit][]).filter((c) => String(c[0]).endsWith('/rpc/' + n)).map((c) => JSON.parse(String(c[1].body)));
}
const cookie = async () => 'sess=' + await imzola({ rol: 'pto', email: 'sinov', foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 17, rol: 'pto' }] } as never, ENV.SESSIYA_KALIT);
const get = async (c?: string): Promise<any> => (await onRequestGet({ request: new Request('https://t.example/api/qr-holat?token=' + T, { headers: c ? { Cookie: c } : {} }), env: ENV, data: {} } as never)).json();
beforeEach(() => { vakolatKeshTozala(); holatUrinish.tozala(); vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it('kirmagan: actor null; kirgan: actor sessiyadan; vaqt soati bilan qaytadi', async () => {
  const r = { t2_imzo_ochiq_v1: YOQ, t2_nashr_ochiq_v1: NASHR, t2_nashr_holat_v1: HOLAT, t2_nashr_dalil_v1: DALIL };
  let ch = rpc(r); const j = await get();
  expect(ch('t2_nashr_dalil_v1')).toEqual([{ p_token: T, p_actor_id: null }]);
  expect(j.imzo_yoli).toMatchObject({ holat: 'bor', summa: null, yol: [], qadamlar: [{ nom: 'Tasdiqladi', kim: null, rol: 'Rahbar', vaqt: '2027-02-03T07:15:00Z' }] });
  ch = rpc(r); await get(await cookie()); expect(ch('t2_nashr_dalil_v1')[0].p_actor_id).toBe(7);
});
it('dalil funksiyasi yo\'q, 500 yoki faqat {ok:true}: xulosa chiqadi, «imzo yo\'q» deyilmaydi', async () => {
  for (const d of [undefined, 500, { ok: true }, { ok: false, code: 'TOPILMADI' }]) { rpc({ t2_imzo_ochiq_v1: YOQ, t2_nashr_ochiq_v1: NASHR, t2_nashr_holat_v1: HOLAT, t2_nashr_dalil_v1: d }); expect(await get()).toMatchObject({ xulosa: 'amalda', imzo_yoli: { holat: 'oqilmadi', qadamlar: [] } }); }
});
it('imzo QR i: nashrga bog\'langan bo\'lsa o\'sha nashr dalili so\'raladi', async () => {
  const buzuq = { token: T, imzo: 'x', xesh: SHA, ochiq_kalit: 'x', imzolovchi: 'Sinov', rol: 'pto', vaqt: '2027-01-02T00:00:00.000Z', mazmun_xesh: SHA, hujjat_holat: 'ozgarmagan', foydalanuvchi_id: 7 };
  const ch = rpc({ t2_imzo_ochiq_v1: { ok: true, hujjat: { turi: 'f2', kompaniya: 'Pudrat MChJ' }, imzolar: [buzuq] }, t2_nashr_imzodan_v1: { ok: true, nashr_token: Y }, t2_nashr_holat_v1: HOLAT, t2_nashr_dalil_v1: DALIL });
  const j = await get(); expect(ch('t2_nashr_dalil_v1')[0].p_token).toBe(Y); expect(j.imzo_yoli.qadamlar.map((q: any) => q.holat).sort()).toEqual(['bajarildi', 'yaroqsiz']); expect(j.xulosa).toBe('imzo_yaroqsiz');
});
