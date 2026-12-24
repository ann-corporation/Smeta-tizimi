/** Ish jurnali yozuv yuki: actor sessiyadan, oq ro'yxat, ruxsat tasnifi (fakt.write / fakt.read). Sintetik. */
import { describe, expect, it } from 'vitest';
import { JURNAL_AMALLAR, jurnalAmalmi, jurnalYuk } from './jurnal-yuk';
import { dataPermission } from './permission-policy';
import { writeCommandPermission } from './write-command-policy';

const OP = '00000000-0000-4000-8000-000000000001';
const asos = { kompaniya_id: 5, obyekt_id: 10, operation_id: OP };

describe('jurnal-yuk', () => {
  it('ruxsat: yozish fakt.write, o‘qish fakt.read — yangi ruxsat nomi yo‘q', () => {
    for (const a of Object.keys(JURNAL_AMALLAR)) {
      expect(writeCommandPermission(a, {})).toBe('fakt.write');
      expect(dataPermission(a, true, {})).toBe('fakt.write');
    }
    expect(dataPermission('aosr_jurnal_ol_v1', false, {})).toBe('fakt.read');
    expect(jurnalAmalmi('aosr_yoz')).toBe(false);
  });
  it('kun: actor sessiyadan, begona maydon tushadi', () => {
    expect(jurnalYuk('aosr_jurnal_kun_yoz_v1', { ...asos, sana: '2026-12-10', actor_id: 999, tasdiq: 'ha', malumot: { izoh: 'a', begona: 1, toxtash_soat: 2 } }, 42))
      .toEqual({ p_actor_id: 42, p_kompaniya_id: 5, p_operation_id: OP, p_obyekt_id: 10, p_sana: '2026-12-10', p_kutilgan_versiya: null, p_malumot: { izoh: 'a', toxtash_soat: 2 }, p_tasdiq: false });
  });
  it('rad: operation_id, tur, bo‘sh qiymat, sabab, chegaralar', () => {
    expect(typeof jurnalYuk('aosr_jurnal_kun_yoz_v1', { ...asos, operation_id: 'x' }, 42)).toBe('string');
    expect(typeof jurnalYuk('aosr_jurnal_yozuv_yoz_v1', { ...asos, sana: '2026-12-10', tur: 'kirish', qiymatlar: { a: 'b' } }, 42)).toBe('string');
    expect(typeof jurnalYuk('aosr_jurnal_yozuv_yoz_v1', { ...asos, sana: '2026-12-10', tur: 'beton', qiymatlar: {} }, 42)).toBe('string');
    expect(typeof jurnalYuk('aosr_jurnal_yozuv_bekor_v1', { ...asos, yozuv_id: 1, sabab: ' ' }, 42)).toBe('string');
    expect(typeof jurnalYuk('aosr_jurnal_import_v1', { ...asos, kunlar: [] }, 42)).toBe('string');
    expect(typeof jurnalYuk('aosr_jurnal_import_v1', { ...asos, kunlar: Array.from({ length: 401 }, () => ({ sana: '2026-12-10' })) }, 42)).toBe('string');
  });
  it('yozuv: bog‘lanish va qiymatlar oq ro‘yxatdan', () => {
    const r = jurnalYuk('aosr_jurnal_yozuv_yoz_v1', { ...asos, sana: '2026-12-10', tur: 'beton', qiymatlar: { hajm: 2.5, konstruksiya: 'x', ichki: { a: 1 } }, boglam: { qator_id: 3, boshqa: 4, manba_kalit: 'fakt:1:3' } }, 42) as Record<string, unknown>;
    expect(r.p_qiymatlar).toEqual({ hajm: 2.5, konstruksiya: 'x' });
    expect(r.p_boglam).toEqual({ qator_id: 3, manba_kalit: 'fakt:1:3' });
    expect(r.p_yozuv_id).toBeNull();
  });
});
