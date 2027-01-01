import { expect, it } from 'vitest';
import type { EstimateDoc } from '../../lib/smeta-studio/model';
import type { RoyxatQatori } from '../../lib/smeta-royxat/turlar';
import { holatEslab, holatYoz, korinishHolati, nusxalar, qoldiqYop, royxatQoldigi, yangiHolat, type RoyxatHolati } from './IshlarRoyxatiHolat';

const q = (id: string, hajm: string, over: Partial<RoyxatQatori> = {}, koef?: string) => ({ ish: { id, nom: `Ish ${hajm}`, bolim: 'Pol', ogoh: [] }, chiqarilgan: false,
  niyat: { id, tanlangan: { workId: 'w1' }, hajm: { qiymat: hajm, ifoda: hajm }, ...(koef ? { birlikOtkazish: { norma: 'КМ', koef } } : {}) }, qoshimchalar: [], ...over }) as unknown as RoyxatQatori;
const doc = (...hajm: (string | null)[]) => ({ occurrences: Object.fromEntries(hajm.map((quantity, i) => [`o${i}`, { quantity, source: { workId: 'w1' } }])) }) as unknown as EstimateDoc;

it('bir ro‘yxat ikkinchi marta qo‘shilsa, smetadagi xuddi shu norma va hajm ushlanadi', () => {
  expect([...nusxalar([q('a', '100'), q('b', '350', {}, '0.001'), q('c', '7')], doc('100', '0.35', null))]).toEqual([['a', 'SMETA'], ['b', 'SMETA']]);
  expect(nusxalar([q('a', '100', { takrorRuxsat: true }), q('b', '100', { chiqarilgan: true })], doc('100')).size).toBe(0);
  expect(korinishHolati(q('a', '100'), undefined, 'SMETA')).toBe('TASDIQ');
  expect(korinishHolati(q('a', '100'), undefined)).toBe('TAYYOR');
});
it('ro‘yxatning o‘zida bir bo‘limda takrorlangan qator so‘raladi, boshqa bo‘limdagisi yo‘q', () => {
  const b = q('b', '100'), c = q('c', '100');
  expect([...nusxalar([q('a', '100'), b, { ...c, ish: { ...c.ish, bolim: 'Tom' } }], doc())]).toEqual([['b', 'ROYXAT']]);
});
it('ro‘yxatning bir qismi smetaga o‘tib, qolgani tasdiqlanmagan bo‘lsa, qoldiq eslab turiladi', () => {
  localStorage.clear();
  const smeta = { ...doc('5'), draftId: 'd1' } as EstimateDoc, asos = yangiHolat('r.xlsx', { ishlar: [], otkazilgan: [], skanSahifalar: [], xato: null });
  const yoz = (h: Partial<RoyxatHolati>) => { holatEslab('1:d1:rev', { ...asos, ...h }); holatYoz('1:d1:rev'); return royxatQoldigi(1, smeta); };
  const qoshilgan = [{ idlar: ['o0'], qatorlar: [] }];
  // Hali hech narsa qo'shilmagan ro'yxat smetaga tegishli emas.
  expect(yoz({ qatorlar: [q('a', '1'), q('b', '2')] })).toBeNull();
  expect(yoz({ qatorlar: [q('a', '1'), q('b', '2', { chiqarilgan: true })], qoshilgan })).toEqual({ fayl: 'r.xlsx', soni: 1 });
  expect(royxatQoldigi(2, smeta)).toBeNull();
  // Qo'shilganlari bekor qilingan.
  expect(royxatQoldigi(1, { ...doc(), draftId: 'd1' } as EstimateDoc)).toBeNull();
  expect(yoz({ qatorlar: [q('b', '2', { chiqarilgan: true })], qoshilgan })).toBeNull();
  yoz({ qatorlar: [q('a', '1')], qoshilgan }); qoldiqYop(1, 'd1');
  expect(royxatQoldigi(1, smeta)).toBeNull();
});
