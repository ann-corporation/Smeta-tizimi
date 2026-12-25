import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MeterLegenda } from './FaktKorinish';

afterEach(cleanup);

describe('Fakt legendasi F-2 rejimiga mos', () => {
  it('shaxsiy rejimda «tasdiqlangan» deyilmaydi', () => {
    render(<MeterLegenda rejim="shaxsiy" />);
    const t = screen.getByTestId('meter-legenda').textContent ?? '';
    expect(t).toContain('pudratchi yakunlagan');
    expect(t).not.toContain('tasdiqlangan');
  });
  it('korporativ rejimda «tasdiqlangan»', () => {
    render(<MeterLegenda rejim="korporativ" />);
    expect(screen.getByTestId('meter-legenda').textContent).toContain('F2 da (tasdiqlangan)');
  });
});
