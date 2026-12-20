import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { WorkSheet } from './WorkSheet';
import { emptyDoc } from '../../lib/smeta-studio/model';
import { applyCommand, type StudioCommand } from '../../lib/smeta-studio/commands';
import { calcDoc } from '../../lib/smeta-studio/calc';
vi.mock('../../i18n/til', () => ({ t: (s: string, p?: Record<string, string | number>) => p ? s.replace(/\{(\w+)\}/g, (_, k: string) => String(p[k])) : s }));
afterEach(() => { cleanup(); localStorage.clear(); });

function fixture() {
  let d = applyCommand(emptyDoc('clip'), { type: 'ADD_SECTION', sectionId: 's', parentId: null, name: 'Q' });
  for (let i = 0; i < 3; i++) d = applyCommand(d, { type: 'ADD_OCCURRENCE', occurrenceId: `w${i}`, sectionId: 's', source: { catalogRevision: 'r', workId: `w${i}`, code: `E${i}`, name: 'Beton', unitCode: 'M3', tableLabel: null }, recipe: [], basis: { scale: '1', unitLabel: 'm3', origin: 'OBSERVED', evidence: 's' }, quantity: String(i + 1) });
  return d;
}
function mount(company: number | null, start = fixture(), activeWorkId = 'w0') {
  let current = start;
  function Harness() {
    const [doc, setDoc] = useState(current);
    return <WorkSheet doc={doc} calculation={calcDoc(doc)} activeWorkId={activeWorkId} clipboardCompany={company} onWork={() => {}} renderDetails={() => null}
      command={(c: StudioCommand) => { current = applyCommand(current, c); setDoc(current); return true; }} />;
  }
  render(<Harness />);
  return { doc: () => current };
}
const store = new Map<string, string>();
const data = () => ({ setData: (k: string, v: string) => { store.set(k, v); }, getData: (k: string) => store.get(k) ?? '' });
const send = (el: Element, type: 'copy' | 'cut' | 'paste', clipboardData = data()) => { const e = createEvent[type](el, { clipboardData } as never); fireEvent(el, e); return e; };

it('copy selected, paste after the active row; also writes tab-separated text', () => {
  store.clear();
  const h = mount(5);
  fireEvent.click(screen.getByLabelText('Tanlash: E1'));
  const row = screen.getByLabelText('Tanlash: E1');
  expect(send(row, 'copy').defaultPrevented).toBe(true);
  expect(store.get('text/plain')).toBe('E1\tBeton\tm3\t2');
  send(row, 'paste');
  const items = h.doc().sections.s.items;
  expect(items).toHaveLength(4);
  expect(h.doc().occurrences[items[1]].source.code).toBe('E1');
  expect(items[1]).not.toBe('w1');
  expect(h.doc().occurrences[items[1]].quantity).toBe('2');
});

it('cut removes rows; native copy inside an input is left alone', () => {
  store.clear();
  const h = mount(5);
  fireEvent.click(screen.getByLabelText('Tanlash: E2'));
  send(screen.getByLabelText('Tanlash: E2'), 'cut');
  expect(h.doc().sections.s.items).toEqual(['w0', 'w1']);
  const input = screen.getByLabelText('Hajm: E0');
  store.clear();
  expect(send(input, 'copy').defaultPrevented).toBe(false);
  expect(store.size).toBe(0);
  expect(send(input, 'paste').defaultPrevented).toBe(false);
});

it('a clipboard from another company is refused and nothing changes', () => {
  store.clear();
  const a = mount(5);
  fireEvent.click(screen.getByLabelText('Tanlash: E0'));
  send(screen.getByLabelText('Tanlash: E0'), 'copy');
  cleanup();
  const b = mount(6);
  send(screen.getByLabelText('Tanlash: E0'), 'paste');
  expect(b.doc().sections.s.items).toHaveLength(3);
  expect(screen.getByRole('status').textContent).toContain('Boshqa kompaniya');
  expect(a.doc().sections.s.items).toHaveLength(3);
});
