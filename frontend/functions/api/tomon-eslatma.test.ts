import { describe, expect, it, vi } from 'vitest';

vi.mock('../_shared/auth', () => ({ tekshir: vi.fn(async () => ({ foydalanuvchi_id: 7 })) }));

import { oqishYuki, yozishYuki } from './tomon';

const asos = { kompaniya_id: 3, aloqa_id: 4, turi: 'remark', sarlavha: 'Beton sinfi mos emas', muhimlik: 'kritik', obyekt_id: 9, qator_id: 5, document_ids: [11, 12] };

describe('tomon shlyuzi: texnadzor eslatmasi (20270212004995)', () => {
  it('eslatma_yoz: qator va foto bilan tekshirilgan yuk', () => {
    expect(yozishYuki('murojaat_yarat', { ...asos, muddat: '2027-03-01', joy: 'A o‘qi' })).toMatchObject({
      p_kompaniya_id: 3, p_aloqa_id: 4, p_turi: 'remark', p_muhimlik: 'kritik', p_obyekt_id: 9, p_qator_id: 5, p_document_ids: [11, 12], p_muddat: '2027-03-01',
    });
  });
  it('eslatma_yoz: noto‘g‘ri kirishlar rad', () => {
    expect(yozishYuki('murojaat_yarat', { ...asos, turi: 'savol' })).toMatch(/turi/);
    expect(yozishYuki('murojaat_yarat', { ...asos, sarlavha: 'ab' })).toMatch(/Sarlavha/);
    expect(yozishYuki('murojaat_yarat', { ...asos, muhimlik: 'zo‘r' })).toMatch(/muhimlik/);
    expect(yozishYuki('murojaat_yarat', { ...asos, muddat: '01.03.2027' })).toMatch(/muddat/);
    expect(yozishYuki('murojaat_yarat', { ...asos, document_ids: new Array(21).fill(1) })).toMatch(/document_ids/);
    expect(yozishYuki('murojaat_yarat', { ...asos, obyekt_id: null, qator_id: null })).toMatch(/obyekt_id yoki qator_id/);
  });
  it('o‘qish: eslatmalar va F-2 bayrog‘i', () => {
    expect(oqishYuki('eslatmalar', new URLSearchParams('kompaniya_id=3&yonalish=menga&holat=ochiq&qator_id=5'))).toMatchObject({ p_yonalish: 'menga', p_holat: 'ochiq', p_qator_id: 5, p_limit: 100 });
    expect(oqishYuki('eslatmalar', new URLSearchParams('kompaniya_id=3&yonalish=xato&limit=9999'))).toMatchObject({ p_yonalish: null, p_limit: 200 });
    expect(oqishYuki('f2_eslatma_bayroq', new URLSearchParams('kompaniya_id=3'))).toMatch(/obyekt_id yoki akt_id/);
    expect(oqishYuki('f2_eslatma_bayroq', new URLSearchParams('kompaniya_id=3&obyekt_id=9&akt_id=2'))).toEqual({ p_kompaniya_id: 3, p_obyekt_id: 9, p_akt_id: 2 });
  });
});