import { describe, expect, it } from 'vitest';
import { kafolatTekshir, nuqsonlarTekshir, qabulBor, shaklXatosi, ushlanmaOgohi, type KafolatHolati, type NuqsonShakl } from './kafolat';

const N = { id: 1, shartnoma_id: 12, yonalish: 'debitor', obyekt_id: 4, sarlavha: 'Tom oqadi', aniqlangan_sana: '2026-12-01', muddat: '2026-12-10', holat: 'ochiq', versiya: 1, kechikkan: true };
const J = { shartnoma_id: 12, yonalish: 'debitor', qabul: '2026-06-30', kafolat_oy: null, kafolat_tugash: null, bugun: '2026-12-30', obyektlar: [{ id: 4, nom: 'Maktab', qabul: '2026-06-30', tugash: null }],
  yopiq_obyekt_soni: 0, yoza_oladi: true, sonlar: { ochiq: 1, kechikkan: 1, tekshiruvda: 0, kafolatdan_keyin: 0, jami: 1, eslatma: null }, nuqsonlar: [N] };
const k = (o: object = {}): KafolatHolati => kafolatTekshir({ ...J, ...o })!;
const F: NuqsonShakl = { obyekt: '', sarlavha: 'Tom oqadi', tavsif: '', joy: '', topilgan: '2026-12-01', muddat: '2026-12-10', asos: '', masul: '' };

describe('kafolatTekshir', () => {
  it('noma‘lum qiymat null bo‘lib qoladi, 0 emas', () => { expect(k()).toMatchObject({ kafolatOy: null, tugash: null, sonlar: { eslatma: null } }); expect(k().nuqsonlar[0].kafolatdan_keyin).toBeNull(); });
  it('buzuq javob «nuqson yo‘q» bo‘lib ko‘rinmaydi', () => {
    expect(nuqsonlarTekshir([N, { ...N, holat: 'x' }])).toBeNull(); expect(kafolatTekshir({ ...J, nuqsonlar: undefined })).toBeNull();
    expect(kafolatTekshir({ ...J, sonlar: { ...J.sonlar, ochiq: null } })).toBeNull(); expect(kafolatTekshir({ ok: true })).toBeNull();
  });
});
describe('ushlanmaOgohi', () => {
  it('ochiq nuqson, zamechaniya yoki kechki nuqson bo‘lsa aytadi; bo‘lmasa jim', () => {
    expect(ushlanmaOgohi(k())).toEqual({ nuqson: 1, kechikkan: 1, eslatma: 0, bogsiz: 0, keyin: 0, toliqEmas: false });
    const s = { ...J.sonlar, ochiq: 0, kechikkan: 0 };
    expect(ushlanmaOgohi(k({ sonlar: s }))).toBeNull(); expect(ushlanmaOgohi(k({ sonlar: { ...s, eslatma: 3 } }))?.eslatma).toBe(3);
    expect(ushlanmaOgohi(k({ sonlar: { ...s, kafolatdan_keyin: 2 }, yopiq_obyekt_soni: 1 }))).toMatchObject({ keyin: 2, toliqEmas: true });
    expect(ushlanmaOgohi(k({ sonlar: s, yopiq_obyekt_soni: 1 }))).toMatchObject({ nuqson: 0, toliqEmas: true }); // ko'rinmagan obyekt: «yo'q» emas
    expect(ushlanmaOgohi(k({ sonlar: { ...s, eslatma_bogsiz: 2 } }))?.bogsiz).toBe(2);
  });
});
describe('shaklXatosi', () => {
  it('sanalar va majburiy maydonlar', () => {
    expect(shaklXatosi(F, k())).toBeNull(); expect(shaklXatosi({ ...F, sarlavha: 'ab' }, k())).toBe('SARLAVHA_KERAK'); expect(shaklXatosi({ ...F, topilgan: '2026-12-31' }, k())).toBe('SANA_KELAJAKDA');
    expect(shaklXatosi({ ...F, topilgan: '2026-06-29' }, k())).toBe('SANA_QABULDAN_OLDIN'); expect(shaklXatosi({ ...F, muddat: '' }, k())).toBe('MUDDAT_KERAK');
    expect(shaklXatosi({ ...F, muddat: '2026-11-30' }, k())).toBe('MUDDAT_NOTOGRI'); expect(shaklXatosi({ ...F, asos: '7' }, k())).toBe('HUJJAT_KERAK');
  });
  it('ko‘p obyektli shartnoma: obyekt tanlanadi, qabul sanasi o‘sha obyektniki', () => {
    const o = k({ qabul: null, obyektlar: [{ id: 4, nom: 'A', qabul: '2026-06-30', tugash: null }, { id: 5, nom: 'B', qabul: null, tugash: null }] });
    expect(qabulBor(o)).toBe(true); expect(shaklXatosi(F, o)).toBe('OBYEKT_KERAK'); expect(shaklXatosi({ ...F, obyekt: '5' }, o)).toBe('YAKUNIY_QABUL_YOQ'); expect(shaklXatosi({ ...F, obyekt: '4' }, o)).toBeNull();
    expect(qabulBor(k({ qabul: null, obyektlar: [] }))).toBe(false);
  });
});
