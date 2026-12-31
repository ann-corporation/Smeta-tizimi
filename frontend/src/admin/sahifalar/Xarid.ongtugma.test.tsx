// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const { navbat, tasdiq, tolandi } = vi.hoisted(() => ({ navbat: vi.fn(), tasdiq: vi.fn(), tolandi: vi.fn() }));
vi.mock('../../api/t2-xarid', () => ({
  xaridNavbatOl: navbat, navbatJami: () => 2, zayavkaTasdiq: tasdiq, xaridTolandi: tolandi,
  materialSora: vi.fn(), xaridBekor: vi.fn(), xaridKeldi: vi.fn(), xaridOldim: vi.fn(),
}));
vi.mock('../../test02/KompaniyaTanlov', () => ({ useKompaniya: () => ({ joriy: { id: 7, nom: 'Sinov' } }) }));
vi.mock('../../umumiy/kontekst/PTOWorkspaceContext', () => ({ usePTOWorkspace: () => ({ scope: null }) }));
vi.mock('../../lib/jarvis/useSahifaKontekst', () => ({ useSahifaKontekst: () => undefined }));
vi.mock('../../components/ombor/OmborHujjatTugma', () => ({ OmborHujjatTugma: () => null }));
vi.mock('../../components/ombor/HujjatdanToldirish', () => ({ HujjatdanToldirish: () => null }));
vi.mock('../../umumiy/ui/GuruhliTbody', () => ({
  GuruhliBandlar: <T,>({ bandlar, band }: { bandlar: T[]; band: (x: T) => React.ReactNode }) => <>{bandlar.map(band)}</>,
}));
import Xarid from './Xarid';
import { TasdiqContainer } from '../../umumiy/ui/Tasdiq';

const soz = { id: 1, obyekt_id: 3, obyekt: 'Sinov obyekt', nomi: 'Sinov sement', miqdor: 5, qolgan: 5, birligi: 't', kerak_sana: null, izoh: null, holat: 'submitted' };
const tol = { id: 9, obyekt_id: 3, obyekt: 'Sinov obyekt', nomi: 'Sinov g‘isht', miqdor: 2, birligi: 'dona', yetkazuvchi: 'Sinov yetkazuvchi', summa: null, qqs_foiz: null, narx: null, sana: '2026-01-02', izoh: null };
const javob = (tasdiqHuquqi: boolean, oz?: string[] | null) => ({ ok: true, natija: {
  imkon: { sorov: false, tasdiq: tasdiqHuquqi, xarid: false, qabul: false, tolov: true },
  tasdiqlash: [{ ...soz, ozSorovi: oz ?? null }], sotib_olish: [], kelishi: [], tolash: [tol], meniki: [], jami: { tasdiqlash: 1, sotib_olish: 0, kelishi: 0, tolash: 1, meniki: 0 },
} });
const bandlar = () => screen.getAllByRole('menuitem').map((e) => e.textContent);

beforeEach(() => { tasdiq.mockReset().mockResolvedValue({ ok: true }); tolandi.mockReset().mockResolvedValue({ ok: true }); });
afterEach(cleanup);

describe('Xarid — o‘ng tugma', () => {
  it('tasdiqlash huquqi bilan: amallar, Rad etish oxirida; Tasdiqlash avval so‘raydi', async () => {
    navbat.mockResolvedValue(javob(true));
    render(<><Xarid /><TasdiqContainer /></>);
    fireEvent.contextMenu(await screen.findByTestId('tasdiq-karta'));
    expect(bandlar()).toEqual(['Tasdiqlash', 'Nomni nusxalash', 'Rad etish']);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Tasdiqlash' }));
    expect(await screen.findByText('«Sinov sement» tasdiqlansinmi?')).toBeTruthy();
    expect(tasdiq).not.toHaveBeenCalled();
  });
  it('o‘z so‘rovi, boshqa tasdiqlovchi bor: tugma ham, menyuda ham tasdiqlash yo‘q; kim tasdiqlashi aytiladi, rad etish qoladi', async () => {
    navbat.mockResolvedValue(javob(true, ['Sinov rahbar']));
    render(<><Xarid /><TasdiqContainer /></>);
    const k = await screen.findByTestId('tasdiq-karta');
    expect(k.textContent).toContain('Tasdiqlashi mumkin: Sinov rahbar.');
    expect(screen.queryByRole('button', { name: 'Tasdiqlash' })).toBeNull(); expect(screen.getByRole('button', { name: 'Rad etish' })).toBeTruthy();
    fireEvent.contextMenu(k); expect(bandlar()).toEqual(['Nomni nusxalash', 'Rad etish']);
  });
  it('o‘z so‘rovi, boshqa tasdiqlovchi yo‘q: tasdiqlaydi, tarixga yozilishi aytiladi', async () => {
    navbat.mockResolvedValue(javob(true, []));
    render(<><Xarid /><TasdiqContainer /></>);
    expect((await screen.findByTestId('oz-sorovi')).textContent).toContain('Boshqa tasdiqlovchi yo‘q');
    fireEvent.click(screen.getByRole('button', { name: 'Tasdiqlash' })); expect(tasdiq).toHaveBeenCalledWith({ kompaniyaId: 7, zayavkaId: 1, qaror: 'tasdiq' });
  });
  it('huquqsiz rolda tasdiqlash kartasi ham, amali ham yo‘q; To‘landi avval so‘raydi', async () => {
    navbat.mockResolvedValue(javob(false));
    render(<><Xarid /><TasdiqContainer /></>);
    fireEvent.contextMenu(await screen.findByTestId('tolash-karta'));
    expect(screen.queryByTestId('tasdiq-karta')).toBeNull();
    expect(bandlar()).toEqual(['To‘landi', 'Yetkazuvchini nusxalash', 'Nomni nusxalash']);
    fireEvent.click(screen.getByRole('menuitem', { name: 'To‘landi' }));
    expect(await screen.findByText('«Sinov yetkazuvchi» to‘landi deb belgilansinmi?')).toBeTruthy();
    expect(tolandi).not.toHaveBeenCalled();
  });
});
