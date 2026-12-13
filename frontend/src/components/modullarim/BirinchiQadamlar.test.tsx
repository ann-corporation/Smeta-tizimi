import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const m = vi.hoisted(() => ({
  k: { globalRejim: false, joriy: { id: 5, is_director: true } as { id: number; is_director: boolean } | null },
  pult: { data: undefined as unknown },
  tanlov: { data: { tanlangan: [] as string[], tartib: [] as string[], versiya: 1, manba: 'server' } as unknown },
  saqla: vi.fn(),
  ob: { obyektlar: [] as unknown[], xato: '', yuklanmoqda: false },
}));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => m.k }));
vi.mock('../../api/t2-rahbar-pult', () => ({ useRahbarPult: (kid: number | null) => (kid == null ? { data: undefined } : m.pult) }));
vi.mock('../../api/t2-obyektlar-kesh', () => ({ useT2ObyektlarRoyxati: () => m.ob }));
vi.mock('../../api/t2-token', () => ({ tokenHolatOl: async () => ({ ok: true, natija: { balans: 1000 } }) }));
vi.mock('../../api/modullarim', () => ({
  MODUL_TANLOV_KALIT: 'modullarim', korildiYoz: vi.fn(), tanlovSaqla: m.saqla, useModulTanlov: () => m.tanlov,
}));
import { BirinchiQadamlar } from './BirinchiQadamlar';

const pult = (o: { obyekt?: number; smeta?: boolean; f2t?: number; f2q?: number; f3?: number } = {}) => ({
  portfel: { obyekt_soni: o.obyekt ?? 0, smeta: o.smeta ? { ustamasiz: 1, ustamali: 1 } : null },
  hujjat: { f2_tasdiqlangan: o.f2t ?? 0, f2_qoralama: o.f2q ?? 0, f2_tekshiruvda: 0, f3_soni: o.f3 ?? 0 },
});
const korsat = () => render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><BirinchiQadamlar /></MemoryRouter></QueryClientProvider>);

beforeEach(() => { localStorage.clear(); m.ob.obyektlar = []; m.k.globalRejim = false; m.k.joriy = { id: 5, is_director: true }; });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('BirinchiQadamlar', () => {
  it('bo‘sh ish joyida bitta asosiy tugma — smetani yuklash, balans F-2 soniga aylantiriladi', async () => {
    m.pult.data = pult();
    korsat();
    expect(screen.getByTestId('birinchi-qadamlar-keyingi').getAttribute('href')).toBe('/admin/obyektlar');
    expect(await screen.findByText(/1000 token/)).toBeTruthy();
    expect(screen.getByText(/taxminan 3 ta F-2/)).toBeTruthy();
  });

  it('smeta yuklangan — keyingi tugma faktga olib boradi', () => {
    m.pult.data = pult({ obyekt: 1, smeta: true });
    korsat();
    expect(screen.getByTestId('birinchi-qadamlar-keyingi').getAttribute('href')).toBe('/admin/fakt');
  });

  it('tasdiqlangan F-2 bor — karta ko‘rinmaydi', () => {
    m.pult.data = pult({ obyekt: 1, smeta: true, f2t: 1 });
    korsat();
    expect(screen.queryByTestId('birinchi-qadamlar')).toBeNull();
  });

  it('direktor emas yoki umumiy rejim — karta ko‘rinmaydi', () => {
    m.pult.data = pult();
    m.k.joriy = { id: 5, is_director: false };
    korsat();
    expect(screen.queryByTestId('birinchi-qadamlar')).toBeNull();
    cleanup();
    m.k.joriy = { id: 5, is_director: true }; m.k.globalRejim = true;
    korsat();
    expect(screen.queryByTestId('birinchi-qadamlar')).toBeNull();
  });

  it('yopilgach shu kompaniya uchun qayta chiqmaydi', () => {
    m.pult.data = pult();
    korsat();
    fireEvent.click(screen.getByRole('button', { name: /Birinchi qadamlarni yopish/ }));
    expect(screen.queryByTestId('birinchi-qadamlar')).toBeNull();
    cleanup();
    korsat();
    expect(screen.queryByTestId('birinchi-qadamlar')).toBeNull();
  });

  it('menyuni 4 qadamga soddalashtirish bir bosishda saqlanadi', async () => {
    m.pult.data = pult();
    m.saqla.mockResolvedValue({ tanlangan: ['obyektlar'], tartib: [], versiya: 2, manba: 'server' });
    korsat();
    fireEvent.click(screen.getByRole('button', { name: /Menyuda faqat shu 4 qadam qolsin/ }));
    await waitFor(() => expect(m.saqla).toHaveBeenCalledTimes(1));
    expect(m.saqla.mock.calls[0][0]).toBe(5);
    expect(m.saqla.mock.calls[0][1].tanlangan).toContain('fakt');
  });

  it('obyektlari ko‘p (yangi emas) ish joyida og‘ir pult so‘ralmaydi va karta chiqmaydi', () => {
    m.pult.data = pult();
    m.ob.obyektlar = [1, 2, 3, 4];
    korsat();
    expect(screen.queryByTestId('birinchi-qadamlar')).toBeNull();
  });
});
