import { describe, expect, it } from 'vitest';
import { limitTugadiMatni, tiklanishMatni } from './t2-obuna';
import { tokenXato } from './t2-token';

describe('LIMIT_TUGADI xabari', () => {
  const bugun = new Date(); bugun.setHours(14, 30, 0, 0);

  it('5 soatlik oyna: aniq matn tiklanish vaqti bilan (tokenXato orqali)', () => {
    expect(tokenXato({ code: 'LIMIT_TUGADI', tiklanadi: bugun.toISOString(), oyna: '5soat' }))
      .toBe('5 soatlik limit tugadi — 14:30 da tiklanadi. Ortiqcha uchun balansdan yechishni yoqing yoki token sotib oling.');
  });

  it('haftalik oyna: «Haftalik limit tugadi — {sana} da tiklanadi…»', () => {
    const keyin = new Date(); keyin.setDate(keyin.getDate() + 3); keyin.setHours(12, 0, 0, 0);
    expect(tokenXato({ code: 'LIMIT_TUGADI', tiklanadi: keyin.toISOString(), oyna: 'hafta' }))
      .toMatch(/^Haftalik limit tugadi — \d{1,2}-[a-z]{3} da tiklanadi\. Ortiqcha uchun balansdan yechishni yoqing yoki token sotib oling\.$/);
  });

  it('tiklanish vaqti noma’lum bo‘lsa vaqt uydirilmaydi; TOKEN_YETMAYDI xabari o‘zgarmagan', () => {
    expect(limitTugadiMatni({ oyna: '5soat' })).toBe('5 soatlik limit tugadi. Ortiqcha uchun balansdan yechishni yoqing yoki token sotib oling.');
    expect(tiklanishMatni(null)).toBe('');
    expect(tokenXato({ code: 'TOKEN_YETMAYDI', kerak: 5, balans: 1 })).toMatch(/Token yetmaydi/);
  });
});
