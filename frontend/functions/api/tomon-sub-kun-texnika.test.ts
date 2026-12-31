import { describe, expect, it } from 'vitest';
import { oqishYuki, xatoJavobi, yozishYuki } from './tomon';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const OP = '11111111-1111-4111-8111-111111111111';

describe('tomon shlyuzi - subpudratchi kunlik fakti (PTO qarori)', () => {
  it('sub_kun_hisobot: musbat hajm va sana; operation_id avtomatik; foto <= 10', () => {
    const y = yozishYuki('sub_kun_hisobot', { kompaniya_id: 3, topshiriq_id: 7, sana: '2026-12-02', hajm: 4.5, izoh: ' beton ', foto_idlar: [1, 2] }) as Record<string, unknown>;
    expect(y).toMatchObject({ p_kompaniya_id: 3, p_topshiriq_id: 7, p_sana: '2026-12-02', p_hajm: 4.5, p_izoh: 'beton', p_foto_idlar: [1, 2] });
    expect(String(y.p_operation_id)).toMatch(UUID);
    expect(typeof yozishYuki('sub_kun_hisobot', { kompaniya_id: 3, topshiriq_id: 7, sana: '2-12-2026', hajm: 1 })).toBe('string');
    expect(typeof yozishYuki('sub_kun_hisobot', { kompaniya_id: 3, topshiriq_id: 7, sana: '2026-12-02', hajm: 0 })).toBe('string');
    expect(typeof yozishYuki('sub_kun_hisobot', { kompaniya_id: 3, topshiriq_id: 7, sana: '2026-12-02', hajm: 1, foto_idlar: new Array(11).fill(1) })).toBe('string');
    expect(typeof yozishYuki('sub_kun_hisobot', { kompaniya_id: 3, sana: '2026-12-02', hajm: 1 })).toBe('string');
  });
  it('sub_kun_qaror: faqat qabul | rad, kun operation_id UUID', () => {
    expect(yozishYuki('sub_kun_qaror', { kompaniya_id: 3, qator_id: 5, kun_operation_id: OP, qaror: 'rad', sabab: ' xato ' }))
      .toEqual({ p_kompaniya_id: 3, p_qator_id: 5, p_kun_operation_id: OP, p_qaror: 'rad', p_sabab: 'xato' });
    expect(typeof yozishYuki('sub_kun_qaror', { kompaniya_id: 3, qator_id: 5, kun_operation_id: OP, qaror: 'tuzatish' })).toBe('string');
    expect(typeof yozishYuki('sub_kun_qaror', { kompaniya_id: 3, qator_id: 5, kun_operation_id: 'x', qaror: 'qabul' })).toBe('string');
  });
  it('sub_akt_qabulli va o‘qish bo‘limlari', () => {
    expect(yozishYuki('sub_akt_qabulli', { kompaniya_id: 3, sub_akt_id: 9 })).toEqual({ p_kompaniya_id: 3, p_sub_akt_id: 9, p_bosh_olib_tashla: false });
    expect(oqishYuki('sub_kun_navbat', new URLSearchParams({ kompaniya_id: '3' }))).toEqual({ p_kompaniya_id: 3 });
    expect(oqishYuki('sub_kun_navbat', new URLSearchParams({ kompaniya_id: '3', sub_akt_id: '9' }))).toEqual({ p_kompaniya_id: 3, p_sub_akt_id: 9 });
    expect(oqishYuki('sub_oy_xulosa', new URLSearchParams({ kompaniya_id: '3', oy: '2026-12-01' }))).toEqual({ p_kompaniya_id: 3, p_oy: '2026-12-01', p_obyekt_id: null });
    expect(typeof oqishYuki('sub_oy_xulosa', new URLSearchParams({ kompaniya_id: '3', oy: 'dekabr' }))).toBe('string');
  });
  it('akt yuborishdagi qorovul xatosi (23514) tushunarli 409 javobi', () => {
    const e = xatoJavobi(JSON.stringify({ code: '23514', message: 'SUB_KUN_QABUL_KERAK: kunlik yozuvlar PTO ...' }));
    expect(e.status).toBe(409);
    expect(e.body.code).toBe('SUB_KUN_QABUL_KERAK');
  });
});

describe('tomon shlyuzi - texnika ijarasi', () => {
  const asos = { kompaniya_id: 3, obyekt_id: 9, tarif_birlik: 'smena', narx: 1000.5, smena_soat: 8, boshlanish: '2026-12-01', mashina_nom: ' Ekskavator ', egasi_kompaniya_id: 11, aloqa_id: 4 };
  it('texnika_ijara_yarat: stavka soat/smena/kun, QQS siz; noto‘g‘ri qiymatlar rad etiladi', () => {
    const y = yozishYuki('texnika_ijara_yarat', asos) as Record<string, unknown>;
    expect(y).toMatchObject({ p_kompaniya_id: 3, p_obyekt_id: 9, p_egasi_kompaniya_id: 11, p_aloqa_id: 4, p_tarif_birlik: 'smena', p_narx: 1000.5, p_smena_soat: 8, p_mashina_nom: 'Ekskavator', p_tugash: null });
    expect(String(y.p_operation_id)).toMatch(UUID);
    expect(typeof yozishYuki('texnika_ijara_yarat', { ...asos, tarif_birlik: 'oy' })).toBe('string');
    expect(typeof yozishYuki('texnika_ijara_yarat', { ...asos, narx: -1 })).toBe('string');
    expect(typeof yozishYuki('texnika_ijara_yarat', { ...asos, narx: '' })).toBe('string');
    expect(typeof yozishYuki('texnika_ijara_yarat', { ...asos, smena_soat: 30 })).toBe('string');
    expect(typeof yozishYuki('texnika_ijara_yarat', { ...asos, boshlanish: 'bugun' })).toBe('string');
    expect(typeof yozishYuki('texnika_ijara_yarat', { ...asos, mashina_nom: '' })).toBe('string');
  });
  it('texnika_kun_yoz va imzo', () => {
    expect(yozishYuki('texnika_kun_yoz', { kompaniya_id: 3, ijara_id: 2, sana: '2026-12-02', soat: 7.5, operation_id: OP }))
      .toEqual({ p_kompaniya_id: 3, p_ijara_id: 2, p_sana: '2026-12-02', p_soat: 7.5, p_izoh: null, p_operation_id: OP, p_ochir: false });
    expect(typeof yozishYuki('texnika_kun_yoz', { kompaniya_id: 3, ijara_id: 2, sana: '2026-12-02', soat: 25 })).toBe('string');
    expect(yozishYuki('texnika_kun_yoz', { kompaniya_id: 3, ijara_id: 2, sana: '2026-12-02', ochir: true })).toMatchObject({ p_soat: null, p_ochir: true });
    expect(yozishYuki('texnika_kun_imzo', { kompaniya_id: 3, ijara_id: 2 })).toEqual({ p_kompaniya_id: 3, p_ijara_id: 2, p_sanalar: null });
    expect(typeof yozishYuki('texnika_kun_imzo', { kompaniya_id: 3, ijara_id: 2, sanalar: ['x'] })).toBe('string');
  });
  it('texnika_akt_yoz / texnika_akt_amal / o‘qish', () => {
    expect(yozishYuki('texnika_akt_yoz', { kompaniya_id: 3, ijara_id: 2, oy: '2026-12-01' })).toEqual({ p_kompaniya_id: 3, p_ijara_id: 2, p_oy: '2026-12-01' });
    expect(yozishYuki('texnika_akt_amal', { kompaniya_id: 3, akt_id: 6, amal: 'tuzatish', izoh: ' soat kam ' })).toEqual({ p_kompaniya_id: 3, p_akt_id: 6, p_amal: 'tuzatish', p_izoh: 'soat kam' });
    expect(yozishYuki('texnika_akt_amal', { kompaniya_id: 3, akt_id: 6, amal: 'texnika_akt_amal', harakat: 'yubor' })).toMatchObject({ p_akt_id: 6, p_amal: 'yubor' }); // sahifa yuboradigan aniq shakl
    expect(typeof yozishYuki('texnika_akt_amal', { kompaniya_id: 3, akt_id: 6, amal: 'bekor' })).toBe('string');
    expect(oqishYuki('texnika_ijaralar', new URLSearchParams({ kompaniya_id: '3' }))).toEqual({ p_kompaniya_id: 3 });
    expect(oqishYuki('texnika_ijaralar', new URLSearchParams({ kompaniya_id: '3', ijara_id: '2' }))).toEqual({ p_kompaniya_id: 3, p_ijara_id: 2 });
  });
});
