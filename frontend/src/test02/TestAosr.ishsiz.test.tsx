/** AOSR sahifasi: akt smeta ishiga bog'lanmay jim saqlanmaydi (belgi qayta o'qishda o'chmaydi, ish so'raladi, eski aktlar faqat belgilanadi). Sintetik ma'lumot. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const m = vi.hoisted(() => ({ aktlar: [] as unknown[], yoz: vi.fn(), hajm: vi.fn(), bog: vi.fn(), tasdiq: vi.fn(), toast: vi.fn(), ol: vi.fn(), ish: vi.fn(), ierarxiya: false }));
const ISH = (id: number, nom: string) => ({ qator_id: id, kod: `K${id}`, nom, birlik: 'м3', kat: null, fakt_hajm: 7, yashirin: true, akt_bor: false, akt_holat: null });
vi.mock('../api/t2-aosr', async (o) => ({
  ...(await o<typeof import('../api/t2-aosr')>()), sbAosrBogSaqla: m.bog, sbAosrCoverageOl: m.ish,
  sbAosrBogOl: vi.fn(async () => new Map()), sbAosrBogHajmOl: vi.fn(async () => new Map()), sbFaktSanalarOl: vi.fn().mockResolvedValue({ links: [], aktlar: [] }),
  sbQatorMetaOl: vi.fn().mockResolvedValue([]), sbObyektManzilOl: vi.fn().mockResolvedValue(null),
}));
vi.mock('../api/t2-ijro', async (o) => ({ ...(await o<typeof import('../api/t2-ijro')>()), sbAosrV2Ol: m.ol, sbAosrYozV2: m.yoz, sbLabProtokollarOl: vi.fn().mockResolvedValue({ ok: true, qatorlar: [] }) }));
vi.mock('../api/t2-slichitelniy-asos', () => ({ aosrBogHajm: m.hajm }));
vi.mock('../api/t2-sifat', () => ({ nazoratRoyxatOl: async () => ({ ok: false }) }));
vi.mock('../api/obyekt-imzochi', async (o) => ({ ...(await o<object>()), obyektImzochilarOl: async () => ({ ok: false }) }));
vi.mock('../lib/hujjat-paket/aosr-dalil', () => ({ dalilManbaOl: async () => ({}), dalilniBiriktir: async () => ({ foto: 0, lab: 0 }) }));
vi.mock('../api/t2-kontragent', async (o) => ({ ...(await o<typeof import('../api/t2-kontragent')>()), sbKontragentlarOl: vi.fn().mockResolvedValue({ ok: true, qatorlar: [] }) }));
vi.mock('../api/supabase', async (o) => ({ ...(await o<typeof import('../api/supabase')>()), sbT2ObyektlarOlKomp: vi.fn().mockResolvedValue({ ok: true, qatorlar: [{ id: 5, nom: 'Sinov obyekt' }] }), yangiOperationId: () => 'op-1' }));
vi.mock('../api/t2-lab-sorov', async (o) => ({ ...(await o<typeof import('../api/t2-lab-sorov')>()), aosrSinovHolatiOl: vi.fn().mockResolvedValue({ ok: false }) }));
vi.mock('../api/t2-tomon', async (o) => ({ ...(await o<typeof import('../api/t2-tomon')>()), taqdimlarOl: vi.fn().mockResolvedValue({ ok: false }) }));
vi.mock('../lib/pto-markazi/obyekt-zakazchik', () => ({ obyektZakazchikNomi: vi.fn().mockResolvedValue(null) }));
vi.mock('../umumiy/kontekst/PTOWorkspaceContext', () => ({ useGlobalObyektId: () => [5, () => undefined], usePTOWorkspace: () => ({ isProvider: true, loading: { hierarchy: m.ierarxiya }, scope: {}, objects: [] }) }));
vi.mock('./KompaniyaTanlov', () => ({ useKompaniya: () => ({ joriy: { id: 1, nom: 'Sinov' } }) }));
vi.mock('../umumiy/ui/Toast', () => ({ toast: m.toast }));
vi.mock('../umumiy/ui/Tasdiq', async (o) => ({ ...(await o<object>()), tasdiqSora: m.tasdiq }));
vi.mock('./AosrImzoPanel', () => ({ AosrImzoPanel: () => null }));
vi.mock('./AosrToliqlik', () => ({ AosrToliqlik: () => null }));
vi.mock('./AosrHayot', () => ({ AosrHayotBlok: () => null, AosrQoralamaPanel: () => null, AosrSvodPanel: () => null, ImzoChip: () => null }));
vi.mock('./AosrTahrirForma', () => ({ AosrTahrirForma: () => null }));
vi.mock('./AosrGeneratorSinx', () => ({ AosrGeneratorSinx: () => null }));
vi.mock('./AosrTaklif', () => ({ AosrTaklif: () => null }));
vi.mock('../admin/components/ZanjirChizigi', () => ({ ZanjirChizigi: () => null }));
vi.mock('../admin/laboratoriya/SorovlarRoyxati', () => ({ SorovlarRoyxati: () => null }));
vi.mock('../admin/nazorat/AosrFotoBiriktir', () => ({ AosrFotoBiriktir: () => null }));
vi.mock('../admin/loyihachi/AosrChizmaTanlash', () => ({ AosrChizmaTanlash: () => null }));

import TestAosr from './TestAosr';

const sahifa = () => <MemoryRouter><TestAosr /></MemoryRouter>;
const akt = (id: number, soni: number, holat = 'yangi') => ({ id, tur: 'aosr', raqam: String(id), sana: '2026-12-25', ish_nomi: `Akt ${id}`, holat, versiya: 1, komissiya: [], boglangan_ish_soni: soni, protokol_soni: 0 });
const chap = async (nom: string) => (await within(await screen.findByRole('region', { name: 'Bajarilgan ishlar' })).findByTitle(nom)).closest('label')!.querySelector('input') as HTMLInputElement;
const saqla = () => fireEvent.click(screen.getByRole('button', { name: /^Saqlash$/ }));
const nomYoz = (x: string) => fireEvent.change(screen.getAllByText(/Ish nomi/).map((l) => l.parentElement!.querySelector('input, textarea')).find((e) => e && !e.closest('[data-testid=aosr-akt-ishlari]'))!, { target: { value: x } });

beforeEach(() => {
  for (const f of [m.yoz, m.hajm, m.bog, m.tasdiq, m.toast, m.ol, m.ish]) f.mockReset();
  m.aktlar = []; m.ierarxiya = false;
  m.ol.mockImplementation(async () => ({ ok: true, qatorlar: m.aktlar }));
  m.ish.mockImplementation(async () => ({ ok: true, qatorlar: [ISH(1, 'Монтаж колонн'), ISH(2, 'Монтаж плит')] }));
  m.yoz.mockResolvedValue({ ok: true, id: 80 }); m.hajm.mockResolvedValue({ ok: true }); m.tasdiq.mockResolvedValue(true);
});
afterEach(cleanup);

describe('AOSR sahifasi — akt ishga bog‘lanmay jim saqlanmaydi', () => {
  it('ro‘yxat qayta o‘qilsa belgi o‘chmaydi va akt ishga bog‘lanadi', async () => {
    const r = render(sahifa());
    fireEvent.click(await chap('Монтаж колонн'));
    fireEvent.click(screen.getByRole('button', { name: /Belgilanganlardan akt \(1\)/ }));
    await screen.findByTestId('aosr-akt-ishlari');
    m.ierarxiya = true; r.rerender(sahifa()); m.ierarxiya = false; r.rerender(sahifa()); // ierarxiya kech keldi: sahifa ikkinchi marta o'qiydi
    await waitFor(() => expect(m.ish).toHaveBeenCalledTimes(2)); await waitFor(async () => expect((await chap('Монтаж колонн')).checked).toBe(true));
    expect(within(screen.getByTestId('aosr-akt-ishlari')).getByText('Монтаж колонн')).toBeTruthy();
    saqla();
    await waitFor(() => expect(m.hajm).toHaveBeenCalledWith(1, 80, [{ qator_id: 1, hajm: 7 }]));
    await waitFor(async () => expect((await chap('Монтаж колонн')).checked).toBe(false)); // saqlangach belgi tozalanadi
  });

  it('ish tanlanmagan yangi akt saqlanmaydi: ish so‘raladi, formadan tanlangach saqlanib bog‘lanadi', async () => {
    render(sahifa());
    await chap('Монтаж плит');
    fireEvent.click(screen.getByTestId('aosr-yangi-yuqori'));
    const blok = await screen.findByTestId('aosr-akt-ishlari');
    nomYoz('Yangi ish'); expect(screen.queryByRole('alert')).toBeNull();
    saqla();
    expect((await within(blok).findByRole('alert')).textContent).toContain('Akt saqlanmadi');
    expect(m.yoz).not.toHaveBeenCalled();
    fireEvent.click(within(blok).getByText('Монтаж плит').closest('label')!.querySelector('input')!);
    expect(within(blok).queryByRole('alert')).toBeNull(); expect((await chap('Монтаж плит')).checked).toBe(true);
    saqla();
    await waitFor(() => expect(m.hajm).toHaveBeenCalledWith(1, 80, [expect.objectContaining({ qator_id: 2 })]));
    expect(m.yoz).toHaveBeenCalledTimes(1);
  });

  it('ishsiz saqlash faqat alohida tasdiq bilan; rad etilsa hech narsa yozilmaydi', async () => {
    render(sahifa());
    await chap('Монтаж плит');
    fireEvent.click(screen.getByTestId('aosr-yangi-yuqori')); await screen.findByTestId('aosr-akt-ishlari');
    nomYoz('Smetada yo‘q ish'); saqla();
    m.tasdiq.mockResolvedValueOnce(false);
    fireEvent.click(await screen.findByTestId('aosr-ishsiz-saqlash'));
    await waitFor(() => expect(m.tasdiq).toHaveBeenCalledTimes(1)); await Promise.resolve();
    expect(m.yoz).not.toHaveBeenCalled();
    m.aktlar = [akt(80, 0)];
    fireEvent.click(screen.getByTestId('aosr-ishsiz-saqlash'));
    await waitFor(() => expect(m.yoz).toHaveBeenCalledTimes(1));
    expect((await screen.findByTestId('aosr-saqlandi')).textContent).toContain('smeta ishiga bog‘lanmagan');
    expect(m.hajm).not.toHaveBeenCalled(); expect(m.toast.mock.calls.some(([x]) => x === '✓ Akt saqlandi')).toBe(false);
  });

  it('bog‘lash o‘tmasa «saqlandi» deb yashirilmaydi va belgi qoladi', async () => {
    m.hajm.mockResolvedValue({ ok: false, error: 'uzildi' }); m.bog.mockResolvedValue({ ok: false, error: 'uzildi' });
    render(sahifa());
    fireEvent.click(await chap('Монтаж колонн'));
    fireEvent.click(screen.getByRole('button', { name: /Belgilanganlardan akt \(1\)/ })); await screen.findByTestId('aosr-akt-ishlari');
    m.aktlar = [akt(80, 0)]; saqla();
    expect((await screen.findByTestId('aosr-saqlandi')).textContent).toContain('smeta ishiga bog‘lanmagan');
    expect((await chap('Монтаж колонн')).checked).toBe(true);
    m.hajm.mockResolvedValue({ ok: true });
    await waitFor(() => expect((screen.getByRole('button', { name: /Ochiq aktga ulash/ }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: /Ochiq aktga ulash/ }));
    await waitFor(() => expect(screen.queryByTestId('aosr-saqlandi')).toBeNull());
    expect(m.hajm).toHaveBeenLastCalledWith(1, 80, [expect.objectContaining({ qator_id: 1 })]);
  });

  it('eski bog‘lanmagan akt ro‘yxatda belgilanadi, tahriri esa ish so‘ramaydi', async () => {
    m.aktlar = [akt(71, 0), akt(72, 2), akt(73, 0, 'bekor')];
    render(sahifa());
    expect(await screen.findAllByTestId('aosr-bogsiz')).toHaveLength(1);
    fireEvent.click(screen.getByText(/Akt 71/)); await screen.findByRole('button', { name: /^Saqlash$/ });
    expect(screen.queryByTestId('aosr-akt-ishlari')).toBeNull();
    saqla();
    await waitFor(() => expect(m.yoz).toHaveBeenCalledTimes(1));
    expect(m.yoz.mock.calls[0][0].id).toBe(71); expect(m.hajm).not.toHaveBeenCalled(); expect(m.bog).not.toHaveBeenCalled();
  });
});
