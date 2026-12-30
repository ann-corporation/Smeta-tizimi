/** Telefon maydoniga odam qanday yozsa ham raqam buzilmaydi: tugmalar bittadan bosiladi (niqob har bosishda ishlaydi). Raqamlar o‘ylab topilgan. */
import { describe, expect, it } from 'vitest';
import { telefonE164, telefonNiqob } from './telefon-niqob';

const yoz = (s: string, bosh = '') => [...s].reduce((q, h) => telefonNiqob(q + h), bosh);
const ochir = (q: string, n: number) => { for (let i = 0; i < n; i++) q = telefonNiqob(q.slice(0, -1)); return q; };

describe('harfma-harf yozish', () => {
  it('prefiks bittadan yozilsa raqamga aylanmaydi', () => {
    expect(['+', '+9', '+99', '+998'].map((x) => yoz(x))).toEqual(['+', '+9', '+99', '+998']);
    expect(yoz('+998 00 000 00 00')).toBe('+998 00 000 00 00');
    expect(telefonE164(yoz('+998 00 000 00 00'))).toBeNull();
    expect(yoz('+998 90 123 45 67')).toBe('+998 90 123 45 67');
    expect(telefonE164(yoz('+998901234567'))).toBe('+998901234567');
  });
  it('prefikssiz va «+» siz ham', () => {
    expect(yoz('901234567')).toBe('+998 90 123 45 67');
    expect(yoz('998901234567')).toBe('+998 90 123 45 67');
    expect(yoz('998 90 123 45 67')).toBe('+998 90 123 45 67');
  });
  it('+998 99 8xx xx xx — haqiqiy raqam, har yo‘l bilan saqlanadi', () => {
    for (const s of ['+998 99 812 34 56', '998123456', '998998123456', '+998998123456']) expect(telefonE164(yoz(s))).toBe('+998998123456');
    /* To‘liq raqamdan keyingi ortiqcha xona raqamni jim o‘zgartirmaydi: ko‘rinib turadi va qabul qilinmaydi. */
    expect(telefonE164(yoz('7', '+998 99 812 34 56'))).toBeNull(); expect(ochir(yoz('7', '+998 99 812 34 56'), 1)).toBe('+998 99 812 34 56');
  });
  it('nusxa qo‘yish', () => {
    expect(telefonNiqob('+998901234567')).toBe('+998 90 123 45 67');
    expect(telefonNiqob(' (90) 123-45-67 ')).toBe('+998 90 123 45 67');
    expect(telefonNiqob('+998' + '+998 90 123 45 67')).toBe('+998 90 123 45 67');
  });
  it('orqaga o‘chirish maydonni bo‘shatadi', () => {
    expect(ochir(yoz('901234567'), 9 + 4)).toBe('');
    expect(ochir(yoz('+998 9'), 1)).toBe('');
    expect(ochir(yoz('+998'), 4)).toBe('');
  });
});

describe('E.164', () => {
  it.each(['+998 00 000 00 00', '+998 10 123 45 67', '+998 90 123 45 6', '+998 90 123 45 67 8', '+', '+998', '000000000'])('%s — rad', (s) => expect(telefonE164(s)).toBeNull());
});
