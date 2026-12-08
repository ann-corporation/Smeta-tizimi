import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const m = vi.hoisted(() => ({ ol: vi.fn(), yoz: vi.fn(), bekor: vi.fn(), toast: vi.fn(), tasdiq: vi.fn() }));
vi.mock('../../api/t2-narx-indeks', async (orig) => ({ ...(await orig<typeof import('../../api/t2-narx-indeks')>()), narxIndekslariOl: m.ol, narxIndeksYoz: m.yoz, narxIndeksBekor: m.bekor }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
vi.mock('../../umumiy/ui/Tasdiq', () => ({ tasdiqSora: m.tasdiq }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriyId: 3 }) }));
import NarxIndekslari from './NarxIndekslari';

const Q = (o = {}) => ({ id: 1, kat: 'МАТ', hudud: '', davr: '2026-03-01', davr_tugash: '2026-04-01', baza_davr: '2025-01-01', koef: '1.2', manba_tur: 'ichki', manba_matn: 'Kompaniya hisobi', hujjat_ref: null, holat: 'faol', versiya: 1, actor_id: 10, yaratildi: '2026-12-01', ...o });
afterEach(() => { cleanup(); vi.clearAllMocks(); });
const to = (label: string, v: string) => fireEvent.change(screen.getByText(label).closest('label')!.querySelector('input,select')!, { target: { value: v } });

describe('NarxIndekslari', () => {
  it('bo‘sh holat: taxminiy narx hisoblanmasligi aytiladi; manba belgisi bilan ro‘yxat; bekor qilinganlar ko‘rinmaydi', async () => {
    m.ol.mockResolvedValueOnce({ ok: true, natija: { qatorlar: [] } });
    render(<NarxIndekslari />);
    expect(await screen.findByText(/taxminiy narx hisoblanmaydi/)).toBeTruthy();
    cleanup();
    m.ol.mockResolvedValue({ ok: true, natija: { qatorlar: [Q(), Q({ id: 2, kat: 'МАШ', manba_tur: 'rasmiy', hujjat_ref: '№5', manba_matn: 'Statistika', koef: '1.05' }), Q({ id: 3, kat: 'ЧЕЛ', holat: 'bekor' })] } });
    render(<NarxIndekslari />);
    expect((await screen.findAllByText('Ichki (kompaniya hisobi)')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Rasmiy (hujjat bilan)').length).toBeGreaterThan(0);
    expect(screen.getByText(/№5/)).toBeTruthy();
    expect(screen.queryByText('ЧЕЛ')).toBeNull();
  });
  it('qo‘lda kiritish: validatsiya (koef/manba/rasmiy hujjatsiz) serverga bormaydi; to‘g‘ri qiymat normallashib yuboriladi', async () => {
    m.ol.mockResolvedValue({ ok: true, natija: { qatorlar: [] } });
    m.yoz.mockResolvedValue({ ok: true, soni: 1 });
    render(<NarxIndekslari />);
    await screen.findByText(/taxminiy narx hisoblanmaydi/);
    const yubor = () => fireEvent.click(screen.getByText('Qoʻshish'));
    to('Kategoriya', 'мат'); to('Davr', '2026-03'); to('Baza davr', '2025-01'); to('Koeffitsient', '0');
    yubor(); expect((await screen.findByRole('alert')).textContent).toMatch(/Koeffitsient/);
    to('Koeffitsient', '1,085'); yubor(); expect((await screen.findByRole('alert')).textContent).toMatch(/Manba matni/);
    to('Manba (kim/qaysi nashr)', 'Kompaniya hisobi');
    fireEvent.change(screen.getByText('Manba turi').closest('label')!.querySelector('select')!, { target: { value: 'rasmiy' } });
    yubor(); expect((await screen.findByRole('alert')).textContent).toMatch(/hujjat havolasi/);
    expect(m.yoz).not.toHaveBeenCalled();
    to('Hujjat havolasi', 'Nashr №5'); yubor();
    await waitFor(() => expect(m.yoz).toHaveBeenCalledTimes(1));
    expect(m.yoz.mock.calls[0][0]).toBe(3);
    expect(m.yoz.mock.calls[0][1]).toEqual([{ kat: 'МАТ', hudud: '', davr: '2026-03-01', davr_tur: 'oy', baza_davr: '2025-01-01', koef: 1.085, manba_tur: 'rasmiy', manba_matn: 'Kompaniya hisobi', hujjat_ref: 'Nashr №5' }]);
  });
  it('server xatosi (takror) forma ostida ko‘rsatiladi', async () => {
    m.ol.mockResolvedValue({ ok: true, natija: { qatorlar: [] } });
    m.yoz.mockResolvedValue({ ok: false, code: 'INDEKS_TAKROR' });
    render(<NarxIndekslari />);
    await screen.findByText(/taxminiy narx hisoblanmaydi/);
    to('Kategoriya', 'МАТ'); to('Davr', '2026-03'); to('Baza davr', '2025-01'); to('Koeffitsient', '1.2'); to('Manba (kim/qaysi nashr)', 'Hisob');
    fireEvent.click(screen.getByText('Qoʻshish'));
    expect((await screen.findByRole('alert')).textContent).toMatch(/faol indeks bor/);
  });
  it('CSV: xatolar ko‘rsatiladi va saqlash o‘chiq; to‘g‘ri fayl hammasini bitta so‘rovda yozadi', async () => {
    m.ol.mockResolvedValue({ ok: true, natija: { qatorlar: [] } });
    m.yoz.mockResolvedValue({ ok: true, soni: 2 });
    render(<NarxIndekslari />);
    await screen.findByText(/taxminiy narx hisoblanmaydi/);
    const matn = screen.getByLabelText('CSV matni');
    const tekshir = (x: string) => { fireEvent.change(matn, { target: { value: x } }); fireEvent.click(screen.getByText('CSV ni tekshirish')); };
    tekshir('kat;davr;baza_davr;koef;manba_tur;manba_matn\nМАТ;2026-03;2025-01;0;ichki;Hisob');
    expect((await screen.findByTestId('csv-natija')).textContent).toMatch(/1 xato/);
    expect((screen.getByText('Hammasini saqlash') as HTMLButtonElement).disabled).toBe(true);
    tekshir('kat;davr;baza_davr;koef;manba_tur;manba_matn\nМАТ;2026-03;2025-01;1.2;ichki;Hisob\nМАТ;2026-04;2025-01;1.25;ichki;Hisob');
    await waitFor(() => expect((screen.getByText('Hammasini saqlash') as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByText('Hammasini saqlash'));
    await waitFor(() => expect(m.yoz).toHaveBeenCalledTimes(1));
    expect(m.yoz.mock.calls[0][1]).toHaveLength(2);
  });
  it('bekor qilish: tasdiqdan keyin, bordagi versiya bilan', async () => {
    m.ol.mockResolvedValue({ ok: true, natija: { qatorlar: [Q({ versiya: 4 })] } });
    m.tasdiq.mockResolvedValue(true); m.bekor.mockResolvedValue({ ok: true });
    render(<NarxIndekslari />);
    fireEvent.click(await screen.findByLabelText('Indeksni bekor qilish'));
    await waitFor(() => expect(m.bekor).toHaveBeenCalledWith({ kompaniyaId: 3, id: 1, versiya: 4 }));
    m.bekor.mockClear(); m.tasdiq.mockResolvedValue(false);
    fireEvent.click(await screen.findByLabelText('Indeksni bekor qilish'));
    await waitFor(() => expect(m.tasdiq).toHaveBeenCalledTimes(2));
    expect(m.bekor).not.toHaveBeenCalled();
  });
});
