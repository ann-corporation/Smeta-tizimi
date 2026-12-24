/** Bosh va Tarmoq: ulashilgan obyekt sanoqda va ro'yxatda; «Ochish» aynan topshiriqqa; boshqa ish joyiga bir bosish. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const ST = vi.hoisted(() => ({ tanla: vi.fn() }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ globalRejim: false, superadmin: false, foydalanuvchi: { id: 1 }, tanla: ST.tanla, joriy: { id: 5, rol: 'pto', permissions: [] } }) }));
vi.mock('../useNavKontekst', () => ({ useNavKontekst: () => ({ superadmin: false, rol: 'pto', permissions: [] }) }));
vi.mock('../useKutilmoqda', () => ({ useKutilmoqda: () => ({ data: { jami: 1, oqilmagan: 0, qatorlar: [{ tur: 'tasdiq', manba_jadval: 't2_topshiriq', manba_id: 11, obyekt_id: 100, sarlavha: 'Tekshiruv', kimdan: 'Qurilish A', muddat: null, holat: 'berildi', amallar: ['ochish'], summa: null, yaratilgan: '2026-12-01', kechikkan: false, oqilmagan: false, bildirishnoma_idlar: [] }] }, isPending: false, isError: false, refetch: vi.fn() }) }));
vi.mock('../../components/vizual/RahbarKartalari', () => ({ RahbarKartalari: () => null }));
vi.mock('../../umumiy/ui/useIyerarxiya', async (asl) => ({ ...(await asl<object>()), useIyerarxiya: () => null }));
vi.mock('../../api/t2-obyektlar-kesh', async (asl) => ({ ...(await asl<object>()), useT2ObyektlarRoyxati: () => ({ obyektlar: [], xato: '', yuklanmoqda: false }) }));
vi.mock('../../suhbat/SuhbatlarSahifa', () => ({ default: ({ bosh }: { bosh: { tepa: React.ReactNode; royxatBoshi?: React.ReactNode; oyna: React.ReactNode } }) => <><div>{bosh.tepa}</div><div>{bosh.royxatBoshi}</div><div>{bosh.oyna}</div></> }));

import { BoshBolim } from '../bolimlar';
import { TarmoqBolim } from '../TarmoqBolim';

const grant = { aloqa_id: 3, qarshi_kompaniya_id: 9, qarshi_nom: 'Qurilish A', qarshi_rol: 'pudratchi', obyekt_id: 100, obyekt_nom: 'Maktab', shartnoma: null, f2: null, kutayotgan_taqdim: 0 };
const umumiy = { obyekt_id: 300, nom: 'Ombor binosi', tur: null, hudud: null, manzil: null, holat: null, bosqich: 'qurilish', boshqaruvchi: null, eng_kuchli: 'egasi', munosabatlar: [{ kompaniya_id: 7, kompaniya_nom: 'Boshqa MCHJ', sabab: 'egasi', rol: 'egasi', bitim_id: null, bitim_turi: null, bitim_nom: null }] };
beforeEach(() => {
  ST.tanla.mockReset();
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const u = String(url);
    const j = u.includes('bolim=obyektlar') ? { ok: true, natija: [grant] } : u.includes('bolim=aloqalar') ? { ok: true, natija: [{ id: 3, men_rol: 'zakazchik' }] } : u.includes('umumiy=1') ? { ok: true, obyektlar: [umumiy] } : { ok: false, error: 'x' };
    return { status: 200, json: async () => j, text: async () => JSON.stringify(j) };
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const Joy = () => <div data-testid="joy">{useLocation().pathname + useLocation().search}</div>;
const qur = (el: React.ReactNode, yol = '/q/bosh') => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={[yol]}>{el}<Joy /></MemoryRouter></QueryClientProvider>);

describe('Bosh va Tarmoq: ikkinchi tomon', () => {
  it('o‘z obyekti 0, ulashilgani 1: ro‘yxatda va «Obyektlar» sanog‘ida', async () => {
    qur(<BoshBolim />);
    expect(await screen.findByTestId('ulashilgan-100')).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('holat-obyektlar-qiymat').textContent).toBe('1'));
  });

  it('«Kutilmoqda → Ochish» umumiy sahifaga emas, aynan topshiriqqa', async () => {
    qur(<BoshBolim />);
    fireEvent.click((await screen.findAllByTestId('kutilmoqda-karta'))[0]);
    expect(screen.getByTestId('joy').textContent).toBe('/q/bosh?k=1&topshiriq=11');
    expect(await screen.findByTestId('topshiriq-oyna')).toBeTruthy();
  });

  it('?o= boshqa ish joyiniki: Bugun emas, o‘tish tugmasi', async () => {
    qur(<BoshBolim />, '/q/bosh?o=300');
    fireEvent.click(await screen.findByRole('button', { name: 'Boshqa MCHJ ish joyiga o‘tib ochish' }));
    expect(ST.tanla).toHaveBeenCalledWith(7);
    expect(screen.queryByTestId('bugun-oyna')).toBeNull();
  });

  it('Tarmoq: ish joyi yozilgan va bir bosishda o‘tiladi', async () => {
    qur(<TarmoqBolim />);
    expect((await screen.findByTestId('tarmoq-ish-joyi')).textContent).toContain('Boshqa MCHJ');
    fireEvent.click(screen.getByTestId('tarmoq-otib-300'));
    expect(ST.tanla).toHaveBeenCalledWith(7);
    expect(screen.getByTestId('joy').textContent).toBe('/q/bosh?o=300');
  });
});
