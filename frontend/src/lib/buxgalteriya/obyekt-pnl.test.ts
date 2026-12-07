import { describe, expect, it } from 'vitest';
import { pnlFoydaSinf, pnlKatNom, pnlMatKat, pnlSababNom } from './obyekt-pnl';

describe('Obyekt foyda/zarar yordamchilari (S4)', () => {
  it('har sabab va element uchun matn bor, noma‘lum kod o‘zini qaytaradi', () => {
    for (const s of ['daromad_yoq', 'xarajat_2010_yoq', 'A_yoq', 'B_yoq', 'narxsiz', 'ustama_taqsimlanmagan']) expect(pnlSababNom(s)).not.toBe(s);
    for (const k of ['ЧЕЛ', 'МАШ', 'МАТ', 'ОБ', 'SUB', 'OTK', 'NAK', 'NOMALUM']) expect(pnlKatNom(k)).not.toBe(k);
    expect(pnlSababNom('YANGI')).toBe('YANGI'); expect(pnlKatNom('YANGI')).toBe('YANGI');
  });
  it('foyda rangi: noma‘lum 0 deb olinmaydi (alohida rang)', () => {
    expect(pnlFoydaSinf(null)).toBe('text-text-mute');
    expect(pnlFoydaSinf(undefined)).toBe('text-text-mute');
    expect(pnlFoydaSinf(0)).not.toBe(pnlFoydaSinf(null));
    expect(pnlFoydaSinf(10)).not.toBe(pnlFoydaSinf(-10));
  });
  it('faqat МАТ MAT sverkaga yo‘naltiriladi', () => {
    expect(pnlMatKat('МАТ')).toBe(true);
    expect(pnlMatKat('ЧЕЛ')).toBe(false);
  });
});
