import { describe, expect, it } from 'vitest';
import { asosiyAmal, kartaHavolasi, turSanoq, type Karta } from './kutilmoqda';

const k = (o: Partial<Karta>): Karta => ({ tur: 'javob', manba_jadval: 't2_xat', manba_id: 1, obyekt_id: null, sarlavha: 's', kimdan: null, muddat: null, holat: 'yuborildi', amallar: ['ochish'], summa: null, yaratilgan: '2026-12-04', kechikkan: false, oqilmagan: false, bildirishnoma_idlar: [], ...o });

describe('kutilmoqda mantiqi', () => {
  it('har manba mavjud oqimga yo‘naltiriladi', () => {
    expect(kartaHavolasi({ manba_jadval: 't2_tomon_taqdim', manba_id: 5 })).toBe('/admin/taqdimlar?id=5');
    expect(kartaHavolasi({ manba_jadval: 't2_hujjat_zanjir', manba_id: 5 })).toBe('/admin/hujjat-aylanish?zanjir=5');
    expect(kartaHavolasi({ manba_jadval: 't2_xat', manba_id: 5 })).toBe('/admin/hujjat-aylanish?xat=5');
    expect(kartaHavolasi({ manba_jadval: 't2_tomon_murojaat', manba_id: 5 })).toBe('/admin/murojaatlar?id=5');
    expect(kartaHavolasi({ manba_jadval: 't2_topshiriq', manba_id: 5 })).toBe('/admin/topshiriqlar');
    expect(kartaHavolasi({ manba_jadval: 't2_izoh', manba_id: 5 })).toBe('/admin/taqdimlar');
    expect(kartaHavolasi({ manba_jadval: 't2_sub_akt_tuzatish', manba_id: 5, navbat: { qamrov_id: 9 } })).toBe('/admin/subpudrat?bolim=kelishuv&id=9');
  });
  it('noto‘g‘ri id va noma’lum manba xavfsiz havolaga tushadi', () => {
    expect(kartaHavolasi({ manba_jadval: 't2_xat', manba_id: -1 })).toBe('/admin/hujjat-aylanish');
    expect(kartaHavolasi({ manba_jadval: 'x; drop', manba_id: 1 })).toBe('/admin/bugun');
  });
  it('asosiy amal va sanoq', () => {
    expect(asosiyAmal(['ochish', 'tasdiqlash', 'rad'])).toBe('tasdiqlash');
    expect(asosiyAmal(['ochish'])).toBe('ochish');
    expect(turSanoq([k({ tur: 'imzo' }), k({ tur: 'javob' }), k({ tur: 'javob' })])).toEqual({ imzo: 1, tasdiq: 0, javob: 2, yuklash: 0 });
  });
});
