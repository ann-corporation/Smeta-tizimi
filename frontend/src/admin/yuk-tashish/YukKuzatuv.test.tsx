import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { EgaKuzat } from '../../api/t2-yuk-tashish';

vi.mock('../../components/yuk/TileMap', () => ({ default: ({ yorliq, belgilar }: { yorliq: string; belgilar?: unknown[] }) => <div role="img" aria-label={yorliq} data-belgi={belgilar?.length ?? 0} /> }));

import YukKuzatuv, { YukKuzatuvKarta } from './YukKuzatuv';

const bron = { id: 5, holat: 'bron', qadam: 'yolda' as const, qabul_kod: '4821', tashuvchi: 'Ali Transport', telefon: '+998901112233', reyting: 4.8, reyting_soni: 12, qabul_nom: null, yetkazildi_vaqt: null, haydovchi: 'Vali' };
const d = (joy: EgaKuzat['joy'], b: EgaKuzat['bron'] = bron): EgaKuzat => ({ yuk_holat: 'yolda', buyurtma_id: null, qabul_so_rov: false, bron: b, joy });
const ol = (x: EgaKuzat) => render(<MemoryRouter><YukKuzatuvKarta d={x} yukId={77} /></MemoryRouter>);
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('Buyurtma kuzatuv kartasi', () => {
  it('yangi joy: xarita va oxirgi ma’lum joy vaqti (Toshkent), joriy qadam belgilangan', () => {
    ol(d({ lat: 41.3, lng: 69.2, vaqt: '2026-12-22T05:07:00Z', soniya_oldin: 180, iz: [] }));
    expect(screen.getByRole('img', { name: 'Mashina joyi' }).getAttribute('data-belgi')).toBe('1');
    expect(screen.getByText(/Oxirgi ma‘lum joy · 10:07 · 3 daqiqa oldin/)).toBeTruthy();
    expect(screen.getByText('Yo‘lda').closest('li')?.getAttribute('aria-current')).toBe('step');
    expect(screen.getByText('4821')).toBeTruthy();
  });
  it('eskirgan joy (25 daqiqa): xarita YO‘Q, «Joy: ma’lumot yo‘q» va oxirgi signal vaqti', () => {
    ol(d({ lat: 41.3, lng: 69.2, vaqt: '2026-12-22T05:07:00Z', soniya_oldin: 1500, iz: [] }));
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByText(/Joy: ma‘lumot yo‘q/)).toBeTruthy();
    expect(screen.getByText(/oxirgi signal 10:07 \(25 daqiqa oldin\)/)).toBeTruthy();
  });
  it('joy hali kelmagan: taxmin yo‘q, «ma’lumot yo‘q»', () => {
    ol(d(null));
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByText('Joy: ma‘lumot yo‘q')).toBeTruthy();
  });
  it('haydovchi topilmaguncha: birinchi qadam joriy, xabar', () => {
    ol({ yuk_holat: 'elon', buyurtma_id: null, qabul_so_rov: false, bron: null, joy: null });
    expect(screen.getByText('Haydovchi qidirilmoqda').closest('li')?.getAttribute('aria-current')).toBe('step');
    expect(screen.getByText(/Haydovchi hali qabul qilmadi/)).toBeTruthy();
  });
  it('server { ok: true } qaytarsa — xato matni, sahifa yiqilmaydi', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ ok: true, natija: { ok: true } })));
    render(<MemoryRouter><YukKuzatuv kompaniyaId={8} yukId={77} /></MemoryRouter>);
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toMatch(/Server javobi kutilgandek emas/);
  });
});
