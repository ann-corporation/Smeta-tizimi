// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const m = vi.hoisted(() => ({ ol: vi.fn(), bekor: vi.fn(), sora: vi.fn(), toast: vi.fn() }));
vi.mock('../../../api/t2-yuk-tashish', async (o) => ({ ...(await o<typeof import('../../../api/t2-yuk-tashish')>()), ytBahoNazorat: m.ol, ytBahoBekor: m.bekor }));
vi.mock('../../../umumiy/ui/Tasdiq', () => ({ matnSora: m.sora }));
vi.mock('../../../umumiy/ui/Toast', () => ({ toast: m.toast }));
import { BahoNazorat } from './BahoNazorat';

const q = (x = {}) => ({ id: 7, bron_id: 88, tomon: 'ega', ball: 1, sabablar: ['kechikdi'], kompaniya: 'Sinov MChJ', tashuvchi: 'Vali', bekor: false, bekor_sabab: null, ...x });
beforeEach(() => { Object.values(m).forEach((f) => f.mockReset()); });
afterEach(cleanup);

describe('Moderator: past baholar', () => {
  it('kim kimga qo‘ygani ko‘rinadi; sababsiz bekor qilinmaydi; sabab bilan — serverga ketadi va ro‘yxat yangilanadi', async () => {
    m.ol.mockResolvedValue({ ok: true, natija: [q()] }); m.bekor.mockResolvedValue({ ok: true, natija: {} }); m.sora.mockResolvedValueOnce('  ').mockResolvedValueOnce(' soxta baho ');
    render(<BahoNazorat />); expect(await screen.findByText(/Sinov MChJ → Vali/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Bekor qilish' })); await waitFor(() => expect(m.sora).toHaveBeenCalledTimes(1)); expect(m.bekor).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Bekor qilish' })); await waitFor(() => expect(m.bekor).toHaveBeenCalledWith(7, 'soxta baho')); await waitFor(() => expect(m.ol).toHaveBeenCalledTimes(2));
  });
  it('bekor qilingan baho: sababi turadi, tugma yo‘q', async () => {
    m.ol.mockResolvedValue({ ok: true, natija: [q({ tomon: 'tashuvchi', bekor: true, bekor_sabab: 'Raqobatchi yozgan' })] });
    render(<BahoNazorat />); expect(await screen.findByText(/Vali → Sinov MChJ/)).toBeTruthy(); expect(screen.getByText(/Raqobatchi yozgan/)).toBeTruthy(); expect(screen.queryByRole('button')).toBeNull();
  });
  it('bo‘sh ro‘yxat va server xatosi — matn bilan', async () => {
    m.ol.mockResolvedValueOnce({ ok: true, natija: [] }); const r = render(<BahoNazorat />); expect(await screen.findByText('Past baho yo‘q.')).toBeTruthy(); r.unmount();
    m.ol.mockResolvedValueOnce({ ok: false, code: 'SERVER_YANGILANMAGAN' }); render(<BahoNazorat />); expect(await screen.findByRole('alert')).toBeTruthy();
  });
});
