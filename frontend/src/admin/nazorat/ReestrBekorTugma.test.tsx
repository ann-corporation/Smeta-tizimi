import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';

const yoz = vi.hoisted(() => vi.fn());
vi.mock('../../api/supabase', () => ({ yozAmali: yoz }));

import { ReestrBekorTugma } from './ReestrBekorTugma';
import { RaqamNatijaKorinish } from './RaqamNazorat';
import type { RaqamNatija } from '../../api/t2-document-control';

const qator = (over: Record<string, unknown> = {}) => ({ reestr_id: 41, versiya: 3, raqam: 'R-77', qqssiz: 1234567.5, qqs_bilan: null, obyekt_ish: 'Ish', obyekt_nom: 'Navoiy bog‘', mumkin: true, sabab_kod: null, ...over });
const javob = (qatorlar: unknown[]) => ({ ok: true, status: 200, json: async () => ({ ok: true, akt_id: 5, qatorlar }) });
const fetchMock = vi.fn();

function ochish(ui = <ReestrBekorTugma kompaniyaId={1} aktId={5} />) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const inv = vi.spyOn(qc, 'invalidateQueries');
  render(<QueryClientProvider client={qc}><MemoryRouter>{ui}</MemoryRouter></QueryClientProvider>);
  return { inv };
}

beforeEach(() => { fetchMock.mockReset(); yoz.mockReset(); vi.stubGlobal('fetch', fetchMock); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('ReestrBekorTugma', () => {
  it('tugma faqat yopsa bo‘ladigan qatorda; bosilganda raqam, obyekt, summa va oldindan to‘ldirilgan sabab', async () => {
    fetchMock.mockResolvedValue(javob([qator()]));
    ochish();
    fireEvent.click(await screen.findByTestId('reestr-bekor-tugma'));
    expect(screen.getByTestId('reestr-bekor-raqam').textContent).toBe('R-77');
    expect(screen.getByTestId('reestr-bekor-forma').textContent).toContain('Navoiy bog‘');
    expect(screen.getByTestId('reestr-bekor-summa').textContent).toMatch(/1\D?234\D?567/);
    expect((screen.getByTestId('reestr-bekor-sabab') as HTMLInputElement).value).toBe('Akt bekor qilingan');
    expect(fetchMock.mock.calls[0][0]).toContain('amal=reestr-bekor-korish');
  });

  it('bir bosish: sabab (tahrirlangan) + reestr id + versiya yuboriladi, ro‘yxat yangilanadi', async () => {
    fetchMock.mockResolvedValue(javob([qator()]));
    yoz.mockResolvedValue({ ok: true });
    const { inv } = ochish();
    fireEvent.click(await screen.findByTestId('reestr-bekor-tugma'));
    fireEvent.change(screen.getByTestId('reestr-bekor-sabab'), { target: { value: 'Qayta yozilgan' } });
    fireEvent.click(screen.getByTestId('reestr-bekor-tasdiq'));
    await waitFor(() => expect(yoz).toHaveBeenCalledTimes(1));
    const yuk = yoz.mock.calls[0][0];
    expect(yuk).toMatchObject({ amal: 'f2_reestr_bekor_v1', kompaniya_id: 1, reestr_id: 41, kutilgan_versiya: 3, sabab: 'Qayta yozilgan' });
    expect(yuk.operation_id).toMatch(/^[0-9a-f-]{36}$/);
    await waitFor(() => expect(inv).toHaveBeenCalledWith({ queryKey: ['raqamNazorat'] }));
  });

  it('server rad etsa — tushunarli xabar, xom kod emas; versiya ziddiyatida ro‘yxat yangilanadi', async () => {
    fetchMock.mockResolvedValue(javob([qator()]));
    yoz.mockResolvedValue({ ok: false, code: 'VERSIYA_ZIDDIYAT' });
    const { inv } = ochish();
    fireEvent.click(await screen.findByTestId('reestr-bekor-tugma'));
    fireEvent.click(screen.getByTestId('reestr-bekor-tasdiq'));
    const x = await screen.findByTestId('reestr-bekor-xato');
    expect(x.textContent).toContain('o‘zgargan');
    expect(x.textContent).not.toContain('VERSIYA_ZIDDIYAT');
    expect(inv).toHaveBeenCalled();
  });

  it('funksiya serverda yo‘q (HTTP 501) yoki ruxsat yo‘q (403): hech narsa chizilmaydi', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 501, json: async () => ({ ok: false, code: 'HTTP_501' }) });
    ochish();
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByTestId('reestr-bekor')).toBeNull();
  });

  it('yopib bo‘lmaydigan qator (F-3 / tirik akt) uchun tugma yo‘q', async () => {
    fetchMock.mockResolvedValue(javob([qator({ mumkin: false, sabab_kod: 'F3_BOGLANGAN' })]));
    ochish();
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByTestId('reestr-bekor')).toBeNull();
  });

  it('javobda qatorlar ro‘yxati yo‘q bo‘lsa: tugma yo‘q, sahifa yiqilmaydi', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true }) });
    ochish(<div data-testid="atrof"><ReestrBekorTugma kompaniyaId={1} aktId={5} /></div>);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.getByTestId('atrof')).toBeTruthy();
    expect(screen.queryByTestId('reestr-bekor')).toBeNull();
  });

  it('bo‘sh sabab bilan tasdiqlab bo‘lmaydi', async () => {
    fetchMock.mockResolvedValue(javob([qator()]));
    ochish();
    fireEvent.click(await screen.findByTestId('reestr-bekor-tugma'));
    fireEvent.change(screen.getByTestId('reestr-bekor-sabab'), { target: { value: '   ' } });
    expect((screen.getByTestId('reestr-bekor-tasdiq') as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('Raqamlar nazorati: tugma faqat «bekor_reestrda» topilmasida', () => {
  const jami = { aktlar: 3, aktlar_mos: 2, aktlar_farq: 1, aktlar_solishtirib_bolmadi: 0, topilma_soni: 1, solishtirilmagan_soni: 0 };
  const natija = (kod: string): RaqamNatija => ({ ok: true, obyekt_id: 7, obyekt_nom: 'T', hisoblandi: '2026-12-20T00:00:00Z', jami, aktlar: [], obyekt: [],
    topilmalar: [{ akt_id: 5, akt_raqam: '5', kod, holat: 'farq', miqdor: 10, asos: null, sabab: null }] });

  it('bekor_reestrda — tugma so‘rovi bor; boshqa topilma — yo‘q', async () => {
    fetchMock.mockResolvedValue(javob([qator()]));
    ochish(<RaqamNatijaKorinish natija={natija('bekor_reestrda')} obyektId={7} kompaniyaId={1} />);
    expect(await screen.findByTestId('reestr-bekor-tugma')).toBeTruthy();
    cleanup(); fetchMock.mockClear();
    ochish(<RaqamNatijaKorinish natija={natija('qogoz_jami')} obyektId={7} kompaniyaId={1} />);
    expect(screen.queryByTestId('reestr-bekor')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
