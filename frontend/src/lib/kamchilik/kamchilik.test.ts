import { describe, expect, it } from 'vitest';
import { apiXatoTozala, halqa, sirTozala, yolTozala } from './tozala';
import { izniTozala, oxshashlik, takrorTop, triageAjrat, triageMatni, tuzatildiXabari } from '../../../functions/_shared/kamchilik';
import { niyatAniqla } from '../yordamchi/niyat';

const JWT = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTYifQ.abcdefghijk';

describe('tozalash (PII va sir)', () => {
  it('token, JWT, email, telefon, uzun raqam yashiriladi', () => {
    const s = sirTozala(`Bearer ${JWT} a.b@mail.uz +998 90 123 45 67 summa 12 345 678 sb_abcdefghijklmnop`);
    expect(s).not.toMatch(/eyJ|@mail|998 90|12 345|sb_abc/);
    expect(s).toContain('[token]'); expect(s).toContain('[email]'); expect(s).toContain('[tel]');
  });
  it('URL: query/hash yo\'q, id bo\'laklar :id', () => {
    expect(yolTozala('https://x.uz/admin/obyekt/123/f2?token=SECRET#a')).toBe('/admin/obyekt/:id/f2');
    expect(yolTozala('/api/sb?x=1')).toBe('/api/sb');
  });
  it('API xatosi: faqat usul+yo\'l+status', () => {
    expect(apiXatoTozala('post', '/api/sb-yoz?apikey=SECRET', 500, 3)).toEqual({ m: 'POST', yol: '/api/sb-yoz', s: 500, ago: 3 });
  });
  it('halqa oxirgi N ta', () => { const h = halqa<number>(3); [1, 2, 3, 4, 5].forEach((x) => h.push(x)); expect(h.ol()).toEqual([3, 4, 5]); });
});

describe('server: iz qayta tozalanadi', () => {
  it('hajm cheklanadi va sirlar tushmaydi', () => {
    const iz = izniTozala({ sahifa: '/admin/f2?token=SECRET', versiya: 'index-1.js', qurilma: { brauzer: 'Chrome', os: 'Windows', x: 'bad' },
      harakatlar: Array.from({ length: 50 }, (_, i) => ({ t: 'bosish', yol: `/a/${i}`, belgi: JWT, ago: i })),
      xatolar: Array.from({ length: 30 }, () => ({ xabar: `err ${JWT}` })), api_xatolar: [{ m: 'GET', yol: '/api/x?k=1', s: 502, body: 'SECRET' }] });
    expect(iz.harakatlar).toHaveLength(20); expect(iz.xatolar).toHaveLength(10);
    expect(JSON.stringify(iz)).not.toMatch(/eyJ|SECRET/);
    expect(iz.api_xatolar[0]).toEqual({ m: 'GET', yol: '/api/x', s: 502, ago: 0 });
    expect(iz.qurilma).not.toHaveProperty('x');
  });
});

describe('AI triage yordamchilari', () => {
  it('javob tekshiruvi', () => {
    expect(triageAjrat({ tur: 'bug', ogirlik: 'yuqori', modul: 'f2', qadamlar: '1. ...', javob: 'Qayd etildi, rahmat.' })?.ogirlik).toBe('yuqori');
    expect(triageAjrat({ tur: 'xx', ogirlik: 'yuqori', modul: 'f2', qadamlar: '', javob: 'Qayd etildi' })).toBeNull();
    expect(triageAjrat({ tur: 'bug', ogirlik: 'kritik', modul: 'DROP TABLE', qadamlar: '', javob: 'Qayd etildi' })).toBeNull();
  });
  it('triage kirishida sir yo\'q', () => { expect(triageMatni({ matn: `xato ${JWT}` })).not.toMatch(/eyJ/); });
  it('takror: o\'xshash matn topiladi, boshqasi yo\'q', () => {
    const n = [{ id: 5, matn: 'Hisobot ochilmayapti F2 sahifasida xato chiqadi' }, { id: 6, matn: 'Ombor qoldig\'i noto\'g\'ri ko\'rinadi' }];
    expect(takrorTop('F2 sahifasida hisobot ochilmayapti, xato chiqadi', n)).toBe(5);
    expect(takrorTop('Tugma rangi yoqmadi', n)).toBeNull();
    expect(oxshashlik('', 'abc')).toBe(0);
  });
  it('tuzatildi xabari', () => { expect(tuzatildiXabari('Hisobot', 7)).toContain('7 token'); expect(tuzatildiXabari('Hisobot', 0)).not.toContain('Mukofot'); });
});

describe('Jarvis: «xato bor…» kamchilik oynasini ochadi', () => {
  const ctx = { sahifalar: [], obyektlar: [], joriyObyekt: null, sahifaAmallar: [] } as never;
  it('niyat', () => {
    expect(niyatAniqla('xato bor: hisobot ochilmayapti', ctx)).toMatchObject({ tur: 'kamchilik' });
    expect(niyatAniqla('Ishlamayapti F2', ctx)).toMatchObject({ tur: 'kamchilik' });
    expect(niyatAniqla('yordam', ctx).tur).toBe('yordam');
  });
});
