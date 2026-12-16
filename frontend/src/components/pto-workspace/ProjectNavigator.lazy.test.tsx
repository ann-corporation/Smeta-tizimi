import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { T2Obyekt } from '../../api/supabase';
import type { ObjectFinancials } from '../../api/t2-object-financials';
import { ProjectNavigator } from './ProjectNavigator';

const m = vi.hoisted(() => ({ line: {} as unknown }));
vi.mock('../../api/t2-rahbar-panel', () => ({ useRahbarPanel: () => ({ data: undefined }) }));
vi.mock('../../lib/useF2Rejim', () => ({ useF2Rejim: () => 'shaxsiy' })); // kompaniya sozlamasi so'rovi bu testning moliya-fetch hisobiga kirmaydi
vi.mock('./useOstatkaPaketlari', () => ({ useOstatkaPaketlari: () => new Map() }));
vi.mock('./useLineage', () => ({ useCompanyLineage: () => ({ data: m.line, isPending: false, error: null, refetch: vi.fn() }) }));
vi.mock('../../umumiy/ui/PortfelSummaJuft', () => ({ PortfelSummaJuft: ({ ustamasiz }: { ustamasiz: number | null }) => <span data-testid="smeta">{ustamasiz === null ? 'null' : `S${ustamasiz}`}</span> }));

const mk = (id: number, loyiha_id: number) => ({ id, nom: `Obyekt ${id}`, kompaniya_id: 17, loyiha_id, versiya: 1, yangilandi: 'x', jami: 0, qator_soni: 1, razdel: 0, ish: 0, resurs: 0, narxsiz: 0 }) as unknown as T2Obyekt;
const objects = [mk(10, 1), mk(11, 1), mk(20, 2), mk(21, 2)];
const row = (id: number): ObjectFinancials => ({ obyekt_id: id, smeta: { known: 100, unknown: 0 }, fakt: { known: 80, unknown: 0 }, f2: { known: 35, unknown: 0 }, ostatka: { known: 25, unknown: 0 } });
const idsOf = (url: string) => new URL(url, 'https://local').searchParams.get('obyektlar')!.split(',').map(Number);

/** IntersectionObserver mock: testdan qaysi element ko'rinishini boshqaramiz. */
const observed = new Map<Element, (visible: boolean) => void>();
class IOMock {
  private cb: IntersectionObserverCallback;
  constructor(cb: IntersectionObserverCallback) { this.cb = cb; }
  observe(el: Element) { observed.set(el, v => this.cb([{ target: el, isIntersecting: v } as IntersectionObserverEntry], this as unknown as IntersectionObserver)); }
  unobserve(el: Element) { observed.delete(el); }
  disconnect() { observed.clear(); }
}
const show = (name: RegExp) => { const th = screen.getByRole('button', { name }).closest('tr')!; act(() => observed.get(th)!(true)); };

function start() {
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={['/admin/obyektlar']}>
    <ProjectNavigator companyId={17} objects={objects} onOpen={vi.fn()} onEdit={vi.fn()} onArchive={vi.fn()} />
  </MemoryRouter></QueryClientProvider>);
}

beforeEach(() => {
  observed.clear();
  vi.stubGlobal('IntersectionObserver', IOMock);
  m.line = { loyihalar: [{ id: 1, nom: 'Loyiha A' }, { id: 2, nom: 'Loyiha B' }], shartnomalar: [], obyektlar: objects };
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('ildiz ko‘rinish: lazy moliya so‘rovi', () => {
  it('faqat ko‘rinadigan loyiha qatori obyektlari fetch qilinadi; qolgani ko‘ringanda yuklanadi', async () => {
    const f = vi.fn(async (url: string) => new Response(JSON.stringify({ ok: true, kompaniya_id: 17, objects: idsOf(url).map(row) })));
    vi.stubGlobal('fetch', f);
    start();
    await act(async () => { await new Promise(r => setTimeout(r, 30)); });
    expect(f).not.toHaveBeenCalled(); // hech narsa ko'rinmagan — baza so'rovi yo'q

    show(/Loyiha A/);
    await waitFor(() => expect(f).toHaveBeenCalled());
    await waitFor(() => expect(within(screen.getByRole('row', { name: /Loyiha A/ })).getAllByTestId('smeta').length).toBeGreaterThan(0));
    let requested = f.mock.calls.flatMap(([u]) => idsOf(u as string)).sort((a, b) => a - b);
    expect(requested).toEqual([10, 11]); // Loyiha B obyektlari (20, 21) so'ralmagan

    show(/Loyiha B/);
    await waitFor(() => expect(f.mock.calls.flatMap(([u]) => idsOf(u as string)).length).toBe(4));
    requested = f.mock.calls.flatMap(([u]) => idsOf(u as string)).sort((a, b) => a - b);
    expect(requested).toEqual([10, 11, 20, 21]); // A qayta so'ralmagan
  });

  it('jami «qisman» holatda 0 ko‘rsatilmaydi: yuklanmagan qator va kompaniya kartasi «Qisman / noma’lum»', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(JSON.stringify({ ok: true, kompaniya_id: 17, objects: idsOf(url).map(row) }))));
    start();
    show(/Loyiha A/);
    const rowA = screen.getByRole('row', { name: /Loyiha A/ });
    await waitFor(() => expect(within(rowA).getAllByTestId('smeta').length).toBeGreaterThan(0));
    const rowB = screen.getByRole('row', { name: /Loyiha B/ });
    expect(rowB.textContent).toContain('Qisman / noma’lum');
    expect(within(rowB).getAllByRole('cell').map(c => c.textContent).join(' ')).not.toMatch(/[0-9]/);
    expect(within(rowB).queryAllByTestId('smeta')).toHaveLength(0);
    const cards = screen.getByLabelText('Moliyaviy ko‘rsatkichlar');
    expect(cards.textContent).toContain('Qisman / noma’lum');
    expect(cards.textContent).not.toMatch(/(^|[^\d])0([^\d]|$)/);
  });
});
