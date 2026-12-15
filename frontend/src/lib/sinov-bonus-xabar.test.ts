import { describe, expect, it } from 'vitest';
import { bonusKorinish, xushKelibsizMatni } from './sinov-bonus-xabar';
import type { TelefonHolat } from '../api/telefon-tasdiq';

const h = (o: Partial<TelefonHolat>): TelefonHolat => ({ yoqilgan: false, telegramYoqilgan: false, telefon_tasdiqlangan: false, bonus: 'kutmoqda', miqdor: 1000, ...o });

describe('xushKelibsizMatni: «sovg\'a» faqat haqiqatan berilgan bonusga', () => {
  it('berilgan: sovg\'a deyiladi', () => {
    expect(xushKelibsizMatni(h({ bonus: 'berilgan' }))).toMatch(/1[\s  ]?000 token sovg‘a/);
  });
  it('ushlangan (telefon kerak): sovg\'a DEMAYDI, keyingi qadam aytiladi', () => {
    for (const x of [h({ bonus: 'kutmoqda' }), h({ bonus: 'keyin', telefon_tasdiqlangan: false })]) {
      const s = xushKelibsizMatni(x);
      expect(s).not.toMatch(/sovg‘a/);
      expect(s).toMatch(/telefonni tasdiqlang/);
    }
  });
  it('rad / yo\'q / holat noma\'lum (null): hech qanday token va\'dasi yo\'q', () => {
    for (const x of [h({ bonus: 'rad' }), h({ bonus: 'yoq' }), h({ bonus: 'keyin', telefon_tasdiqlangan: true }), null]) {
      expect(xushKelibsizMatni(x)).not.toMatch(/token/);
    }
  });
  it('ko\'rinish: kutmoqda faqat tasdiqlanmagan telefon bilan', () => {
    expect(bonusKorinish(h({ bonus: 'keyin', telefon_tasdiqlangan: true }))).toBe('yoq');
    expect(bonusKorinish(h({ bonus: 'berildi' }))).toBe('berilgan');
    expect(bonusKorinish(null)).toBe('yoq');
  });
});
