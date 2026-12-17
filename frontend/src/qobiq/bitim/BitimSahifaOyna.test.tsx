import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Link, useLocation } from 'react-router-dom';
import { BITIM_TABLAR } from './bitimTablar';

/* Og'ir sahifalar va qo'riqchilar stub: bu test faqat bitim paneli (mavjud sahifani o'z holicha ochishi) ni tekshiradi. */
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: { id: 1 }, globalRejim: false }) }));
vi.mock('../../api/t2-modul', () => ({ useModullar: () => ({ data: undefined }) }));
vi.mock('../../umumiy/kontekst/PTOWorkspaceContext', () => ({ PTOWorkspaceProvider: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock('../../umumiy/kontekst/RuxsatGuard', async () => { const { Outlet } = await import('react-router-dom'); return { RuxsatGuard: () => <Outlet /> }; });
vi.mock('../../admin/nazorat/TekshiruvJurnal', () => ({ default: function Jurnal() { const l = useLocation(); return <div data-testid="jurnal-stub" data-yol={l.pathname}><Link to="/admin/nazorat/tekshiruv">forma</Link></div>; } }));
vi.mock('../../admin/laboratoriya/LabKabinet', () => ({ default: () => <div data-testid="lab-stub" /> }));
import BitimSahifaOyna from './BitimSahifaOyna';

const YOL = () => { const l = useLocation(); return <span data-testid="haqiqiy">{l.pathname}</span>; };
const tab = (kod: string) => BITIM_TABLAR.find((x) => x.kod === kod)!;
afterEach(() => cleanup());

describe('BitimSahifaOyna', () => {
  it('nazorat/jurnal: mavjud sahifa o‘z /admin manzili bilan ochiladi, ichki havola HAQIQIY /q/a/... ga yoziladi', async () => {
    render(<MemoryRouter initialEntries={['/q/bitim/7?tab=nazorat-jurnal']}><BitimSahifaOyna tab={tab('nazorat-jurnal')} /><YOL /></MemoryRouter>);
    expect((await screen.findByTestId('jurnal-stub')).getAttribute('data-yol')).toBe('/admin/nazorat/jurnal');
    fireEvent.click(screen.getByText('forma'));
    expect(screen.getByTestId('haqiqiy').textContent).toBe('/q/a/nazorat/tekshiruv');
  });
  it('laboratoriya sahifasi ochiladi', async () => {
    render(<MemoryRouter><BitimSahifaOyna tab={tab('laboratoriya')} /></MemoryRouter>);
    expect(await screen.findByTestId('lab-stub')).toBeTruthy();
  });
});
