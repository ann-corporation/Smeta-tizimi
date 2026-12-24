/** Ekranda Google yo'li (999 km) turganda ham bazaga va narxga faqat saqlanadigan manba (10 km) yoziladi. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const m = vi.hoisted(() => ({ yoz: vi.fn() }));
vi.mock('../../api/t2-yuk-birjasi', async (orig) => ({ ...(await orig<typeof import('../../api/t2-yuk-birjasi')>()),
  ybSozlama: async () => ({ ok: true, natija: { parametrlar: { stavka_tkm: 1000 }, komissiya_foiz: 0 } }), ybYoz: m.yoz, ybYuklarim: async () => ({ ok: true, natija: { yuklar: [] } }) }));
vi.mock('../../api/t2-yuk-tashish', async (orig) => ({ ...(await orig<typeof import('../../api/t2-yuk-tashish')>()),
  ytYukQosh: async () => ({ ok: true, natija: { id: 77 } }), ytEgaKuzat: async () => ({ ok: false, code: 'NETWORK' }) }));
vi.mock('../../lib/yuk-tashish/geo', async (orig) => {
  const o = await orig<typeof import('../../lib/yuk-tashish/geo')>();
  return { ...o, GEO_PROVAYDER: { ...o.GEO_PROVAYDER, marshrut: async () => ({ km: 10, daqiqa: 15, manba: 'yol' }) } };
});
vi.mock('../../lib/xarita/google', () => ({ useGoogleXarita: () => 'tayyor' }));
vi.mock('../../lib/xarita/yol', async (orig) => ({ ...(await orig<typeof import('../../lib/xarita/yol')>()),
  yolSora: async () => ({ ok: true, marshrutlar: [{ metr: 999_000, soniya: 3600, polyline: '_p~iF~ps|U_ulLnnqC' }] }) }));
vi.mock('../../components/yuk/TileMap', () => ({ default: () => <div /> }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: vi.fn() }));
vi.mock('../../test02/KompaniyaTanlov', () => ({ useKompaniya: () => ({ joriy: { id: 8 } }) }));

import YukChaqirish from './YukChaqirish';

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('Google natijasi saqlanadigan maydonlarga tushmaydi', () => {
  it('e’londa masofa_km = 10, narx shu masofadan', async () => {
    m.yoz.mockImplementation(async (_k: number, amal: string) => (amal === 'saqla' ? { ok: true, id: 77, versiya: 1 } : { ok: true }));
    render(<MemoryRouter initialEntries={['/admin/yuk-chaqirish?nom=Sement&tonna=2&a_nom=Zavod&a_lat=40.1&a_lng=65.4&b_nom=Obyekt&b_lat=40.2&b_lng=65.4']}><YukChaqirish /></MemoryRouter>);
    await screen.findByText(/999 km/); // jonli yo'l ekranda
    await waitFor(() => expect(screen.getByTestId('narx').textContent?.replace(/\D/g, '')).toBe('4420000'));
    fireEvent.click(screen.getByRole('button', { name: 'Mashina chaqirish' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Tasdiqlash' }));
    await waitFor(() => expect(m.yoz).toHaveBeenCalled());
    const yozildi = m.yoz.mock.calls[0][2];
    expect(yozildi).toMatchObject({ masofa_km: 10 });
    expect(JSON.stringify(m.yoz.mock.calls)).not.toContain('999');
  });
});
