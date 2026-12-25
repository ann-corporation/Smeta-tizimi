import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const m = vi.hoisted(() => ({
  akt: { id: 77, tur: 'aosr', raqam: '3', sana: '2026-12-10', ish_nomi: 'Styajka sinovi', obyekt: 'Sinov obyekt', holat: 'yangi', versiya: 1, komissiya: [{ rol: 'texnadzor', fio: 'Sinov Imzochi' }] },
  token: vi.fn(async (_p: { hujjat: string; bytes: Uint8Array }, ber: () => unknown) => { await ber(); return { ok: true, xabar: '' }; }),
  sarf: vi.fn(), yuklab: vi.fn(), tasdiqla: vi.fn(),
}));
configure({ asyncUtilTimeout: 5000 });
vi.mock('../lib/token-hujjat', async (o) => ({ ...(await o<typeof import('../lib/token-hujjat')>()), hujjatTokenBilan: m.token }));
vi.mock('../api/t2-token', async (o) => ({ ...(await o<typeof import('../api/t2-token')>()), tokenBilan: m.sarf }));
vi.mock('../lib/construction-document-control/export/download-helper', () => ({ downloadBlob: m.yuklab }));
vi.mock('../api/t2-fakt-manba', async (o) => ({ ...(await o<typeof import('../api/t2-fakt-manba')>()), ijroUchunTekshir: vi.fn(async () => ({ tozami: true })), faktManbaTasdiq: m.tasdiqla }));
vi.mock('../api/t2-aosr', async (o) => ({
  ...(await o<typeof import('../api/t2-aosr')>()),
  sbAosrCoverageOl: vi.fn().mockResolvedValue({ ok: true, qatorlar: [] }), sbAosrBogOl: vi.fn().mockResolvedValue(new Map()), sbAosrBogHajmOl: vi.fn().mockResolvedValue(new Map()),
  sbQatorMetaOl: vi.fn().mockResolvedValue([]), sbObyektManzilOl: vi.fn().mockResolvedValue(null),
}));
vi.mock('../api/t2-ijro', async (o) => ({
  ...(await o<typeof import('../api/t2-ijro')>()),
  sbAosrV2Ol: vi.fn(async () => ({ ok: true, qatorlar: [m.akt] })), sbLabProtokollarOl: vi.fn().mockResolvedValue({ ok: true, qatorlar: [] }), sbKompaniyaLogoOl: vi.fn().mockResolvedValue(null),
}));
vi.mock('../api/t2-kontragent', async (o) => ({ ...(await o<typeof import('../api/t2-kontragent')>()), sbKontragentlarOl: vi.fn().mockResolvedValue({ ok: true, qatorlar: [] }) }));
vi.mock('../api/supabase', async (o) => ({ ...(await o<typeof import('../api/supabase')>()), sbT2ObyektlarOlKomp: vi.fn().mockResolvedValue({ ok: true, qatorlar: [{ id: 5, nom: 'Sinov obyekt' }] }) }));
vi.mock('../api/t2-lab-sorov', async (o) => ({ ...(await o<typeof import('../api/t2-lab-sorov')>()), aosrSinovHolatiOl: vi.fn().mockResolvedValue({ ok: false }) }));
vi.mock('../api/t2-tomon', async (o) => ({ ...(await o<typeof import('../api/t2-tomon')>()), taqdimlarOl: vi.fn().mockResolvedValue({ ok: false }) }));
vi.mock('../lib/pto-markazi/obyekt-zakazchik', () => ({ obyektZakazchikNomi: vi.fn().mockResolvedValue(null) }));
vi.mock('../umumiy/kontekst/PTOWorkspaceContext', () => ({ useGlobalObyektId: () => [5, () => undefined], usePTOWorkspace: () => ({ isProvider: false, scope: {}, objects: [] }) }));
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
import { hujjatKorinishi } from '../lib/hujjat-yozuvchi/korinish';

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const matnlar = (bytes: Uint8Array) => hujjatKorinishi(bytes).flatMap((v) => v.qatorlar.flatMap((q) => q.kataklar.map((k) => k.matn))).filter((x) => x.trim());

describe('AOSR: bepul ko‘rish', () => {
  it('ko‘rish token olmaydi va fayl bermaydi; yuklab olish avvalgidek token oladi va aynan shu mazmunni beradi', async () => {
    render(<MemoryRouter><TestAosr /></MemoryRouter>);
    fireEvent.click(await screen.findByTestId('aosr-korish'));
    const oyna = await screen.findByTestId('bepul-korish');
    expect(screen.getByTestId('bepul-korish-belgi').textContent).toBe('Ko‘rish nusxasi — QURAI');
    const ekran = [...oyna.querySelectorAll('td')].map((td) => td.textContent ?? '').filter((x) => x.trim());
    expect(oyna.querySelectorAll('a[href], [download]').length).toBe(0);
    expect(m.token).not.toHaveBeenCalled();
    expect(m.sarf).not.toHaveBeenCalled();
    expect(m.yuklab).not.toHaveBeenCalled();
    expect(m.tasdiqla).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Yopish' }));
    fireEvent.click(screen.getByTestId('aosr-shablon-xlsx'));
    await waitFor(() => expect(m.yuklab).toHaveBeenCalledTimes(1));
    expect(m.token).toHaveBeenCalledTimes(1);
    expect(m.token.mock.calls[0][0].hujjat).toBe('AOSR');
    expect(ekran).toEqual(matnlar(m.yuklab.mock.calls[0][0] as Uint8Array));
    expect(ekran.join(' ')).toContain('Sinov Imzochi');
  });
});
