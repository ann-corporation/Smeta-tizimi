import { describe, expect, it } from 'vitest';
import { bosForma, formaTekshir, formadan, guruhlash, holatTon, muddatBelgisi, RUXSAT_KATALOG_TURLARI, RUXSAT_TURLARI, ruxsatKamlari, TSH_TURLARI, TUR_NOMI, TUR_RU, yozuvsizTurlar, type RuxsatQator } from './ruxsat';
import { HUJJAT_TURLARI_KATALOG } from '../hujjat-katalog/turlar';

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
  it('kengaytma turlari hujjat katalogidan: kod va nomlar bir xil', () => {
    for (const x of RUXSAT_KATALOG_TURLARI) { const k = HUJJAT_TURLARI_KATALOG.find((y) => y.kod === x); expect([x, k?.nom.uz, k?.nom.ru]).toEqual([x, TUR_NOMI[x], TUR_RU[x]]); }
  });
  it('nima yetishmaydi: faqat berilgan hujjatda; bekor yozuv turni yopmaydi', () => {
    expect(ruxsatKamlari(q({ raqam: null, sana: null, fayl_id: null }))).toEqual(['raqam', 'sana', 'fayl']);
    expect(ruxsatKamlari(q())).toEqual([]);
    expect(ruxsatKamlari(q({ holat: 'ariza', holat_hosila: 'ariza', raqam: null, fayl_id: null }))).toEqual([]);
    const l = [q({ tur: 'qurilish_ruxsat' }), q({ tur: 'ekspertiza', holat: 'bekor' }), q({ tur: 'gasn_xabarnoma', holat: 'ariza' })];
    expect(yozuvsizTurlar(l, false)).toEqual(['ekspertiza', 'qabul_dalolatnoma']);
    expect(yozuvsizTurlar(l, true)).toEqual(['ekspertiza', 'qabul_dalolatnoma', 'foydalanish_topshirish']);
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
