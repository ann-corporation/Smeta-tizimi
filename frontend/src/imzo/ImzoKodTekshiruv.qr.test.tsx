// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ImzoKodTekshiruv from './ImzoKodTekshiruv';
import { holatJavobi } from '../lib/imzo/qr-holat';

const T = 'T'.repeat(22);
const IMZO = { ok: true, xulosa: 'haqiqiy', hujjat: { turi: 'Forma-2', tahrir: null, sana: '2027-01-15', kompaniya: 'SINOV' }, imzolar: [{ id: 1, token: T, fayl_nomi: 'x', imzolovchi: 'Sinov', rol: 'pto', usul: 'tizim', tomon: 'pudratchi', imzolovchi_kompaniya: 'SINOV', nomidan_kompaniya: null, kod: '04HMA-SW9NF', vaqt: '2027-01-15T05:00:00.000Z', holat: 'haqiqiy', joriy: true, mazmun_xesh: 'a'.repeat(64) }] };
const QR = holatJavobi({ ok: true, xulosa: 'bekor', sabab: 'bekor_qilingan', joriy_token: null, hujjat: { turi: 'f2', raqam: '7', kompaniya: 'SINOV' }, dalil: { mazmun_xesh: 'a'.repeat(64), manba_mos: true, ozgargan: [] }, korish: 'ochiq', tomon: null }, T);
const korsat = (javob: unknown) => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(javob)));
  return render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={['/tekshir/04HMA-SW9NF']}><Routes><Route path="/tekshir/:kod" element={<ImzoKodTekshiruv />} /></Routes></MemoryRouter></QueryClientProvider>);
};
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('/tekshir/<kod> - QR bilan bir xil xulosa', () => {
  it('bekor qilingan hujjat: xulosa birinchi, haqiqiy imzo «hujjat haqiqiy» deb ko\'rsatilmaydi', async () => {
    korsat({ ...IMZO, qr: QR });
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toContain('Haqiqiy, lekin bekor qilingan (storno)');
    expect(screen.queryByText(/imzolangandan beri o‘zgarmagan/)).toBeNull(); expect(screen.queryByText(/Faqat imzo tekshirildi/)).toBeNull();
  });
  it('holat o\'qilmagan yoki chala: faqat imzo tekshirilgani aytiladi', async () => {
    for (const j of [IMZO, { ...IMZO, qr: { ok: true } }]) { korsat(j); await screen.findByText(/Faqat imzo tekshirildi/); expect(screen.queryByText(/storno/)).toBeNull(); cleanup(); }
  });
});
