// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ImzoKodTekshiruv, { kodTozala } from './ImzoKodTekshiruv';
import * as api from '../api/t2-imzo';
import * as mazmun from '../lib/imzo/mazmun';

const XESH = 'b'.repeat(64);
const imzo = (o: Record<string, unknown> = {}) => ({
  imzolovchi: 'Test Imzochi', rol: 'pto', usul: 'tizim', tomon: 'pudratchi', imzolovchi_kompaniya: 'Pudrat MChJ', nomidan_kompaniya: null, kod: '04HMA-SW9NF',
  vaqt: '2026-12-18T09:30:00.123Z', holat: 'haqiqiy', imzo_haqiqiy: true, zanjir_ok: true, kalit_bekor: false, shubhali: false, hujjat_holat: 'ozgarmagan',
  mazmun_xesh: XESH, hujjat_sha256: 'a'.repeat(64), joriy: true, ...o,
});
const ochiq = (xulosa: string, o: Record<string, unknown> = {}) => ({ ok: true as const, tur: 'imzo' as const, xulosa, hujjat: { turi: 'F-2', tahrir: '3', sana: '2026-12-18T00:00:00Z', kompaniya: 'Pudrat MChJ' }, imzolar: [imzo(o)] });

function korsat(yol: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><MemoryRouter initialEntries={[yol]}><Routes><Route path="/tekshir" element={<ImzoKodTekshiruv />} /><Route path="/tekshir/:kod" element={<ImzoKodTekshiruv />} /></Routes></MemoryRouter></QueryClientProvider>);
}
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('ImzoKodTekshiruv: fayl tarmoqqa chiqmaydi (yuklash-qoriqchi BOSHLIQ istisnosi asosi)', () => {
  it('fayl tanlanganda fetch / sendBeacon / XHR chaqirilmaydi; xesh brauzerda hisoblanadi', async () => {
    const s = vi.spyOn(api, 'kodTekshir').mockResolvedValue(ochiq('haqiqiy') as never);
    vi.spyOn(mazmun, 'hujjatMazmunXeshi').mockResolvedValue(XESH);
    const fetchSpy = vi.fn(); vi.stubGlobal('fetch', fetchSpy);
    const beacon = vi.fn(); Object.defineProperty(navigator, 'sendBeacon', { value: beacon, configurable: true });
    const xhr = vi.spyOn(XMLHttpRequest.prototype, 'open');
    const { container } = korsat('/tekshir/04HMA-SW9NF');
    await waitFor(() => expect(container.querySelector('[data-holat="haqiqiy"]')).toBeTruthy());
    const inp = screen.getByLabelText('Faylni tanlang') as HTMLInputElement;
    const fayl = new File([new Uint8Array([1, 2, 3])], 'akt.xlsx');
    Object.defineProperty(fayl, 'arrayBuffer', { value: async () => new Uint8Array([1, 2, 3]).buffer });
    fireEvent.change(inp, { target: { files: [fayl] } });
    await screen.findByText(/Mos: fayl mazmuni/);
    expect(fetchSpy).toHaveBeenCalledTimes(0);
    expect(beacon).toHaveBeenCalledTimes(0);
    expect(xhr).toHaveBeenCalledTimes(0);
    expect(s).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });
});

describe('ImzoKodTekshiruv', () => {
  it('kodTozala: Crockford va shakl', () => {
    expect(kodTozala('04hma sw9nf')).toBe('04HMA-SW9NF');
    expect(kodTozala('O4HMA-SW9NF')).toBe('04HMA-SW9NF');
    expect(kodTozala('xyz')).toBeNull();
  });

  it('haqiqiy: tur, tahrir, kompaniya, rol, xesh va «o\'zgarmagan» xulosa; summa/ichki id yo\'q', async () => {
    const s = vi.spyOn(api, 'kodTekshir').mockResolvedValue(ochiq('haqiqiy') as never);
    const { container } = korsat('/tekshir/04hma-sw9nf');
    await waitFor(() => expect(container.querySelector('[data-holat="haqiqiy"]')).toBeTruthy());
    expect(s).toHaveBeenCalledWith('04HMA-SW9NF');
    const matn = container.textContent ?? '';
    for (const x of ['F-2', 'Pudrat MChJ', 'Test Imzochi', 'pto', XESH, '04HMA-SW9NF', 'o‘zgarmagan']) expect(matn, x).toContain(x);
    for (const taqiq of ['summa', 'so‘m', 'hujjat_id', 'token']) expect(matn.toLowerCase(), taqiq).not.toContain(taqiq);
  });

  it('o\'zgargan hujjat: ogohlantirish matni, «haqiqiy» emas', async () => {
    vi.spyOn(api, 'kodTekshir').mockResolvedValue(ochiq('hujjat_ozgargan', { holat: 'hujjat_ozgargan', hujjat_holat: 'ozgargan' }) as never);
    const { container } = korsat('/tekshir/04HMA-SW9NF');
    await waitFor(() => expect(container.querySelector('[data-holat="hujjat_ozgargan"]')).toBeTruthy());
    expect(container.textContent).toContain('o‘zgartirilgan');
    expect(container.querySelector('[data-holat="haqiqiy"]')).toBeNull();
  });

  it('topilmadi (404): «Topilmadi» va qayta kiritish shakli; kod yaroqsiz bo\'lsa so\'rov yuborilmaydi', async () => {
    const s = vi.spyOn(api, 'kodTekshir').mockResolvedValue({ ok: false, code: 'TOPILMADI', status: 404 });
    korsat('/tekshir/ZZZZZ-ZZZZZ');
    await screen.findByText('Topilmadi');
    expect(screen.getByLabelText('Imzo kodi')).toBeTruthy();
    cleanup(); s.mockClear();
    korsat('/tekshir/xyz');
    await screen.findByText('Topilmadi');
    expect(s).not.toHaveBeenCalled();
  });

  it('/tekshir (kodsiz): kiritish shakli, tugma kod to\'g\'ri bo\'lmaguncha o\'chiq', async () => {
    korsat('/tekshir');
    const tugma = await screen.findByRole('button', { name: 'Tekshirish' });
    expect((tugma as HTMLButtonElement).disabled).toBe(true);
  });

  it('429: «juda ko\'p urinish» xabari', async () => {
    vi.spyOn(api, 'kodTekshir').mockResolvedValue({ ok: false, code: 'KOP_URINISH', status: 429 });
    korsat('/tekshir/04HMA-SW9NF');
    await screen.findByText(/Juda ko‘p urinish/);
  });
});
