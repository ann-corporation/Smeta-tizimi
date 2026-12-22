import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';

const oqi = vi.fn();
vi.mock('../../../api/t2-boshqaruv', () => ({ boshqaruvOqi: (...a: unknown[]) => oqi(...a), boshqaruvYoz: vi.fn() }));

import { KamchilikNavbat } from './KamchilikNavbat';

describe('KamchilikNavbat — javob shakli', () => {
  beforeEach(() => oqi.mockReset());

  it('ikki marta o‘ralgan javobda ({ ok, natija } ichida) sahifa yiqilmaydi, xato ko‘rsatadi', async () => {
    oqi.mockImplementation(async (bolim: string) => bolim === 'kamchilik'
      ? { ok: true, natija: { ok: true, natija: { soni: {}, qatorlar: [] } } }
      : { ok: true, natija: { ok: true, natija: [] } });
    render(<KamchilikNavbat />);
    await waitFor(() => expect(screen.getByText('Noto‘g‘ri javob')).toBeTruthy());
    expect(screen.getByTestId('kamchilik-navbat')).toBeTruthy();
  });

  it('faqat { ok: true } kelsa ham yiqilmaydi', async () => {
    oqi.mockResolvedValue({ ok: true, natija: undefined });
    render(<KamchilikNavbat />);
    await waitFor(() => expect(screen.getByText('Noto‘g‘ri javob')).toBeTruthy());
  });

  it('to‘g‘ri javobda bo‘sh ro‘yxat xabari chiqadi', async () => {
    oqi.mockImplementation(async (bolim: string) => bolim === 'kamchilik' ? { ok: true, natija: { soni: {}, qatorlar: [] } } : { ok: true, natija: [] });
    render(<KamchilikNavbat />);
    await waitFor(() => expect(screen.getByText('Kamchiliklar yo‘q')).toBeTruthy());
  });
});
