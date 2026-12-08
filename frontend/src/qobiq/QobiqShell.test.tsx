import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const KOMP = vi.hoisted(() => ({
  v: {
    kompaniyalar: [
      { id: 1, nom: 'NEW TIMES', kod: 'nt', rol: 'boss', is_director: true, mavqe: null, turi: 'tashkilot' },
      { id: 2, nom: 'SINOV — Test (test)', kod: 's', rol: 'boss', is_director: true, mavqe: null, turi: 'tashkilot' },
      { id: 3, nom: 'Shaxsiy', kod: 'sh', rol: 'boss', is_director: true, mavqe: null, turi: 'shaxsiy' },
    ],
    joriy: { id: 1, nom: 'NEW TIMES', kod: 'nt', rol: 'boss', is_director: true, mavqe: null, turi: 'tashkilot' },
    joriyId: 1, tanla: vi.fn(), globalRejim: false, globalGa: vi.fn(), superadmin: false, kopKompaniya: true, yuklanmoqda: false,
    xato: '', authXato: false, qayta: vi.fn(), foydalanuvchi: { id: 9, login: 'a', ism: 'Anvar Test', email: null, holat: 'faol' },
  },
}));
vi.mock('../umumiy/kontekst/KompaniyaKontekst', () => ({ KompaniyaProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>, useKompaniya: () => KOMP.v }));
vi.mock('../api/hooks', () => ({ useSessiya: () => ({ isLoading: false, isError: false, data: { email: 'a@b.c' }, refetch: vi.fn(), isFetching: false }) }));
vi.mock('../api/t2-modul', () => ({ useModullar: () => ({ data: undefined }) }));
vi.mock('../api/t2-token', () => ({ tokenHolatOl: vi.fn(async (id: number) => ({ ok: true, natija: { balans: id === 3 ? 120 : 4300 } })) }));
vi.mock('../umumiy/ui/CommandPalette', () => ({ CommandPalette: () => null }));
import QobiqShell from './QobiqShell';

const qur = (yol = '/q/asboblar') => render(
  <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter initialEntries={[yol]}>
      <Routes><Route path="/q" element={<QobiqShell />}><Route path="asboblar" element={<div>ASBOBLAR</div>} /><Route path="suhbatlar" element={<div>SUHBAT</div>} /></Route></Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);

afterEach(() => { cleanup(); localStorage.clear(); });

describe('Qobiq qobig‘i', () => {
  it('chap relsda aynan 4 bo‘lim va pastki 4 tab', () => {
    qur();
    expect(screen.getByTestId('qobiq-rels').querySelectorAll('a')).toHaveLength(4);
    expect(screen.getByTestId('qobiq-tablar').querySelectorAll('button')).toHaveLength(4);
    expect(screen.getByText('ASBOBLAR')).toBeTruthy();
  });

  it('yuqori panel: ish joyi (SINOV yashirin), qidiruv, ikki hisob, «+», profil', async () => {
    qur();
    const sel = screen.getByTestId('qobiq-ish-joyi') as HTMLSelectElement;
    expect([...sel.options].map((o) => o.textContent)).toEqual(['🏢 NEW TIMES', '👤 Shaxsiy']);
    expect(screen.getByTestId('qobiq-qidiruv')).toBeTruthy();
    expect((await screen.findByTestId('balans-men')).textContent).toContain('Men');
    expect(await screen.findByText('120')).toBeTruthy();
    expect(screen.getByTestId('balans-kompaniya').textContent).toContain('Kompaniya');
    expect(screen.getByTestId('qobiq-qosh')).toBeTruthy();
    expect(screen.getByTestId('qobiq-profil').textContent).toBe('AT');
  });

  it('ish joyi almashtirish mavjud kontekst mantig‘iga uzatiladi', () => {
    qur();
    fireEvent.change(screen.getByTestId('qobiq-ish-joyi'), { target: { value: '3' } });
    expect(KOMP.v.tanla).toHaveBeenCalledWith(3);
  });

  it('«+» menyusi: Yangi chat, Obyekt, Hujjat', () => {
    qur();
    fireEvent.click(screen.getByTestId('qobiq-qosh'));
    expect(screen.getByTestId('qosh-chat')).toBeTruthy();
    expect(screen.getByTestId('qosh-obyekt')).toBeTruthy();
    expect(screen.getByTestId('qosh-hujjat')).toBeTruthy();
  });

  it('telefon tabi bo‘limga o‘tkazadi; profil menyusida «Eski ko‘rinish» bor', () => {
    qur();
    fireEvent.click(screen.getByTestId('tab-suhbatlar'));
    expect(screen.getByText('SUHBAT')).toBeTruthy();
    fireEvent.click(screen.getByTestId('qobiq-profil'));
    expect(screen.getByTestId('qobiq-eski')).toBeTruthy();
  });
});
