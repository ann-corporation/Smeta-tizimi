import { describe, expect, it } from 'vitest';
import { TURNSTILE_OMMAVIY_KALIT, turnstileKalitTanla } from './Turnstile';

describe('turnstileKalitTanla', () => {
  it('build-time kalit bor: u ishlatiladi (istalgan hostda)', () => {
    expect(turnstileKalitTanla('0xENV', 'localhost')).toBe('0xENV');
  });
  it('kalit yo\'q, ishlab chiqarish hostlarida: ommaviy zaxira kalit', () => {
    for (const h of ['qurai.uz', 'www.qurai.uz', 'smeta-tizimi.pages.dev', 'QURAI.UZ']) expect(turnstileKalitTanla(undefined, h)).toBe(TURNSTILE_OMMAVIY_KALIT);
    expect(TURNSTILE_OMMAVIY_KALIT).toBe('0x4AAAAAAGvVw82ZcsnzvZXw');
  });
  it('preview/localhost/boshqa host: kalit yo\'q, vidjet o\'chiq', () => {
    for (const h of ['localhost', '127.0.0.1', 'abc123.smeta-tizimi.pages.dev', 'qurai.uz.evil.com', 'evil-qurai.uz', '', undefined]) expect(turnstileKalitTanla('', h)).toBe('');
  });
});
