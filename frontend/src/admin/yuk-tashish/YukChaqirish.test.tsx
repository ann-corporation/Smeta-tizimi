import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const m = vi.hoisted(() => ({ sozlama: vi.fn(), yoz: vi.fn(), yuklarim: vi.fn(), qosh: vi.fn(), kuzat: vi.fn(), marshrut: vi.fn(), toast: vi.fn() }));
vi.mock('../../api/t2-yuk-birjasi', async (orig) => ({ ...(await orig<typeof import('../../api/t2-yuk-birjasi')>()), ybSozlama: m.sozlama, ybYoz: m.yoz, ybYuklarim: m.yuklarim }));
vi.mock('../../api/t2-yuk-tashish', async (orig) => ({ ...(await orig<typeof import('../../api/t2-yuk-tashish')>()), ytYukQosh: m.qosh, ytEgaKuzat: m.kuzat }));
vi.mock('../../lib/yuk-tashish/geo', async (orig) => {
  const o = await orig<typeof import('../../lib/yuk-tashish/geo')>();
  return { ...o, GEO_PROVAYDER: { ...o.GEO_PROVAYDER, marshrut: m.marshrut, qidir: vi.fn(async () => []) } };
});
vi.mock('../../components/yuk/TileMap', () => ({ default: ({ yorliq }: { yorliq: string }) => <div role="img" aria-label={yorliq} /> }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
vi.mock('../../test02/KompaniyaTanlov', () => ({ useKompaniya: () => ({ joriy: { id: 8 } }) }));

import YukChaqirish from './YukChaqirish';

const URL_TOLIQ = '/admin/yuk-chaqirish?nom=Sement&tonna=2&a_nom=Zavod&a_lat=40.1&a_lng=65.4&b_nom=Obyekt&b_lat=40.2&b_lng=65.4&buyurtma=12';
const raqam = (el: HTMLElement) => (el.textContent ?? '').replace(/\D/g, '');
function ochish(url = URL_TOLIQ) {
  return render(<MemoryRouter initialEntries={[url]}><YukChaqirish /></MemoryRouter>);
}

beforeEach(() => {
  localStorage.clear();
  m.sozlama.mockResolvedValue({ ok: true, natija: { parametrlar: { stavka_tkm: 1000 }, komissiya_foiz: 0 } });
  m.yuklarim.mockResolvedValue({ ok: true, natija: { yuklar: [] } });
  m.marshrut.mockResolvedValue({ km: 10, daqiqa: 15, manba: 'yol' });
  m.yoz.mockImplementation(async (_k: number, amal: string) => (amal === 'saqla' ? { ok: true, id: 77, versiya: 1 } : { ok: true }));
  m.qosh.mockResolvedValue({ ok: true, natija: { id: 77 } });
  m.kuzat.mockResolvedValue({ ok: true, natija: { yuk_holat: 'elon', bron: null, joy: null, qabul_so_rov: false, buyurtma_id: 12 } });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('Mashina chaqirish (yuk-taksi buyurtmasi)', () => {
  it('so‘rovdan to‘ldirilgan forma: narx tasdiqdan OLDIN ko‘rinadi, sababi bilan, formulasiz', async () => {
    const { container } = ochish();
    await waitFor(() => expect(raqam(screen.getByTestId('narx'))).toBe('4420000')); // 10 km × 2 t × 1000 × bir tomon 1.7 × bugun 1.3 = 44 200,00
    expect(screen.getByText(/10 km yo‘l · 2 t yuk · bugun yuklash/)).toBeTruthy();
    expect(container.textContent).not.toMatch(/stavka|×|t·km|koeff/i);
    expect(screen.getAllByText(/so‘rovdan/).length).toBe(2); // ikkala nuqta manbasi ko'rsatilgan
  });

  it('1-bosish e’lon QILMAYDI: tasdiq oynasi o‘sha narxni ko‘rsatadi; «Tasdiqlash» — saqla → yuk_qosh → elon', async () => {
    ochish();
    await waitFor(() => expect(raqam(screen.getByTestId('narx'))).toBe('4420000'));
    fireEvent.click(screen.getByRole('button', { name: 'Mashina chaqirish' }));
    expect(m.yoz).not.toHaveBeenCalled();
    const oyna = screen.getByRole('dialog', { name: 'Buyurtmani tasdiqlang' });
    expect(raqam(within(oyna).getByTestId('tasdiq-narx'))).toBe('4420000');
    fireEvent.click(within(oyna).getByRole('button', { name: 'Tasdiqlash' }));
    await waitFor(() => expect(m.yoz).toHaveBeenCalledTimes(2));
    expect(m.yoz.mock.calls[0][1]).toBe('saqla');
    expect(m.yoz.mock.calls[0][2]).toMatchObject({ nom: 'Sement', tonna: 2, a_lat: 40.1, b_lat: 40.2, masofa_km: 10, narx_taklif_qqs_siz: 44200, narx_tavsiya_qqs_siz: 44200 });
    expect(m.qosh).toHaveBeenCalledWith(8, expect.objectContaining({ yuk_id: 77, narx_rejim: 'qat_iy', buyurtma_id: 12 }));
    expect(m.yoz.mock.calls[1][1]).toBe('elon');
    await waitFor(() => expect(screen.getByRole('region', { name: 'Buyurtma holati' })).toBeTruthy());
  });

  it('«O‘zgartirish» oynani yopadi, hech narsa yozilmaydi; narx o‘zgarsa oyna yopiladi', async () => {
    ochish();
    await waitFor(() => expect(raqam(screen.getByTestId('narx'))).toBe('4420000'));
    fireEvent.click(screen.getByRole('button', { name: 'Mashina chaqirish' }));
    fireEvent.click(screen.getByRole('button', { name: 'O‘zgartirish' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Mashina chaqirish' }));
    fireEvent.change(screen.getByLabelText('Og‘irlik, tonna'), { target: { value: '3' } });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(m.yoz).not.toHaveBeenCalled();
  });

  it('manzil koordinatasi yo‘q — tasdiq oynasi ochilmaydi, ogohlantirish', async () => {
    ochish('/admin/yuk-chaqirish?nom=Sement&tonna=2&a_nom=Zavod&b_nom=Obyekt');
    fireEvent.click(await screen.findByRole('button', { name: 'Mashina chaqirish' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(m.toast).toHaveBeenCalledWith('Yuk nomi, tonna va ikkala manzilni kiriting.', 'warn');
  });

  it('oldin tanlangan manzil nomi bo‘yicha o‘zi to‘ladi va manbasi yoziladi', async () => {
    localStorage.setItem('yuk-taksi:manzil:8', JSON.stringify({ zavod: { lat: 40.1, lng: 65.4 }, obyekt: { lat: 40.2, lng: 65.4 } }));
    ochish('/admin/yuk-chaqirish?nom=Sement&tonna=2&a_nom=Zavod&b_nom=Obyekt');
    await waitFor(() => expect(raqam(screen.getByTestId('narx'))).toBe('4420000'));
    expect(screen.getAllByText(/oldingi tanlovdan/).length).toBe(2);
  });

  it('server ro‘yxat o‘rniga { ok: true } qaytarsa sahifa yiqilmaydi', async () => {
    m.yuklarim.mockResolvedValue({ ok: true, natija: { ok: true } });
    m.sozlama.mockResolvedValue({ ok: true, natija: { ok: true } });
    ochish();
    expect(await screen.findByRole('button', { name: 'Mashina chaqirish' })).toBeTruthy();
  });
});
