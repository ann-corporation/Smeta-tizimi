import { describe, expect, it } from 'vitest';
import { oqishYuki, xatoJavobi, yozishYuki } from './fakt-manba';

const OP = '00000000-0000-4000-8000-000000000001';

describe('fakt-manba shlyuzi', () => {
  it('oqishYuki: bo‘lim, kompaniya va obyekt majburiy; qator_idlar tekshiriladi', () => {
    expect(typeof oqishYuki(new URLSearchParams('bolim=drop&kompaniya_id=1&obyekt_id=2'))).toBe('string');
    expect(typeof oqishYuki(new URLSearchParams('bolim=ulush&obyekt_id=2'))).toBe('string');
    expect(oqishYuki(new URLSearchParams('bolim=ulush&kompaniya_id=1&obyekt_id=2'))).toEqual({ nom: 't2_fakt_manba_ulush_v1', yuk: { p_kompaniya_id: 1, p_obyekt_id: 2 } });
    expect(oqishYuki(new URLSearchParams('bolim=royxat&kompaniya_id=1&obyekt_id=2&qator_idlar=3,4,3&limit=9999'))).toEqual({
      nom: 't2_fakt_manba_royxat_v1', yuk: { p_kompaniya_id: 1, p_obyekt_id: 2, p_qator_idlar: [3, 4], p_limit: 500 } });
    expect(typeof oqishYuki(new URLSearchParams('bolim=royxat&kompaniya_id=1&obyekt_id=2&qator_idlar=3,x'))).toBe('string');
  });
  it('yozishYuki yoz: manba ro‘yxatdan; kelishilgan — kim majburiy; nomalum qo‘lda yozilmaydi; operation_id majburiy', () => {
    const b = { kompaniya_id: 1, obyekt_id: 2, akt_id: 3, qator_idlar: [4, 5], operation_id: OP };
    expect(yozishYuki('yoz', { ...b, manba: 'olchov', ish_sana: '2026-12-10', kelishdi_kim: 'ignored' })).toEqual({ nom: 't2_fakt_manba_yoz_v1',
      yuk: { p_kompaniya_id: 1, p_obyekt_id: 2, p_operation_id: OP, p_akt_id: 3, p_qator_idlar: [4, 5], p_manba: 'olchov', p_kelishdi_kim: null, p_ish_sana: '2026-12-10' } });
    expect(yozishYuki('yoz', { ...b, manba: 'kelishilgan', kelishdi_kim: ' Prorab (sintetik) ' })).toMatchObject({ yuk: { p_manba: 'kelishilgan', p_kelishdi_kim: 'Prorab (sintetik)' } });
    expect(typeof yozishYuki('yoz', { ...b, manba: 'kelishilgan' })).toBe('string');
    expect(typeof yozishYuki('yoz', { ...b, manba: 'nomalum' })).toBe('string');
    expect(typeof yozishYuki('yoz', { ...b, manba: 'olchov', operation_id: 'x' })).toBe('string');
    expect(typeof yozishYuki('yoz', { ...b, qator_idlar: [] , manba: 'olchov' })).toBe('string');
    expect(yozishYuki('yoz', { ...b, manba: 'olchov', ish_sana: 'kecha' })).toMatchObject({ yuk: { p_ish_sana: null } });
  });
  it('yozishYuki tasdiq va noma’lum amal', () => {
    expect(yozishYuki('tasdiq', { kompaniya_id: 1, obyekt_id: 2, qator_idlar: '7,8', operation_id: OP, sabab: ' x ' })).toEqual({ nom: 't2_fakt_manba_tasdiq_v1',
      yuk: { p_kompaniya_id: 1, p_obyekt_id: 2, p_operation_id: OP, p_qator_idlar: [7, 8], p_sabab: 'x' } });
    expect(yozishYuki('drop', { kompaniya_id: 1, obyekt_id: 2, operation_id: OP })).toBe('Amal ochiq emas');
  });
  it('xatoJavobi: funksiya yo‘q — FUNKSIYA_YOQ (501); ruxsat — 403; boshqa — 502', () => {
    expect(xatoJavobi(JSON.stringify({ code: 'PGRST202', message: 'Could not find the function public.t2_fakt_manba_ulush_v1' }), 404)).toMatchObject({ status: 501, body: { code: 'FUNKSIYA_YOQ' } });
    expect(xatoJavobi(JSON.stringify({ code: '42883' }), 400).body).toMatchObject({ code: 'FUNKSIYA_YOQ' });
    expect(xatoJavobi('', 404).body).toMatchObject({ code: 'FUNKSIYA_YOQ' });
    expect(xatoJavobi(JSON.stringify({ code: '42501' }), 403)).toMatchObject({ status: 403, body: { code: 'AZO_EMAS' } });
    expect(xatoJavobi('boom', 500).status).toBe(502);
  });
});
