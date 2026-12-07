import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const m = vi.hoisted(() => ({ panel: vi.fn() }));
vi.mock('../kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: null, joriyId: null }) }));
vi.mock('../../api/t2-rahbar-panel', () => ({ rahbarPanelOl: m.panel }));
vi.mock('../../api/t2-nakrutka', () => ({ t2ObyektNakrutka: vi.fn(async () => ({ ok: false })) }));
vi.mock('../../api/t2-nakrutka-paket', () => ({ t2NakrutkaOldindan: vi.fn() }));
vi.mock('../../api/t2-nakrutka-podval', () => ({ sbPodvallarOl: vi.fn(async () => ({ ok: false })), podvalTanla: vi.fn() }));
import { PortfelSummaJuft } from './PortfelSummaJuft';
import { PORTFEL_CHEGARA_MS } from './usePortfelUstamali';

const ochish = (kompaniyaId: number | null = 17) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <PortfelSummaJuft obyektlar={[{ obyektId: 5 }]} ustamasiz={1000} kompaniyaId={kompaniyaId} />
  </QueryClientProvider>);

beforeEach(() => { m.panel.mockReset(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('PortfelSummaJuft — cheksiz «Hisoblanmoqda…» yo‘q', () => {
  it('so‘rov xato bersa: «Hisoblab bo‘lmadi» + «Qayta urinish»; tugma qayta so‘raydi; null 0 bo‘lmaydi', async () => {
    m.panel.mockResolvedValue({ ok: false, error: 'BOOM' });
    ochish();
    expect(await screen.findByText('Hisoblab bo‘lmadi')).toBeTruthy();
    expect(screen.queryByText('Hisoblanmoqda…')).toBeNull();
    expect(screen.getByTestId('summa-qqs').textContent).toContain('—');
    expect(screen.getByTestId('summa-ustamali').textContent).toContain('—');
    expect(screen.getByTestId('summa-ustamasiz').textContent).toContain('1');
    const before = m.panel.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Qayta urinish' }));
    await vi.waitFor(() => expect(m.panel.mock.calls.length).toBeGreaterThan(before));
  });

  it('so‘rov osilib qolsa: chegaradan keyin xato holati + tugma; tugma qayta so‘raydi', async () => {
    vi.useFakeTimers();
    m.panel.mockImplementation(() => new Promise(() => {}));
    ochish();
    expect(screen.getByText('Hisoblanmoqda…')).toBeTruthy();
    await act(async () => { vi.advanceTimersByTime(PORTFEL_CHEGARA_MS + 10); });
    expect(screen.queryByText('Hisoblanmoqda…')).toBeNull();
    expect(screen.getByText('Hisoblab bo‘lmadi')).toBeTruthy();
    const before = m.panel.mock.calls.length;
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Qayta urinish' })); await vi.advanceTimersByTimeAsync(50); });
    expect(m.panel.mock.calls.length).toBeGreaterThan(before);
    expect(screen.getByText('Hisoblanmoqda…')).toBeTruthy();
  });

  it('kompaniya aniqlanmagan (so‘rov hech qachon ketmaydi): spinner emas, xato', () => {
    ochish(null);
    expect(screen.queryByText('Hisoblanmoqda…')).toBeNull();
    expect(screen.getByText('Hisoblab bo‘lmadi')).toBeTruthy();
    expect(m.panel).not.toHaveBeenCalled();
  });
});
