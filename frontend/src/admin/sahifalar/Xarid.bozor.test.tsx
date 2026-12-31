// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

// Faqat sintetik ma'lumot.
const m = vi.hoisted(() => ({ navbat: vi.fn(), holat: vi.fn(async () => ({ ok: true })), royxat: vi.fn() }));
vi.mock('../../api/t2-xarid', () => ({ xaridNavbatOl: m.navbat, navbatJami: () => 1, materialSora: vi.fn(), xaridBekor: vi.fn(), xaridKeldi: vi.fn(), xaridOldim: vi.fn(), xaridTolandi: vi.fn(), zayavkaTasdiq: vi.fn() }));
vi.mock('../../api/t2-zayavka', () => ({ sbZayavkalarOl: m.royxat, sbZayavkaHolatYoz: m.holat }));
vi.mock('../../test02/KompaniyaTanlov', () => ({ useKompaniya: () => ({ joriy: { id: 1 } }) }));
vi.mock('../../umumiy/kontekst/PTOWorkspaceContext', () => ({ usePTOWorkspace: () => ({}) , useGlobalObyektId: () => [null, () => {}] }));
vi.mock('../../lib/jarvis/useSahifaKontekst', () => ({ useSahifaKontekst: () => {} }));
vi.mock('../../components/ombor/OmborHujjatTugma', () => ({ OmborHujjatTugma: () => null }));
vi.mock('../../components/ombor/HujjatdanToldirish', () => ({ HujjatdanToldirish: () => null }));
vi.mock('../../umumiy/ui/GuruhliTbody', () => ({ GuruhliBandlar: <T,>({ bandlar, band }: { bandlar: T[]; band: (x: T) => React.ReactNode }) => <>{bandlar.map(band)}</> }));
import Xarid from './Xarid';
import { MemoryRouter } from 'react-router-dom';

afterEach(cleanup);

describe('Xarid — bozordan narx so‘rash', () => {
  it('so‘rovdagi nom, birlik, qolgan miqdor va obyekt bozor formasiga tayyor o‘tadi', async () => {
    const qator = { id: 20, obyekt_id: 3, obyekt: 'Sinov obyekt', nomi: 'Sinov sement', miqdor: 5, qolgan: 2, birligi: 't', kerak_sana: null, izoh: null, holat: 'approved', yetkazildi: 0, sana: '2026-01-02' };
    m.navbat.mockResolvedValue({ ok: true, natija: { imkon: { sorov: true, tasdiq: false, xarid: true, qabul: false, tolov: false },
      tasdiqlash: [], sotib_olish: [qator], kelishi: [], tolash: [], meniki: [], jami: { tasdiqlash: 0, sotib_olish: 1, kelishi: 0, tolash: 0, meniki: 0 } } });
    render(<MemoryRouter><Xarid /></MemoryRouter>);
    const u = new URL((await screen.findByRole('link', { name: 'Bozordan narx so‘rash' })).getAttribute('href')!, 'http://x');
    expect(u.pathname).toBe('/admin/bozor-sorov');
    expect(Object.fromEntries(u.searchParams)).toMatchObject({ nom: 'Sinov sement', birlik: 't', hajm: '2', zayavka_id: '20', obyekt_id: '3' });
  });
});
