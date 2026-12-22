import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const m = vi.hoisted(() => ({ marshrut: vi.fn() }));
vi.mock('../../lib/yuk-tashish/geo', async (orig) => {
  const o = await orig<typeof import('../../lib/yuk-tashish/geo')>();
  return { ...o, GEO_PROVAYDER: { ...o.GEO_PROVAYDER, marshrut: m.marshrut } };
});
vi.mock('../../components/yuk/TileMap', () => ({ default: ({ yorliq }: { yorliq: string }) => <div role="img" aria-label={yorliq} /> }));

import { YukKuzatuvKarta } from './YukKuzatuv';
import type { EgaKuzat } from '../../api/t2-yuk-tashish';

const B = { lat: 40.3, lng: 65.6 };
const d = (soniya: number): EgaKuzat => ({
  yuk_holat: 'bron', buyurtma_id: null, qabul_so_rov: false,
  bron: { id: 1, holat: 'faol', qadam: 'yolda', qabul_kod: '1234', tashuvchi: 'Sintetik', telefon: null, reyting: null, reyting_soni: 0, qabul_nom: null, yetkazildi_vaqt: null },
  joy: { lat: 40.2, lng: 65.5, vaqt: '2026-12-22T10:00:00Z', soniya_oldin: soniya, iz: [] },
});
const ochish = (x: EgaKuzat, b: typeof B | null = B) => render(<MemoryRouter><YukKuzatuvKarta d={x} yukId={3} b={b} /></MemoryRouter>);
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('Kuzatuv: yetib kelish vaqti', () => {
  it('yangi joy + yo‘l marshruti — daqiqa ko‘rsatiladi', async () => {
    m.marshrut.mockResolvedValue({ km: 20, daqiqa: 27, manba: 'yol' });
    ochish(d(60));
    await waitFor(() => expect(screen.getByTestId('eta').textContent).toContain('~27 daqiqa'));
    expect(m.marshrut).toHaveBeenCalledWith({ lat: 40.2, lng: 65.5 }, B);
  });
  it('joy eskirgan — «noma’lum», marshrut so‘ralmaydi', () => {
    ochish(d(30 * 60));
    expect(screen.getByTestId('eta').textContent).toContain('noma‘lum');
    expect(m.marshrut).not.toHaveBeenCalled();
  });
  it('B nuqta noma’lum yoki faqat taxminiy masofa — «noma’lum»', async () => {
    ochish(d(60), null);
    expect(screen.getByTestId('eta').textContent).toContain('noma‘lum');
    cleanup();
    m.marshrut.mockResolvedValue({ km: 20, daqiqa: 27, manba: 'taxminiy' });
    ochish(d(60));
    await waitFor(() => expect(m.marshrut).toHaveBeenCalled());
    expect(screen.getByTestId('eta').textContent).toContain('noma‘lum');
  });
});
