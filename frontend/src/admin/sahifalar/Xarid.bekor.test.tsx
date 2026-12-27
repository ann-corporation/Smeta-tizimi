// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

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
import { TasdiqContainer } from '../../umumiy/ui/Tasdiq';

const z = (o: Record<string, unknown>) => ({ id: 20, obyekt_id: 3, obyekt: 'Sinov obyekt', nomi: 'Sinov sement', miqdor: 5, birligi: 't', kerak_sana: null, izoh: null, holat: 'approved', yetkazildi: 0, sana: '2026-01-02', ...o });
const javob = (meniki: unknown[]) => ({ ok: true, natija: { imkon: { sorov: true, tasdiq: false, xarid: false, qabul: false, tolov: false },
  tasdiqlash: [], sotib_olish: [], kelishi: [], tolash: [], meniki, jami: { tasdiqlash: 0, sotib_olish: 0, kelishi: 0, tolash: 0, meniki: meniki.length } } });

afterEach(() => { cleanup(); m.holat.mockClear(); });

describe('Xarid — o‘z so‘rovini bekor qilish', () => {
  it('tasdiqdan keyin «cancelled» holatiga o‘tadi', async () => {
    m.navbat.mockResolvedValue(javob([z({})]));
    m.royxat.mockResolvedValue({ ok: true, qatorlar: [{ id: 20, version: 3, status: 'approved' }] });
    render(<><Xarid /><TasdiqContainer /></>);
    fireEvent.click(await screen.findByRole('button', { name: 'So‘rovni bekor qilish' }));
    expect(m.holat).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole('button', { name: /Tasdiqlayman|Ha|Tasdiqlash|OK/ }));
    await waitFor(() => expect(m.holat).toHaveBeenCalledWith(1, expect.objectContaining({ id: 20 }), 'cancelled'));
  });
  it('mol kelgan yoki yopilgan so‘rovda tugma yo‘q', async () => {
    m.navbat.mockResolvedValue(javob([z({ yetkazildi: 2, holat: 'partially_delivered' }), z({ id: 21, holat: 'delivered' })]));
    render(<Xarid />);
    await screen.findAllByTestId('meniki-karta');
    expect(screen.queryByRole('button', { name: 'So‘rovni bekor qilish' })).toBeNull();
  });
});
