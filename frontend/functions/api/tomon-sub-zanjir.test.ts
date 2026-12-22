import { describe, expect, it } from 'vitest';
import { oqishYuki, xatoJavobi } from './tomon';

describe('tomon shlyuzi - subpudrat zanjiri (20270212011300)', () => {
  it('sub_zanjir: aloqa_id majburiy musbat son; actor yukka shlyuzda qo‘shiladi', () => {
    expect(oqishYuki('sub_zanjir', new URLSearchParams({ kompaniya_id: '3', aloqa_id: '17' }))).toEqual({ p_kompaniya_id: 3, p_aloqa_id: 17 });
    expect(typeof oqishYuki('sub_zanjir', new URLSearchParams({ kompaniya_id: '3' }))).toBe('string');
    expect(typeof oqishYuki('sub_zanjir', new URLSearchParams({ kompaniya_id: '3', aloqa_id: '-1' }))).toBe('string');
    expect(typeof oqishYuki('sub_zanjir', new URLSearchParams({ aloqa_id: '17' }))).toBe('string');
  });
  it('2-daraja aktini qabul qilish qorovuli tushunarli 409 javobi (ichki matn sizmaydi)', () => {
    const e = xatoJavobi(JSON.stringify({ code: '23514', message: 'ZANJIR_QABUL_QAROR_KERAK: pastki darajadagi ...' }));
    expect(e.status).toBe(409);
    expect(e.body.code).toBe('ZANJIR_QABUL_QAROR_KERAK');
  });
  it('boshqa zanjir qorovullari kodi bilan 409', () => {
    const e = xatoJavobi(JSON.stringify({ code: '23514', message: 'ZANJIR_HALQA: kompaniya zanjirda ikki marta ...' }));
    expect(e.status).toBe(409);
    expect(e.body.code).toBe('ZANJIR_HALQA');
    expect(String(e.body.error)).not.toMatch(/ikki marta/);
  });
  it('boshqa 23514 xatolari o‘zgarmagan', () => {
    expect(xatoJavobi(JSON.stringify({ code: '23514', message: 'SUB_KUN_QABUL_KERAK: x' })).body.code).toBe('SUB_KUN_QABUL_KERAK');
    expect(xatoJavobi(JSON.stringify({ code: '23514', message: 'boshqa' })).status).toBe(502);
  });
});
