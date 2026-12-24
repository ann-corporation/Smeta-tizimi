import { describe, expect, it } from 'vitest';
import { birlikKanonik, matnAjrat } from './matn-ajrat';

describe('matnAjrat — butun gap material nomiga aylanmaydi', () => {
  it('nom, miqdor va birlik ajraladi; markasi nomda qoladi', () => {
    expect(matnAjrat('sement M400 0.5 tonna keldi')).toEqual({ nomi: 'sement M400', miqdor: '0.5', birligi: 'tonna' });
    expect(matnAjrat('10 qop sement')).toEqual({ nomi: 'sement', miqdor: '10', birligi: 'qop' });
    expect(matnAjrat('armatura 12mm 2,5t')).toEqual({ nomi: 'armatura 12mm', miqdor: '2.5', birligi: 'tonna' });
  });
  it('miqdori yo‘q matn o‘zgarmaydi', () => {
    expect(matnAjrat('Sement M400')).toEqual({ nomi: 'Sement M400', miqdor: '', birligi: '' });
  });
  it('birlik sinonimlari bitta nomga keltiriladi, miqdor aylantirilmaydi', () => {
    expect(birlikKanonik('мешок')).toBe('qop');
    expect(birlikKanonik('тонна')).toBe('tonna');
  });
});
