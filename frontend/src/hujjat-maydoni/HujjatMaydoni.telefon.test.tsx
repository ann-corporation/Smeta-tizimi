/** Disk: telefonda fayl bosilsa hujjat ochiladi; qator tugmalari o'chirishdan oldin so'raydi. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { sinovUlagichOrnat } from '../umumiy/ui/tasdiq-yadro';

const m = vi.hoisted(() => ({ royxat: vi.fn(), papka: vi.fn(), amal: vi.fn(), och: vi.fn() }));
vi.mock('../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: null, superadmin: false }) }));
vi.mock('../api/t2-hujjat-maydoni', async (orig) => ({
  ...(await orig<object>()),
  hmRoyxat: m.royxat, hmPapka: m.papka, hmFaylAmal: m.amal,
  hmVersiyalar: async () => ({ ok: true, versiyalar: [] }), hmOdamlar: async () => ({ ok: true, royxat: [] }),
}));
vi.mock('../umumiy/koruvchi/useKoruvchi', () => ({ useKoruvchi: () => ({ och: m.och, oyna: null }), KorishTugma: () => null, KorishHavola: () => null }));
import HujjatMaydoni from './HujjatMaydoni';

const fayl = (id: number, nom: string) => ({ id, nom, mime: '', bayt: 100, versiya: 1, yangilandi: '2026-11-18T10:00:00Z', savatda: null, qulf_kim: null, qulf_ism: null, izohlar: 0 });
const korsat = () => render(<MemoryRouter><HujjatMaydoni /></MemoryRouter>);
const ekran = (tor: boolean) => vi.stubGlobal('matchMedia', (q: string) => ({ matches: tor && q.includes('639'), addEventListener() {}, removeEventListener() {} }));

beforeEach(() => {
  m.royxat.mockResolvedValue({ ok: true, daraja: 5, kompaniya_id: null, shaxsiy: true, yol: [], papkalar: [{ id: 9, nom: 'Papkam' }], fayllar: [fayl(1, 'akt.pdf'), fayl(2, 'arxiv.zip')], kvota: { ishlatilgan: 1, limit: 100, chegara: 0.8, ortiqcha: false, foiz: 1 } });
  m.papka.mockResolvedValue({ ok: true }); m.amal.mockResolvedValue({ ok: true });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.unstubAllGlobals(); sinovUlagichOrnat(null); });

describe('Disk telefonda', () => {
  it('tor ekran: fayl nomi ko‘ruvchini ochadi; ochilmaydigan turda va keng ekranda tafsilotlar paneli', async () => {
    ekran(true);
    korsat();
    fireEvent.click(await screen.findByText('akt.pdf'));
    expect(m.och).toHaveBeenCalledWith([expect.objectContaining({ nom: 'akt.pdf' }), expect.objectContaining({ nom: 'arxiv.zip' })], 0);
    expect(screen.queryByRole('complementary')).toBeNull();
    fireEvent.click(screen.getByText('arxiv.zip'));
    expect(await screen.findByRole('complementary', { name: 'Fayl tafsilotlari' })).toBeTruthy();
    cleanup(); m.och.mockClear(); ekran(false);
    korsat();
    fireEvent.click(await screen.findByText('akt.pdf'));
    expect(await screen.findByRole('complementary', { name: 'Fayl tafsilotlari' })).toBeTruthy();
    expect(m.och).not.toHaveBeenCalled();
  });
  it('savat va papka o‘chirish tugmalari: «yo‘q» — hech narsa, «ha» — bajariladi', async () => {
    korsat();
    await screen.findByText('akt.pdf');
    for (const ha of [false, true]) {
      const savol = vi.fn(() => ha);
      sinovUlagichOrnat({ tasdiq: savol });
      await act(async () => { fireEvent.click(screen.getAllByRole('button', { name: 'Savatga' })[0]); });
      expect(savol).toHaveBeenLastCalledWith('«akt.pdf» savatga olinsinmi?');
      await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Papkani o‘chirish' })); });
      expect(savol).toHaveBeenLastCalledWith('«Papkam» papkasi o‘chirilsinmi?');
      expect(m.amal).toHaveBeenCalledTimes(ha ? 1 : 0);
      expect(m.papka).toHaveBeenCalledTimes(ha ? 1 : 0);
    }
  });
});
