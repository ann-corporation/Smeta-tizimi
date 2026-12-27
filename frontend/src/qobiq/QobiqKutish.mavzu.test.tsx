/** Skelet birinchi chizishdanoq tanlangan mavzuda bo'ladi (qorong'i ilovada yorug' miltillash yo'q). */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { _mavzuniQaytaOqi } from '../umumiy/ui/Mavzu';
import { QobiqSkelet } from './QobiqKutish';

afterEach(() => { cleanup(); localStorage.clear(); _mavzuniQaytaOqi(); });

describe('QobiqSkelet mavzusi', () => {
  it('sukut (qorong‘i) — data-mavzu="tun"', () => {
    render(<QueryClientProvider client={new QueryClient()}><QobiqSkelet /></QueryClientProvider>);
    expect(screen.getByTestId('qobiq-skelet').getAttribute('data-mavzu')).toBe('tun');
  });
  it('saqlangan yorug‘ mavzu — data-mavzu="ganch"', () => {
    localStorage.setItem('fz-mavzu', 'ganch');
    _mavzuniQaytaOqi();
    render(<QueryClientProvider client={new QueryClient()}><QobiqSkelet /></QueryClientProvider>);
    expect(screen.getByTestId('qobiq-skelet').getAttribute('data-mavzu')).toBe('ganch');
  });
});
