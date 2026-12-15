import { describe, expect, it } from 'vitest';
import { bosForma, formaTekshir, formadan, guruhlash, holatTon, muddatBelgisi, RUXSAT_TURLARI, TSH_TURLARI, TUR_NOMI, type RuxsatQator } from './ruxsat';

const q = (o: Partial<RuxsatQator> = {}): RuxsatQator => ({
  id: 1, obyekt_id: 31, obyekt_nom: 'Bog‘', tur: 'elektr_tsh', guruh: 'tsh', beruvchi_nom: 'Navoiyelektr', raqam: 'TSh-1', sana: '2026-12-01', muddat: '2027-01-10',
  holat: 'amalda', holat_hosila: 'amalda', kun_qoldi: 20, masul_id: 13, masul_nom: 'Bek', fayl_id: 501, fayl_nom: 'a.pdf', izoh: null, ...o,
});

describe('ruxsat lib', () => {
  it('har tur nomli; ruxsat va TSh to‘plamlari kesishmaydi', () => {
    for (const x of [...RUXSAT_TURLARI, ...TSH_TURLARI]) expect(TUR_NOMI[x]).toBeTruthy();
    expect(RUXSAT_TURLARI.filter((x) => (TSH_TURLARI as readonly string[]).includes(x))).toEqual([]);
    expect(TSH_TURLARI).toEqual(['elektr_tsh', 'suv_tsh', 'gaz_tsh', 'kanal_tsh', 'issiqlik_tsh']);
  });
  it('guruhlash tartibni saqlaydi', () => {
    const g = guruhlash([q({ id: 1 }), q({ id: 2, guruh: 'ruxsat', tur: 'ekspertiza' }), q({ id: 3 })]);
    expect([g.ruxsat.map((x) => x.id), g.tsh.map((x) => x.id)]).toEqual([[2], [1, 3]]);
  });
  it('holat toni', () => {
    expect([holatTon('muddati_otgan'), holatTon('rad'), holatTon('tugayapti'), holatTon('amalda'), holatTon('ariza')]).toEqual(['xavf', 'xavf', 'ogoh', 'normal', 'normal']);
  });
  it('muddat belgisi: faqat amaldagi muddatli yozuvga', () => {
    expect(muddatBelgisi(q())).toEqual({ kalit: '{n} kun qoldi', n: 20 });
    expect(muddatBelgisi(q({ kun_qoldi: 0 }))).toEqual({ kalit: 'Muddat bugun tugaydi' });
    expect(muddatBelgisi(q({ holat_hosila: 'muddati_otgan', kun_qoldi: -3 }))).toEqual({ kalit: 'Muddati o‘tgan' });
    expect(muddatBelgisi(q({ muddat: null, kun_qoldi: null }))).toBeNull();
    expect(muddatBelgisi(q({ holat: 'ariza', holat_hosila: 'ariza' }))).toBeNull();
  });
  it('forma tekshiruvi va qayta tiklash', () => {
    expect(formaTekshir({ ...bosForma('suv_tsh'), beruvchi_nom: 'x' })).toMatch(/qisqa/);
    expect(formaTekshir({ ...bosForma('suv_tsh'), sana: '2027-02-01', muddat: '2027-01-01' })).toMatch(/Muddat/);
    expect(formaTekshir(bosForma('suv_tsh'))).toBeNull();
    expect(formadan(q())).toMatchObject({ tur: 'elektr_tsh', masul_id: '13', fayl_id: 501, muddat: '2027-01-10', izoh: '' });
  });
});
