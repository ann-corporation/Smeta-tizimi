import { expect, it } from 'vitest';
import { emptyDoc, type EstimateDoc } from './model';
import { applyCommand, dispatch, historyOf, undo } from './commands';
import { calcDoc } from './calc';
import { buildClip, mirrorClip, parseClipPayload, pasteCommands, readMirror, rowsToTsv } from './row-clipboard';

const basis = { scale: '1', unitLabel: 'm3', origin: 'OBSERVED' as const, evidence: 'synthetic' };
function fixture(): EstimateDoc {
  let d = applyCommand(emptyDoc('a'), { type: 'ADD_SECTION', sectionId: 's', parentId: null, name: 'Bo‘lim' });
  for (const code of ['E1', 'E2', 'E3']) {
    d = applyCommand(d, { type: 'ADD_OCCURRENCE', occurrenceId: code.toLowerCase(), sectionId: 's', source: { catalogRevision: 'r', workId: code, code, name: `Ish\t${code}`, unitCode: 'M3', tableLabel: null },
      recipe: [{ recipeId: 'r1', status: 'EXACT', resource: { id: 'res', code: '1', name: 'Sement', unitCode: 'KG', type: 'MAT' }, norm: '10', candidates: [], candidateCount: 0, prices: [], priceCount: 0 }],
      quantity: '2.5', basis });
  }
  d = applyCommand(d, { type: 'SET_PRICE', occurrenceId: 'e1', recipeId: 'r1', price: { value: '1234.5', basis: 'OPERATOR_MANUAL', evidence: 'test', sourcePriceId: null } });
  d = applyCommand(d, { type: 'SET_COEFFICIENTS', occurrenceId: 'e1', coefficients: [{ id: 'k1', name: 'Tor', value: '1.2', scope: 'ALL', evidence: 'ShNK', origin: 'OPERATOR', accepted: true }] });
  return d;
}
let n = 0;
const newId = () => `p${++n}`;

it('paste keeps resources, coefficients, price and quantity; new ids; after the active row; ONE undo step; same money', () => {
  const doc = fixture();
  const clip = buildClip(doc, ['e1'], 7)!;
  const payload = parseClipPayload(JSON.stringify(clip.payload), 7);
  const { commands, ids } = pasteCommands(payload.rows, 's', doc.sections.s.items.indexOf('e2') + 1, newId);
  const h = dispatch(historyOf(doc), { type: 'BATCH', label: 'paste', commands });
  expect(h.past).toHaveLength(1);
  expect(h.present.sections.s.items).toEqual(['e1', 'e2', ids[0], 'e3']);
  const copy = h.present.occurrences[ids[0]], orig = doc.occurrences.e1;
  expect(copy.id).not.toBe(orig.id);
  expect(copy.quantity).toBe('2.5');
  expect(copy.recipe).toEqual(orig.recipe);
  expect(copy.coefficients).toEqual(orig.coefficients);
  expect(copy.overrides).toEqual(orig.overrides);
  const money = calcDoc(h.present);
  expect(money.occurrences[ids[0]].amount).toBe(money.occurrences.e1.amount);
  expect(money.occurrences.e1.amount).not.toBeNull();
  expect(undo(h).present).toBe(doc);
});

it('plain text for Excel is tab separated, one line per row, no stray tabs in cells', () => {
  const doc = fixture();
  expect(rowsToTsv([doc.occurrences.e1, doc.occurrences.e2])).toBe('E1\tIsh E1\tm3\t2.5\nE2\tIsh E2\tm3\t2.5');
});

it('another company is refused; malformed payloads are rejected', () => {
  const clip = buildClip(fixture(), ['e1'], 7)!;
  expect(() => parseClipPayload(JSON.stringify(clip.payload), 8)).toThrow('CLIPBOARD_OTHER_COMPANY');
  expect(() => parseClipPayload(JSON.stringify(clip.payload), null)).toThrow('CLIPBOARD_OTHER_COMPANY');
  const mutate = (f: (p: any) => void) => { const p = JSON.parse(JSON.stringify(clip.payload)); f(p); return JSON.stringify(p); };
  for (const bad of ['not json', '[]', '{}', mutate(p => { p.kind = 'x'; }), mutate(p => { p.version = 2; }), mutate(p => { p.rows = []; }), mutate(p => { p.rows = {}; }),
    mutate(p => { p.rows[0].quantity = '-1'; }), mutate(p => { p.rows[0].quantity = 'abc'; }), mutate(p => { p.rows[0].source = null; }),
    mutate(p => { p.rows[0].recipe[0].status = 'WHATEVER'; }), mutate(p => { p.rows[0].recipe = [p.rows[0].recipe[0], p.rows[0].recipe[0]]; }),
    mutate(p => { p.rows[0].overrides.nope = {}; }), mutate(p => { p.rows[0].overrides.r1.price.value = 'x'; }), mutate(p => { p.rows[0].ishora = 1; }),
    mutate(p => { p.rows = Array(501).fill(p.rows[0]); })])
    expect(() => parseClipPayload(bad, 7), bad.slice(0, 60)).toThrow('CLIPBOARD_INVALID');
});

it('unknown fields never pass through; invalid price justification is rejected by the command layer', () => {
  const clip = buildClip(fixture(), ['e1'], 7)!;
  const p = JSON.parse(JSON.stringify(clip.payload)); p.rows[0].evil = '<x>'; p.rows[0].source.evil = 1;
  const rows = parseClipPayload(p, 7).rows;
  expect((rows[0] as any).evil).toBeUndefined(); expect((rows[0].source as any).evil).toBeUndefined();
  p.rows[0].overrides.r1.price.justification = { docType: 'NOPE', document: 'd' };
  const { commands } = pasteCommands(parseClipPayload(p, 7).rows, 's', 0, newId);
  expect(() => applyCommand(fixture(), { type: 'BATCH', label: 'x', commands })).toThrow('PRICE_JUSTIFICATION_INVALID');
});

it('a second tab reads the mirrored payload only for the exact same text', () => {
  const clip = buildClip(fixture(), ['e1'], 7)!;
  const store = new Map<string, string>(); const st = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } };
  mirrorClip(clip, st);
  expect(parseClipPayload(readMirror(clip.text, st), 7).rows).toHaveLength(1);
  expect(readMirror('something else', st)).toBeNull();
});

it('real catalogue ids (long, percent-encoded unit codes) pass validation', () => {
  const doc = fixture();
  const w = doc.occurrences.e1;
  const id = `norm-library:66bb1a23bd18c63006d447b5:Е8-1-1:source:12:resource:0:${encodeURIComponent('1-100-10')}`;
  w.recipe = [{ ...w.recipe[0], recipeId: `:recipe`, resource: { id, code: '1-100-10', name: 'Затраты труда', unitCode: `norm-unit:66bb1a23bd18c63006d447b5:${encodeURIComponent('чел.-ч')}`, type: 'NORM_LABOUR', resourceIdCode: '1-100-10' } }];
  w.overrides = {};
  const clip = buildClip(doc, ['e1'], 7)!;
  expect(parseClipPayload(JSON.stringify(clip.payload), 7).rows).toHaveLength(1);
});
