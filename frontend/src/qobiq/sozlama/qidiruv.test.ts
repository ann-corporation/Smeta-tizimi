import { describe, expect, it } from 'vitest';
import { sozlamaBandlari } from './qidiruv';
import type { SozlamaKontekst } from './ruxsat';

const oddiy: SozlamaKontekst = { superadmin: false, joriyId: 5, turi: 'tashkilot', isDirector: false, permissions: [] };

describe('Ctrl+K: sozlama bo‘limlari', () => {
  it('oddiy a‘zo faqat Men bo‘limlarini ko‘radi (Kompaniya/Pult yo‘q), Maxfiylik va Mening xizmatlarim shu yerda', () => {
    const k = sozlamaBandlari(oddiy).map((b) => b.kalit);
    expect(k.every((x) => x.startsWith('men.'))).toBe(true);
    expect(k).toContain('men.maxfiylik');
    expect(k).toContain('men.xizmatlar');
  });
  it('ruxsati bor a‘zo Kompaniya bo‘limini, superadmin Pultni ham ko‘radi', () => {
    const a = sozlamaBandlari({ ...oddiy, permissions: ['company.member.manage'] }).map((b) => b.kalit);
    expect(a).toContain('kompaniya.azolar');
    expect(a).not.toContain('kompaniya.rekvizit');
    expect(a.some((x) => x.startsWith('pult.'))).toBe(false);
    expect(sozlamaBandlari({ ...oddiy, superadmin: true }).some((b) => b.kalit.startsWith('pult.'))).toBe(true);
  });
  it('yo‘l qatlam yo‘li + kod', () => {
    expect(sozlamaBandlari(oddiy).find((b) => b.kalit === 'men.maxfiylik')?.yol).toBe('/q/men/maxfiylik');
  });
});
