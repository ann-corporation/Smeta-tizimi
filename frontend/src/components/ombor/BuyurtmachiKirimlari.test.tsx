// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

// Faqat sintetik ma'lumot.
const api = vi.hoisted(() => ({ yoz: vi.fn(), ol: vi.fn() }));
vi.mock('../../api/t2-ombor', () => ({ kirimEgasiYoz: api.yoz }));
vi.mock('../../api/t2-kirim-egasi', () => ({ kirimEgasiOl: api.ol }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: vi.fn() }));
import { BuyurtmachiKirimlari } from './BuyurtmachiKirimlari';

const k = (id: number, nomi: string, oz = {}) => ({ harakat_id: id, sana: '2026-12-10', nomi, birligi: 't', miqdor: 40, joy: 'obyekt', postavshik: null, narxli: false, kim: null, ...oz });
const javob = (oz = {}) => ({ ok: true, natija: { belgilangan: [k(1, 'Sement A')], bekor: [], tanlov: [k(2, 'Armatura'), k(3, 'Qum')], tanlovKesildi: false, yozadi: true, ...oz } });
beforeEach(() => { api.yoz.mockReset().mockResolvedValue({ ok: true }); api.ol.mockReset().mockResolvedValue(javob()); });
afterEach(cleanup);
const och = (p = {}) => { const onOzgardi = vi.fn(); render(<BuyurtmachiKirimlari kompaniyaId={1} obyektId={5} onOzgardi={onOzgardi} {...p} />); return onOzgardi; };

describe('BuyurtmachiKirimlari', () => {
  it('tanlangan kirimlar belgilanadi va hisobot yangilanadi', async () => {
    const yangi = och(); fireEvent.click(await screen.findByLabelText(/Armatura/));
    fireEvent.click(screen.getByRole('button', { name: /Buyurtmachi bergan deb belgilash/ }));
    await waitFor(() => expect(yangi).toHaveBeenCalled());
    expect(api.yoz.mock.calls[0][0]).toMatchObject({ kompaniyaId: 1, obyektId: 5, harakatIds: [2], egasi: 'buyurtmachi' });
  });
  it('belgini olish', async () => {
    och(); fireEvent.click(await screen.findByRole('button', { name: 'Belgini olish' }));
    await waitFor(() => expect(api.yoz.mock.calls[0][0]).toMatchObject({ harakatIds: [1], egasi: 'pudratchi' }));
  });
  it('eski brauzer tanlovi tayyor belgilab ko‘rsatiladi, lekin o‘zi yozilmaydi', async () => {
    const eskiTanlov = (n: string) => n === 'Qum'; och({ eskiTanlov });
    expect((await screen.findByLabelText(/Qum/) as HTMLInputElement).checked).toBe(true); expect(api.yoz).not.toHaveBeenCalled();
  });
  it('yozish huquqi yo‘q: faqat ro‘yxat', async () => {
    api.ol.mockResolvedValue(javob({ yozadi: false })); och(); await screen.findByText(/Sement A/);
    expect(screen.queryByRole('button')).toBeNull(); expect(screen.queryByRole('checkbox')).toBeNull();
  });
  it('bekor qilingan kirim, narxli kirim va rad sababi aytiladi', async () => {
    api.ol.mockResolvedValue(javob({ belgilangan: [k(1, 'Sement A', { narxli: true })], bekor: [k(9, 'Eski')] })); api.yoz.mockResolvedValue({ ok: false, code: 'XARID_KIRIMI' }); och();
    expect(await screen.findByText(/kirimi bekor qilingan: 1 ta/)).toBeTruthy(); expect(screen.getByText(/tannarxda qoladi/)).toBeTruthy();
    fireEvent.click(screen.getByLabelText(/Armatura/)); fireEvent.click(screen.getByRole('button', { name: /deb belgilash/ }));
    expect((await screen.findByRole('alert')).textContent).toContain('xarid qilingan');
  });
  it('o‘qilmadi va yoqilmagan — bo‘sh ro‘yxat deb ko‘rsatilmaydi', async () => {
    api.ol.mockResolvedValue({ ok: false, yoqilmagan: false }); och(); expect(await screen.findByText(/o‘qilmadi/)).toBeTruthy(); cleanup();
    api.ol.mockResolvedValue({ ok: false, yoqilmagan: true }); och(); expect(await screen.findByText(/hali yoqilmagan/)).toBeTruthy();
  });
});
