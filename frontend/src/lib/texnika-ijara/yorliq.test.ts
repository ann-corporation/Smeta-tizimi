import { describe, expect, it } from 'vitest';
import type { IjaraKun } from '../../api/t2-texnika-ijara';
import { aktTuzsaBoladi, bugun, imzosizSoni, oyBoshi, oyJamiSoat } from './yorliq';

const kun = (sana: string, soat: number, imzolandi: string | null = null): IjaraKun => ({ id: 1, sana, soat, izoh: null, yozgan_actor: 1, imzolandi, imzolagan_actor: imzolandi ? 2 : null });

describe('texnika ijarasi yordamchilari', () => {
  it('oyBoshi va bugun', () => {
    expect(oyBoshi('2026-12-15')).toBe('2026-12-01');
    expect(bugun(new Date(2026, 11, 5))).toBe('2026-12-05');
  });
  it('oy bo‘yicha imzosiz soni va jami soat (boshqa oy hisobga olinmaydi)', () => {
    const k = [kun('2026-12-01', 5, '2026-12-02T00:00:00Z'), kun('2026-12-02', 7.5), kun('2026-11-30', 9)];
    expect(imzosizSoni(k, '2026-12-01')).toBe(1);
    expect(oyJamiSoat(k, '2026-12-01')).toBe(12.5);
  });
  it('akt faqat hamma kun imzolangan bo‘lsa va kamida bitta kun bo‘lsa', () => {
    expect(aktTuzsaBoladi([], '2026-12-01')).toBe(false);
    expect(aktTuzsaBoladi([kun('2026-12-01', 5)], '2026-12-01')).toBe(false);
    expect(aktTuzsaBoladi([kun('2026-12-01', 5, 'x'), kun('2026-11-01', 5)], '2026-12-01')).toBe(true);
  });
});
