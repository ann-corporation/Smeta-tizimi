// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { LoyihaStack } from './ObyektGrafik';
import type { FinancialTotals } from './financials';

vi.mock('../../lib/useF2Rejim', () => ({ useF2Rejim: () => 'usta' }));
afterEach(cleanup);

const yoq = { known: 0, present: 0, missing: 1 };
const fin = { smeta: yoq, f2: yoq, fakt: yoq } as unknown as FinancialTotals;

describe('LoyihaStack', () => {
  it('smetasi noma’lum shartnoma jimgina tushib qolmaydi', () => {
    render(<LoyihaStack qatorlar={[{ kalit: 'a', nom: 'Sinov shartnoma', fin }]} />);
    expect(screen.getByTestId('stack-chetda').textContent).toContain('Sinov shartnoma');
    expect(screen.getByTestId('stack-chetda').textContent).toContain('smeta noma’lum');
  });
});
