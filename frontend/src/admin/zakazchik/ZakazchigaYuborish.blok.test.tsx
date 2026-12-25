// @vitest-environment jsdom
/** Yuborishni server rad etadigan holatda tugma o'chiq va sababi yozilgan; kamchilik bo'lsa tasdiq so'ralishi oldindan ko'rinadi. */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../api/t2-tomon', () => ({ aloqalarOl: vi.fn(), taqdimYubor: vi.fn() }));
vi.mock('./taqdim-holat-hook', () => ({ useYuborilganTaqdim: () => ({ taqdim: null, yangila: vi.fn() }) }));
import { ZakazchigaYuborish } from './ZakazchigaYuborish';

afterEach(cleanup);

describe('Zakazchikka yuborish tugmasi', () => {
  it('blok bo‘lsa o‘chiq va sabab ko‘rinadi', () => {
    render(<ZakazchigaYuborish kompaniyaId={1} aktId={2} resurs="aosr" blok="Sinov mos emas: beton" />);
    expect(screen.getByRole<HTMLButtonElement>('button').disabled).toBe(true);
    expect(screen.getByTestId('yuborish-blok').textContent).toBe('Sinov mos emas: beton');
  });
  it('kamchilik bo‘lsa tugma faol, tasdiq so‘ralishi yozilgan', () => {
    render(<ZakazchigaYuborish kompaniyaId={1} aktId={2} resurs="aosr" kamchiliklar={['a', 'b']} />);
    expect(screen.getByRole<HTMLButtonElement>('button').disabled).toBe(false);
    expect(screen.getByTestId('yuborish-tasdiq-belgi').textContent).toContain('2');
  });
});
