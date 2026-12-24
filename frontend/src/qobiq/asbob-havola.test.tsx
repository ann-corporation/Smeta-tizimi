import { describe, expect, it } from 'vitest';
import { ASBOB_KATALOG, asbobMos } from './asbobKatalog';
import { qidiruvNatijasi } from './QobiqUstBar';

const top = (kod: string) => ASBOB_KATALOG.asboblar.find((a) => a.kod === kod)!;

describe('asbob kartalari o‘z ekraniga boradi', () => {
  it('bir sahifaga tushadigan kartalar turli bo‘limga havola qiladi', () => {
    const yollar = ASBOB_KATALOG.asboblar.filter((a) => !a.keyin && a.sahifalar.length).map((a) => `${a.sahifalar[0]}?${a.sorov ?? ''}`);
    expect(new Set(yollar).size).toBe(yollar.length);
  });
  it('Akt-sverka buxgalteriya sverkasini ochadi', () => {
    expect(top('sverka').sahifalar).toEqual(['buxgalteriya', 'solishtiruv']);
    expect(top('sverka').sorov).toBe('bolim=sverka');
  });
  it('«F2 import» F-2 aktni topadi', () => {
    expect(asbobMos(top('f2'), 'f2 import', (s) => s)).toBe(true);
    const nk = { superadmin: true, rol: 'superadmin' };
    expect(qidiruvNatijasi('F2 import', [], nk).asboblar.map((a) => a.nom)).toContain('F-2 akt');
  });
});
