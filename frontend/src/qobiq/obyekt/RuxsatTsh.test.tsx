import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const m = vi.hoisted(() => ({ royxat: vi.fn(), saqla: vi.fn(), odamlar: vi.fn(), yukla: vi.fn() }));
vi.mock('../../api/t2-ruxsat', () => ({ ruxsatRoyxat: m.royxat, ruxsatSaqla: m.saqla }));
vi.mock('../../api/t2-hujjat-maydoni', () => ({ hmOdamlar: m.odamlar, hmYukla: m.yukla, hmOlUrl: (id: number) => `/api/hujjat-maydoni-ol?id=${id}` }));

import { RuxsatTsh } from './RuxsatTsh';
import type { RuxsatQator } from '../../lib/ruxsat/ruxsat';

const q = (o: Partial<RuxsatQator>): RuxsatQator => ({
  id: 1, obyekt_id: 31, obyekt_nom: 'Bog‘', tur: 'elektr_tsh', guruh: 'tsh', beruvchi_nom: 'Navoiyelektr', raqam: 'TSh-1', sana: '2026-12-01', muddat: '2027-01-10',
  holat: 'amalda', holat_hosila: 'tugayapti', kun_qoldi: 20, masul_id: 13, masul_nom: 'Prorab Bek', fayl_id: 501, fayl_nom: 'TSh-1.pdf', izoh: null, ...o,
});
const QATORLAR = [q({ id: 2, tur: 'gasn_xabarnoma', guruh: 'ruxsat', holat_hosila: 'muddati_otgan', kun_qoldi: -3, raqam: 'G-7', fayl_id: null, fayl_nom: null }), q({ id: 1 })];
const korsat = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const r = render(<QueryClientProvider client={qc}><RuxsatTsh kid={5} oid={31} /></QueryClientProvider>);
  fireEvent.click(screen.getByTestId('ruxsat-och')); // bo‘lim yopiq ochiladi; so‘rov faqat ochilganda
  return r;
};

beforeEach(() => { vi.clearAllMocks(); m.odamlar.mockResolvedValue({ ok: true, royxat: [{ id: 13, ism: 'Prorab Bek', rol: 'prorab' }] }); });

describe('RuxsatTsh', () => {
  it('yopiq bo‘lim hech qanday so‘rov yubormaydi (Hujjatlar tabi byudjeti)', () => {
    const qc = new QueryClient();
    render(<QueryClientProvider client={qc}><RuxsatTsh kid={5} oid={31} /></QueryClientProvider>);
    expect(screen.getByTestId('ruxsat-och').getAttribute('aria-expanded')).toBe('false');
    expect(m.royxat).not.toHaveBeenCalled();
  });
  it('ikki guruh, holat/muddat belgilari va fayl havolasi (hamma a‘zo ko‘radi)', async () => {
    m.royxat.mockResolvedValue({ ok: true, qatorlar: QATORLAR, tahrir: false });
    korsat();
    await screen.findByTestId('ruxsat-guruh-tsh');
    expect(m.royxat).toHaveBeenCalledWith(5, 31);
    expect(screen.getByTestId('ruxsat-guruh-ruxsat').textContent).toMatch(/GASN/);
    expect(screen.getByTestId('ruxsat-guruh-tsh').textContent).toMatch(/Elektr TSh/);
    const satrlar = screen.getAllByTestId('ruxsat-satr');
    expect(satrlar.map((s) => s.getAttribute('data-holat'))).toEqual(['muddati_otgan', 'tugayapti']);
    expect(screen.getByTestId('ruxsat-fayl').getAttribute('href')).toBe('/api/hujjat-maydoni-ol?id=501');
    expect(screen.queryByTestId('ruxsat-qosh')).toBeNull();
    expect(screen.queryByTestId('ruxsat-tahrir')).toBeNull();
  });
  it('tahrir huquqi bor — qo‘shish va tahrirlash tugmalari; saqlash POST va ro‘yxat yangilanadi', async () => {
    m.royxat.mockResolvedValue({ ok: true, qatorlar: QATORLAR, tahrir: true });
    m.saqla.mockResolvedValue({ ok: true, id: 9 });
    korsat();
    fireEvent.click(await screen.findByTestId('ruxsat-qosh'));
    fireEvent.change(screen.getByTestId('forma-tur'), { target: { value: 'suv_tsh' } });
    fireEvent.change(screen.getByTestId('forma-beruvchi'), { target: { value: 'Suvokava' } });
    fireEvent.change(screen.getByTestId('forma-muddat'), { target: { value: '2027-05-01' } });
    fireEvent.click(screen.getByTestId('forma-saqla'));
    await waitFor(() => expect(m.saqla).toHaveBeenCalledTimes(1));
    expect(m.saqla.mock.calls[0][0]).toMatchObject({ kompaniyaId: 5, obyektId: 31, id: null, forma: { tur: 'suv_tsh', beruvchi_nom: 'Suvokava', muddat: '2027-05-01', holat: 'amalda' } });
    await waitFor(() => expect(m.royxat).toHaveBeenCalledTimes(2));
    expect(screen.queryByTestId('ruxsat-forma')).toBeNull();
  });
  it('ariza bosqichi faqat server kengaytmasi bor bo‘lsa; yetishmagan rekvizit va yozuvsiz turlar ko‘rinadi', async () => {
    m.royxat.mockResolvedValue({ ok: true, qatorlar: QATORLAR, tahrir: true });
    const r = korsat();
    fireEvent.click(await screen.findByTestId('ruxsat-qosh'));
    expect(screen.queryByTestId('forma-ariza-sana')).toBeNull();
    expect([...(screen.getByTestId('forma-holat') as HTMLSelectElement).options].map((o) => o.value)).toEqual(['ariza', 'amalda', 'rad', 'bekor']);
    expect(screen.getByTestId('ruxsat-kam').textContent).toBe('Yetishmaydi: fayl yo‘q');
    expect(screen.getByTestId('ruxsat-yozuvsiz').textContent).toBe('Reestrda yozuvi yo‘q: Qurilish ruxsatnomasi, Ekspertiza xulosasi, Qabul komissiyasi dalolatnomasi');
    r.unmount();
    m.royxat.mockResolvedValue({ ok: true, qatorlar: QATORLAR, tahrir: true, kengaytma: 1 });
    m.saqla.mockResolvedValue({ ok: true, id: 9 });
    korsat();
    fireEvent.click(await screen.findByTestId('ruxsat-qosh'));
    fireEvent.change(screen.getByTestId('forma-tur'), { target: { value: 'foydalanish_topshirish' } });
    fireEvent.change(screen.getByTestId('forma-holat'), { target: { value: 'tayyorlanmoqda' } });
    fireEvent.change(screen.getByTestId('forma-ariza-sana'), { target: { value: '2027-02-01' } });
    fireEvent.click(screen.getByTestId('forma-saqla'));
    await waitFor(() => expect(m.saqla).toHaveBeenCalledTimes(1));
    expect(m.saqla.mock.calls[0][0]).toMatchObject({ keng: true, forma: { tur: 'foydalanish_topshirish', holat: 'tayyorlanmoqda', ariza_sana: '2027-02-01' } });
  });
  it('mavjud yozuvni tahrirlashda id yuboriladi; server xatosi formada ko‘rinadi', async () => {
    m.royxat.mockResolvedValue({ ok: true, qatorlar: QATORLAR, tahrir: true });
    m.saqla.mockResolvedValue({ ok: false, error: 'Tahrir faqat direktor, PTO va admin uchun.' });
    korsat();
    fireEvent.click((await screen.findAllByTestId('ruxsat-tahrir'))[1]);
    expect((screen.getByTestId('forma-raqam') as HTMLInputElement).value).toBe('TSh-1');
    fireEvent.click(screen.getByTestId('forma-saqla'));
    expect((await screen.findByTestId('forma-xato')).textContent).toMatch(/direktor/);
    expect(m.saqla.mock.calls[0][0].id).toBe(1);
  });
  it('mijoz tekshiruvi: muddat sanadan oldin bo‘lsa serverga bormaydi', async () => {
    m.royxat.mockResolvedValue({ ok: true, qatorlar: [], tahrir: true });
    korsat();
    fireEvent.click(await screen.findByTestId('ruxsat-qosh'));
    fireEvent.change(screen.getByTestId('forma-sana'), { target: { value: '2027-02-01' } });
    fireEvent.change(screen.getByTestId('forma-muddat'), { target: { value: '2027-01-01' } });
    fireEvent.click(screen.getByTestId('forma-saqla'));
    expect((await screen.findByTestId('forma-xato')).textContent).toMatch(/Muddat/);
    expect(m.saqla).not.toHaveBeenCalled();
  });
  it('ro‘yxat xatosi: «Qayta urinish» bor, ichki matn sizmaydi', async () => {
    m.royxat.mockRejectedValue(new Error('secret'));
    korsat();
    const e = await screen.findByTestId('ruxsat-xato');
    expect(e.textContent).not.toMatch(/secret/);
    expect(e.querySelector('button')).not.toBeNull();
  });
});
