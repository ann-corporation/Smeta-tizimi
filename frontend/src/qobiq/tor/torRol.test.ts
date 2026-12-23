import { describe, expect, it } from 'vitest';
import { TOR_HAYDOVCHI as Q, torHolat, torKorinadi, torTab, torYol } from './torRol';

const bosh = { turi: 'shaxsiy', obyektlar: 0, azolar: 1 };
describe('Tor rol ta’rifi (Android TorRol.kt bilan bir xil tablar)', () => {
  it('tablar: Yuklar · Reys · Daromad · Men', () => {
    expect(Q.tablar.map((x) => x.nom)).toEqual(['Yuklar', 'Reys', 'Daromad', 'Men']);
    expect(Q.tablar.map((x) => x.kod)).toEqual(['yuklar', 'reys', 'daromad', 'men']); expect(Q.nom).toBe('Haydovchi rejimi');
  });
  it('holat: bo‘sh shaxsiy joy ikkinchi ish emas; kompaniya, obyekt yoki noma’lum son — boshqa ish', () => {
    expect(torHolat(false, [], true)).toBe('FAQAT'); expect(torHolat(false, [bosh], true)).toBe('FAQAT');
    expect(torHolat(false, [bosh], false)).toBe('YOQ'); expect(torHolat(true, [], true)).toBe('ARALASH');
    expect(torHolat(false, [bosh, { turi: 'tashkilot', obyektlar: 0, azolar: 3 }], true)).toBe('ARALASH');
    expect(torHolat(false, [{ ...bosh, obyektlar: 2 }], true)).toBe('ARALASH'); expect(torHolat(false, [{ ...bosh, obyektlar: null }], true)).toBe('ARALASH');
  });
  it('tanlov: yagona ish — o‘zi ochiladi; boshqa ishi bor — faqat o‘zi yoqsa', () => {
    expect(torKorinadi('FAQAT', null)).toBe(true); expect(torKorinadi('FAQAT', 'toliq')).toBe(false);
    expect(torKorinadi('ARALASH', null)).toBe(false); expect(torKorinadi('ARALASH', 'tor')).toBe(true); expect(torKorinadi('YOQ', 'tor')).toBe(false);
  });
  it('yo‘llar: qurilish sahifalari begona, kirish nuqtalari Yuklarga, /q/a/ havolasi o‘z sahifasiga', () => {
    for (const p of ['/admin/obyektlar', '/admin/holat/5', '/admin/kompaniya', '/admin/moliya', '/q/asboblar', '/q/a/f2', '/admin/haydovchilar']) expect(torYol(Q, p), p).toEqual({ tur: 'begona' });
    for (const p of ['/admin', '/admin/', '/q', '/admin/yuk-birjasi', '/q/a/yuk-birjasi']) expect(torYol(Q, p), p).toEqual({ tur: 'yonalt', yol: '/admin/haydovchi' });
    expect(torYol(Q, '/admin/haydovchi')).toEqual({ tur: 'ochiq' }); expect(torYol(Q, '/q/a/yuk-reys', '?bron=5')).toEqual({ tur: 'yonalt', yol: '/admin/yuk-reys?bron=5' });
    expect(torYol(Q, '/q/men')).toEqual({ tur: 'yonalt', yol: '/admin/haydovchi?tab=men' });
  });
  it('joriy tab manzildan', () => {
    expect(torTab(Q, '/admin/haydovchi', '')?.kod).toBe('yuklar'); expect(torTab(Q, '/admin/haydovchi', '?tab=daromad')?.kod).toBe('daromad');
    expect(torTab(Q, '/admin/haydovchi', '?tab=xyz')?.kod).toBe('yuklar'); expect(torTab(Q, '/admin/akkaunt', '')).toBeNull();
  });
});
