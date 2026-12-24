import { describe, expect, it } from 'vitest';
import { AMALLAR, quraRpc } from '../../../functions/_shared/yuk-tashish';
import { narxBelgiTekshir, narxFarqi, tarifTekshir, tizimNarxTekshir } from './tizim-narx';

const OP = '123e4567-e89b-42d3-a456-426614174000';
// Raqamlar o'ylab topilgan.
const HISOB = { narx: 950000, sabab: null, sinf: 'sochma', sinf_manba: 'nom', km: 190, taxminiy: false, tonna: 10, tolanadigan_t: 10, tonna_sabab: 'ogirlik', stavka_tkm: 500, hisob: 950000, yol_narxi: 950000,
  qoida: 'hisob', qoshimcha: [], mumkin: ['qaytish', 'xato'], tarif: { id: 1, versiya: 2, manba: 'kompaniya' } };

describe('tizim narxi: server javobi chegarada tekshiriladi', () => {
  it('to‘liq javob; noma‘lum qo‘shimcha tashlanadi', () => {
    expect(tizimNarxTekshir({ ok: true, hisob: HISOB })).toMatchObject({ narx: 950000, sabab: null, stavka: 500, tolanadigan_t: 10, taxminiy: false, mumkin: ['qaytish'], tarif: 'kompaniya', tarifVersiya: 2 });
  });
  it('faqat {ok:true} — xato, jim «narx yo‘q» emas', () => {
    for (const x of [{ ok: true }, null, {}, { hisob: {} }, { hisob: { narx: null, sabab: null } }, { hisob: { narx: 5 } }, { hisob: { ...HISOB, sabab: 'TARIF_YOQ' } }]) expect(() => tizimNarxTekshir(x)).toThrow(/JAVOB_NOTOGRI/);
    for (const x of [{ ok: true }, null, { narxlar: 1 }]) expect(() => narxBelgiTekshir(x)).toThrow(/JAVOB_NOTOGRI/);
    for (const x of [{ ok: true }, null, { asos: [] }, { tarif: { versiya: 1 }, asos: [] }, { tarif: { versiya: 1, qatorlar: [{ sinf: 'zzz', stavka_tkm: 1 }] }, asos: [] }]) expect(() => tarifTekshir(x)).toThrow(/JAVOB_NOTOGRI/);
  });
  it('tarif yo‘q — narx null, 0 emas; masofa manbasi noma‘lum — taxminiy', () => {
    expect(tizimNarxTekshir({ hisob: { narx: null, sabab: 'TARIF_YOQ', sinf: 'boshqa', sinf_manba: 'aniqlanmadi' } })).toMatchObject({ narx: null, sabab: 'TARIF_YOQ', sinfAniqlanmadi: true, taxminiy: true });
    expect(() => tizimNarxTekshir({ hisob: { ...HISOB, narx: 0 } })).toThrow();
  });
  it('haydovchi belgisi: past, teng, baland; narxsiz yukda taqqos yo‘q', () => {
    expect(narxFarqi(920, 1000)).toEqual({ holat: 'past', foiz: 8 });
    expect(narxFarqi(1003, 1000)).toEqual({ holat: 'teng', foiz: 0 });
    expect(narxFarqi(1200, 1000)).toEqual({ holat: 'baland', foiz: 20 });
    expect(narxFarqi(null, 1000)).toBeNull(); expect(narxFarqi(0, 1000)).toBeNull();
    expect([...narxBelgiTekshir({ narxlar: [{ yuk_id: 5, tizim_narx: '1000', taxminiy: false }, { yuk_id: 6, tizim_narx: null }] })]).toEqual([[5, { tizimNarx: 1000, taxminiy: false, egaTarifi: false }]]);
  });
  it('tarif: bo‘sh (hali yo‘q) va to‘liq', () => {
    expect(tarifTekshir({ tarif: null, platforma: null, asos: [], yozish: true })).toEqual({ tarif: null, platforma: null, asos: [], yozish: true });
    const x = tarifTekshir({ tarif: { versiya: 3, params: { min_reys: 1000, begona: 5 }, qatorlar: [{ sinf: 'metall', km_dan: 0, stavka_tkm: 7, manba: 'smeta', manba_soni: 4 }] }, platforma: null, asos: [{ manba: 'smeta', sinf: 'metall', soni: 4, stavka_tkm: 7, doira: 'kompaniya' }, { manba: 'x' }] });
    expect(x.tarif).toMatchObject({ versiya: 3, params: { min_reys: 1000 }, qatorlar: [{ sinf: 'metall', mashina_sinf: null, km_dan: 0, stavka_tkm: 7, manba: 'smeta', manba_soni: 4 }] });
    expect(x.asos).toHaveLength(1); expect(x.yozish).toBe(false);
  });
});

describe('shlyuz: tizim narxi amallari', () => {
  it('mijoz narx yubora olmaydi; aktor va kompaniya sessiyadan', () => {
    expect(quraRpc('narx_yoz', 4, { kompaniya_id: 9, operation_id: OP, data: { yuk_id: 5, km_manba: 'yol', narx: 1, stavka_tkm: 1, km: 1, actor_id: 7 } }))
      .toEqual({ ok: true, rpc: 't2_yb_narx_yoz_v1', ega: true, body: { p_kompaniya_id: 9, p_actor_id: 4, p_operation_id: OP, p_data: { yuk_id: 5, km_manba: 'yol' } } });
    expect(quraRpc('narx_yoz', 4, { kompaniya_id: 9, data: { yuk_id: 5 } })).toEqual({ ok: false, code: 'OPERATION_ID_REQUIRED' });
    expect(quraRpc('narx_hisobla', 4, { data: {} })).toEqual({ ok: false, code: 'KOMPANIYA_KERAK' });
    expect(quraRpc('narx_belgi', 4, { data: { yuk_ids: [1, 'x', 2] } })).toEqual({ ok: true, rpc: 't2_yb_narx_belgi_v1', ega: false, body: { p_actor_id: 4, p_data: { yuk_ids: [1, 2] } } });
  });
  it('tarif: qatorlar oq ro‘yxatda; platforma tarifiga kompaniya id aralashmaydi', () => {
    const data = { versiya: 0, min_reys: 5, begona: 1, qatorlar: [{ sinf: 'sochma', km_dan: 0, stavka_tkm: 2, kompaniya_id: 3 }] };
    expect(quraRpc('tarif_saqla', 4, { kompaniya_id: 9, operation_id: OP, data })).toMatchObject({ ok: true, body: { p_kompaniya_id: 9, p_data: { versiya: 0, min_reys: 5, qatorlar: [{ sinf: 'sochma', km_dan: 0, stavka_tkm: 2 }] } } });
    expect(quraRpc('platforma_tarif_saqla', 4, { kompaniya_id: 9, operation_id: OP, data })).toEqual({ ok: true, rpc: 't2_yb_platforma_tarif_saqla_v1', ega: false, body: { p_actor_id: 4, p_operation_id: OP, p_data: { versiya: 0, min_reys: 5, qatorlar: [{ sinf: 'sochma', km_dan: 0, stavka_tkm: 2 }] } } });
    expect(quraRpc('tarif_saqla', 4, { kompaniya_id: 9, operation_id: OP, data: {} })).toEqual({ ok: false, code: 'ROYXAT_NOTOGRI' });
    expect(Object.keys(AMALLAR)).toEqual(expect.arrayContaining(['narx_hisobla', 'narx_belgi', 'tarif_ol', 'platforma_tarif_ol']));
  });
});
