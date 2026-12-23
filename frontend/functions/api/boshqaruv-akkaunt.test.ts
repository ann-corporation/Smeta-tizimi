import { describe, expect, it } from 'vitest';
import { yozishYuki } from './boshqaruv';

describe('boshqaruv shlyuzi — akkaunt juftligi yuki', () => {
  const op = '0f8fad5b-d9cb-469f-a165-70867728950e';
  it('dry_run faqat aniq false bo‘lsa haqiqiy; actor mijozdan olinmaydi; noto‘g‘ri kirish rad', () => {
    const asos = { asosiy_id: 4, ikkinchi_id: 5, sabab: ' bir odam ', operation_id: op, p_actor_id: 1 };
    expect(yozishYuki('akkaunt_birlashtir', asos)).toEqual({ p_asosiy_id: 4, p_ikkinchi_id: 5, p_sabab: 'bir odam', p_dry_run: true, p_operation_id: op });
    expect(yozishYuki('akkaunt_birlashtir', { ...asos, dry_run: 'false' })).toMatchObject({ p_dry_run: true });
    expect(yozishYuki('akkaunt_birlashtir', { ...asos, dry_run: false })).toMatchObject({ p_dry_run: false });
    expect(yozishYuki('akkaunt_birlashtir', { ...asos, ikkinchi_id: 4 })).toMatch(/har xil/);
    expect(yozishYuki('akkaunt_birlashtir', { ...asos, sabab: 'x' })).toMatch(/sabab/);
    expect(yozishYuki('akkaunt_boshqa_odam', { a_id: 4, b_id: 5, sabab: 'aka-uka', operation_id: 'yoq' })).toMatch(/operation_id/);
    expect(yozishYuki('akkaunt_birlashtir_qaytar', { birlashtirish_id: 7, sabab: 'xato', operation_id: op })).toEqual({ p_birlashtirish_id: 7, p_sabab: 'xato', p_operation_id: op });
  });
});
