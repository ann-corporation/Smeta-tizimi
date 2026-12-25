import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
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
vi.mock('../api/t2-obyektlar-kesh', () => ({ useT2ObyektlarRoyxati: () => ({ obyektlar: [{ id: 5, nom: 'Anor residence' }, { id: 6, nom: 'SINOV obyekt' }], yuklanmoqda: false, xato: '' }) }));
vi.mock('../umumiy/ui/CommandPalette', () => ({ CommandPalette: () => null }));
import QobiqShell from './QobiqShell';
import { tokenHolatOl } from '../api/t2-token';
import { balansOzgardi } from '../lib/token/balans-signal';

const qur = (yol = '/q/asboblar') => render(
  <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter initialEntries={[yol]}>
      <Routes><Route path="/q" element={<QobiqShell />}><Route path="asboblar" element={<div>ASBOBLAR</div>} /><Route path="bosh" element={<div>BOSH</div>} /></Route></Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);

afterEach(() => { cleanup(); localStorage.clear(); });

describe('Qobiq qobig‘i', () => {
  it('chap relsda reestr bo‘limlari (direktor: Kompaniya bor, Pult yo‘q), pastki tabbarda 5 ta; Tarmoq yo‘q', () => {
    qur();
    const rels = [...screen.getByTestId('qobiq-rels').querySelectorAll('a')].map((a) => a.getAttribute('data-testid'));
    expect(rels).toEqual(['rels-bosh', 'rels-suhbat', 'rels-asboblar', 'rels-logistika', 'rels-ai', 'rels-kompaniya', 'rels-men']);
    expect([...screen.getByTestId('qobiq-tablar').querySelectorAll('button')].map((b) => b.getAttribute('data-testid'))).toEqual(['tab-bosh', 'tab-suhbat', 'tab-asboblar', 'tab-ai', 'tab-men']);
    expect(screen.queryByTestId('rels-tarmoq')).toBeNull();
    expect(screen.queryByTestId('rels-pult')).toBeNull();
    expect(screen.getByText('ASBOBLAR')).toBeTruthy();
  });

  it('superadmin Pult bo‘limini ko‘radi (rels), tabbarda yo‘q', () => {
    KOMP.v.superadmin = true;
    try {
      qur();
      expect(screen.getByTestId('rels-pult')).toBeTruthy();
      expect(screen.queryByTestId('tab-pult')).toBeNull();
    } finally { KOMP.v.superadmin = false; }
  });
  it('Variant A: data-variant="a" faqat qobiq ildizida (+ data-mavzu), chekka belgilari lucide (emoji emas)', () => {
    const { container } = qur();
    const ildiz = screen.getByTestId('qobiq-qobiq');
    expect(ildiz.getAttribute('data-variant')).toBe('a');
    expect(['tun', 'ganch']).toContain(ildiz.getAttribute('data-mavzu'));
    expect(container.querySelectorAll('[data-variant]')).toHaveLength(1); // boshqa joyga tarqalmagan
    expect(document.documentElement.hasAttribute('data-variant')).toBe(false); // /admin ildizi tegilmagan
    for (const a of screen.getByTestId('qobiq-rels').querySelectorAll('a')) expect(a.querySelector('svg.lucide')).toBeTruthy();
    for (const bt of screen.getByTestId('qobiq-tablar').querySelectorAll('button')) expect(bt.querySelector('svg.lucide')).toBeTruthy();
  });

  it('yuqori panel: ish joyi (SINOV yashirin), qidiruv, ikki hisob, «+», profil', async () => {
    qur();
    const sel = screen.getByTestId('qobiq-ish-joyi') as HTMLSelectElement;
    expect([...sel.options].map((o) => o.textContent)).toEqual(['🏢 NEW TIMES', '👤 Shaxsiy']);
    expect(screen.getAllByRole('searchbox')).toHaveLength(1); // yagona qidiruv
    expect(screen.queryByTestId('qobiq-eski-havola')).toBeNull(); // panelda «Eski ko‘rinish» yo‘q
    expect(screen.queryByText('QURAI')).toBeNull();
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

  it('«+» menyusida: Yangi obyekt va Yangi chat', () => {
    qur();
    fireEvent.click(screen.getByTestId('qobiq-qosh'));
    expect(screen.getByTestId('qosh-chat')).toBeTruthy();
    expect(screen.getByTestId('qosh-obyekt')).toBeTruthy();
    expect(screen.queryByTestId('qosh-hujjat')).toBeNull();
  });

  it('yagona qidiruv: obyekt va asbob bo‘yicha guruhlangan natija, SINOV yashirin', () => {
    qur();
    const inp = screen.getByTestId('qobiq-qidiruv');
    fireEvent.focus(inp);
    fireEvent.change(inp, { target: { value: 'ano' } });
    expect(screen.getByTestId('qidiruv-obyekt-5')).toBeTruthy();
    fireEvent.change(inp, { target: { value: 'sinov' } });
    expect(screen.queryByTestId('qidiruv-obyekt-6')).toBeNull();
  });

  it('telefon tabi bo‘limga o‘tkazadi; profil menyusida «Eski ko‘rinish» yo‘q', () => {
    qur();
    fireEvent.click(screen.getByTestId('tab-bosh'));
    expect(screen.getByText('BOSH')).toBeTruthy();
    fireEvent.click(screen.getByTestId('qobiq-profil'));
    expect(screen.queryByTestId('qobiq-eski')).toBeNull();
  });

  it('token sarflangach yuqori paneldagi balans qayta so‘rovsiz yangilanadi', async () => {
    qur();
    const komp = await screen.findByTestId('balans-kompaniya');
    await vi.waitFor(() => expect(komp.textContent).toContain('4\u2009300'));
    const oldin = vi.mocked(tokenHolatOl).mock.calls.length;
    act(() => balansOzgardi(1, 4250));
    await vi.waitFor(() => expect(screen.getByTestId('balans-kompaniya').textContent).toContain('4\u2009250'));
    expect(vi.mocked(tokenHolatOl).mock.calls.length).toBe(oldin);
  });
});
