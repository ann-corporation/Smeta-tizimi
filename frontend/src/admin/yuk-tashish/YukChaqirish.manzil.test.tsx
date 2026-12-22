import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

// Yuk-taksi 2-bosqich: buyurtma/obyektdan ochilganda serverdagi nuqtalar bilan to'ldirish, hajm (m³), obyekt nuqtasini bir marta saqlash.
const m = vi.hoisted(() => ({ sozlama: vi.fn(), yoz: vi.fn(), yuklarim: vi.fn(), qosh: vi.fn(), kuzat: vi.fn(), marshrut: vi.fn(), toast: vi.fn(), manzilOl: vi.fn(), manzilSaqla: vi.fn() }));
vi.mock('../../api/t2-yuk-birjasi', async (orig) => ({ ...(await orig<typeof import('../../api/t2-yuk-birjasi')>()), ybSozlama: m.sozlama, ybYoz: m.yoz, ybYuklarim: m.yuklarim }));
vi.mock('../../api/t2-yuk-tashish', async (orig) => ({
  ...(await orig<typeof import('../../api/t2-yuk-tashish')>()), ytYukQosh: m.qosh, ytEgaKuzat: m.kuzat, ytManzilOl: m.manzilOl, ytManzilSaqla: m.manzilSaqla,
}));
vi.mock('../../lib/yuk-tashish/geo', async (orig) => {
  const o = await orig<typeof import('../../lib/yuk-tashish/geo')>();
  return { ...o, GEO_PROVAYDER: { ...o.GEO_PROVAYDER, marshrut: m.marshrut, qidir: vi.fn(async () => []) } };
});
vi.mock('../../components/yuk/TileMap', () => ({ default: ({ yorliq }: { yorliq: string }) => <div role="img" aria-label={yorliq} /> }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
vi.mock('../../test02/KompaniyaTanlov', () => ({ useKompaniya: () => ({ joriy: { id: 8 } }) }));

import YukChaqirish from './YukChaqirish';

const raqam = (el: HTMLElement) => (el.textContent ?? '').replace(/\D/g, '');
const ochish = (url: string) => render(<MemoryRouter initialEntries={[url]}><YukChaqirish /></MemoryRouter>);

beforeEach(() => {
  localStorage.clear();
  m.sozlama.mockResolvedValue({ ok: true, natija: { parametrlar: { stavka_tkm: 1000 }, komissiya_foiz: 0 } });
  m.yuklarim.mockResolvedValue({ ok: true, natija: { yuklar: [] } });
  m.marshrut.mockResolvedValue({ km: 10, daqiqa: 15, manba: 'yol' });
  m.yoz.mockImplementation(async (_k: number, amal: string) => (amal === 'saqla' ? { ok: true, id: 77, versiya: 1 } : { ok: true }));
  m.qosh.mockResolvedValue({ ok: true, natija: { id: 77 } });
  m.kuzat.mockResolvedValue({ ok: true, natija: { yuk_holat: 'elon', bron: null, joy: null, qabul_so_rov: false, buyurtma_id: 12 } });
  m.manzilSaqla.mockResolvedValue({ ok: true, natija: { id: 1, versiya: 1 } });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('Mashina chaqirish: ma’lum nuqtalar va hajm', () => {
  it('buyurtmadan ochilsa A (yetkazuvchi) va B (obyekt) xaritada bosmasdan to‘ladi, manbasi ko‘rinadi', async () => {
    m.manzilOl.mockResolvedValue({ ok: true, natija: { a: { lat: 40.1, lng: 65.4, nom: 'Zavod ombori', manba: 'yetkazuvchi' }, b: { lat: 40.2, lng: 65.4, nom: 'Obyekt darvozasi', manba: 'obyekt', obyekt_id: 5, versiya: 1 }, obyekt_id: 5 } });
    ochish('/admin/yuk-chaqirish?nom=Sement&tonna=2&buyurtma=12');
    // 10 km × 2 t × 1000 × bir tomon 1.7 × bugun 1.3 = 44 200,00 (mavjud narx hisobi o'zgarmagan)
    await waitFor(() => expect(raqam(screen.getByTestId('narx'))).toBe('4420000'));
    expect(m.manzilOl).toHaveBeenCalledWith(8, { buyurtma_id: 12 });
    expect(screen.getByText(/yetkazuvchi manzilidan/)).toBeTruthy();
    expect(screen.getByText(/obyekt manzilidan/)).toBeTruthy();
    expect((screen.getByLabelText('Qayerdan (A)') as HTMLInputElement).value).toBe('Zavod ombori');
    expect(screen.queryByText(/obyekt manzili sifatida saqlash/)).toBeNull(); // nuqta allaqachon bor
  });

  it('server funksiyasi yo‘q (SERVER_YANGILANMAGAN) — jim, URL nuqtalari ustun va forma ishlaydi', async () => {
    m.manzilOl.mockResolvedValue({ ok: false, code: 'SERVER_YANGILANMAGAN' });
    ochish('/admin/yuk-chaqirish?nom=Sement&tonna=2&a_lat=40.1&a_lng=65.4&b_lat=40.2&b_lng=65.4&zayavka=5&obyekt=9');
    await waitFor(() => expect(raqam(screen.getByTestId('narx'))).toBe('4420000'));
    expect(m.manzilOl).toHaveBeenCalledWith(8, { zayavka_id: 5 }); // obyekt id URL dan serverga yuborilmaydi
    expect(screen.getAllByText(/so‘rovdan/).length).toBe(2);
    expect(m.toast).not.toHaveBeenCalled();
  });

  it('server nuqtasi URL nuqtasini almashtirmaydi (faqat bo‘sh nuqtani to‘ldiradi)', async () => {
    m.manzilOl.mockResolvedValue({ ok: true, natija: { a: null, b: { lat: 41, lng: 66, nom: 'Boshqa', manba: 'obyekt' }, obyekt_id: 5 } });
    ochish('/admin/yuk-chaqirish?nom=Sement&tonna=2&a_lat=40.1&a_lng=65.4&b_nom=URL&b_lat=40.2&b_lng=65.4&zayavka=5');
    await waitFor(() => expect(m.manzilOl).toHaveBeenCalled());
    expect((screen.getByLabelText('Qayerga (B)') as HTMLInputElement).value).toBe('URL');
    expect(screen.queryByText(/obyekt manzilidan/)).toBeNull();
  });

  it('obyekt nuqtasi yo‘q: e’londan keyin tanlangan B bir marta obyekt manzili sifatida saqlanadi', async () => {
    m.manzilOl.mockResolvedValue({ ok: true, natija: { a: null, b: null, obyekt_id: 5 } });
    ochish('/admin/yuk-chaqirish?nom=Sement&tonna=2&a_lat=40.1&a_lng=65.4&b_nom=Obyekt&b_lat=40.2&b_lng=65.4&zayavka=5');
    const belgi = await screen.findByRole('checkbox', { name: /obyekt manzili sifatida saqlash/ });
    expect((belgi as HTMLInputElement).checked).toBe(true);
    await waitFor(() => expect(raqam(screen.getByTestId('narx'))).toBe('4420000'));
    fireEvent.click(screen.getByRole('button', { name: 'Mashina chaqirish' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Tasdiqlash' }));
    await waitFor(() => expect(m.manzilSaqla).toHaveBeenCalledWith(8, { nuqta: 'obyekt', zayavka_id: 5, lat: 40.2, lng: 65.4, nom: 'Obyekt', manba: 'xarita' }));
  });

  it('belgi olib tashlansa obyekt manzili saqlanmaydi', async () => {
    m.manzilOl.mockResolvedValue({ ok: true, natija: { a: null, b: null, obyekt_id: 5 } });
    ochish('/admin/yuk-chaqirish?nom=Sement&tonna=2&a_lat=40.1&a_lng=65.4&b_lat=40.2&b_lng=65.4&zayavka=5');
    fireEvent.click(await screen.findByRole('checkbox', { name: /obyekt manzili sifatida saqlash/ }));
    await waitFor(() => expect(raqam(screen.getByTestId('narx'))).toBe('4420000'));
    fireEvent.click(screen.getByRole('button', { name: 'Mashina chaqirish' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Tasdiqlash' }));
    await waitFor(() => expect(m.yoz).toHaveBeenCalledTimes(2));
    expect(m.manzilSaqla).not.toHaveBeenCalled();
  });

  it('faqat hajm (m³) bilan ham e’lon qilinadi: tonna null, hajm_m3 yuboriladi', async () => {
    m.manzilOl.mockResolvedValue({ ok: false, code: 'SERVER_YANGILANMAGAN' });
    ochish('/admin/yuk-chaqirish?nom=Qum&a_lat=40.1&a_lng=65.4&b_lat=40.2&b_lng=65.4');
    fireEvent.change(await screen.findByLabelText('Hajm, m³'), { target: { value: '6,5' } });
    fireEvent.change(screen.getByLabelText('Narx rejimi'), { target: { value: 'taklif' } });
    await waitFor(() => expect(m.marshrut).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: 'Mashina chaqirish' }));
    const oyna = screen.getByRole('dialog');
    expect(oyna.textContent).toContain('6.5 m³');
    fireEvent.click(within(oyna).getByRole('button', { name: 'Tasdiqlash' }));
    await waitFor(() => expect(m.yoz).toHaveBeenCalledTimes(2));
    expect(m.yoz.mock.calls[0][2]).toMatchObject({ nom: 'Qum', tonna: null, hajm_m3: 6.5, narx_taklif_qqs_siz: null });
  });

  it('tonna ham, hajm ham yo‘q — tasdiq ochilmaydi', async () => {
    m.manzilOl.mockResolvedValue({ ok: false, code: 'SERVER_YANGILANMAGAN' });
    ochish('/admin/yuk-chaqirish?nom=Qum&a_lat=40.1&a_lng=65.4&b_lat=40.2&b_lng=65.4');
    fireEvent.click(await screen.findByRole('button', { name: 'Mashina chaqirish' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(m.toast).toHaveBeenCalledWith('Yuk nomi, tonna va ikkala manzilni kiriting.', 'warn');
  });
});
