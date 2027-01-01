import { describe, expect, it } from 'vitest';
import { ukEshikSorovi, ukOqishSorovi, ukYozuvi } from './uk-topshirish';

const OP = '0b0e6f64-5d3a-4c2a-9a0b-1d2e3f4a5b6c';
const q = (s: string) => new URLSearchParams(s);

describe('uk-topshirish: oʻqish soʻrovlari', () => {
  it('mos kelmasa null (eski yoʻlga oʻtadi)', () => { expect(ukOqishSorovi(q('kompaniya_id=7&bitim_id=3'))).toBeNull(); });
  it('kafolat roʻyxati va filtrlar', () => {
    expect(ukOqishSorovi(q('kompaniya_id=7&kafolat=1&obyekt_id=4&sinf=sugurta'))).toEqual({ rpc: 't2_bitim_kafolat_royxat_v1', yuk: { p_kompaniya_id: 7, p_obyekt_id: 4, p_shartnoma_id: null, p_sinf: 'sugurta', p_limit: 100 } });
    expect(ukOqishSorovi(q('kafolat=1'))).toBe('kompaniya_id kerak');
    expect(ukOqishSorovi(q('kompaniya_id=7&kafolat=1&sinf=boshqa'))).toBe('sinf notoʻgʻri');
  });
  it('topshirish va nuqsonlar', () => {
    expect(ukOqishSorovi(q('kompaniya_id=7&bitim_id=3&topshirish=1'))).toEqual({ rpc: 't2_bitim_topshirish_ol_v1', yuk: { p_kompaniya_id: 7, p_bitim_id: 3 } });
    expect(ukOqishSorovi(q('kompaniya_id=7&topshirish=1'))).toBe('kompaniya_id va bitim_id kerak');
    expect(ukOqishSorovi(q('kompaniya_id=7&nuqsonlar=1&holat=ochiq'))).toMatchObject({ rpc: 't2_bitim_nuqsonlar_v1' });
    expect(ukOqishSorovi(q('kompaniya_id=7&nuqsonlar=1&holat=xx'))).toBe('holat notoʻgʻri');
  });
});

describe('uk-topshirish: yozuvlar', () => {
  it('begona amal — null', () => { expect(ukYozuvi({ amal: 'yangi' })).toBeNull(); });
  it('kafolat: summa matn boʻlib uzatiladi (yaxlitlanmaydi), muddat va bogʻlanish shart', () => {
    const r = ukYozuvi({ amal: 'kafolat_yoz', operation_id: OP, turi: 'avans', emitent_nom: ' Bank ', summa: '1234567890123.45', obyekt_id: 4, muddat_tugash: '2027-05-01' });
    expect(r).toMatchObject({ rpc: 't2_bitim_kafolat_yoz_v1', yuk: { p_summa: '1234567890123.45', p_emitent_nom: 'Bank', p_obyekt_id: 4, p_muddat_tugash: '2027-05-01' } });
    expect(ukYozuvi({ amal: 'kafolat_yoz', operation_id: OP, turi: 'avans', obyekt_id: 4 })).toBe('muddat_tugash kerak');
    expect(ukYozuvi({ amal: 'kafolat_yoz', operation_id: OP, turi: 'avans', muddat_tugash: '2027-05-01' })).toBe('shartnoma yoki obyekt kerak');
    expect(ukYozuvi({ amal: 'kafolat_yoz', operation_id: OP, turi: 'zzz', obyekt_id: 4, muddat_tugash: '2027-05-01' })).toBe('tur notoʻgʻri');
    expect(ukYozuvi({ amal: 'kafolat_yoz', operation_id: 'x', turi: 'avans', obyekt_id: 4, muddat_tugash: '2027-05-01' })).toBe('operation_id kerak');
    expect(ukYozuvi({ amal: 'kafolat_yoz', operation_id: OP, turi: 'avans', obyekt_id: 4, muddat_tugash: '2027-05-01', summa: '-5' })).toBe('summa notoʻgʻri');
  });
  it('kafolatni yopish: id + versiya + holat', () => {
    expect(ukYozuvi({ amal: 'kafolat_yoz', operation_id: OP, id: 9, versiya: 2, holat: 'yopilgan' })).toMatchObject({ yuk: { p_id: 9, p_kutilgan_versiya: 2, p_holat: 'yopilgan', p_turi: null } });
  });
  it('topshirish: yaratish, band, oʻtish', () => {
    expect(ukYozuvi({ amal: 'topshirish_yarat', operation_id: OP, bitim_id: 3, kafolat_oy: 24 })).toMatchObject({ rpc: 't2_bitim_topshirish_yarat_v1', yuk: { p_bitim_id: 3, p_kafolat_oy: 24 } });
    expect(ukYozuvi({ amal: 'topshirish_yarat', operation_id: OP, bitim_id: 3, kafolat_oy: 999 })).toBe('kafolat_oy notoʻgʻri');
    expect(ukYozuvi({ amal: 'topshirish_band', bitim_id: 3, band_id: 5, holat: 'topshirildi' })).toMatchObject({ rpc: 't2_bitim_topshirish_band_v1', yuk: { p_band_id: 5, p_holat: 'topshirildi' } });
    expect(ukYozuvi({ amal: 'topshirish_band', bitim_id: 3, operation_id: OP, guruh: 'kalit', nom: 'Asosiy kalit' })).toMatchObject({ yuk: { p_guruh: 'kalit', p_nom: 'Asosiy kalit' } });
    expect(ukYozuvi({ amal: 'topshirish_band', bitim_id: 3, holat: 'xx', band_id: 5 })).toBe('holat notoʻgʻri');
    expect(ukYozuvi({ amal: 'topshirish_otish', operation_id: OP, bitim_id: 3, holat: 'qabul', versiya: 4 })).toMatchObject({ yuk: { p_holat: 'qabul', p_kutilgan_versiya: 4 } });
    expect(ukYozuvi({ amal: 'topshirish_otish', operation_id: OP, bitim_id: 3, holat: 'qoralama' })).toBe('holat notoʻgʻri');
  });
  it('nuqson: sarlavha, muddat, tomon tekshiriladi', () => {
    expect(ukYozuvi({ amal: 'nuqson_yoz', operation_id: OP, bitim_id: 3, sarlavha: 'Yoriq', muddat: '2027-06-01', masul_tomon: 'buyurtmachi' })).toMatchObject({ rpc: 't2_bitim_nuqson_yoz_v1', yuk: { p_sarlavha: 'Yoriq', p_muddat: '2027-06-01' } });
    expect(ukYozuvi({ amal: 'nuqson_yoz', operation_id: OP, bitim_id: 3, sarlavha: ' ', muddat: '2027-06-01' })).toBe('sarlavha kerak');
    expect(ukYozuvi({ amal: 'nuqson_yoz', operation_id: OP, bitim_id: 3, sarlavha: 'a', muddat: '01.06.2027' })).toBe('muddat kerak');
    expect(ukYozuvi({ amal: 'nuqson_yoz', operation_id: OP, bitim_id: 3, sarlavha: 'a', muddat: '2027-06-01', masul_tomon: 'begona' })).toBe('masul_tomon notoʻgʻri');
    expect(ukYozuvi({ amal: 'nuqson_otish', operation_id: OP, bitim_id: 3, nuqson_id: 8, holat: 'bartaraf' })).toMatchObject({ rpc: 't2_bitim_nuqson_otish_v1', yuk: { p_nuqson_id: 8, p_holat: 'bartaraf' } });
    expect(ukYozuvi({ amal: 'nuqson_otish', operation_id: OP, bitim_id: 3, nuqson_id: 8, holat: 'ochiq_emas' })).toBe('holat notoʻgʻri');
  });
});

describe('uk-topshirish: shartnoma boʻyicha kafolat nuqsoni', () => {
  it('oʻqish: shartnoma yoki obyekt, ikkalasi birga emas', () => {
    expect(ukOqishSorovi(q('kompaniya_id=7&kafolat_nuqson=1&shartnoma_id=12'))).toEqual({ rpc: 't2_bitim_nuqson_shartnoma_holat_v1', yuk: { p_kompaniya_id: 7, p_shartnoma_id: 12 } });
    expect(ukOqishSorovi(q('kompaniya_id=7&kafolat_nuqson=1&obyekt_id=4'))).toEqual({ rpc: 't2_bitim_nuqson_shartnoma_obyekt_v1', yuk: { p_kompaniya_id: 7, p_obyekt_id: 4, p_limit: 200 } });
    for (const s of ['kompaniya_id=7&kafolat_nuqson=1', 'kafolat_nuqson=1&obyekt_id=4', 'kompaniya_id=7&kafolat_nuqson=1&obyekt_id=4&shartnoma_id=12', 'kompaniya_id=7&kafolat_nuqson=1&shartnoma_id=x']) expect(typeof ukOqishSorovi(q(s))).toBe('string');
  });
  it('yozish: shartnoma, nom va muddat shart; actor va kompaniya tanadan olinmaydi', () => {
    const y = { amal: 'kafolat_nuqson_yoz', operation_id: OP, shartnoma_id: 12, sarlavha: ' Tom oqadi ', muddat: '2027-06-01', p_actor_id: 1 };
    expect(ukYozuvi(y)).toEqual({ rpc: 't2_bitim_nuqson_shartnoma_yoz_v1', yuk: { p_shartnoma_id: 12, p_obyekt_id: null, p_sarlavha: 'Tom oqadi', p_tavsif: null, p_joy: null, p_muddat: '2027-06-01', p_aniqlangan_sana: null, p_asos_ref: null, p_masul_nom: null, p_operation_id: OP } });
    expect(ukYozuvi({ ...y, shartnoma_id: 0 })).toBe('shartnoma_id va operation_id kerak'); expect(ukYozuvi({ ...y, muddat: '' })).toBe('muddat kerak');
    expect(ukYozuvi({ ...y, aniqlangan_sana: '01.06.2027' })).toBe('aniqlangan_sana notoʻgʻri'); expect(ukYozuvi({ ...y, obyekt_id: 'x' })).toBe('obyekt_id notoʻgʻri');
  });
  it('oʻtish: versiya shart', () => {
    const o = { amal: 'kafolat_nuqson_otish', operation_id: OP, nuqson_id: 5, versiya: 2, holat: 'tasdiqlandi', hujjat_ref: 'Akt 7' };
    expect(ukYozuvi(o)).toMatchObject({ rpc: 't2_bitim_nuqson_shartnoma_otish_v1', yuk: { p_nuqson_id: 5, p_kutilgan_versiya: 2, p_hujjat_ref: 'Akt 7', p_izoh: null } });
    expect(ukYozuvi({ ...o, versiya: null })).toBe('nuqson_id, versiya va operation_id kerak'); expect(ukYozuvi({ ...o, holat: 'yopildi' })).toBe('holat notoʻgʻri');
  });
});

describe('uk-topshirish: mehmon (taklif havolasi)', () => {
  const X = 'a'.repeat(64);
  it('begona amal — null; sessiya xeshi har soʻrovga qoʻshiladi, kompaniya/bitim ID mehmondan olinmaydi', () => {
    expect(ukEshikSorovi({ amal: 'kir' }, X)).toBeNull();
    const r = ukEshikSorovi({ amal: 'topshirish_ol', bitim_id: 999, kompaniya_id: 1 }, X);
    expect(r).toEqual({ rpc: 't2_bitim_eshik_topshirish_ol_v1', yuk: { p_sessiya_xesh: X } });
  });
  it('yozuvchi amallar operation_id va qiymatlarni tekshiradi', () => {
    expect(ukEshikSorovi({ amal: 'topshirish_otish', operation_id: OP, holat: 'qabul' }, X)).toMatchObject({ rpc: 't2_bitim_eshik_topshirish_otish_v1' });
    expect(ukEshikSorovi({ amal: 'topshirish_otish', holat: 'qabul' }, X)).toBe('operation_id kerak');
    expect(ukEshikSorovi({ amal: 'nuqson_yoz', operation_id: OP, sarlavha: 'Yoriq', muddat: '2027-06-01' }, X)).toMatchObject({ rpc: 't2_bitim_eshik_nuqson_yoz_v1' });
    expect(ukEshikSorovi({ amal: 'nuqson_otish', operation_id: OP, nuqson_id: 3, holat: 'tasdiqlandi' }, X)).toMatchObject({ yuk: { p_nuqson_id: 3 } });
    expect(ukEshikSorovi({ amal: 'topshirish_band', band_id: 2, holat: 'topshirildi' }, X)).toMatchObject({ rpc: 't2_bitim_eshik_topshirish_band_v1' });
    expect(ukEshikSorovi({ amal: 'topshirish_band', holat: 'topshirildi' }, X)).toBe('band_id kerak');
  });
});
