/** Eski /admin manzillari yangi ko'rinishga yo'qolmasdan o'tadi (egasi 25.12). */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TAXALLUSLAR, taxallusYoli, yangiManzil } from './yangiYol';
import { NATIV_ASBOBLAR, nativKalit } from './nativ/nativReestr';

const app = readFileSync('src/App.tsx', 'utf8');
const adminBlok = app.slice(app.indexOf('<Route path="/admin" element'), app.indexOf('<Route path="/q" element'));
/* App.tsx dagi /admin ning barcha nisbiy yo'llari (test/ ichidagilari bilan). */
const yollar = (() => {
  const testBosh = adminBlok.indexOf('<Route path="test" element');
  const testOxir = adminBlok.indexOf('</Route>', testBosh);
  const ol = (s: string) => [...s.matchAll(/<Route\s+path="([^"]+)"/g)].map((m) => m[1]);
  const tashqi = ol(adminBlok.slice(0, testBosh) + adminBlok.slice(testOxir)).filter((p) => p !== '/admin' && p !== '*');
  return [...tashqi, 'test', ...ol(adminBlok.slice(testBosh, testOxir)).filter((p) => p !== 'test').map((p) => `test/${p}`)];
})();
const toldir = (p: string) => p.replace(/:\w+/g, '7');

describe('yangiManzil', () => {
  it('indeks, suhbatlar va oddiy sahifa: qidiruv va hash saqlanadi', () => {
    expect(yangiManzil('/admin')).toBe('/q');
    expect(yangiManzil('/admin/', '?a=1', '#tt=xyz')).toBe('/q?a=1#tt=xyz');
    expect(yangiManzil('/admin/suhbatlar', '?xat=4')).toBe('/q/suhbat?xat=4');
    expect(yangiManzil('/admin/holat/12', '?loyiha=3', '#slichitelniy')).toBe('/q/a/holat/12?loyiha=3#slichitelniy');
    expect(yangiManzil('/admin/nazorat/jurnal/')).toBe('/q/a/nazorat/jurnal');
  });

  it('taxalluslar asl sahifaga, parametrlari bilan', () => {
    expect(yangiManzil('/admin/aloqalar')).toBe('/q/a/kontragentlar?tab=aloqa');
    expect(yangiManzil('/admin/yuk-chaqirish', '?obyekt=5')).toBe('/q/a/yuk-birjasi?obyekt=5&chaqirish=1');
    expect(yangiManzil('/admin/hujjat-maydoni', '?document_id=9')).toBe('/q/a/documents?document_id=9');
    expect(yangiManzil('/admin/shartnomalar')).toBe('/q/a/shartnoma-liniya');
    expect(taxallusYoli('moliya', '')).toBeNull();
  });

  it('App.tsx dagi HAR BIR /admin yo\'li qobiq ichida o\'z sahifasini chizadi (iframe zaxirasiga tushmaydi)', () => {
    expect(yollar.length).toBeGreaterThan(120);
    const yoqolgan = yollar.filter((p) => {
      const yangi = yangiManzil(`/admin/${toldir(p)}`).split('?')[0];
      return yangi !== '/q/suhbat' && !nativKalit(yangi.replace('/q/a/', '/admin/'));
    });
    expect(yoqolgan).toEqual([]);
  });

  it('ro\'yxatdagi har bir native asbobning komponenti bor (aks holda sahifa qulaydi)', () => {
    const manba = readFileSync('src/qobiq/nativ/NativOyna.tsx', 'utf8');
    expect(NATIV_ASBOBLAR.map((a) => a.kalit).filter((k) => !manba.includes(`'${k}': () => import(`))).toEqual([]);
  });

  it('taxallus boshqa taxallusga yo\'naltirmaydi (aylanish yo\'q)', () => {
    for (const [eski, t] of TAXALLUSLAR) expect(TAXALLUSLAR.has(t.yol), `${eski} -> ${t.yol}`).toBe(false);
  });
});
