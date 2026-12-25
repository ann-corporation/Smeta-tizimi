/** Jonli sinov shikoyatlari: ish joyi guruhlari, xatoli qidiruv, «Smeta versiyalari» o'z bo'limiga ochilishi, asbob ichidagi qulf. */
import { describe, expect, it } from 'vitest';
import { korinadiganlar } from '../umumiy/kontekst/sinovFiltr';
import { ishJoyiGuruhlari, qidiruvNatijasi } from './QobiqUstBar';
import { noaniqBall } from './noaniqQidiruv';
import { asbobKatalogi } from './asbobKatalog';
import { nativKalit } from './nativ/nativReestr';

const SUPER = { superadmin: true, rol: 'superadmin' } as const;
const j = (id: number, nom: string, turi: string, azo?: boolean) => ({ id, nom, turi, azo });

describe('ish joyi tanlagichi', () => {
  const l = [j(1, 'Shaxsiy — Begona', 'shaxsiy', false), j(2, 'Shaxsiy — Men', 'shaxsiy', true), j(3, 'Qurilish MChJ', 'tashkilot'), j(4, 'SINOV — A', 'tashkilot')];
  it('sukutda faqat o‘z shaxsiy joyi; boshqalarniki va sinov yashirin', () => {
    expect(korinadiganlar(l, {}).korinadi.map((x) => x.id)).toEqual([2, 3]);
  });
  it('guruhlar: Mening / Tashkilotlar / Sinov / Boshqa shaxsiy', () => {
    expect(ishJoyiGuruhlari(l).map((g) => [g.nom, g.joylar.map((x) => x.id)])).toEqual([['Mening', [2]], ['Tashkilotlar', [3]], ['Sinov', [4]], ['Boshqa shaxsiy', [1]]]);
  });
});

describe('xatoli qidiruv', () => {
  const obyektlar = [{ id: 1, nom: 'Амфитеатр Навоий' }, { id: 2, nom: 'Maktab binosi' }];
  it('harf xatosi bilan ham topiladi va taxminiy deb belgilanadi', () => {
    const n = qidiruvNatijasi('Amfitatr navoy', obyektlar, SUPER);
    expect(n.taxminiy).toBe(true);
    expect(n.obyektlar.map((o) => o.id)).toEqual([1]);
  });
  it('mutlaqo boshqa so‘z mos kelmaydi', () => {
    expect(noaniqBall('qwertyzz', 'Maktab binosi')).toBeNull();
    expect(qidiruvNatijasi('qwertyzz', obyektlar, SUPER).obyektlar).toEqual([]);
  });
});

describe('asboblar', () => {
  const a = asbobKatalogi(SUPER).flatMap((g) => g.asboblar);
  const yol = (kod: string) => a.find((x) => x.kod === kod)?.sahifa?.qobiqYol;
  it('smeta va fakt, zamena, versiyalar — uch xil manzil', () => {
    expect(new Set([yol('smeta-fakt'), yol('zamena'), yol('versiya')]).size).toBe(3);
    expect(yol('versiya')).toContain('panel=versiya');
  });
  it('Qurilish maydoni iframesiz ochiladi', () => {
    expect(nativKalit('/admin/maydon?tab=bugun')).toBe('maydon');
  });
});
