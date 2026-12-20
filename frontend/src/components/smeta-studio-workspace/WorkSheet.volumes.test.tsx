import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { WorkSheet } from './WorkSheet';
import { emptyDoc } from '../../lib/smeta-studio/model';
import { applyCommand, type StudioCommand } from '../../lib/smeta-studio/commands';
import { calcDoc } from '../../lib/smeta-studio/calc';
vi.mock('../../i18n/til', () => ({ t: (s: string, p?: Record<string, string | number>) => p ? s.replace(/\{(\w+)\}/g, (_, k: string) => String(p[k])) : s }));
afterEach(cleanup);

function mount() {
  let d = applyCommand(emptyDoc('vol'), { type: 'ADD_SECTION', sectionId: 's', parentId: null, name: 'Q' });
  d = applyCommand(d, { type: 'ADD_OCCURRENCE', occurrenceId: 'w', sectionId: 's', source: { catalogRevision: 'r', workId: 'w', code: 'E1', name: 'Beton', unitCode: 'M3', tableLabel: null }, recipe: [], quantity: null, basis: { scale: '1', unitLabel: 'm3', origin: 'OBSERVED', evidence: 's' } });
  d = applyCommand(d, { type: 'SET_VOLUMES', volumes: [{ name: 'Ф1', formula: '12*0,6' }, { name: 'Ф2', formula: 'Ф1*2+3' }] });
  let current = d;
  function Harness() {
    const [doc, setDoc] = useState(current);
    return <WorkSheet doc={doc} calculation={calcDoc(doc)} onWork={() => {}} renderDetails={() => null}
      command={(c: StudioCommand) => { try { current = applyCommand(current, c); } catch { return false; } setDoc(current); return true; }} />;
  }
  render(<Harness />);
  return { doc: () => current };
}

it('a formula over names is resolved; focus shows the formula, blur shows the number', () => {
  const h = mount();
  const cell = screen.getByLabelText('Hajm: E1') as HTMLInputElement;
  cell.focus(); fireEvent.change(cell, { target: { value: 'Ф1+Ф2*0,5' } }); fireEvent.keyDown(cell, { key: 'Enter' });
  expect(h.doc().occurrences.w.quantity).toBe('15.9');
  expect(h.doc().occurrences.w.quantityFormula).toBe('Ф1+Ф2*0,5');
  expect(cell.value).toBe('15.9');
  fireEvent.focus(cell);
  expect(cell.value).toBe('Ф1+Ф2*0,5');
  fireEvent.blur(cell);
  expect(cell.value).toBe('15.9');
  expect(h.doc().occurrences.w.quantityFormula).toBe('Ф1+Ф2*0,5');
});

it('an unknown name shows an error and changes nothing; a plain number drops the formula', () => {
  const h = mount();
  const cell = screen.getByLabelText('Hajm: E1');
  fireEvent.change(cell, { target: { value: 'Ф9*2' } }); fireEvent.blur(cell);
  expect(cell.getAttribute('aria-invalid')).toBe('true');
  expect(h.doc().occurrences.w.quantity).toBeNull();
  fireEvent.change(cell, { target: { value: 'Ф1*2' } }); fireEvent.blur(cell);
  expect(h.doc().occurrences.w.quantity).toBe('14.4');
  fireEvent.change(cell, { target: { value: '5' } }); fireEvent.blur(cell);
  expect(h.doc().occurrences.w.quantity).toBe('5');
  expect(h.doc().occurrences.w.quantityFormula).toBeUndefined();
});

it('the panel adds a name and rejects a cycle with a clear message', () => {
  const h = mount();
  fireEvent.click(screen.getByText('Nom qo‘shish'));
  fireEvent.change(screen.getAllByLabelText('Nom').at(-1)!, { target: { value: 'Uzun' } });
  const f = screen.getAllByLabelText('Formula').at(-1)!;
  fireEvent.change(f, { target: { value: 'Ф2/2' } }); fireEvent.blur(f);
  expect(h.doc().volumes?.map(v => v.name)).toEqual(['Ф1', 'Ф2', 'Uzun']);
  const first = screen.getAllByLabelText('Formula')[0];
  fireEvent.change(first, { target: { value: 'Uzun' } }); fireEvent.blur(first);
  expect(screen.getByRole('alert').textContent).toContain('aylanma');
  expect(h.doc().volumes![0].formula).toBe('12*0,6');
});
