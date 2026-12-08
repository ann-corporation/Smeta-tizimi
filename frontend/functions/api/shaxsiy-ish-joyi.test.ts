/* /api/shaxsiy-ish-joyi + kirish ta'minlovchisi (SINTETIK). Actor faqat sessiyadan; xato kirishni to'smaydi; yangi joy sessiyaga qo'shiladi. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { imzola } from '../_shared/auth';
import { requestPermission, SCOPED_APIS } from '../_shared/permission-policy';
import { shaxsiyTaminla } from '../_shared/shaxsiy-ish-joyi';
import { onRequestGet, onRequestPost, yonalishlarniTozala } from './shaxsiy-ish-joyi';

const KALIT = 'k'.repeat(32);
const ENV = { SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_KEY: 'service-key', SESSIYA_KALIT: KALIT };
const cookie = async (id: number | undefined) => 'sess=' + await imzola({ rol: 'boss', foydalanuvchi_id: id, kompaniyalar: [] } as never, KALIT);
const rpcMock = (javob: Record<string, unknown> | null) => {
  const chaqiruv: { nom: string; yuk: Record<string, unknown> }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    chaqiruv.push({ nom: String(url).split('/rpc/')[1], yuk: JSON.parse(String(init?.body ?? '{}')) });
    if (javob == null) throw new Error('tarmoq');
    return { ok: true, json: async () => javob } as Response;
  }));
  return chaqiruv;
};
const post = async (body: unknown, id: number | undefined = 7) => onRequestPost({ request: new Request('http://x/api/shaxsiy-ish-joyi', { method: 'POST', body: JSON.stringify(body), headers: { Cookie: await cookie(id) } }), env: ENV, data: {} } as never);
afterEach(() => vi.unstubAllGlobals());

describe('permission-policy', () => {
  it('SCOPED_APIS da; kompaniya ruxsati talab qilinmaydi (shaxs darajasi), lekin middleware sessiya + vakolatni tekshiradi', () => {
    expect(SCOPED_APIS.has('shaxsiy-ish-joyi')).toBe(true);
    expect(requestPermission('shaxsiy-ish-joyi', 'GET', {}, new URLSearchParams())).toBeNull();
    expect(requestPermission('shaxsiy-ish-joyi', 'POST', { amal: 'taminla' }, new URLSearchParams())).toBeNull();
  });
});

describe('shaxsiyTaminla (kirish oqimi)', () => {
  it('yangi joy sessiya a\'zoliklariga boss sifatida qo\'shiladi; actor id RPC ga beriladi', async () => {
    const c = rpcMock({ ok: true, kompaniya_id: 500, yangi: true });
    const r = await shaxsiyTaminla(ENV, 9, [{ kompaniya_id: 17, rol: 'usta' }]);
    expect(r).toEqual([{ kompaniya_id: 17, rol: 'usta' }, { kompaniya_id: 500, rol: 'boss' }]);
    expect(c).toEqual([{ nom: 't2_kompaniya_shaxsiy_ta_minla_v1', yuk: { p_actor_id: 9, p_bonus: true } }]);
  });
  it('joy allaqachon ro\'yxatda bo\'lsa takrorlanmaydi', async () => {
    rpcMock({ ok: true, kompaniya_id: 500 });
    expect(await shaxsiyTaminla(ENV, 9, [{ kompaniya_id: 500, rol: 'boss' }])).toEqual([{ kompaniya_id: 500, rol: 'boss' }]);
  });
  it('tarmoq/baza xatosi kirishni to\'smaydi: eski ro\'yxat qaytadi', async () => {
    rpcMock(null);
    expect(await shaxsiyTaminla(ENV, 9, [{ kompaniya_id: 17, rol: 'usta' }])).toEqual([{ kompaniya_id: 17, rol: 'usta' }]);
    rpcMock({ ok: false, code: 'ACTOR_NOT_FOUND' });
    expect(await shaxsiyTaminla(ENV, 9, undefined)).toEqual([]);
  });
  it('foydalanuvchi id yo\'q/noto\'g\'ri: RPC chaqirilmaydi', async () => {
    const c = rpcMock({ ok: true, kompaniya_id: 1 });
    expect(await shaxsiyTaminla(ENV, undefined, [])).toEqual([]);
    expect(await shaxsiyTaminla(ENV, 0, [])).toEqual([]);
    expect(c).toHaveLength(0);
  });
});

describe('/api/shaxsiy-ish-joyi', () => {
  it('sessiyasiz 401; sessiyada foydalanuvchi yo\'q 401', async () => {
    rpcMock({ ok: true });
    const r = await onRequestGet({ request: new Request('http://x/api/shaxsiy-ish-joyi'), env: ENV, data: {} } as never);
    expect(r.status).toBe(401);
    expect((await post({ amal: 'taminla' }, 0)).status).toBe(401);
  });
  it('GET: actor sessiyadan (so\'rovdagi id e\'tiborga olinmaydi)', async () => {
    const c = rpcMock({ ok: true, katalog: [], mening: [], shaxsiy_kompaniya_id: 3 });
    const r = await onRequestGet({ request: new Request('http://x/api/shaxsiy-ish-joyi?actor_id=999', { headers: { Cookie: await cookie(7) } }), env: ENV, data: {} } as never);
    expect(r.status).toBe(200);
    expect(c).toEqual([{ nom: 't2_shaxs_yonalish_royxat_v1', yuk: { p_actor_id: 7 } }]);
  });
  it('taminla: actor sessiyadan, body dagi actor_id e\'tiborsiz; operation_id uuid', async () => {
    const c = rpcMock({ ok: true, kompaniya_id: 5, yangi: true });
    const r = await post({ amal: 'taminla', actor_id: 999, p_actor_id: 999 });
    expect(r.status).toBe(200);
    expect(c[0].nom).toBe('t2_kompaniya_shaxsiy_ta_minla_v1');
    expect(c[0].yuk.p_actor_id).toBe(7);
    expect(String(c[0].yuk.p_operation_id)).toMatch(/^[0-9a-f-]{36}$/);
  });
  it('yonalish_saqla: tozalangan ro\'yxat mavjud t2_shaxs_yonalish_saqla_v1 ga ketadi', async () => {
    const c = rpcMock({ ok: true, soni: 2 });
    const r = await post({ amal: 'yonalish_saqla', yonalishlar: [{ yonalish: 'usta', hudud: ' Toshkent ', tajriba_yil: 5, ochiq: true }, { yonalish: 'pto' }, { yonalish: 'usta' }] });
    expect(r.status).toBe(200);
    expect(c[0].nom).toBe('t2_shaxs_yonalish_saqla_v1');
    expect(c[0].yuk.p_actor_id).toBe(7);
    expect(c[0].yuk.p_yonalishlar).toEqual([
      { yonalish: 'usta', hudud: 'Toshkent', tajriba_yil: 5, ochiq: true }, { yonalish: 'pto', hudud: null, tajriba_yil: null, ochiq: false }]);
  });
  it('noto\'g\'ri yonalish / 10 tadan ko\'p / noma\'lum amal: 400, RPC chaqirilmaydi', async () => {
    const c = rpcMock({ ok: true });
    expect((await post({ amal: 'yonalish_saqla', yonalishlar: [{ yonalish: 'Bad Key' }] })).status).toBe(400);
    expect((await post({ amal: 'yonalish_saqla', yonalishlar: 'x' })).status).toBe(400);
    expect((await post({ amal: 'yonalish_saqla', yonalishlar: Array.from({ length: 11 }, (_, i) => ({ yonalish: 'y' + i })) })).status).toBe(400);
    expect((await post({ amal: 'boshqa' })).status).toBe(400);
    expect(c).toHaveLength(0);
  });
  it('baza rad etsa (ok:false) 400; tarmoq xatosi 502', async () => {
    rpcMock({ ok: false, code: 'YONALISH_NOTOGRI' });
    expect((await post({ amal: 'yonalish_saqla', yonalishlar: [{ yonalish: 'yoq_yonalish' }] })).status).toBe(400);
    rpcMock(null);
    expect((await post({ amal: 'taminla' })).status).toBe(502);
  });
  it('yonalishlarniTozala: bo\'sh ro\'yxat ruxsat (hammasini olib tashlash)', () => { expect(yonalishlarniTozala([])).toEqual([]); });
});

describe('GET xatolari aniq (502 sababsiz emas)', () => {
  it('RPC vaqtida kelmasa 504 TIMEOUT; upstream 5xx — 502 UPSTREAM + upstream_status; vaqtinchalik xatoda bir marta qayta uriniladi', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw Object.assign(new Error('t'), { name: 'TimeoutError' }); }));
    const g = async () => onRequestGet({ request: new Request('http://x/api/shaxsiy-ish-joyi', { headers: { Cookie: await cookie(7) } }), env: ENV, data: {} } as never);
    const r1 = await g();
    expect(r1.status).toBe(504);
    expect((await r1.json() as { code: string }).code).toBe('TIMEOUT');
    const f = vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) } as Response));
    vi.stubGlobal('fetch', f);
    const r2 = await g();
    expect(r2.status).toBe(502);
    expect(await r2.json()).toMatchObject({ code: 'UPSTREAM', upstream_status: 500 });
    expect(f).toHaveBeenCalledTimes(2);
  });
});
