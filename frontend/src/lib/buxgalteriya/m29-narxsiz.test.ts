import { describe, expect, it } from 'vitest';
import type { M29Narxsiz } from '../../api/t2-bux-hisob';
import { m29Bannerlar, m29SababNom } from './m29-narxsiz';

const baza = (o: Partial<M29Narxsiz> = {}): M29Narxsiz => ({
  ok: true, limit: 200, narxsiz: [],
  qoida: { yoqilgan: true, sabab: null, ogohlantirish: [], dt_kod: '2010', kt_kod: '1010' },
  jami: { m29_qator: 5, narxli_qator: 5, ortacha_narxli_qator: 0, narxli_summa: 100, narxsiz_qator: 0 },
  ...o,
});

describe('M-29 narxsiz sarf bannerlari', () => {
  it('ma‘lumot yo‘q yoki hammasi narxli bo‘lsa banner yo‘q', () => {
    expect(m29Bannerlar(null)).toEqual([]);
    expect(m29Bannerlar(baza())).toEqual([]);
  });
  it('narxsiz qatorlar soni ko‘rsatiladi (0 deb sanalmaydi)', () => {
    const b = m29Bannerlar(baza({ jami: { m29_qator: 5, narxli_qator: 3, ortacha_narxli_qator: 1, narxli_summa: 100, narxsiz_qator: 2 } }));
    expect(b).toHaveLength(1); expect(b[0].tur).toBe('ogoh'); expect(b[0].matn).toContain('2');
  });
  it('qoida o‘chirilgan bo‘lsa sabab bilan xato banner (M-29 qatori bo‘lsa)', () => {
    const q = { yoqilgan: false, sabab: 'xarajat_mat_yoqilgan', ogohlantirish: [], dt_kod: '2010', kt_kod: '1010' };
    const b = m29Bannerlar(baza({ qoida: q }));
    expect(b).toHaveLength(1); expect(b[0].tur).toBe('xato'); expect(b[0].matn).toContain(m29SababNom('xarajat_mat_yoqilgan'));
    expect(m29Bannerlar(baza({ qoida: q, jami: { m29_qator: 0, narxli_qator: 0, ortacha_narxli_qator: 0, narxli_summa: null, narxsiz_qator: 0 } }))).toEqual([]);
  });
  it('hisob mos emasligi ogohlantirish; noma‘lum sabab o‘zini qaytaradi', () => {
    const b = m29Bannerlar(baza({ qoida: { yoqilgan: true, sabab: null, ogohlantirish: ['ombor_hisobi_mos_emas'], dt_kod: '2010', kt_kod: '1010' } }));
    expect(b).toHaveLength(1); expect(b[0].tur).toBe('ogoh');
    for (const s of ['qoida_yoq', 'dt_kt_bir_xil', 'ombor_kirim_ochirilgan', 'ombor_kirim_2010', 'xarajat_mat_yoqilgan']) expect(m29SababNom(s)).not.toBe(s);
    expect(m29SababNom('YANGI')).toBe('YANGI');
  });
});
