/** Yo‘l xizmati javob bermasa narx va e’lon to‘xtaydi; qo‘lda masofa belgilanadi; taklif oynasida yo‘l masofasi. Raqamlar o‘ylab topilgan. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const m = vi.hoisted(() => ({ yoz: vi.fn(), marshrut: vi.fn(), toast: vi.fn(), chaqir: vi.fn() }));
vi.mock('../../api/t2-yuk-birjasi', async (orig) => ({ ...(await orig<typeof import('../../api/t2-yuk-birjasi')>()),
  ybSozlama: async () => ({ ok: true, natija: { parametrlar: { stavka_tkm: 1000 }, komissiya_foiz: 0 } }), ybYoz: m.yoz, ybYuklarim: async () => ({ ok: true, natija: { yuklar: [] } }) }));
vi.mock('../../api/t2-yuk-tashish', async (orig) => ({ ...(await orig<typeof import('../../api/t2-yuk-tashish')>()),
  ytYukQosh: async () => ({ ok: true, natija: { id: 77 } }), ytEgaKuzat: async () => ({ ok: false, code: 'NETWORK' }), ytChaqir: m.chaqir }));
vi.mock('../../lib/yuk-tashish/geo', async (orig) => { const o = await orig<typeof import('../../lib/yuk-tashish/geo')>(); return { ...o, GEO_PROVAYDER: { ...o.GEO_PROVAYDER, marshrut: m.marshrut } }; });
vi.mock('../../components/yuk/TileMap', () => ({ default: () => <div /> }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
vi.mock('../../test02/KompaniyaTanlov', () => ({ useKompaniya: () => ({ joriy: { id: 8 } }) }));

import YukChaqirish from './YukChaqirish';
import { TaklifOynasi } from './TaklifOynasi';

const URL = '/admin/yuk-chaqirish?nom=Sement&tonna=2&a_nom=Zavod&a_lat=40.1&a_lng=65.4&b_nom=Obyekt&b_lat=40.2&b_lng=65.4';
const ochish = () => render(<MemoryRouter initialEntries={[URL]}><YukChaqirish /></MemoryRouter>);
beforeEach(() => {
  m.chaqir.mockResolvedValue({ ok: false, code: 'SERVER_YANGILANMAGAN' });
  m.yoz.mockImplementation(async (_k: number, amal: string) => (amal === 'saqla' ? { ok: true, id: 77, versiya: 1 } : { ok: true }));
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('yo‘l masofasi', () => {
  it('xizmat javob bermasa narx yo‘q va e’lon bo‘lmaydi', async () => {
    m.marshrut.mockResolvedValue(null); ochish();
    await screen.findByTestId('yol-xato');
    expect(screen.getByRole('alert').textContent).toBe('Yo‘l masofasi hisoblanmadi — qayta urinish');
    expect(screen.queryByTestId('narx')?.textContent ?? '—').toBe('—');
    fireEvent.click(screen.getByRole('button', { name: 'Mashina chaqirish' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(m.yoz).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByTestId('yol-xato')).getByRole('button', { name: 'Qayta urinish' }));
    await waitFor(() => expect(m.marshrut).toHaveBeenCalledTimes(2));
  });
  it('qo‘lda yozilgan masofa belgilanadi va manbasi bilan saqlanadi', async () => {
    m.marshrut.mockResolvedValue(null); ochish();
    await screen.findByTestId('yol-xato');
    fireEvent.change(screen.getByLabelText('Masofani qo‘lda kiritish, km'), { target: { value: '5' } }); // chiziq ≈ 11 km
    expect(screen.getByText('Yo‘l to‘g‘ri chiziqdan qisqa bo‘lolmaydi.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Masofani qo‘lda kiritish, km'), { target: { value: '14' } });
    expect(screen.getByText('Masofa qo‘lda kiritilgan')).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('narx').textContent).not.toBe('—'));
    fireEvent.click(screen.getByRole('button', { name: 'Mashina chaqirish' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Tasdiqlash' }));
    await waitFor(() => expect(m.yoz).toHaveBeenCalled());
    expect(m.yoz.mock.calls[0][2]).toMatchObject({ masofa_km: 14, narx_hisob: { masofa_km: 14, manba: 'qolda' } });
  });
  it('yo‘l topilsa km va vaqt ko‘rsatiladi', async () => {
    m.marshrut.mockResolvedValue({ km: 17, daqiqa: 25, manba: 'yol' }); ochish();
    expect((await screen.findByTestId('yol-masofa')).textContent).toMatch(/17 km.*25/);
  });
});

describe('taklif oynasi', () => {
  const y = { nom: 'Qum', a_nom: 'Karyer', b_nom: 'Obyekt', masofa_km: 40, joydan_km: 8, tonna: 10, hajm_m3: null, narx_taklif_qqs_siz: 100000, a_lat: 40.1, a_lng: 65.4 };
  const oyna = () => render(<TaklifOynasi y={y} mendan={{ lat: 40.15, lng: 65.45 }} sarlavha="Taklif" soniya={60} jami={60} band={false} onQabul={vi.fn()} onOtkaz={vi.fn()} onTugadi={vi.fn()} />);
  it('yuklash joyigacha yo‘l masofasi va vaqti', async () => {
    m.marshrut.mockResolvedValue({ km: 12, daqiqa: 18, manba: 'yol' }); oyna();
    await waitFor(() => expect(screen.getByTestId('yuklash-yoli').textContent).toMatch(/12 km \(yo‘l bo‘yicha, .*18/));
    expect(m.marshrut).toHaveBeenCalledWith({ lat: 40.15, lng: 65.45 }, { lat: 40.1, lng: 65.4 });
  });
  it('yo‘l olinmasa raqam «to‘g‘ri chiziq» deb yoziladi', async () => {
    m.marshrut.mockResolvedValue(null); oyna();
    await waitFor(() => expect(screen.getByTestId('yuklash-yoli').textContent).toContain('8 km (to‘g‘ri chiziq bo‘yicha)'));
  });
});
