import { describe, expect, it } from 'vitest';
import { quraRpc as qura } from './yuk-tashish';
import { LOGISTIKA_AMALLAR, logistikaRuxsat } from './logistika';
import { requestPermission, SCOPED_APIS } from './permission-policy';

const OP = '123e4567-e89b-42d3-a456-426614174000';
const quraRpc = (a: string, n: number, so: Record<string, unknown>) => qura(a, n, so, a in LOGISTIKA_AMALLAR ? LOGISTIKA_AMALLAR : undefined);
describe('logistika markazi amallari (gateway)', () => {
  it('kompaniya amali tashqi haydovchi shlyuzidan o‘tmaydi; /api/logistika procurement ruxsati bilan himoyalangan', () => {
    for (const a of Object.keys(LOGISTIKA_AMALLAR)) expect(qura(a, 3, { kompaniya_id: 9, operation_id: OP, data: {} })).toEqual({ ok: false, code: 'AMAL_NOMA_LUM' });
    expect(qura('profil', 3, {}, LOGISTIKA_AMALLAR)).toEqual({ ok: false, code: 'AMAL_NOMA_LUM' });
    expect(SCOPED_APIS.has('logistika')).toBe(true);
    expect(requestPermission('logistika', 'POST', { amal: 'doska' }, new URLSearchParams())).toBe('procurement.read');
    for (const a of ['joy_saqla', 'bekat_saqla', 'kerak_saqla', 'boshqa', undefined]) expect(logistikaRuxsat(a)).toBe('procurement.write');
  });
  it('bekatlar: faqat oq ro‘yxatdagi maydonlar; massiv emas yoki 20 dan ko‘p — rad', () => {
    const q = quraRpc('bekat_saqla', 3, { kompaniya_id: 9, operation_id: OP, data: { yuk_id: 1, actor_id: 5, bekatlar: [{ nom: 'A', lat: 40, lng: 65, tonna: 2, narx: 9 }] } });
    expect(q).toEqual({ ok: true, rpc: 't2_lg_bekat_saqla_v1', ega: true, body: { p_kompaniya_id: 9, p_actor_id: 3, p_operation_id: OP, p_data: { yuk_id: 1, bekatlar: [{ nom: 'A', lat: 40, lng: 65, tonna: 2 }] } } });
    for (const bekatlar of [undefined, 'x', Array.from({ length: 21 }, () => ({}))]) expect(quraRpc('bekat_saqla', 3, { kompaniya_id: 9, operation_id: OP, data: { yuk_id: 1, bekatlar } })).toEqual({ ok: false, code: 'ROYXAT_NOTOGRI' });
  });
  it('id ro‘yxati: faqat butun musbat son', () => {
    expect(quraRpc('bekat_tartib', 3, { operation_id: OP, data: { yuk_id: 1, ids: [2, '3', -1, 'x', 1.5] } })).toMatchObject({ ok: true, body: { p_actor_id: 3, p_data: { yuk_id: 1, ids: [2, 3] } } });
    expect(quraRpc('bekat_ol', 3, { data: { yuk_ids: [] } })).toMatchObject({ ok: true, body: { p_actor_id: 3, p_data: { yuk_ids: [] } } });
  });
  it('yozuv operation_id, kompaniya amali kompaniya_id talab qiladi', () => {
    expect(quraRpc('joy_saqla', 3, { kompaniya_id: 9, data: { nom: 'A' } })).toEqual({ ok: false, code: 'OPERATION_ID_REQUIRED' });
    expect(quraRpc('doska', 3, { data: {} })).toEqual({ ok: false, code: 'KOMPANIYA_KERAK' });
    expect(quraRpc('qadam_joy', 3, { data: { bron_id: 1 } })).toEqual({ ok: false, code: 'OPERATION_ID_REQUIRED' });
  });
});
