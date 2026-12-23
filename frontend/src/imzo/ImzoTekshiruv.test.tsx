// @vitest-environment jsdom
// /t/<token>: xulosa birinchi, amal tugmasi, kirish havolasi qaytish bilan, server xatosi «soxta» emas. Sintetik ma'lumot.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ImzoTekshiruv from './ImzoTekshiruv';
import { holatJavobi } from '../lib/imzo/qr-holat';

const T = 'N'.repeat(22), Y = 'M'.repeat(22), SHA = 'a'.repeat(64);
const javob = (o: Record<string, unknown> = {}) => ({ ...holatJavobi({ ok: true, xulosa: 'amalda', sabab: 'mos', korish: 'ochiq', hujjat: { turi: 'f2', raqam: '7', oy: '2027-01-01', kompaniya: 'Pudrat MChJ' }, dalil: { mazmun_xesh: SHA, manba_mos: true, ozgargan: [] }, ...o }, T), imzolar: [] });
const Manzil = () => { const l = useLocation(); return <pre data-testid="manzil">{JSON.stringify([l.pathname, l.state])}</pre>; };
function korsat(qr: { status?: number; body: unknown }, ruxsat: { status: number; body: unknown } = { status: 401, body: { ok: false, code: 'SESSIYA_YOQ' } }, token = T) {
  const f = vi.fn(async (u: string) => { const x = String(u).startsWith('/api/qr-holat') ? { status: 200, ...qr } : ruxsat; return new Response(JSON.stringify(x.body), { status: x.status }); });
  vi.stubGlobal('fetch', f);
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={['/t/' + token]}><Routes><Route path="/t/:token" element={<ImzoTekshiruv />} /><Route path="*" element={<Manzil />} /></Routes></MemoryRouter></QueryClientProvider>);
  return f;
}
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('/t/<token>', () => {
  it('kirmagan: xulosa, qog\'ozdagi raqam; kirish shu sahifaga qaytaradi; asl nusxa so\'ralmaydi', async () => {
    const f = korsat({ body: javob() });
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toContain('Haqiqiy va amalda');
    expect(screen.getByText('7')).toBeTruthy(); expect(f).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('link', { name: /Kirish/ })); expect(JSON.parse(screen.getByTestId('manzil').textContent!)).toEqual(['/', { qaytish: '/t/' + T }]);
  });
  it('F-2 tomoni: panelga avtomatik o\'tmaydi - bekor ekani ko\'rinadi', async () => {
    korsat({ body: javob({ xulosa: 'bekor', sabab: 'bekor_qilingan', korish: 'tomon', tomon: { egasi: true, amallar: [], yetishmaydi: [], bogliq: [], tekshiruvlar: [] } }) }, { status: 200, body: { ok: true, tur: 'nashr', hujjat_id: null } });
    expect(await screen.findByText('Haqiqiy, lekin bekor qilingan (storno)')).toBeTruthy(); expect(screen.getByText('Hozir sizdan hech narsa kutilmayapti.')).toBeTruthy();
    expect(await screen.findByText('Bu nashrning fayl nusxasi tizimda saqlanmagan.')).toBeTruthy(); expect(screen.queryByRole('link', { name: /Kirish/ })).toBeNull();
  });
  it('tomon: keyingi amal tugmasi, yo\'l, yetishmaydigan va bog\'liq hujjatlar', async () => {
    korsat({ body: javob({ korish: 'tomon', tomon: { egasi: true, chiqargan: 'Sinov Pto', ichki_holat: 'approved', amallar: [{ kalit: 'zanjir_qaror', id: 5 }], yetishmaydi: ['skan'], tekshiruvlar: [],
      bogliq: [{ tur: 'forma3', raqam: '3-1', sana: '2027-01-31', holat: 'tayyor' }], zanjir: { holat: 'jarayonda', raund: 1, qadamlar: [{ tartib: 1, rol: 'pto', kompaniya: 'Pudrat MChJ', holat: 'navbat', sizniki: true }] } } }) }, { status: 403, body: { ok: false, code: 'RUXSAT_YOQ' } });
    expect((await screen.findByTestId('qr-amal-zanjir_qaror')).getAttribute('href')).toBe('/admin/hujjat-aylanish?zanjir=5');
    for (const x of ['Imzolangan skan biriktirilmagan', /Forma-3 № 3-1 · 31\.01\.2027 · Tayyor/, 'Sizning navbatingiz', 'Sinov Pto']) expect(screen.getByText(x)).toBeTruthy();
  });
  it('eskirgan: joriy nusxa havolasi; o\'zgargan: nimasi', async () => {
    korsat({ body: javob({ xulosa: 'yangi_tahrir', sabab: 'yangi_nashr', joriy_token: Y }) }); expect((await screen.findByTestId('qr-amal-joriy_nusxa')).getAttribute('href')).toBe('/t/' + Y); cleanup();
    korsat({ body: javob({ xulosa: 'ozgargan', sabab: 'mazmun_ozgargan', dalil: { ozgargan: ['qatorlar'], manba_mos: false } }) }); expect(await screen.findByText(/Ish qatorlari va hajmlari/)).toBeTruthy();
  });
  it('404 va buzilgan havola - «Topilmadi yoki soxta»; xato, chala {ok:true} - «soxta degani emas»', async () => {
    korsat({ status: 404, body: { ok: false, code: 'TOPILMADI' } }); expect(await screen.findByText('Topilmadi yoki soxta')).toBeTruthy(); cleanup();
    const f = korsat({ body: {} }, undefined, 'qisqa'); expect(await screen.findByText('Topilmadi yoki soxta')).toBeTruthy(); expect(f).not.toHaveBeenCalled(); cleanup();
    for (const x of [{ status: 500, body: { ok: false, code: 'SERVER_XATO' } }, { body: { ok: true } }]) { korsat(x); expect((await screen.findByRole('alert')).textContent).toContain('soxta degani emas'); expect(screen.queryByTestId('qr-xulosa')).toBeNull(); cleanup(); }
  });
  it('PDF fayl: «mos emas» deyilmaydi, sababi aytiladi', async () => {
    korsat({ body: javob() }); const inp = await screen.findByLabelText('Faylni tanlang');
    const b = new TextEncoder().encode('%PDF-1.7 sinov'); const f = new File([b], 'a.pdf'); Object.defineProperty(f, 'arrayBuffer', { value: async () => b.buffer });
    fireEvent.change(inp, { target: { files: [f] } }); expect(await screen.findByText(/PDF faylni avtomatik solishtirib bo‘lmaydi/)).toBeTruthy(); expect(screen.queryByText(/Mos emas/)).toBeNull();
  });
});
