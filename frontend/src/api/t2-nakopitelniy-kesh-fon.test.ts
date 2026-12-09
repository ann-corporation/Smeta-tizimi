import { describe, expect, it } from 'vitest';
import { eskirganYorliq, NAKOPITELNIY_HISOBLANMOQDA } from './t2-nakopitelniy';

describe('nakopitelniy fon hisob yorlig\'i', () => {
  it('eskirgan nusxa: "yangilanmoqda · HH:MM" (mahalliy vaqt)', () => {
    const d = new Date(2026, 11, 9, 7, 5);
    expect(eskirganYorliq(d.toISOString())).toBe('yangilanmoqda · 07:05');
  });
  it('vaqt noma\'lum yoki buzuq bo\'lsa faqat matn', () => {
    expect(eskirganYorliq('')).toBe('yangilanmoqda');
    expect(eskirganYorliq('nonsense')).toBe('yangilanmoqda');
    expect(eskirganYorliq(null)).toBe('yangilanmoqda');
  });
  it('hisoblanmoqda kodi barqaror', () => { expect(NAKOPITELNIY_HISOBLANMOQDA).toBe('HISOBLANMOQDA'); });
});
