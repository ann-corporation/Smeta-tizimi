import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const m = vi.hoisted(() => ({
  k: { globalRejim: false, joriy: { id: 5, is_director: true } as { id: number; is_director: boolean } | null },
  holat: vi.fn(),
  yarat: vi.fn(), ochir: vi.fn(), toast: vi.fn(),
  tanlov: { data: { tanlangan: [] as string[], tartib: [] as string[], versiya: 1, manba: 'server' } as unknown },
  saqla: vi.fn(),
  obyektlar: [] as { id: number; qator_soni: number | null }[],
}));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => m.k }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
vi.mock('../../api/t2-token', () => ({ tokenHolatOl: async () => ({ ok: true, natija: { balans: 1000 } }) }));
vi.mock('../../api/t2-faollik', async () => {
  const { useQuery } = await import('@tanstack/react-query');
  return {
    useFaollikHolat: (kid: number | null) => useQuery({ queryKey: ['faollik-test', kid], queryFn: async () => m.holat(), enabled: kid != null, retry: false }),
    useFaollikYangila: () => () => undefined,
    namunaYarat: m.yarat, namunaOchir: m.ochir,
  };
});
vi.mock('../../api/t2-obyektlar-kesh', () => ({ useT2ObyektlarRoyxati: () => ({ obyektlar: m.obyektlar, xato: '', yuklanmoqda: false }) }));
vi.mock('../../api/modullarim', () => ({
  MODUL_TANLOV_KALIT: 'modullarim', korildiYoz: vi.fn(), tanlovSaqla: m.saqla, useModulTanlov: () => m.tanlov,
}));
import { BirinchiQadamlar, faollikKorinsinmi } from './BirinchiQadamlar';

const bosh = { obyekt: false, smeta: false, telefon: false, f2: false, taklif: false, keyingi: 'obyekt', tayyor: false, namuna_obyekt_id: null, namuna_nom: null };
const Joy = () => { const l = useLocation(); return <div data-testid="joy">{l.pathname + l.search}</div>; };
const korsat = () => render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><BirinchiQadamlar /><Joy /></MemoryRouter></QueryClientProvider>);

beforeEach(() => { localStorage.clear(); m.k.globalRejim = false; m.k.joriy = { id: 5, is_director: true }; m.holat.mockResolvedValue(bosh); m.obyektlar = []; });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('BirinchiQadamlar (faollashtirish cheklisti)', () => {
  it('bo‘sh ish joyi: 5 qadam, har birida o‘z tugmasi (to‘g‘ri yo‘l), joriy qadam obyekt', async () => {
    korsat();
    expect((await screen.findByTestId('birinchi-qadamlar-keyingi')).getAttribute('href')).toBe('/admin/obyektlar?yangi=1');
    expect(screen.getByTestId('faollik-tugma-smeta').getAttribute('href')).toBe('/admin/obyektlar');
    expect(screen.getByTestId('faollik-tugma-telefon').getAttribute('href')).toBe('/admin/tokenlar');
    expect(screen.getByTestId('faollik-tugma-f2').getAttribute('href')).toBe('/admin/f2-tayyorlash');
    expect(screen.getByTestId('faollik-tugma-taklif').getAttribute('href')).toBe('/admin/kompaniya');
    expect(await screen.findByText(/1000 token/)).toBeTruthy();
    expect(screen.getByText(/43 qatorli F-2 dan taxminan 3 tasini/)).toBeTruthy();
  });

  it('bajarilgan qadamda tugma yo‘q, joriy qadam keyingisi; telefon bonus kutilmaydi', async () => {
    m.holat.mockResolvedValue({ ...bosh, obyekt: true, smeta: true, keyingi: 'f2' });
    korsat();
    expect((await screen.findByTestId('birinchi-qadamlar-keyingi')).getAttribute('href')).toBe('/admin/f2-tayyorlash');
    expect(screen.queryByTestId('faollik-tugma-smeta')).toBeNull();
    expect(screen.getAllByText('Bajarildi')).toHaveLength(2);
  });

  it('smeta qadami aynan smetasi yo‘q obyektni, F-2 qadami smetasi bor obyektni ochadi; namuna hisobga olinmaydi', async () => {
    m.obyektlar = [{ id: 77, qator_soni: 18 }, { id: 12, qator_soni: 0 }];
    m.holat.mockResolvedValue({ ...bosh, obyekt: true, keyingi: 'smeta', namuna_obyekt_id: 77 });
    korsat();
    expect((await screen.findByTestId('birinchi-qadamlar-keyingi')).getAttribute('href')).toBe('/admin/holat/12?panel=smeta');
    expect(screen.getByTestId('faollik-tugma-f2').getAttribute('href')).toBe('/admin/f2-tayyorlash');
    cleanup();
    m.obyektlar = [{ id: 13, qator_soni: null }, { id: 14, qator_soni: 714 }];
    m.holat.mockResolvedValue({ ...bosh, obyekt: true, smeta: true, keyingi: 'f2' });
    korsat();
    expect((await screen.findByTestId('birinchi-qadamlar-keyingi')).getAttribute('href')).toBe('/admin/f2-tayyorlash?obyekt=14');
  });

  it('asosiy 4 qadam tugagach cheklist yo‘qoladi (telefon bajarilmagan bo‘lsa ham)', async () => {
    m.holat.mockResolvedValue({ ...bosh, obyekt: true, smeta: true, f2: true, taklif: true, telefon: false, keyingi: null, tayyor: true });
    korsat();
    await waitFor(() => expect(m.holat).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByTestId('birinchi-qadamlar')).toBeNull();
    expect(faollikKorinsinmi(undefined)).toBe(false);
    expect(faollikKorinsinmi({ ...bosh, tayyor: true } as never)).toBe(false);
    expect(faollikKorinsinmi(bosh as never)).toBe(true);
  });

  it('direktor emas yoki umumiy rejim — cheklist ko‘rinmaydi va so‘rov yuborilmaydi', async () => {
    m.k.joriy = { id: 5, is_director: false };
    korsat();
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByTestId('birinchi-qadamlar')).toBeNull();
    expect(m.holat).not.toHaveBeenCalled();
    cleanup();
    m.k.joriy = { id: 5, is_director: true }; m.k.globalRejim = true;
    korsat();
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByTestId('birinchi-qadamlar')).toBeNull();
  });

  it('yopilgach shu kompaniya uchun qayta chiqmaydi', async () => {
    korsat();
    fireEvent.click(await screen.findByRole('button', { name: /Birinchi qadamlarni yopish/ }));
    expect(screen.queryByTestId('birinchi-qadamlar')).toBeNull();
    cleanup();
    korsat();
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByTestId('birinchi-qadamlar')).toBeNull();
  });

  it('«Namuna F-2 ni ko‘rish · 0 token»: bir bosishda namuna yaratiladi va AYNAN uning F-2 qoralamasi ochiladi', async () => {
    m.yarat.mockResolvedValue({ ok: true, obyekt_id: 9, akt_id: 31 });
    korsat();
    const t = await screen.findByTestId('namuna-yarat');
    expect(t.textContent).toContain('0 token');
    fireEvent.click(t);
    await waitFor(() => expect(m.yarat).toHaveBeenCalledWith(5));
    await waitFor(() => expect(m.toast).toHaveBeenCalled());
    expect(m.toast.mock.calls[0][1]).toBe('ok');
    await waitFor(() => expect(screen.getByTestId('joy').textContent).toBe('/admin/f2-tayyorlash?obyekt=9&akt=31&korish=1'));
  });

  it('namuna xatosi foydalanuvchiga ko‘rsatiladi', async () => {
    m.yarat.mockResolvedValue({ ok: false, error: 'xato matni' });
    korsat();
    fireEvent.click(await screen.findByTestId('namuna-yarat'));
    await waitFor(() => expect(m.toast).toHaveBeenCalledWith('xato matni', 'danger'));
  });

  it('namuna bor: «Namuna F-2 ni ko‘rish» va «Namuna — o‘chirish»; yaratish tugmasi yo‘q; o‘chirish obyekt id bilan', async () => {
    m.holat.mockResolvedValue({ ...bosh, namuna_obyekt_id: 77, namuna_nom: 'Namuna obyekt' });
    m.ochir.mockResolvedValue({ ok: true });
    korsat();
    m.yarat.mockResolvedValue({ ok: true, takror: true, obyekt_id: 77, akt_id: 5 });
    fireEvent.click(await screen.findByTestId('namuna-korish'));
    await waitFor(() => expect(screen.getByTestId('joy').textContent).toBe('/admin/f2-tayyorlash?obyekt=77&akt=5&korish=1'));
    expect(m.toast).not.toHaveBeenCalled();
    expect(screen.queryByTestId('namuna-yarat')).toBeNull();
    fireEvent.click(screen.getByTestId('namuna-ochir'));
    await waitFor(() => expect(m.ochir).toHaveBeenCalledWith(5, 77));
  });

  it('haqiqiy obyekt bor — namuna yaratish taklif qilinmaydi', async () => {
    m.holat.mockResolvedValue({ ...bosh, obyekt: true, keyingi: 'smeta' });
    korsat();
    await screen.findByTestId('birinchi-qadamlar');
    expect(screen.queryByTestId('namuna-yarat')).toBeNull();
  });

  it('menyuni soddalashtirish bir bosishda saqlanadi', async () => {
    m.saqla.mockResolvedValue({ tanlangan: ['obyektlar'], tartib: [], versiya: 2, manba: 'server' });
    korsat();
    fireEvent.click(await screen.findByRole('button', { name: /Menyuni soddalashtirish/ }));
    await waitFor(() => expect(m.saqla).toHaveBeenCalledTimes(1));
    expect(m.saqla.mock.calls[0][0]).toBe(5);
    expect(m.saqla.mock.calls[0][1].tanlangan).toContain('fakt');
  });
});
