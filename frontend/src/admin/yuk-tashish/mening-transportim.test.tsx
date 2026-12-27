/** «Mening transportim», tekshiruvlar, narx variantlari va hujjat qaydi — sof mantiq va hujjat modeli. */
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../api/supabase', () => ({ yangiOperationId: () => '123e4567-e89b-42d3-a456-426614174000' }));
import { kechikish, muddatSignali, ogirlikXatosi, takrorReys, tayinlashTosiqi, type OzYuk } from '../../lib/yuk-tashish/park';
import { tarifVariantlari } from './TarifVariantlar';
import { qaydQosh } from './ReysHujjatlari';
import { hujjatModel } from '../../lib/yuk-tashish/hujjat-eksport';
import { fikstura } from '../../lib/yuk-tashish/__fixtures__/reys-hujjat';

const mashina = { id: 1, raqam: '01A', turi: 'yuk', yukT: 5, faol: true };
const yuk = (x: Partial<OzYuk>): OzYuk => ({ id: 1, nom: 'Y', aNom: null, bNom: null, tonna: null, sanaDan: '2027-01-05', sanaGacha: null, mijozIsm: null, mijozTelefon: null, mashinaId: null, karta: null, ...x });

describe('saqlashdan oldingi tekshiruvlar', () => {
  const asos = { hujjatlar: [], guvohnomaMuddat: null, bugun: '2027-01-01' };
  it('sig‘im, muddat; noma’lum qiymat to‘siq emas', () => {
    expect(tayinlashTosiqi({ ...asos, tonna: 8, mashina })).toBe('Mashina sig‘imi yukka yetmaydi');
    expect(tayinlashTosiqi({ ...asos, tonna: null, mashina })).toBeNull();
    expect(tayinlashTosiqi({ ...asos, tonna: 1, mashina, hujjatlar: [{ mashinaId: 1, turi: 'sugurta', muddat: '2026-12-31' }] })).toBe('Mashina hujjati muddati o‘tgan');
    expect(tayinlashTosiqi({ ...asos, tonna: 1, mashina: null, guvohnomaMuddat: '2026-01-01' })).toBe('Haydovchilik guvohnomasi muddati o‘tgan');
  });
  it('takror reys — faqat sanasi kesishsa', () => {
    const y = yuk({ id: 1 });
    expect(takrorReys([y, yuk({ id: 2, karta: 9 })], y, { karta: 9 })?.id).toBe(2);
    expect(takrorReys([y, yuk({ id: 2, karta: 9, sanaDan: '2027-02-01' })], y, { karta: 9 })).toBeNull();
  });
  it('og‘irlik birligi, sig‘im, muddat signali va kechikish', () => {
    expect([ogirlikXatosi(12000, 20), ogirlikXatosi(25, 20), ogirlikXatosi(19, 20), ogirlikXatosi(null, 20)]).toEqual(['birlik', 'sigim', null, null]);
    expect([muddatSignali('2026-12-31', '2027-01-01'), muddatSignali('2027-01-20', '2027-01-01'), muddatSignali(null, '2027-01-01')]).toEqual(['otgan', 'yaqin', null]);
    expect(kechikish({ qadam: 'bron', sanaDan: '2027-01-01', sanaGacha: '2027-01-09', bugun: '2027-01-02' })).toBe('yuklash');
    expect(kechikish({ qadam: 'yolda', sanaDan: null, sanaGacha: null, bugun: '2027-01-02' })).toBeNull();
  });
});

describe('narx variantlari', () => {
  const tarif = { kmNarx: null, tonnaKmNarx: 100, soatNarx: null, reysNarx: 5000, minimalSumma: null, marjaFoiz: null, qqsFoiz: 12, qqsKiritilgan: false };
  it('har usul o‘z stavkasi bilan; yo‘q qiymat 0 emas, sababi bor', () => {
    const v = tarifVariantlari(tarif, 10, 2, null);
    expect(v.map((x) => [x.usul, x.narx, x.sabab])).toEqual([['tkm', 2000, null], ['reys', 5000, null], ['soat', null, 'tarifda stavka yo‘q']]);
    expect(tarifVariantlari(tarif, null, 2, null)[0]).toMatchObject({ narx: null, sabab: 'masofa hisoblanmadi' });
  });
});

describe('hujjatdagi haqiqiy miqdor', () => {
  it('TTN ga qo‘shiladi; qayd yo‘q bo‘lsa o‘zgarmaydi', () => {
    const ttn = hujjatModel('yuk_ttn', fikstura());
    expect(qaydQosh(ttn, null)).toBe(ttn);
    expect(qaydQosh(ttn, { yuklanganT: 11.5, yuklanganM3: null, tushirishgaKeldi: null }).titul.at(-1)).toEqual(['Фактически погружено:', '11,5 т']);
  });
});
