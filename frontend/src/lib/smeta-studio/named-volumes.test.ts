import { expect, it } from 'vitest';
import { emptyDoc, type EstimateDoc } from './model';
import { applyCommand, dispatch, historyOf, undo } from './commands';
import { calcDoc } from './calc';
import { parseQuantityInput } from './quantity-input';
import { checkVolumes, evalWithNames, refersToVolume, resolveVolumes } from './named-volumes';

const basis = { scale: '1', unitLabel: 'm3', origin: 'OBSERVED' as const, evidence: 'synthetic' };
function base(): EstimateDoc {
  let d = applyCommand(emptyDoc('v'), { type: 'ADD_SECTION', sectionId: 's', parentId: null, name: 'S' });
  d = applyCommand(d, { type: 'ADD_OCCURRENCE', occurrenceId: 'w', sectionId: 's', source: { catalogRevision: 'r', workId: 'w', code: 'E1', name: 'Beton', unitCode: 'M3', tableLabel: null },
    recipe: [{ recipeId: 'r1', status: 'EXACT', resource: { id: 'res', code: '1', name: 'Sement', unitCode: 'KG', type: 'MAT' }, norm: '3', candidates: [], candidateCount: 0, prices: [], priceCount: 0 }], quantity: null, basis });
  return applyCommand(d, { type: 'SET_PRICE', occurrenceId: 'w', recipeId: 'r1', price: { value: '1000', basis: 'OPERATOR_MANUAL', evidence: 'test', sourcePriceId: null } });
}
const vols = [{ name: 'Ф1', formula: '12*0,6' }, { name: 'Ф2', formula: 'Ф1*2+3' }];
const withVols = () => applyCommand(base(), { type: 'SET_VOLUMES', volumes: vols });

it('resolves names, nested names, minus and decimal comma exactly like typing the numbers', () => {
  const values = resolveVolumes(vols);
  expect(values.get('ф1')).toBe('7.2');
  expect(values.get('ф2')).toBe('17.4');
  const cell = evalWithNames('Ф1+Ф2*0,5', values);
  expect(cell).toBe(parseQuantityInput('7.2+17.4*0,5').qiymat);
  expect(cell).toBe('15.9');
  expect(evalWithNames('ф2-ф1', values)).toBe('10.2');
  expect(evalWithNames('-ф1+20', values)).toBe('12.8');
});

it('existing manual syntax is unchanged (x as times sign, comma, minus)', () => {
  const empty = new Map<string, string>();
  expect(evalWithNames('3x4', empty)).toBe('12');
  expect(evalWithNames('3 х 4', empty)).toBe('12');
  expect(evalWithNames('12,5-2,25', empty)).toBe('10.25');
  expect(evalWithNames('(6+4)×2×0.5', empty)).toBe('10');
});

it('cycles, unknown names, bad names and negative results give clear codes', () => {
  expect(checkVolumes([{ name: 'A', formula: 'B' }, { name: 'B', formula: 'A+1' }])).toMatchObject({ ok: false, code: 'VOLUME_CYCLE' });
  expect(checkVolumes([{ name: 'A', formula: 'A*2' }])).toMatchObject({ ok: false, code: 'VOLUME_CYCLE' });
  expect(checkVolumes([{ name: 'A', formula: 'Q*2' }])).toMatchObject({ ok: false, code: 'VOLUME_UNDEFINED' });
  expect(checkVolumes([{ name: 'x1', formula: '1' }])).toMatchObject({ ok: false, code: 'VOLUME_NAME_INVALID' });
  expect(checkVolumes([{ name: '1a', formula: '1' }])).toMatchObject({ ok: false, code: 'VOLUME_NAME_INVALID' });
  expect(checkVolumes([{ name: 'A', formula: '1' }, { name: 'a', formula: '2' }])).toMatchObject({ ok: false, code: 'VOLUME_NAME_DUPLICATE' });
  expect(checkVolumes([{ name: 'A', formula: '1-5' }])).toMatchObject({ ok: false, code: 'VOLUME_FORMULA_INVALID' });
  expect(checkVolumes([{ name: 'A', formula: '1/0' }])).toMatchObject({ ok: false, code: 'VOLUME_FORMULA_INVALID' });
  expect(refersToVolume('Ф1+2', vols)).toBe(true);
  expect(refersToVolume('3x4', vols)).toBe(false);
});

it('formula cell: number is resolved, text kept; money equals manual entry of the same number', () => {
  let d = withVols();
  d = applyCommand(d, { type: 'SET_QUANTITY_FORMULA', occurrenceId: 'w', formula: 'Ф1+Ф2*0,5' });
  expect(d.occurrences.w.quantity).toBe('15.9');
  expect(d.occurrences.w.quantityFormula).toBe('Ф1+Ф2*0,5');
  const manual = applyCommand(base(), { type: 'SET_QUANTITY', occurrenceId: 'w', quantity: parseQuantityInput('7.2+17.4*0,5').qiymat });
  expect(calcDoc(d).occurrences.w.amount).toBe(calcDoc(manual).occurrences.w.amount);
  expect(calcDoc(d).occurrences.w.amount).not.toBeNull();
});

it('changing a name recalculates dependants in the same single undo step', () => {
  const d1 = applyCommand(withVols(), { type: 'SET_QUANTITY_FORMULA', occurrenceId: 'w', formula: 'Ф1+Ф2*0,5' });
  const h = dispatch(historyOf(d1), { type: 'SET_VOLUMES', volumes: [{ name: 'Ф1', formula: '10' }, vols[1]] });
  // Ф1=10, Ф2=23 -> 10 + 11.5
  expect(h.present.occurrences.w.quantity).toBe('21.5');
  expect(h.present.occurrences.w.quantityFormula).toBe('Ф1+Ф2*0,5');
  expect(undo(h).present.occurrences.w.quantity).toBe('15.9');
  const manual = applyCommand(base(), { type: 'SET_QUANTITY', occurrenceId: 'w', quantity: '21.5' });
  expect(calcDoc(h.present).occurrences.w.amount).toBe(calcDoc(manual).occurrences.w.amount);
});

it('rejects a change that would break a formula in use; a typed number replaces the formula', () => {
  const d1 = applyCommand(withVols(), { type: 'SET_QUANTITY_FORMULA', occurrenceId: 'w', formula: 'Ф1*2' });
  expect(() => applyCommand(d1, { type: 'SET_VOLUMES', volumes: [vols[1]] })).toThrow('VOLUME_UNDEFINED');
  expect(() => applyCommand(d1, { type: 'SET_VOLUMES', volumes: [{ name: 'Ф1', formula: 'Ф2' }, vols[1]] })).toThrow('VOLUME_CYCLE');
  expect(() => applyCommand(d1, { type: 'SET_QUANTITY_FORMULA', occurrenceId: 'w', formula: 'Ф9*2' })).toThrow('VOLUME_UNDEFINED');
  expect(d1.occurrences.w.quantity).toBe('14.4');
  const d2 = applyCommand(d1, { type: 'SET_QUANTITY', occurrenceId: 'w', quantity: '5' });
  expect(d2.occurrences.w.quantityFormula).toBeUndefined();
  const d3 = applyCommand(d1, { type: 'SET_QUANTITY_FORMULA', occurrenceId: 'w', formula: null });
  expect(d3.occurrences.w.quantity).toBe('14.4');
  expect(d3.occurrences.w.quantityFormula).toBeUndefined();
});

it('renaming a name carries every reference along (volumes and works) in ONE undo step', () => {
  let d = applyCommand(withVols(), { type: 'SET_QUANTITY_FORMULA', occurrenceId: 'w', formula: 'ф1+Ф2*0,5' });
  const h = dispatch(historyOf(d), { type: 'RENAME_VOLUME', from: 'Ф1', to: 'Uzunlik' });
  expect(h.past).toHaveLength(1);
  expect(h.present.volumes).toEqual([{ name: 'Uzunlik', formula: '12*0,6' }, { name: 'Ф2', formula: 'Uzunlik*2+3' }]);
  expect(h.present.occurrences.w.quantityFormula).toBe('Uzunlik+Ф2*0,5');
  expect(h.present.occurrences.w.quantity).toBe('15.9');
  expect(undo(h).present.volumes).toEqual(vols);
  expect(undo(h).present.occurrences.w.quantityFormula).toBe('ф1+Ф2*0,5');
  // The times sign is never mistaken for a name part.
  d = applyCommand(withVols(), { type: 'SET_QUANTITY_FORMULA', occurrenceId: 'w', formula: 'Ф1 x 2' });
  expect(applyCommand(d, { type: 'RENAME_VOLUME', from: 'Ф1', to: 'A' }).occurrences.w.quantityFormula).toBe('A x 2');
});

it('rename rejects a bad or duplicate target and an unknown source', () => {
  expect(() => applyCommand(withVols(), { type: 'RENAME_VOLUME', from: 'Ф1', to: 'ф2' })).toThrow('VOLUME_NAME_DUPLICATE');
  expect(() => applyCommand(withVols(), { type: 'RENAME_VOLUME', from: 'Ф1', to: 'x1' })).toThrow('VOLUME_NAME_INVALID');
  expect(() => applyCommand(withVols(), { type: 'RENAME_VOLUME', from: 'Q', to: 'A' })).toThrow('VOLUME_UNDEFINED');
  expect(applyCommand(withVols(), { type: 'RENAME_VOLUME', from: 'Ф1', to: 'ф1' }).volumes![0].name).toBe('ф1');
});

it('volumes and formula text survive save/reload (JSON, as local drafts and the server jsonb do)', () => {
  const d = applyCommand(withVols(), { type: 'SET_QUANTITY_FORMULA', occurrenceId: 'w', formula: 'Ф1+Ф2*0,5' });
  const back = JSON.parse(JSON.stringify(d)) as EstimateDoc;
  expect(back.volumes).toEqual(vols);
  expect(back.occurrences.w.quantityFormula).toBe('Ф1+Ф2*0,5');
  expect(applyCommand(back, { type: 'SET_VOLUMES', volumes: [{ name: 'Ф1', formula: '10' }, vols[1]] }).occurrences.w.quantity).toBe('21.5');
  expect(applyCommand(withVols(), { type: 'SET_VOLUMES', volumes: [] }).volumes).toBeUndefined();
});
