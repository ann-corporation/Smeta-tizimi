import { describe, expect, it } from 'vitest';
import { balansMatni, balansSoni, shaxsiyIshJoyi } from './balans';
import { OYNA_YOL_XABARI, xabardanQobiqYol } from './oynaXabar';

/* t2_men_v1 superadmin uchun: context_kompaniyalar'da BARCHA ish joylari (nom bo'yicha), boshqalarniki membership_role=null. */
const SUPERADMIN_ROYXAT = [
  { id: 729, turi: 'shaxsiy' as const, azo: false },
  { id: 123, turi: 'tashkilot' as const, azo: true },
  { id: 733, turi: 'shaxsiy' as const, azo: true },
  { id: 741, turi: 'shaxsiy' as const, azo: false },
];

describe('Qobiq hisoblari', () => {
  it('«Men» — faqat o‘z shaxsiy ish joyi (boshqalarniki emas)', () => {
    expect(shaxsiyIshJoyi(SUPERADMIN_ROYXAT)?.id).toBe(733);
    expect(shaxsiyIshJoyi([{ id: 1, turi: 'tashkilot' }])).toBeNull();
    expect(shaxsiyIshJoyi([{ id: 5, turi: 'shaxsiy' }])?.id).toBe(5); // azo belgisi yo'q (oddiy foydalanuvchi) — o'zinikidir
  });

  it('server balansi: numeric matn («839782.00») ham son ham ishlaydi', () => {
    expect(balansSoni('839782.00')).toBe(839782);
    expect(balansSoni(120)).toBe(120);
    expect(balansSoni(null)).toBeNull();
    expect(balansSoni(undefined)).toBeNull();
    expect(balansSoni('x')).toBeNull();
  });

  it('ingichka probel bilan: 839 782', () => {
    expect(balansMatni(839782)).toBe('839\u2009782');
    expect(balansMatni(0)).toBe('0');
    expect(balansMatni(120)).toBe('120');
    expect(balansMatni(1234567)).toBe('1\u2009234\u2009567');
    expect(balansMatni(null)).toBe('—');
  });
});

describe('Oyna -> ota xabari', () => {
  const o = 'https://qurai.uz';
  it('o‘z origin va /admin yo‘li -> /q/a/…', () => {
    expect(xabardanQobiqYol({ tur: OYNA_YOL_XABARI, yol: '/admin/tokenlar?x=1' }, o, o)).toBe('/q/a/tokenlar?x=1');
    expect(xabardanQobiqYol({ tur: OYNA_YOL_XABARI, yol: '/admin/holat/12' }, o, o)).toBe('/q/a/holat/12');
  });
  it('begona origin, boshqa tur, /admin tashqarisi va «..» rad', () => {
    expect(xabardanQobiqYol({ tur: OYNA_YOL_XABARI, yol: '/admin/tokenlar' }, 'https://evil.example', o)).toBeNull();
    expect(xabardanQobiqYol({ tur: 'boshqa', yol: '/admin/tokenlar' }, o, o)).toBeNull();
    expect(xabardanQobiqYol({ tur: OYNA_YOL_XABARI, yol: '/login' }, o, o)).toBeNull();
    expect(xabardanQobiqYol({ tur: OYNA_YOL_XABARI, yol: '/admin/../x' }, o, o)).toBeNull();
    expect(xabardanQobiqYol('matn', o, o)).toBeNull();
  });
});
