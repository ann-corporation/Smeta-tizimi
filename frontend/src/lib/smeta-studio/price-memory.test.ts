import { expect, it } from 'vitest';
import { emptyDoc, type CatalogResource, type EstimateDoc, type RecipeSnapshot } from './model';
import { applyCommand, dispatch, historyOf, undo, type StudioCommand } from './commands';
import { calcDoc } from './calc';
import { MEMORY_EVIDENCE_PREFIX, priceMemoryCommands, withPriceMemory } from './price-memory';

const basis = { scale: '1', unitLabel: 'm3', origin: 'OBSERVED' as const, evidence: 'synthetic' };
const res = (code: string, unit = 'KG'): CatalogResource => ({ id: `res-${code}-${unit}`, code, name: `Res ${code}`, unitCode: unit, type: 'MAT' });
const line = (id: string, r: CatalogResource): RecipeSnapshot => ({ recipeId: id, status: 'EXACT', resource: r, norm: '2', candidates: [], candidateCount: 0, prices: [], priceCount: 0 });
const add = (id: string, recipe: RecipeSnapshot[]): StudioCommand => ({ type: 'ADD_OCCURRENCE', occurrenceId: id, sectionId: 's', recipe, quantity: '3', basis,
  source: { catalogRevision: 'r', workId: id, code: id, name: id, unitCode: 'M3', tableLabel: null } });
const price = (occurrenceId: string, recipeId: string, value: string): StudioCommand => ({ type: 'SET_PRICE', occurrenceId, recipeId,
  price: { value, basis: 'OPERATOR_MANUAL', evidence: 'qo‘lda', sourcePriceId: null } });

function estimate(): EstimateDoc {
  let d = applyCommand(emptyDoc('v'), { type: 'ADD_SECTION', sectionId: 's', parentId: null, name: 'S' });
  d = applyCommand(d, add('a', [line('a1', res('1')), line('a2', res('2'))]));
  return applyCommand(d, price('a', 'a1', '1000'));
}

it('a new work takes the price already chosen for the same resource (code + unit) — as ordinary SET_PRICE, one undo step', () => {
  const doc = estimate();
  const { command, applied, conflicts } = withPriceMemory(doc, add('b', [line('b1', res('1')), line('b2', res('2')), line('b3', res('1', 'T'))]), ['b'], 'x');
  expect(applied).toBe(1); expect(conflicts).toBe(0);
  const h = dispatch(historyOf(doc), command);
  expect(h.past).toHaveLength(1);
  const b = h.present.occurrences.b;
  expect(b.overrides.b1.price?.value).toBe('1000');
  expect(b.overrides.b1.price?.evidence.startsWith(MEMORY_EVIDENCE_PREFIX)).toBe(true);
  expect(b.overrides.b2).toBeUndefined();           // other resource: untouched
  expect(b.overrides.b3).toBeUndefined();           // same code, other unit: untouched
  // The money is exactly what typing the same price by hand would give.
  const manual = applyCommand(applyCommand(doc, add('b', [line('b1', res('1'))])), price('b', 'b1', '1000'));
  expect(calcDoc(h.present).occurrences.b.lines[0].amount).toBe(calcDoc(manual).occurrences.b.lines[0].amount);
  expect(undo(h).present.occurrences.b).toBeUndefined();
});

it('two different prices in the estimate for one resource: nothing is applied, the conflict is reported', () => {
  let doc = estimate();
  doc = applyCommand(doc, add('c', [line('c1', res('1'))]));
  doc = applyCommand(doc, price('c', 'c1', '1200'));
  const r = withPriceMemory(doc, add('d', [line('d1', res('1'))]), ['d'], 'x');
  expect(r.applied).toBe(0); expect(r.conflicts).toBe(1);
  expect(r.command.type).toBe('ADD_OCCURRENCE');
});

it('never overwrites a set price, a cleared price, or a substituted line', () => {
  const doc = estimate();
  let next = applyCommand(doc, add('e', [line('e1', res('1')), line('e2', res('1')), line('e3', res('1'))]));
  next = applyCommand(next, price('e', 'e1', '777'));
  next = applyCommand(next, { type: 'SET_PRICE', occurrenceId: 'e', recipeId: 'e2', price: null });
  next = applyCommand(next, { type: 'SUBSTITUTE_RESOURCE', occurrenceId: 'e', recipeId: 'e3', substitution: { resource: res('9'), reason: 'test', conversion: '1', conversionEvidence: null, normOverride: null } });
  expect(priceMemoryCommands(next, 'e').commands).toEqual([]);
});

it('works that do not exist yet or an estimate without prices give no commands', () => {
  expect(priceMemoryCommands(estimate(), 'nope').commands).toEqual([]);
  const doc = applyCommand(applyCommand(emptyDoc('v'), { type: 'ADD_SECTION', sectionId: 's', parentId: null, name: 'S' }), add('a', [line('a1', res('1'))]));
  expect(withPriceMemory(doc, add('b', [line('b1', res('1'))]), ['b'], 'x').applied).toBe(0);
});
