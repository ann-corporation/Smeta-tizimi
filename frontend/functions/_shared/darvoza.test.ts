import { afterEach, describe, expect, it, vi } from 'vitest';
import { darvozaRpc, darvozaRuxsat } from './darvoza';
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
