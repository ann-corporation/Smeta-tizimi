import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { WorkSheet } from './WorkSheet';
import { emptyDoc } from '../../lib/smeta-studio/model';
import { applyCommand, type StudioCommand } from '../../lib/smeta-studio/commands';
import { calcDoc } from '../../lib/smeta-studio/calc';
import type { NormWork } from '../../lib/catalog-extraction/norm-catalog';
vi.mock('../../i18n/til', () => ({ t: (s: string, p?: Record<string, string | number>) => p ? s.replace(/\{(\w+)\}/g, (_, k: string) => String(p[k])) : s }));
afterEach(cleanup);

const W = (id: string, code: string, name: string): NormWork => ({ id, code, name, collection: null, section: null, subsection: null, tableCode: null, unitCode: 'M3' });
const works = [W('a', 'E8-1-1', 'Beton'), W('b', 'E8-1-2', 'Beton armatura')];
const catalog = { allWorks: () => works, search: (q: string) => ({ rows: works.filter(w => (w.name ?? '').toLowerCase().includes(q.toLowerCase())), total: 2 }) };

function mount() {
  let current = applyCommand(emptyDoc('quick'), { type: 'ADD_SECTION', sectionId: 's', parentId: null, name: 'Qurilish' });
  function Harness() {
    const [doc, setDoc] = useState(current);
    const command = (c: StudioCommand) => { current = applyCommand(current, c); setDoc(current); return true; };
    const add = async (w: NormWork) => {
      const id = `new-${w.id}`;
      command({ type: 'ADD_OCCURRENCE', occurrenceId: id, sectionId: 's', source: { catalogRevision: 'r', workId: w.id, code: w.code, name: w.name, unitCode: 'M3', tableLabel: null }, recipe: [], quantity: null, basis: { scale: '1', unitLabel: 'm3', origin: 'OBSERVED', evidence: 'x' } });
      return id;
    };
    return <WorkSheet doc={doc} calculation={calcDoc(doc)} command={command} onWork={() => {}} renderDetails={() => null} quickCatalog={catalog} onQuickAdd={add} />;
  }
  render(<Harness />);
  return { doc: () => current };
}

it('exact code + Enter adds, focuses its volume cell, Enter there returns to quick entry', async () => {
  const h = mount();
  const quick = screen.getByLabelText('Tezkor kiritish');
  quick.focus(); fireEvent.change(quick, { target: { value: 'e8-1-1' } }); fireEvent.keyDown(quick, { key: 'Enter' });
  await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Hajm: E8-1-1')));
  expect(Object.keys(h.doc().occurrences)).toEqual(['new-a']);
  const qty = screen.getByLabelText('Hajm: E8-1-1');
  fireEvent.change(qty, { target: { value: '2*3' } }); fireEvent.keyDown(qty, { key: 'Enter' });
  expect(h.doc().occurrences['new-a'].quantity).toBe('6');
  expect(document.activeElement).toBe(screen.getByLabelText('Tezkor kiritish'));
});

it('words show suggestions; arrows + Enter pick the highlighted work', async () => {
  const h = mount();
  const quick = screen.getByLabelText('Tezkor kiritish');
  fireEvent.change(quick, { target: { value: 'beton' } });
  await waitFor(() => expect(screen.getAllByRole('option').length).toBe(2));
  fireEvent.keyDown(quick, { key: 'ArrowDown' }); fireEvent.keyDown(quick, { key: 'ArrowDown' });
  fireEvent.keyDown(quick, { key: 'Enter' });
  await waitFor(() => expect(Object.keys(h.doc().occurrences)).toEqual(['new-b']));
});
