// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/useF2Rejim', () => ({ useF2Rejim: () => 'shaxsiy' }));
import { NakopitelniyGrafik } from './NakopitelniyGrafik';

afterEach(cleanup);

describe('Nakopitelniy grafigi — bitta shkala', () => {
  it('smetaning 3% i bo‘lgan oy ustuni 3% balandlikda, ikkinchi shkala yo‘q', () => {
    const kesim = { oylar: ['2026-11'], qiymat: new Map([[1, new Map([['2026-11', { hajm: 1, summa: 30_000_000 }]])]]) };
    render(<NakopitelniyGrafik kesim={kesim} smeta={1_000_000_000} fakt={null} />);
    const ih = 260 - 22 - 28;
    const boyi = Number(screen.getByTestId('oy-ustun').getAttribute('height'));
    expect(boyi / ih).toBeCloseTo(0.03, 2);
    expect(screen.queryByText(/o‘ng shkala/)).toBeNull();
    // Kompaniya rejimi «shaxsiy»: «tasdiqlangan» deyilmaydi.
    expect(screen.queryByText(/Tasdiqlangan F2/)).toBeNull();
  });
});
