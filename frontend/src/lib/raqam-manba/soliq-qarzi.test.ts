import { describe, expect, it } from 'vitest';
import { menQarzman, soliqQarzi } from './tort-raqam';
import type { BuxOsvQator } from '../../api/t2-bux-hisob';

// Faqat sintetik ma'lumot.
const q = (kod: string, yopilish: number) => ({ kod, nom_uz: `H${kod}`, yopilish }) as unknown as BuxOsvQator;

describe('soliq qarzi', () => {
  it('64xx/65xx Kt qoldig‘i hisob bo‘yicha; debet qoldiq qarz emas', () => {
    const s = soliqQarzi([q('6410', -120), q('6520', -30), q('6420', 50), q('6010', -999)]);
    expect(s.royxat.map((x) => [x.kod, x.summa])).toEqual([['6410', 120], ['6520', 30]]);
    expect(s.jami).toBe(150);
    expect(menQarzman(1000, 250, s.jami)).toBe(1400);
  });
  it('yozuv yo‘q — null (0 emas)', () => {
    expect(soliqQarzi([q('6010', -1)]).jami).toBeNull();
    expect(menQarzman(null, null, null)).toBeNull();
  });
});
