import { describe, expect, it } from 'vitest';
import { davrTogri, matHolatNom, matHolatSinf, matSababNom } from './mat-sverka';

describe('MAT sverka yordamchilari', () => {
  it('har holat va sabab uchun matn bor, noma‘lum kod o‘zini qaytaradi', () => {
    for (const h of ['mos', 'a_kop', 'b_kop', 'bir_tomon_yoq', 'narxsiz', 'malumot_yoq', 'materialsiz']) expect(matHolatNom(h).length).toBeGreaterThan(2);
    for (const s of ['A_yoq', 'A_material_yoq', 'B_yoq', 'narxsiz', 'materialsiz_chelak']) expect(matSababNom(s)).not.toBe(s);
    expect(matSababNom('YANGI_KOD')).toBe('YANGI_KOD');
  });
  it('farqli holatlar mos holatdan boshqa rangda', () => {
    expect(matHolatSinf('mos')).not.toBe(matHolatSinf('a_kop'));
    expect(matHolatSinf('a_kop')).not.toBe(matHolatSinf('b_kop'));
    expect(matHolatSinf('malumot_yoq')).toBe(matHolatSinf('boshqa'));
  });
  it('davr tekshiruvi', () => {
    expect(davrTogri('2026-01-01', '2026-01-31')).toBe(true);
    expect(davrTogri('2026-02-01', '2026-01-31')).toBe(false);
    expect(davrTogri('', '2026-01-31')).toBe(true);
  });
});
