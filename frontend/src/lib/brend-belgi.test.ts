import { describe, expect, it } from 'vitest';
import { belgiHavola, belgiliMatn } from './brend-belgi';

describe('chiquvchi QURAI belgisi', () => {
  it('havolada faqat manba turi — id, nom yoki shaxsiy ma’lumot yo‘q', () => {
    expect(belgiHavola('hujjat')).toBe('https://qurai.uz/?ref=belgi-hujjat');
    expect(belgiHavola('ulashish')).toBe('https://qurai.uz/?ref=belgi-ulashish');
  });

  it('xabar matni o‘zgarmaydi, belgi alohida qatorda va ikkinchi to‘liq havola qo‘shilmaydi', () => {
    const m = belgiliMatn('Taklif: https://qurai.uz/taklif/abc');
    expect(m).toBe('Taklif: https://qurai.uz/taklif/abc\n\nQURAI — qurilishni boshqarish tizimi · qurai.uz');
    expect(m.match(/https:/g)).toHaveLength(1);
  });
});
