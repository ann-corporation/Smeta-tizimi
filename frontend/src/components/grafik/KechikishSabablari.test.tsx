import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const m = vi.hoisted(() => ({ ol: vi.fn(), toast: vi.fn(), manba: vi.fn(), yarat: vi.fn() }));
vi.mock('../../api/t2-kechikish-sabab', () => ({ kechikishManbaOl: m.ol }));
vi.mock('../../api/t2-pretenziya', () => ({ pretenziyaManbaOl: m.manba, pretenziyaYarat: m.yarat }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
import { KechikishSabablari } from './KechikishSabablari';
import type { GrafikNatija, GrafikQator } from '../../lib/grafik/reja';
import type { MProstoy } from '../../lib/quruvchi/maydon';
import { manbaNamuna } from '../../lib/pretenziya/namuna.fixture';

const Q = (id: number, p: Partial<GrafikQator> = {}): GrafikQator => ({ id, otaId: null, daraja: 0, nom: `Razdel-${id}`, kod: null, oz: null, grafiksiz: false, summaOz: null, summaJami: null, narxsiz: 0,
  bosh: '2026-12-01', tugash: '2026-12-10', rejaFoiz: 1, faktFoiz: 0.2, faktBosh: null, faktTugash: null, holat: 'kechikmoqda', kechikishKun: 5, bolalar: 0, ...p });
const G = { qatorlar: [Q(1), Q(2, { kechikishKun: 3 }), Q(3, { holat: 'vaqtida' })] } as unknown as GrafikNatija;
const T = (id: number, sana: string, soat: number, p: Partial<MProstoy> = {}): MProstoy => ({ id, sana, soat, sabab: 'material_yoq', javobgar: 'yetkazuvchi', qator_id: null, ish: null, brigada_id: null, brigada: null, odam_soni: null, izoh: null, holat: 'faol', bekor_sabab: null, ...p });
const MANBA = { ok: true, toxtash: [T(1, '2026-12-02', 3.5, { qator_id: 101 }), T(2, '2026-12-20', 8, { sabab: 'ob_havo', javobgar: 'tabiat' })], razdel: new Map([[101, 1]]), oqilganDan: '2026-12-01', bogOqilmadi: false };
beforeEach(() => { m.ol.mockResolvedValue(MANBA); });
afterEach(() => { cleanup(); vi.clearAllMocks(); });
const chiz = () => render(<MemoryRouter><KechikishSabablari natija={G} bugun="2026-12-30" kompaniyaId={1} obyektId={5} obyektNom="O-5" /></MemoryRouter>);
const och = () => { const d = screen.getByTestId('kechikish-sabablari') as HTMLDetailsElement; d.open = true; fireEvent(d, new Event('toggle')); };

describe('KechikishSabablari', () => {
  it('ochilmaguncha so‘rov yo‘q; ochilganda eng erta kechikkan ishdan bugungacha', async () => {
    chiz(); expect(m.ol).not.toHaveBeenCalled(); och();
    await waitFor(() => expect(m.ol).toHaveBeenCalledTimes(1));
    expect(m.ol.mock.calls[0][0]).toMatchObject({ kompaniyaId: 1, obyektId: 5, dan: '2026-12-01', gacha: '2026-12-30', majburiy: false });
  });
  it('kechikkan kun va yozilgan soat yonma-yon; yozuvi yo‘q ish — «sabab yozilmagan» va yozish havolasi', async () => {
    chiz(); och();
    const [a, b] = await screen.findAllByTestId('kechikkan-ish');
    expect(within(a).getByTestId('ish-kechikish').textContent).toBe('5 ish kuni'); expect(within(a).getByTestId('ish-toxtash').textContent).toBe('3,5 soat · 1 kun');
    expect(within(b).getByTestId('ish-toxtash').textContent).toBe('sabab yozilmagan'); expect(b.textContent).not.toMatch(/\b0 soat/);
    expect(within(b).getByTestId('ish-obyekt-toxtash').textContent).toContain('8 soat');
    expect((within(b).getByTestId('toxtash-yozish') as HTMLAnchorElement).getAttribute('href')).toBe('/admin/maydon?obyekt=5&tab=bugun');
    expect(screen.getByTestId('sababsiz-soni').textContent).toContain('1');
    expect(screen.getByTestId('toxtash-jami').textContent).toContain('11,5 soat · 2 kun');
  });
  it('davr toraytirilsa xulosa o‘zgaradi, bazaga qayta borilmaydi; «Yangilash» majburan o‘qiydi', async () => {
    chiz(); och(); await screen.findByTestId('toxtash-jami');
    fireEvent.change(screen.getByLabelText('Davr: dan'), { target: { value: '2026-12-10' } });
    await waitFor(() => expect(screen.getByTestId('toxtash-jami').textContent).toContain('8 soat · 1 kun')); expect(m.ol).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Yangilash' })); await waitFor(() => expect(m.ol).toHaveBeenCalledTimes(2)); expect(m.ol.mock.calls[1][0].majburiy).toBe(true);
  });
  it('da‘vo nusxasi rus tilida', async () => {
    const yoz = vi.fn().mockResolvedValue(undefined); vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: yoz } });
    chiz(); och(); await screen.findByTestId('toxtash-jami'); fireEvent.click(screen.getByRole('button', { name: 'Da‘vo xati uchun nusxa' }));
    await waitFor(() => expect(yoz).toHaveBeenCalled()); expect(yoz.mock.calls[0][0]).toContain('Razdel-2\t3\tне зафиксированы\t—'); vi.unstubAllGlobals();
  });
  it('pretenziya qoralamasi: faqat tanlangan davrdagi faol to‘xtalishlar, id bo‘yicha', async () => {
    m.ol.mockResolvedValue({ ...MANBA, toxtash: [T(1, '2026-12-02', 3.5), T(2, '2026-12-12', 2, { holat: 'bekor' }), T(3, '2026-12-15', 4), T(4, '2026-12-20', 8, { javobgar: 'tabiat' })] });
    m.manba.mockResolvedValue({ ok: true, data: manbaNamuna() }); m.yarat.mockResolvedValue({ ok: true, id: 21 });
    chiz(); och(); await screen.findByTestId('toxtash-jami'); expect(m.manba).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Davr: dan'), { target: { value: '2026-12-10' } }); fireEvent.click(screen.getByRole('button', { name: 'Pretenziya qoralamasi' }));
    fireEvent.click(await screen.findByLabelText(/^Yetkazuvchi/)); fireEvent.click(await screen.findByRole('button', { name: 'Qoralamani saqlash (1)' }));
    await waitFor(() => expect(m.yarat).toHaveBeenCalledTimes(1)); expect(m.yarat.mock.calls[0][0]).toMatchObject({ kompaniyaId: 1, shartnomaId: 9, dalillar: [{ tur: 'prostoy', id: 3 }], malumot: { obyekt_id: 5 } });
  });
  it('bog‘lar o‘qilmasa «sabab yozilmagan» deb aytilmaydi; funksiya yo‘q — sababi bilan', async () => {
    m.ol.mockResolvedValue({ ...MANBA, bogOqilmadi: true }); chiz(); och(); await screen.findByTestId('toxtash-jami');
    expect(screen.queryByTestId('kechikkan-ish')).toBeNull(); expect(screen.queryByText('sabab yozilmagan')).toBeNull(); cleanup();
    m.ol.mockResolvedValue({ ok: false, code: 'FUNKSIYA_YOQ' }); chiz(); och(); expect((await screen.findByRole('alert')).textContent).toContain('hali yoqilmagan');
  });
});
