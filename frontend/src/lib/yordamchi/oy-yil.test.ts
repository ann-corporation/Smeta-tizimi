import { describe, expect, it } from 'vitest';
import { davrMatndan } from '../ombor-moslash/davr';
import { oyAjrat } from './kontekst-ajrat';
import { sozlar } from './matn';
import { niyatAniqla } from './niyat';

const YANVAR = new Date(2027, 0, 5);
const oy = (matn: string, bugun = YANVAR) => oyAjrat(matn, sozlar(matn), bugun)?.oy ?? null;

describe('yordamchi: yili aytilmagan oy (yil almashishi)', () => {
  it.each([
    ['dekabr F-2', '2026-12'], ['noyabr nakopitelniyni och', '2026-11'], ['декабрь Ф-2', '2026-12'], ['open december f2', '2026-12'],
    ['yanvar F-2', '2027-01'], ['shu oy F-2', '2027-01'], ['o‘tgan oy F-2', '2026-12'],
  ])('5-yanvarda «%s» -> %s', (matn, kutilgan) => { expect(oy(matn)).toBe(kutilgan); });

  it.each([
    ['dekabr 2027 F-2', '2027-12'], ['2025 dekabr F-2', '2025-12'], ['2027-12 F-2', '2027-12'],
    ['bu yil dekabr F-2', '2027-12'], ['o‘tgan yil dekabr F-2', '2026-12'], ['o‘tgan yil yanvar F-2', '2026-01'], ['в прошлом году январь Ф-2', '2026-01'],
  ])('aytilgan yil ustun: «%s» -> %s', (matn, kutilgan) => { expect(oy(matn)).toBe(kutilgan); });

  it('oldinga qaragan so‘rov joriy yilda qoladi', () => {
    expect(oy('fevral rejasini och')).toBe('2027-02');
    expect(oy('fevral grafik')).toBe('2027-02');
  });

  it('yil ichida o‘zgarish yo‘q; hali kelmagan oy o‘tgan yilniki', () => {
    const noyabr = new Date(2026, 10, 11);
    expect(oy('oktabr F-2', noyabr)).toBe('2026-10');
    expect(oy('noyabr F-2', noyabr)).toBe('2026-11');
    expect(oy('dekabr F-2', noyabr)).toBe('2025-12');
  });

  it('ombor hisobotidagi oy qoidasi bilan bir xil', () => {
    for (const nom of ['yanvar', 'mart', 'avgust', 'dekabr']) expect(davrMatndan(nom, '2027-01-05')?.davr.dan?.slice(0, 7)).toBe(oy(nom));
  });

  it('sahifa va F-2 taklifi ham o‘tgan dekabr bilan', () => {
    const ctx = { sahifalar: [], obyektlar: [{ id: 13, nom: 'Amfiteatr' }], bugun: YANVAR };
    expect(niyatAniqla('Amfiteatr dekabr F2 tayyorla', ctx)).toMatchObject({ tur: 'f2Qoralama', oy: '2026-12' });
  });
});
