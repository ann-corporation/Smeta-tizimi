import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const ST = vi.hoisted(() => ({ nk: { superadmin: true, rol: 'superadmin' } as Record<string, unknown>, kid: 5 as number | null }));
vi.mock('../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ globalRejim: ST.kid == null, joriy: ST.kid == null ? null : { id: ST.kid } }) }));
vi.mock('./useNavKontekst', () => ({ useNavKontekst: () => ST.nk }));
vi.mock('../admin/sahifalar/BotlarPanel', () => ({ BotlarPanel: ({ kid }: { kid: number | null }) => <div data-testid="botlar-panel">kid={String(kid)}</div> }));
vi.mock('../suhbat/SuhbatlarSahifa', () => ({ default: ({ qobiq, bosh }: { qobiq?: boolean; bosh?: unknown }) => <div data-testid="suhbat-sahifa">{qobiq ? 'qobiq' : 'oddiy'}{bosh ? '+bosh' : ''}</div> }));
import { AiBolim, SuhbatBolim, SuhbatgaYonalt } from './bolimlar';

const Joy = () => <div data-testid="joy">{useLocation().pathname + useLocation().search}</div>;
afterEach(cleanup);

describe('Qobiq v3: Suhbat va AI bo‘limlari', () => {
  it('Suhbat bo‘limi mavjud suhbatlar sahifasini qobiq rejimida (Bosh aralashmasisiz) ochadi', async () => {
    render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><SuhbatBolim /></MemoryRouter></QueryClientProvider>);
    expect((await screen.findByTestId('suhbat-sahifa')).textContent).toBe('qobiq');
  });

  it('eski /q/suhbatlar?s=… -> /q/suhbat?s=… (qidiruv parametri saqlanadi)', () => {
    render(<MemoryRouter initialEntries={['/q/suhbatlar?s=dm-1-2']}><Routes><Route path="/q/suhbatlar" element={<SuhbatgaYonalt />} /><Route path="/q/suhbat" element={<Joy />} /></Routes></MemoryRouter>);
    expect(screen.getByTestId('joy').textContent).toBe('/q/suhbat?s=dm-1-2');
  });

  it('AI bo‘limi: QURAI AI qatori ai:ochish yuboradi; botlar paneli joriy kompaniya bilan; eski AI ishchilar sahifasiga havola', async () => {
    const eshit = vi.fn();
    window.addEventListener('ai:ochish', eshit);
    render(<MemoryRouter><AiBolim /></MemoryRouter>);
    expect((await screen.findByTestId('botlar-panel')).textContent).toBe('kid=5');
    expect(screen.getByTestId('ai-agentlar-havola').getAttribute('href')).toBe('/q/a/ai-agentlar');
    fireEvent.click(screen.getByTestId('ai-qurai'));
    expect(eshit).toHaveBeenCalledTimes(1);
    window.removeEventListener('ai:ochish', eshit);
  });

  it('AI bo‘limi: global rejimda (kompaniya yo‘q) botlar paneli chizilmaydi, QURAI AI qoladi', () => {
    ST.kid = null;
    try {
      render(<MemoryRouter><AiBolim /></MemoryRouter>);
      expect(screen.queryByTestId('botlar-panel')).toBeNull();
      expect(screen.getByTestId('ai-botlar-yoq')).toBeTruthy();
      expect(screen.getByTestId('ai-qurai')).toBeTruthy();
    } finally { ST.kid = 5; }
  });
});