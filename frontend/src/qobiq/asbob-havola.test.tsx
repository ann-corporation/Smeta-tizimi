import { describe, expect, it } from 'vitest';
import { ASBOB_KATALOG, asbobKalitYoli, asbobMos } from './asbobKatalog';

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
  it('«F2 import» Asboblar qidiruvida F-2 kartasini topadi va import sahifasiga olib boradi', () => {
    expect(asbobMos(top('f2'), 'f2 import', (s) => s)).toBe(true);
    expect(asbobKalitYoli(top('f2'), 'f2 import', (s) => s)).toBe('/q/a/f2');
    expect(asbobKalitYoli(top('f2'), 'f-2 akt', (s) => s)).toBeNull();
  });
});
