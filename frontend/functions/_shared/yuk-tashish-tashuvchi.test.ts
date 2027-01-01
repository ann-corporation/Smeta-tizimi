/** Shlyuz: yarim yozilgan sana rad etiladi; kartali haydovchi va «menga qarz» amallari oq ro‘yxatda. */
import { describe, expect, it } from 'vitest';
import { quraRpc } from './yuk-tashish';
import { LOGISTIKA_AMALLAR } from './logistika';
import { ybYuk } from './yuk-birjasi-yuk';

const OP = '123e4567-e89b-42d3-a456-426614174000';
const yoz = (amal: string, data: object) => quraRpc(amal, 7, { operation_id: OP, data });

describe('sana', () => {
  it.each(['0002-05-01', '0202-01-01', '2027-02-30', '2027-13-01', '20270-01-01', 'ertaga'])('%s — bazaga bormaydi', (s) => {
    expect(yoz('park_hujjat', { mashina_id: 1, turi: 'sugurta', muddat: s })).toEqual({ ok: false, code: 'SANA_NOTOGRI' });
    expect(yoz('park_haydovchi', { haydovchi_karta_id: 1, guvohnoma_muddat: s })).toEqual({ ok: false, code: 'SANA_NOTOGRI' });
    expect(ybYuk('yb_yuk_saqla_v1', { kompaniya_id: 1, operation_id: OP, data: { nom: 'Qum', sana_dan: s } }, 7)).toBe("Sana noto'g'ri");
  });
  it('haqiqiy sana va tozalash (null) o‘tadi', () => {
    expect(yoz('park_hujjat', { mashina_id: 1, turi: 'sugurta', muddat: '2027-05-01' })).toMatchObject({ ok: true, body: { p_data: { muddat: '2027-05-01' } } });
    expect(yoz('park_hujjat', { mashina_id: 1, turi: 'sugurta', muddat: null })).toMatchObject({ ok: true, body: { p_data: { muddat: null } } });
    expect(yoz('hujjat_saqla', { tur: 'haydovchi', guvohnoma_sana: '1984-02-29' })).toMatchObject({ ok: true });
  });
  it('yetkazish vaqti ham tekshiriladi', () => {
    const k = (v: string) => quraRpc('kerak_saqla', 7, { kompaniya_id: 3, operation_id: OP, data: { yuk_id: 1, kerak_vaqt: v } }, LOGISTIKA_AMALLAR);
    expect(k('0002-05-01T10:00:00+05:00')).toEqual({ ok: false, code: 'SANA_NOTOGRI' }); expect(k('2027-05-01T10:00:00+05:00')).toMatchObject({ ok: true });
  });
});

describe('kartali haydovchi', () => {
  it('faqat oq ro‘yxatdagi maydonlar; actor sessiyadan', () => {
    expect(yoz('karta_tayinla', { bron_id: 5, haydovchi_karta_id: 2, mashina_id: 3, p_actor_id: 99, narx: 1 })).toEqual({ ok: true, ega: false, rpc: 't2_yb_karta_tayinla_v1',
      body: { p_actor_id: 7, p_operation_id: OP, p_data: { bron_id: 5, haydovchi_karta_id: 2, mashina_id: 3 } } });
    expect(quraRpc('karta_tayinla', 7, { data: { bron_id: 5 } })).toEqual({ ok: false, code: 'OPERATION_ID_REQUIRED' });
  });
  it('imzo fayli faqat o‘zi yuklagan', () => {
    expect(yoz('karta_qadam', { bron_id: 5, qadam: 'yetkazdi', imzo_r2_kalit: 'yb/u8/x.png' })).toEqual({ ok: false, code: 'R2_KALIT_NOTOGRI' });
    expect(yoz('karta_qadam', { bron_id: 5, qadam: 'yetkazdi', imzo_r2_kalit: 'yb/u7/x.png' })).toMatchObject({ ok: true, rpc: 't2_yb_karta_qadam_v1' });
  });
  it('o‘qishlar', () => {
    expect(quraRpc('haqim', 7, { data: { tashuvchi_id: 4 } })).toMatchObject({ rpc: 't2_yb_haqim_v1', body: { p_actor_id: 7, p_data: { tashuvchi_id: 4 } } });
    expect(quraRpc('karta_haydovchi', 7, { data: { bron_id: 5 } })).toMatchObject({ rpc: 't2_yb_karta_haydovchi_ol_v1', body: { p_actor_id: 7, p_bron_id: 5 } });
  });
});
