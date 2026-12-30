import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SKELET_CHEGARA_S, SkeletNazorati } from './QobiqKutish';

afterEach(() => { cleanup(); vi.useRealTimers(); });

const chiz = (ichi: React.ReactNode) => render(
  <QueryClientProvider client={new QueryClient()}><div data-qobiq=""><SkeletNazorati /><main>{ichi}</main></div></QueryClientProvider>,
);
const kut = (s: number) => act(() => { vi.advanceTimersByTime(s * 1000); });

describe('uzoq skelet', () => {
  it('8 soniyadan keyin «Qayta urinish» chiqadi', () => {
    vi.useFakeTimers();
    chiz(<div className="skel" />);
    kut(SKELET_CHEGARA_S - 1);
    expect(screen.queryByTestId('skelet-uzoq')).toBeNull();
    kut(1);
    expect(screen.getByRole('button', { name: 'Qayta urinish' })).toBeTruthy();
  });
  it('sahifaning oʻz «Qayta urinish» tugmasi boʻlsa ikkinchisi chiqmaydi', () => {
    vi.useFakeTimers();
    chiz(<><div className="skel" /><button type="button">Qayta urinish</button></>);
    kut(SKELET_CHEGARA_S + 2);
    expect(screen.queryByTestId('skelet-uzoq')).toBeNull();
  });
});
