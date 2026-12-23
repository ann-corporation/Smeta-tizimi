import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { shkala, UlushTasma, Ustun } from './Chizma';

afterEach(cleanup);
describe('chizma', () => {
  it('noma’lum ustun shtrix bo‘lib chiziladi, nol esa shtrix emas', () => {
    const sh = shkala([null, 10]);
    const a = render(<Ustun gacha={null} rang="a" sh={sh} />); expect(a.container.querySelector('[data-nomalum]')).toBeTruthy(); cleanup();
    const b = render(<Ustun gacha={0} rang="a" sh={sh} />); expect(b.container.querySelector('[data-nomalum]')).toBeNull();
  });
  it('tasma: noma’lum qism shtrix va matnli muqobilda ham aytiladi', () => {
    const r = render(<UlushTasma m={{ tur: 'ulush', nom: 'Pul', nomalumBor: true, qismlar: [{ id: 'x', nom: 'X', qiymat: 5, rang: 'a' }] }} />);
    expect(r.container.querySelector('[data-nomalum]')).toBeTruthy(); expect(screen.getByRole('img').getAttribute('aria-label')).toContain('noma’lum');
  });
});
