import { expect, it } from 'vitest';
import { hududTanlovKalit, obyektHududiStandart } from './studio-sozlama';

const known = new Set(['navoiy', 'toshkent']);
const base = { objectHudud: 'navoiy', known, chosenForDraft: false, hasPrices: false };

it('the bound object region is the default when nothing was chosen and nothing is priced yet', () => {
  expect(obyektHududiStandart(base)).toBe('navoiy');
});

it('never overrides a choice made for this draft, never re-regions a priced draft', () => {
  expect(obyektHududiStandart({ ...base, chosenForDraft: true })).toBeNull();
  expect(obyektHududiStandart({ ...base, hasPrices: true })).toBeNull();
});

it('ignores an unknown or missing object region', () => {
  expect(obyektHududiStandart({ ...base, objectHudud: 'atlantida' })).toBeNull();
  expect(obyektHududiStandart({ ...base, objectHudud: null })).toBeNull();
  expect(obyektHududiStandart({ ...base, objectHudud: undefined })).toBeNull();
});

it('the choice is remembered per draft', () => {
  expect(hududTanlovKalit('a')).not.toBe(hududTanlovKalit('b'));
});
