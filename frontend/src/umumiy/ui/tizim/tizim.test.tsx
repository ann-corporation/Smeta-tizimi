import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { DataTable, DateText, EmptyState, ErrorState, LoadingState, Money, PageHeader, Quantity, StatusBadge, sanaMatn, type Column } from '.';

afterEach(cleanup);
const NB = '\u00a0';

describe('Money / Quantity / DateText', () => {
  it('bo‘shliqli minglik, vergulli kasr; null — «—», hech qachon 0 emas', () => {
    const { container } = render(<><Money value={6500000} /><Money value={null} /><Money value={0} /><Money value="1234.5" /><Money value={5} signed /><Quantity value={1154.64} /><Quantity value={undefined} /></>);
    expect([...container.querySelectorAll('span')].map((s) => s.textContent)).toEqual([`6${NB}500${NB}000,00`, '—', '0,00', `1${NB}234,50`, '+5,00', `1${NB}154,64`, '—']);
  });
  it('sana 25.12.2026 (vaqt zonasi siljitmaydi), vaqt bilan 25.12.2026 16:48', () => {
    expect(sanaMatn('2026-12-25')).toBe('25.12.2026');
    expect(sanaMatn(new Date(2026, 11, 25, 16, 48), true)).toBe('25.12.2026 16:48');
    expect(sanaMatn(null)).toBe('—');
    expect(sanaMatn('yaroqsiz')).toBe('—');
    const { container } = render(<DateText value="2026-01-05" />);
    expect(container.textContent).toBe('05.01.2026');
  });
});

type Q = { id: number; nom: string; summa: number | null };
const ustun: Column<Q>[] = [
  { key: 'nom', header: 'Nomi', primary: true, truncate: true, value: (q) => q.nom },
  { key: 'summa', header: 'Summa', type: 'money', value: (q) => q.summa },
];
const qatorlar: Q[] = [{ id: 1, nom: 'Birinchi uzun nom', summa: 1000 }, { id: 2, nom: 'Ikkinchi', summa: null }];

describe('DataTable', () => {
  it('sarlavha, raqam o‘ngda, telefon yorlig‘i, tooltip va noma’lum summa', () => {
    render(<DataTable label="Jadval" columns={ustun} rows={qatorlar} rowKey={(q) => q.id} />);
    const t = screen.getByRole('table', { name: 'Jadval' });
    expect(within(t).getByText('1 000,00').closest('td')!.className).toContain('fz-c-num');
    expect(within(t).getByText('—').closest('td')!.getAttribute('data-label')).toBe('Summa');
    expect(within(t).getByText('Birinchi uzun nom').getAttribute('title')).toBe('Birinchi uzun nom');
  });
  it('bosiladigan qator: klaviaturada Enter ochadi, strelka keyingi qatorga', () => {
    const bos = vi.fn();
    render(<DataTable label="J" columns={ustun} rows={qatorlar} rowKey={(q) => q.id} onRowClick={bos} />);
    const [bir, ikki] = screen.getAllByRole('row').slice(1);
    expect(bir.getAttribute('tabindex')).toBe('0');
    expect(ikki.getAttribute('tabindex')).toBe('-1');
    bir.focus();
    fireEvent.keyDown(bir, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(ikki);
    fireEvent.keyDown(ikki, { key: 'Enter' });
    expect(bos).toHaveBeenCalledWith(qatorlar[1]);
  });
  it('qator amallari «⋯» menyusida', () => {
    const ochir = vi.fn();
    render(<DataTable label="J" columns={ustun} rows={qatorlar} rowKey={(q) => q.id} rowMenu={(q) => (q.id === 1 ? [{ nom: 'O‘chirish', bos: () => ochir(q.id), xavfli: true }] : [])} />);
    expect(screen.getAllByRole('button', { name: 'Amallar' })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Amallar' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'O‘chirish' }));
    expect(ochir).toHaveBeenCalledWith(1);
  });
  it('yuklash xatosi «ma’lumot yo‘q» bo‘lib ko‘rinmaydi: sabab va Qayta urinish', () => {
    const qayta = vi.fn();
    render(<DataTable label="J" columns={ustun} rows={[]} rowKey={(q) => q.id} error="HTTP 500" onRetry={qayta} empty={{ title: 'Bo‘sh' }} />);
    expect(screen.getByRole('alert').textContent).toContain('HTTP 500');
    expect(screen.queryByText('Bo‘sh')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Qayta urinish/ }));
    expect(qayta).toHaveBeenCalled();
  });
  it('yuklanmoqda va bo‘sh — boshqa-boshqa holat', () => {
    const { rerender } = render(<DataTable label="J" columns={ustun} rows={[]} rowKey={(q) => q.id} loading empty={{ title: 'Bo‘sh' }} />);
    expect(screen.getByRole('status')).toBeTruthy();
    expect(screen.queryByText('Bo‘sh')).toBeNull();
    rerender(<DataTable label="J" columns={ustun} rows={[]} rowKey={(q) => q.id} empty={{ title: 'Bo‘sh' }} />);
    expect(screen.getByText('Bo‘sh')).toBeTruthy();
  });
});

describe('PageHeader / StatusBadge / holatlar', () => {
  it('ikkinchi darajali amallar «⋯» menyusida', () => {
    const bos = vi.fn();
    render(<PageHeader title="Sarlavha" context="Obyekt" primary={<button type="button">Asosiy</button>} secondary={[{ nom: 'Eksport', bos }]} />);
    expect(screen.queryByRole('menuitem')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Boshqa amallar' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Eksport' }));
    expect(bos).toHaveBeenCalled();
  });
  it('4 tus — bitta shakl', () => {
    const { container } = render(<>{(['draft', 'progress', 'done', 'late'] as const).map((x) => <StatusBadge key={x} tone={x}>{x}</StatusBadge>)}</>);
    expect([...container.querySelectorAll('.fz-stamp')].map((e) => e.getAttribute('data-tone'))).toEqual(['draft', 'progress', 'done', 'late']);
  });
  it('har holatning o‘z belgisi', () => {
    const { container } = render(<><EmptyState title="Bo‘sh" /><ErrorState reason="sabab" /><LoadingState /></>);
    expect([...container.querySelectorAll('[data-holat]')].map((e) => e.getAttribute('data-holat'))).toEqual(['bosh', 'xato', 'yuklanmoqda']);
  });
});
