import { afterEach, describe, expect, it, vi } from 'vitest';
import { DARVOZA_AMALLAR, darvozaRpc, darvozaRuxsat } from './darvoza';
import { onRequestPost as darvozaPost } from '../api/darvoza';
import { requestPermission } from './permission-policy';
import { onRequestPost as fotoPost } from '../api/darvoza-foto';
import * as auth from './auth';

const OP = '3f0c3d5e-1f5a-4a53-9b0b-0b7b6f0f0a01';
describe('darvoza shlyuzi', () => {
  it('yozish: operation_id majburiy, ortiqcha kalit tashlanadi, obyekt faqat yuqori darajadan', () => {
    expect(darvozaRpc({ amal: 'yoz', kompaniya_id: 1, obyekt_id: 7, data: { tur: 'aylanma' } }, 9)).toEqual({ ok: false, code: 'OPERATION_ID_REQUIRED' });
    const r = darvozaRpc({ amal: 'yoz', kompaniya_id: 1, obyekt_id: 7, operation_id: OP, data: { tur: 'aylanma', obyekt_id: 999, yaratgan: 5 } }, 9);
    expect(r).toEqual({ ok: true, rpc: 't2_dv_yoz_v1', body: { p_kompaniya_id: 1, p_actor_id: 9, p_operation_id: OP, p_data: { tur: 'aylanma', obyekt_id: 7 } } });
  });
  it('begona odamning rasmi yozuvga ulanmaydi', () => {
    expect(darvozaRpc({ amal: 'yoz', kompaniya_id: 1, obyekt_id: 7, operation_id: OP, data: { tur: 'hodisa', foto_r2: `dv/u8/${OP}.jpg` } }, 9)).toEqual({ ok: false, code: 'FOTO_INVALID' });
  });
  it('noma‘lum amal yopiq', () => { expect(darvozaRpc({ amal: 'constructor', kompaniya_id: 1 }, 9)).toEqual({ ok: false, code: 'AMAL_NOMA_LUM' }); expect(darvozaRuxsat('toString')).toBe('control.company.write'); });
  it('ruxsat xaritasi: qorovul propusk bera olmaydi', () => {
    const q = new URLSearchParams();
    expect(requestPermission('darvoza', 'POST', { amal: 'holat' }, q)).toBe('company.read');
    expect(requestPermission('darvoza', 'POST', { amal: 'propusk' }, q)).not.toContain('gate.write');
    expect(requestPermission('darvoza', 'POST', { amal: 'yoz' }, q)).toContain('gate.write');
  });
});

describe('telefon soati', () => {
  const S = Date.parse('2026-12-30T10:00:00Z');
  const vaqt = (v: string, telefon?: string) => { const r = darvozaRpc({ amal: 'yoz', kompaniya_id: 1, obyekt_id: 7, operation_id: OP, telefon_vaqt: telefon, data: { tur: 'aylanma', vaqt: v } }, 9, S); return r.ok ? (r.body.p_data as { vaqt: string }).vaqt : r.code; };
  it('orqada va oldinda qolgan soat tuzatiladi, kechikib yuborilgan yozuv o‘z vaqtida qoladi', () => {
    expect(vaqt('2026-12-30T05:00:00.000Z', '2026-12-30T07:00:00.000Z')).toBe('2026-12-30T08:00:00.000Z'); /* telefon 3 soat orqada: 2 soat oldingi voqea */
    expect(vaqt('2026-12-30T11:55:00.000Z', '2026-12-30T12:00:00.000Z')).toBe('2026-12-30T09:55:00.000Z'); /* 2 soat oldinda */
    expect(vaqt('2026-12-29T18:59:00.000Z', '2026-12-30T09:59:30.000Z')).toBe('2026-12-29T18:59:00.000Z'); /* soat to'g'ri: 23:59 dagi yozuv ertasi ketdi */
  });
  it('telefon vaqti yo‘q yoki buzuq (eski mijoz, ilova) — o‘zgarmaydi', () => { for (const x of [undefined, 'kecha']) expect(vaqt('2026-12-30T05:00:00.000Z', x)).toBe('2026-12-30T05:00:00.000Z'); });
});

describe('sozlama va qabul ro‘yxati', () => {
  const QOROVUL = ['company.read', 'self.work.read', 'gate.write']; const q = new URLSearchParams();
  const otadi = (amal: string, bor: string[]) => requestPermission('darvoza', 'POST', { amal }, q)!.split('|').some((p) => bor.includes(p));
  it('qorovul: yozadi va ko‘radi; sozlama, propusk, biriktirish va qabul ro‘yxati shlyuzdan o‘tmaydi', () => {
    /* kun_xato va xabarlarim - faqat o'zi haqida (self.work.read; RPC boshqa odamni bermaydi): qorovulning ham o'z tabeli bor. */
    expect(Object.keys(DARVOZA_AMALLAR).filter((a) => otadi(a, QOROVUL)).sort()).toEqual(['holat', 'kun_xato', 'men', 'xabarlarim', 'yoz']);
    for (const [api, b] of [['ombor-buyruq', { amal: 'yoz' }], ['sb-yoz', { amal: 'zayavka_xarid_keldi_v1' }], ['sb-yoz', { amal: 'buyurtma_qabul_v1' }]] as const)
      expect((requestPermission(api, 'POST', b, q) ?? '').split('|').some((p) => QOROVUL.includes(p) && p !== 'company.read'), b.amal).toBe(false);
  });
  it('sozlama — biriktir huquqi bilan bir xil; omborchi va logist (faqat propusk beradi) o‘zgartira olmaydi', () => {
    expect(darvozaRuxsat('sozlama')).toBe(darvozaRuxsat('biriktir')); expect(otadi('sozlama', ['warehouse.write', 'logistics.dispatch'])).toBe(false); expect(otadi('qabul', ['warehouse.receive'])).toBe(true); expect(otadi('qabul', ['logistics.dispatch'])).toBe(false);
    expect(darvozaRpc({ amal: 'sozlama', kompaniya_id: 1, obyekt_id: 7, operation_id: OP, data: { faol: true, boshi: 1200, oxiri: 360, oraliq: 60, yaratgan: 5 } }, 9)).toEqual({ ok: true, rpc: 't2_dv_sozlama_yoz_v1',
      body: { p_kompaniya_id: 1, p_actor_id: 9, p_operation_id: OP, p_data: { faol: true, boshi: 1200, oxiri: 360, oraliq: 60, obyekt_id: 7 } } });
    expect(darvozaRpc({ amal: 'sozlama', kompaniya_id: 1, obyekt_id: 7, data: {} }, 9)).toEqual({ ok: false, code: 'OPERATION_ID_REQUIRED' });
  });
});

describe('/api/darvoza', () => {
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
  const post = async (b: object, baza: Record<string, [number, unknown]>) => {
    vi.spyOn(auth, 'tekshir').mockResolvedValue({ foydalanuvchi_id: 9 } as never); const chaqirildi: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (u: string) => { const f = u.split('/').at(-1)!; chaqirildi.push(f); const [s, j] = baza[f] ?? [404, { code: 'PGRST202' }]; return Response.json(j, { status: s }); }));
    const r = await darvozaPost({ request: new Request('https://x/api/darvoza', { method: 'POST', body: JSON.stringify({ kompaniya_id: 1, obyekt_id: 7, data: {}, ...b }) }), env: { SESSIYA_KALIT: 's', SUPABASE_URL: 'https://b', SUPABASE_KEY: 'k' }, data: {} } as never);
    return { status: r.status, j: await r.json() as Record<string, unknown>, chaqirildi };
  };
  it('yangi migratsiya qo‘llanmagan baza: holat eski funksiyadan o‘qiladi, yangi amallar oddiy sabab qaytaradi', async () => {
    const h = await post({ amal: 'holat' }, { t2_dv_holat_v1: [200, { ok: true }] }); expect(h.chaqirildi).toEqual(['t2_dv_holat_v2', 't2_dv_holat_v1']); expect(h.j).toMatchObject({ ok: true, natija: { ok: true } }); expect(typeof h.j.server_vaqt).toBe('number');
    expect(await post({ amal: 'qabul' }, {})).toMatchObject({ status: 503, j: { code: 'SERVER_YANGILANMAGAN' }, chaqirildi: ['t2_dv_qabul_v1'] });
    expect((await post({ amal: 'sozlama', operation_id: OP }, {})).j.code).toBe('SERVER_YANGILANMAGAN');
  });
  it('baza rad etsa — 403', async () => expect(await post({ amal: 'sozlama', operation_id: OP }, { t2_dv_sozlama_yoz_v1: [403, { code: '42501' }] })).toMatchObject({ status: 403, j: { code: 'PERMISSION_DENIED' } }));
});

describe('darvoza rasmi', () => {
  afterEach(() => vi.restoreAllMocks());
  const yubor = async (bayt: number[], put = vi.fn(async (_k: string, _b: ArrayBuffer, _o?: unknown) => ({}))) => {
    vi.spyOn(auth, 'tekshir').mockResolvedValue({ foydalanuvchi_id: 9 } as never);
    const f = new FormData(); f.append('fayl', new File([new Uint8Array(bayt)], 'x', { type: 'image/jpeg' })); f.append('operation_id', OP);
    const so = { headers: new Headers(), formData: async () => f } as unknown as Request;
    const r = await fotoPost({ request: so, env: { SESSIYA_KALIT: 's', R2_CANONICAL: { put } } } as never);
    return { r, j: await r.json() as Record<string, unknown>, put };
  };
  it('haqiqiy jpeg o‘z prefiksiga yoziladi', async () => { const { j, put } = await yubor([0xff, 0xd8, 0xff, 1, 2]); expect(j).toMatchObject({ ok: true, r2_kalit: `dv/u9/${OP}.jpg` }); expect(put.mock.calls[0][0]).toBe(`dv/u9/${OP}.jpg`); });
  it('rasm deb nomlangan boshqa fayl rad etiladi', async () => { const { r, put } = await yubor([0x3c, 0x73, 0x76, 0x67]); expect(r.status).toBe(400); expect(put).not.toHaveBeenCalled(); });
});
