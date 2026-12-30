/** AOSR sahifasi: akt hajmi belgisi va oraliq qabul akti (mas'ul konstruksiya). Sintetik ma'lumot. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const m = vi.hoisted(() => ({ aktlar: [] as unknown[], yoz: vi.fn(), obyekt: 5, hajm: vi.fn(), saqla: vi.fn() }));
const H = (h: number | null) => new Map([[1, h]]);
vi.mock('../api/t2-aosr', async (o) => ({
  ...(await o<typeof import('../api/t2-aosr')>()),
  sbAosrBogSaqla: m.saqla,
  sbAosrCoverageOl: vi.fn().mockResolvedValue({ ok: true, qatorlar: [
    { qator_id: 1, kod: 'K1', nom: 'Монтаж колонн', birlik: 'м3', kat: null, fakt_hajm: 7, yashirin: true, akt_bor: true, akt_holat: 'tasdiqlangan' },
    { qator_id: 2, kod: 'K2', nom: 'Монтаж плит', birlik: 'м3', kat: null, fakt_hajm: 4, yashirin: true, akt_bor: true, akt_holat: 'tasdiqlangan' }] }),
  sbAosrBogOl: vi.fn().mockResolvedValue(new Map([[71, [1]], [72, [2]]])), sbAosrBogHajmOl: vi.fn(async () => new Map([[71, H(9)], [72, new Map([[2, 4]])]])), sbFaktSanalarOl: vi.fn().mockResolvedValue({ links: [], aktlar: [] }),
  sbQatorMetaOl: vi.fn().mockResolvedValue([]), sbObyektManzilOl: vi.fn().mockResolvedValue(null),
}));
vi.mock('../api/t2-ijro', async (o) => ({
  ...(await o<typeof import('../api/t2-ijro')>()),
  sbAosrV2Ol: vi.fn(async () => ({ ok: true, qatorlar: m.aktlar })), sbAosrYozV2: m.yoz, sbLabProtokollarOl: vi.fn().mockResolvedValue({ ok: true, qatorlar: [] }),
}));
vi.mock('../api/t2-slichitelniy-asos', () => ({ aosrBogHajm: m.hajm }));
vi.mock('../api/t2-sifat', () => ({ nazoratRoyxatOl: async () => ({ ok: false }) }));
vi.mock('../api/obyekt-imzochi', async (o) => ({ ...(await o<object>()), obyektImzochilarOl: async () => ({ ok: false }) }));
vi.mock('../lib/hujjat-paket/aosr-dalil', () => ({ dalilManbaOl: async () => ({}), dalilniBiriktir: async () => ({ foto: 0, lab: 0 }) }));
vi.mock('../api/t2-kontragent', async (o) => ({ ...(await o<typeof import('../api/t2-kontragent')>()), sbKontragentlarOl: vi.fn().mockResolvedValue({ ok: true, qatorlar: [] }) }));
vi.mock('../api/supabase', async (o) => ({ ...(await o<typeof import('../api/supabase')>()), sbT2ObyektlarOlKomp: vi.fn().mockResolvedValue({ ok: true, qatorlar: [{ id: 5, nom: 'Sinov obyekt' }] }), yangiOperationId: () => 'op-1' }));
vi.mock('../api/t2-lab-sorov', async (o) => ({ ...(await o<typeof import('../api/t2-lab-sorov')>()), aosrSinovHolatiOl: vi.fn().mockResolvedValue({ ok: false }) }));
vi.mock('../api/t2-tomon', async (o) => ({ ...(await o<typeof import('../api/t2-tomon')>()), taqdimlarOl: vi.fn().mockResolvedValue({ ok: false }) }));
vi.mock('../lib/pto-markazi/obyekt-zakazchik', () => ({ obyektZakazchikNomi: vi.fn().mockResolvedValue(null) }));
vi.mock('../umumiy/kontekst/PTOWorkspaceContext', () => ({ useGlobalObyektId: () => [m.obyekt, () => undefined], usePTOWorkspace: () => ({ isProvider: false, scope: {}, objects: [] }) }));
vi.mock('./KompaniyaTanlov', () => ({ useKompaniya: () => ({ joriy: { id: 1, nom: 'Sinov' } }) }));
vi.mock('../umumiy/ui/Toast', () => ({ toast: vi.fn() }));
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

afterEach(cleanup);

describe('AOSR sahifasi — hajm va oraliq qabul', () => {
  const akt = (id: number, tur: string) => ({ id, tur, raqam: String(id), sana: '2026-12-25', ish_nomi: `Akt ${id}`, holat: 'tasdiqlangan', versiya: 1, komissiya: [], boglangan_ish_soni: 1, protokol_soni: 0 });
  it('fakt aktdan past tushgan akt belgilanadi; faqat oraliq qabul akti bor yashirin ish — «aktsiz»', async () => {
    m.aktlar = [akt(71, 'aosr'), akt(72, 'oraliq_qabul')];
    render(<MemoryRouter><TestAosr /></MemoryRouter>);
    expect((await screen.findByTestId('akt-hajm-ortiq')).textContent).toContain('1 ish'); // akt 9, fakt 7
    expect(screen.getAllByTestId(/^akt-hajm-/)).toHaveLength(1);
    await waitFor(() => expect(screen.getAllByText('aktsiz')).toHaveLength(1));
  });
  it('belgilangan ishdan oraliq qabul akti: turi to‘g‘ri yoziladi, ish hajmi bilan bog‘lanadi', async () => {
    m.aktlar = [akt(71, 'aosr'), akt(72, 'oraliq_qabul')]; m.yoz.mockResolvedValue({ ok: true, id: 80 }); m.hajm.mockResolvedValue({ ok: true });
    render(<MemoryRouter><TestAosr /></MemoryRouter>);
    const qator = await screen.findByTitle('Монтаж колонн');
    fireEvent.click(qator.closest('label')!.querySelector('input')!);
    fireEvent.click(screen.getByTestId('aosr-oraliq-tugma'));
    await screen.findByText('Turi');
    expect((screen.getByText('Turi').nextElementSibling as HTMLSelectElement).value).toBe('oraliq_qabul');
    fireEvent.click(screen.getByRole('button', { name: /Saqlash/ }));
    const tasdiq = await screen.findByRole('button', { name: 'Baribir saqlash' }, { timeout: 2000 }).catch(() => null);
    if (tasdiq) fireEvent.click(tasdiq);
    await waitFor(() => expect(m.hajm).toHaveBeenCalledWith(1, 80, [{ qator_id: 1, hajm: 7 }]));
    expect(m.yoz.mock.calls[0][0].malumot.tur).toBe('oraliq_qabul');
  });
});
