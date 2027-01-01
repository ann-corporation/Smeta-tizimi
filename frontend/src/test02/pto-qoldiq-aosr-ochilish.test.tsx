import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const m = vi.hoisted(() => ({ aktlar: [] as unknown[], yoz: vi.fn(), obyekt: 5 }));
vi.mock('../api/t2-aosr', async (o) => ({
  ...(await o<typeof import('../api/t2-aosr')>()),
  sbAosrCoverageOl: vi.fn().mockResolvedValue({ ok: true, qatorlar: [] }), sbAosrBogOl: vi.fn().mockResolvedValue(new Map()), sbAosrBogHajmOl: vi.fn().mockResolvedValue(new Map()),
  sbQatorMetaOl: vi.fn().mockResolvedValue([]), sbObyektManzilOl: vi.fn().mockResolvedValue(null),
}));
vi.mock('../api/t2-ijro', async (o) => ({
  ...(await o<typeof import('../api/t2-ijro')>()),
  sbAosrV2Ol: vi.fn(async () => ({ ok: true, qatorlar: m.aktlar })), sbAosrYozV2: m.yoz, sbLabProtokollarOl: vi.fn().mockResolvedValue({ ok: true, qatorlar: [] }),
}));
vi.mock('../api/t2-kontragent', async (o) => ({ ...(await o<typeof import('../api/t2-kontragent')>()), sbKontragentlarOl: vi.fn().mockResolvedValue({ ok: true, qatorlar: [] }) }));
vi.mock('../api/supabase', async (o) => ({ ...(await o<typeof import('../api/supabase')>()), sbT2ObyektlarOlKomp: vi.fn().mockResolvedValue({ ok: true, qatorlar: [{ id: 5, nom: 'Sinov obyekt' }] }), yangiOperationId: () => 'op-1' }));
vi.mock('../api/t2-lab-sorov', async (o) => ({ ...(await o<typeof import('../api/t2-lab-sorov')>()), aosrSinovHolatiOl: vi.fn().mockResolvedValue({ ok: false }) }));
vi.mock('../api/t2-tomon', async (o) => ({ ...(await o<typeof import('../api/t2-tomon')>()), taqdimlarOl: vi.fn().mockResolvedValue({ ok: false }) }));
vi.mock('../lib/pto-markazi/obyekt-zakazchik', () => ({ obyektZakazchikNomi: vi.fn().mockResolvedValue(null) }));
vi.mock('../umumiy/kontekst/PTOWorkspaceContext', () => ({ useGlobalObyektId: () => [m.obyekt, () => undefined], usePTOWorkspace: () => ({ isProvider: false, scope: {}, objects: [] }) }));
vi.mock('./KompaniyaTanlov', () => ({ useKompaniya: () => ({ joriy: { id: 1, nom: 'Sinov' } }) }));
vi.mock('../umumiy/ui/Toast', () => ({ toast: vi.fn() }));
vi.mock('../umumiy/ui/Tasdiq', async (o) => ({ ...(await o<object>()), tasdiqSora: async () => true }));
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

describe('AOSR: yangi akt saqlangach o‘zi ochiladi', () => {
  it('saqlash -> ro‘yxat yangilanadi -> shu akt formada ochiladi, banner yopiladi', async () => {
    m.yoz.mockImplementation(async () => {
      m.aktlar = [{ id: 77, tur: 'aosr', raqam: '1', sana: '2026-12-25', ish_nomi: 'Sinov ishi', holat: 'yangi', versiya: 1, komissiya: [] }];
      return { ok: true, id: 77 };
    });
    render(<MemoryRouter><TestAosr /></MemoryRouter>);
    fireEvent.click(await screen.findByTestId('aosr-yangi-yuqori'));
    const nom = screen.getByText('Ish nomi (sarlavha) *').nextElementSibling as HTMLInputElement;
    fireEvent.change(nom, { target: { value: 'Sinov ishi' } });
    fireEvent.click(screen.getByRole('button', { name: /Saqlash/ }));
    expect(m.yoz).not.toHaveBeenCalled(); // obyektda bajarilgan ish yo'q: akt ishsiz faqat alohida tanlov bilan saqlanadi
    fireEvent.click(await screen.findByTestId('aosr-ishsiz-saqlash'));
    await waitFor(() => expect(screen.getByText(/Akt № 1$/)).toBeTruthy());
    expect(screen.getByTestId('aosr-saqlandi').textContent).toContain('saqlandi');
    fireEvent.click(screen.getByRole('button', { name: 'Xabarni yopish' }));
    expect(screen.queryByTestId('aosr-saqlandi')).toBeNull();
  });
});
