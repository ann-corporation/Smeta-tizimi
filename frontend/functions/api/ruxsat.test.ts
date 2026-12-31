/** /api/ruxsat: actor sessiyadan, oq ro'yxatdagi RPC, tekshiruv, xato xaritasi. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ tekshir: vi.fn() }));
vi.mock('../_shared/auth', () => ({ tekshir: m.tekshir }));

import { onRequestGet, onRequestPost, ruxsatGet, ruxsatPost, xatoJavobi } from './ruxsat';

const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_KEY: 'svc', SESSIYA_KALIT: 's' };
const OP = '11111111-1111-4111-8111-111111111111';
const rpcJ = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status });
const get = (qs: string) => onRequestGet({ request: new Request('https://t/api/ruxsat?' + qs), env } as never);
const post = (body: unknown, headers: Record<string, string> = {}) =>
  onRequestPost({ request: new Request('https://t/api/ruxsat', { method: 'POST', headers, body: JSON.stringify(body) }), env } as never);
const yuk = (f: ReturnType<typeof vi.fn>) => JSON.parse(String((f.mock.calls[0] as unknown as [string, RequestInit])[1].body));
const asos = { kompaniya_id: 5, obyekt_id: 31, tur: 'elektr_tsh', beruvchi_nom: 'Navoiyelektr', raqam: 'TSh-1', muddat: '2027-03-01', operation_id: OP };

beforeEach(() => { m.tekshir.mockResolvedValue({ foydalanuvchi_id: 7 }); });
afterEach(() => vi.unstubAllGlobals());

describe('ruxsatGet / ruxsatPost (sof tekshiruv)', () => {
  it('GET: kompaniya_id majburiy, limit 200 bilan cheklanadi', () => {
    expect(ruxsatGet(new URLSearchParams(''))).toBe('kompaniya_id kerak');
    expect(ruxsatGet(new URLSearchParams('kompaniya_id=5&obyekt_id=x'))).toMatch(/obyekt_id/);
    const s = ruxsatGet(new URLSearchParams('kompaniya_id=5&obyekt_id=31&limit=999')) as { rpc: string; yuk: Record<string, unknown> };
    expect(s.rpc).toBe('t2_obyekt_ruxsat_royxat_v1');
    expect(s.yuk).toEqual({ p_kompaniya_id: 5, p_obyekt_id: 31, p_limit: 200 });
  });
  it('POST: tur, holat, sana, operation_id tekshiriladi', () => {
    expect(ruxsatPost({ ...asos, tur: 'yadro' })).toMatch(/tur/);
    expect(ruxsatPost({ ...asos, holat: 'qaytdi' })).toMatch(/holat/);
    expect(ruxsatPost({ ...asos, muddat: '01.03.2027' })).toMatch(/YYYY-MM-DD/);
    expect(ruxsatPost({ ...asos, operation_id: 'x' })).toMatch(/operation_id/);
    expect(ruxsatPost({ ...asos, fayl_id: 'abc' })).toMatch(/fayl_id/);
    expect(ruxsatPost({ ...asos, operation_id: undefined, id: 12 })).not.toBeTypeOf('string'); // yangilashda operation_id shart emas
  });
  it('xato xaritasi ichki matnni sizdirmaydi', () => {
    expect(xatoJavobi('{"code":"42501","message":"secret"}')).toEqual({ status: 403, body: { ok: false, code: 'AZO_EMAS', error: 'Bu amal uchun ruxsat yo‘q' } });
    expect(xatoJavobi('{"code":"PGRST202"}').status).toBe(503);
    expect(JSON.stringify(xatoJavobi('relation t2_x does not exist').body)).not.toMatch(/t2_x/);
  });
});

describe('/api/ruxsat', () => {
  it('GET: actor sessiyadan, RPC oq ro\'yxatdan', async () => {
    const f = vi.fn(async () => rpcJ({ ok: true, qatorlar: [], tahrir: false })); vi.stubGlobal('fetch', f);
    const r = await get('kompaniya_id=5&obyekt_id=31&p_actor_id=999');
    expect(r.status).toBe(200);
    expect(String((f.mock.calls[0] as unknown as [string])[0])).toMatch(/\/rpc\/t2_obyekt_ruxsat_royxat_v1$/);
    expect(yuk(f)).toMatchObject({ p_actor_id: 7, p_kompaniya_id: 5, p_obyekt_id: 31 });
  });
  it('sessiyasiz 401, sozlanmagan 503, bazaga bormaydi', async () => {
    const f = vi.fn(); vi.stubGlobal('fetch', f);
    m.tekshir.mockResolvedValue(null);
    expect((await get('kompaniya_id=5')).status).toBe(401);
    expect((await post(asos)).status).toBe(401);
    expect((await onRequestGet({ request: new Request('https://t/api/ruxsat?kompaniya_id=5'), env: { SESSIYA_KALIT: 's' } } as never)).status).toBe(503);
    expect(f).not.toHaveBeenCalled();
  });
  it('POST: tanadagi actor_id e\'tiborsiz, t2_obyekt_ruxsat_saqla_v1 ga to\'g\'ri parametrlar', async () => {
    const f = vi.fn(async () => rpcJ({ ok: true, id: 9 })); vi.stubGlobal('fetch', f);
    const r = await post({ ...asos, actor_id: 999, p_actor_id: 999, fayl_id: 501, masul_id: 13 });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true, id: 9 });
    expect(String((f.mock.calls[0] as unknown as [string])[0])).toMatch(/\/rpc\/t2_obyekt_ruxsat_saqla_v1$/);
    expect(yuk(f)).toMatchObject({ p_actor_id: 7, p_kompaniya_id: 5, p_obyekt_id: 31, p_ruxsat_id: null, p_tur: 'elektr_tsh', p_fayl_id: 501, p_masul_id: 13, p_operation_id: OP });
  });
  it('ariza sanasi yuborilsa — kengaytirilgan RPC; yangi tur va holat qabul qilinadi, yaroqsiz sana rad', async () => {
    const f = vi.fn(async () => rpcJ({ ok: true, id: 9 })); vi.stubGlobal('fetch', f);
    expect((await post({ ...asos, tur: 'foydalanish_topshirish', holat: 'tayyorlanmoqda', ariza_sana: null })).status).toBe(200);
    expect(String((f.mock.calls[0] as unknown as [string])[0])).toMatch(/\/rpc\/t2_obyekt_ruxsat_saqla_v2$/);
    expect(yuk(f)).toMatchObject({ p_tur: 'foydalanish_topshirish', p_holat: 'tayyorlanmoqda', p_ariza_sana: null });
    expect(ruxsatPost({ ...asos, ariza_sana: '01.03.2027' })).toMatch(/YYYY-MM-DD/);
  });
  it('rol ruxsatsiz (direktor/PTO/admin emas) 403; topilmadi 404; boshqa kod 400', async () => {
    for (const [kod, status] of [['ROL_RUXSATSIZ', 403], ['TOPILMADI', 404], ['OBYEKT_BEGONA', 400]] as const) {
      vi.stubGlobal('fetch', vi.fn(async () => rpcJ({ ok: false, code: kod })));
      expect((await post(asos)).status).toBe(status);
    }
  });
  it('bazadagi 42501 -> 403, noto\'g\'ri so\'rov bazaga bormaydi, begona origin rad', async () => {
    const f = vi.fn(async () => rpcJ({ code: '42501', message: 'PERMISSION_DENIED' }, 403)); vi.stubGlobal('fetch', f);
    expect((await get('kompaniya_id=5')).status).toBe(403);
    f.mockClear();
    expect((await post({ ...asos, tur: 'yadro' })).status).toBe(400);
    expect((await post(asos, { Origin: 'https://evil.example' })).status).toBe(403);
    expect(f).not.toHaveBeenCalled();
  });
});
