import { expect, it } from 'vitest';
import type { EstimateDoc } from '../../lib/smeta-studio/model';
import type { RoyxatQatori } from '../../lib/smeta-royxat/turlar';
import { korinishHolati, nusxalar } from './IshlarRoyxatiHolat';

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
