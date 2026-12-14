import { describe, expect, it } from 'vitest';
import { pnlHisoblanmoqdami, tenglikHolat, tenglikHolatNom, type KompaniyaPnlJavob } from './kompaniya-pnl';

describe('kompaniya-pnl', () => {
  it('tenglik holati: 0 farq = mos, null = mos emas-qilib ko‘rsatilmaydi, sinxronlanmagan ustun', () => {
    expect(tenglikHolat(0)).toBe('mos');
    expect(tenglikHolat(null)).toBe('mos');
    expect(tenglikHolat(80)).toBe('farq');
    expect(tenglikHolat(-0.01)).toBe('farq');
    expect(tenglikHolat(100, 1)).toBe('sinxronlanmagan');
    expect(tenglikHolatNom('mos')).toContain('Mos');
  });
  it('hisoblanmoqda javobi ajratiladi', () => {
    const a: KompaniyaPnlJavob = { ok: true, hisoblanmoqda: true, qayta_urinish_soniya: 30 };
    expect(pnlHisoblanmoqdami(a)).toBe(true);
  });
});