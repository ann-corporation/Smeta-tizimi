import { expect, it } from 'vitest';
import { loadQuickUsage, quickSuggest, rememberQuickUse, type QuickCatalog } from './quick-entry';
import type { NormWork } from '../catalog-extraction/norm-catalog';

const work = (id: string, code: string, name: string): NormWork => ({ id, code, name, collection: null, section: null, subsection: null, tableCode: null, unitCode: 'M3' });
function catalog(works: NormWork[]): QuickCatalog & { calls: number } {
  const c = { calls: 0, allWorks: () => works, search: (q: string) => { c.calls++; const k = q.toLowerCase(); const rows = works.filter(w => (w.name ?? '').toLowerCase().includes(k)); return { rows: rows.slice(0, 25), total: rows.length }; } };
  return c;
}
const works = [work('1', 'E8-1-1', 'Beton'), work('2', 'E8-1-2', 'Beton armatura'), work('3', 'E8-1-10', 'Temir'), work('4', 'С1-5', 'Kirill shifr'), work('5', 'X', 'dup a'), work('6', 'X', 'dup b')];

it('exact code adds at once; Cyrillic/Latin lookalikes are equal', () => {
  const c = catalog(works);
  expect(quickSuggest(c, 'e8-1-1').exact?.id).toBe('1');
  expect(quickSuggest(c, 'С1-5').exact?.id).toBe('4');
  expect(quickSuggest(c, 'C1-5').exact?.id).toBe('4');
});
it('prefix codes are suggested but not auto-added; ambiguous code has no exact', () => {
  const r = quickSuggest(catalog(works), 'E8-1');
  expect(r.exact).toBeNull();
  expect(r.rows.map(w => w.id)).toEqual(expect.arrayContaining(['1', '2', '3']));
  expect(quickSuggest(catalog(works), 'x').exact).toBeNull();
});
it('words fall back to catalogue search and the list is capped at 8', () => {
  const many = Array.from({ length: 40 }, (_, i) => work(`m${i}`, `Z${i}`, 'Plita'));
  const r = quickSuggest(catalog(many), 'plita');
  expect(r.rows).toHaveLength(8);
  expect(quickSuggest(catalog(many), '  ').rows).toEqual([]);
});

it('used works come first among prefix matches; empty query offers the most used works', () => {
  const c = catalog(works);
  expect(quickSuggest(c, 'E8-1', 8, { '3': 5 }).rows[0].id).toBe('3');
  expect(quickSuggest(c, '', 8, { '2': 9, '1': 2 }).rows.map(w => w.id)).toEqual(['2', '1']);
  expect(quickSuggest(c, '').rows).toEqual([]);
  const store = new Map<string, string>();
  const st = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } };
  rememberQuickUse(7, 'a', st); rememberQuickUse(7, 'a', st);
  expect(loadQuickUsage(7, st)).toEqual({ a: 2 });
  expect(loadQuickUsage(8, st)).toEqual({});
});
