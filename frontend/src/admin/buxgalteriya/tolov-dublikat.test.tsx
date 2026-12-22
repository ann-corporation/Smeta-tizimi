import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ oqish: vi.fn(), yoz: vi.fn(), toast: vi.fn() }));
vi.mock('../../api/vaqtli-fetch', () => ({ vaqtliOqish: m.oqish }));
vi.mock('../../api/supabase', () => ({ yozAmali: m.yoz, yangiOperationId: () => '00000000-0000-4000-8000-000000000001' }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));

import { royxatTekshir, tekshirTekshir, tolovDublikatRoyxat, tolovDublikatTekshir } from '../../api/t2-tolov-dublikat';
import { TolovDublikatEslatma } from './TolovDublikatEslatma';
import { TolovDublikatlar } from './TolovDublikatlar';

const javob = (j: unknown) => ({ json: async () => j }) as unknown as Response;
const YON = { sana: '2026-11-10', hujjat_raqam: 'H-1', manba: null, obyekt_id: null };
const JUFT = { a_id: 1, b_id: 2, sabab: 'yaqin_sana', shartnoma_id: 7, tur: 'tolov', summa: 500, a: YON, b: { ...YON, sana: '2026-11-12' } };

beforeEach(() => { Object.values(m).forEach((f) => f.mockReset()); });
afterEach(() => cleanup());

describe('chegara tekshiruvi (qoida 16)', () => {
  it('ro\'yxat massiv bo\'lmasa oddiy xato; `{ ok: true }` yolg\'iz ham', () => {
    expect(() => royxatTekshir({})).toThrow(/noto‘g‘ri/);
    expect(() => royxatTekshir(undefined)).toThrow();
    expect(() => royxatTekshir({ juftlar: 'x' })).toThrow();
    expect(() => tekshirTekshir({})).toThrow();
    expect(() => tekshirTekshir({ dublikatlar: null })).toThrow();
  });
  it('to\'g\'ri javob o\'qiladi; yaroqsiz qatorlar tashlanadi', () => {
    const r = royxatTekshir({ soni: 2, juftlar: [JUFT, { a_id: 3 }, null] });
    expect(r.juftlar).toHaveLength(1); expect(r.soni).toBe(2); expect(r.juftlar[0].sabab).toBe('yaqin_sana');
    expect(tekshirTekshir({ dublikatlar: [{ id: 4, sana: '2026-11-10', summa: 500, sabab: 'noma\'lum' }, {}] })).toEqual([{ id: 4, sana: '2026-11-10', summa: 500, hujjat_raqam: null, manba: null, sabab: 'yaqin_sana' }]);
  });
  it('so\'rov: server `{ ok: true }` (natija yo\'q) yoki xato - ok:false, sahifa yiqilmaydi', async () => {
    m.oqish.mockResolvedValue(javob({ ok: true }));
    expect((await tolovDublikatRoyxat(5)).ok).toBe(false);
    expect((await tolovDublikatTekshir({ kompaniyaId: 5, shartnomaId: 7, summa: 500, sana: '2026-11-10' })).ok).toBe(false);
    m.oqish.mockResolvedValue(javob({ ok: true, natija: { ok: true } }));
    expect((await tolovDublikatRoyxat(5)).ok).toBe(false);
    m.oqish.mockResolvedValue(javob({ ok: false, error: 'So\'rov ochiq emas' }));
    expect(await tolovDublikatRoyxat(5)).toEqual({ ok: false, error: 'So\'rov ochiq emas' });
    m.oqish.mockRejectedValue(new Error('tarmoq'));
    expect((await tolovDublikatTekshir({ kompaniyaId: 5, shartnomaId: 7, summa: 500, sana: '2026-11-10' })).ok).toBe(false);
  });
});

describe('TolovDublikatlar (buxgalter ro\'yxati)', () => {
  it('juftni ko\'rsatadi (faqat o\'qish); «Dublikat emas» sabab bilan yuboriladi va ro\'yxat yangilanadi', async () => {
    m.oqish.mockResolvedValueOnce(javob({ ok: true, natija: { ok: true, soni: 1, juftlar: [JUFT] } })).mockResolvedValue(javob({ ok: true, natija: { ok: true, soni: 0, juftlar: [] } }));
    m.yoz.mockResolvedValue({ ok: true });
    render(<TolovDublikatlar kid={5} shartnomaRaqam={() => 'SH-7'} />);
    expect(await screen.findByText('SH-7')).toBeTruthy();
    expect(screen.getByText(/sana bir necha kun farqda/)).toBeTruthy();
    expect(m.yoz).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Dublikat emas' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tasdiqlash' }));
    expect(m.toast).toHaveBeenCalledWith(expect.stringMatching(/Sababni yozing/), 'danger');
    expect(m.yoz).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Nega dublikat emas? (sabab)'), { target: { value: 'ikki xil buyurtma' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tasdiqlash' }));
    await waitFor(() => expect(m.yoz).toHaveBeenCalledTimes(1));
    expect(m.yoz).toHaveBeenCalledWith({ amal: 'bux_tolov_dublikat_inkor_v1', kompaniya_id: 5, tolov_a: 1, tolov_b: 2, sabab: 'ikki xil buyurtma', operation_id: '00000000-0000-4000-8000-000000000001' });
    await waitFor(() => expect(screen.queryByText('SH-7')).toBeNull());
  });
  it('server xato yoki `{ ok: true }` yolg\'iz yoki bo\'sh ro\'yxat - panel yo\'q, yiqilmaydi', async () => {
    for (const j of [{ ok: true }, { ok: false, error: 'x' }, { ok: true, natija: { ok: true, soni: 0, juftlar: [] } }]) {
      m.oqish.mockReset(); m.oqish.mockResolvedValue(javob(j));
      const { container, unmount } = render(<TolovDublikatlar kid={5} />);
      await waitFor(() => expect(m.oqish).toHaveBeenCalled());
      expect(container.querySelector('[role="region"]')).toBeNull();
      unmount();
    }
  });
});

describe('TolovDublikatEslatma (kiritish paytida)', () => {
  const tek = { kid: 5, shartnomaId: 7, summa: 500, sana: '2026-11-11' };
  it('dublikat bo\'lsa eslatma chiqaradi, hech narsani bloklamaydi', async () => {
    m.oqish.mockResolvedValue(javob({ ok: true, natija: { ok: true, dublikatlar: [{ id: 9, sana: '2026-11-10', summa: 500, hujjat_raqam: null, manba: null, sabab: 'bir_xil_hujjat' }] } }));
    render(<TolovDublikatEslatma {...tek} />);
    const s = await screen.findByRole('status');
    expect(s.textContent).toMatch(/xuddi shunday to‘lov/); expect(s.textContent).toMatch(/bir xil hujjat raqami/);
    expect(m.yoz).not.toHaveBeenCalled();
    expect(JSON.parse(m.oqish.mock.calls[0][1].body)).toMatchObject({ soro: 'tolov_dublikat_tekshir_v1', kompaniya_id: 5, shartnoma_id: 7, summa: 500, sana: '2026-11-11' });
  });
  it('maydon to\'liq emas / `{ ok: true }` yolg\'iz / xato - jim', async () => {
    const { container, rerender } = render(<TolovDublikatEslatma {...tek} shartnomaId={null} />);
    await new Promise((r) => setTimeout(r, 450)); expect(m.oqish).not.toHaveBeenCalled(); expect(container.textContent).toBe('');
    rerender(<TolovDublikatEslatma {...tek} summa={Number.NaN} />);
    await new Promise((r) => setTimeout(r, 450)); expect(m.oqish).not.toHaveBeenCalled();
    m.oqish.mockResolvedValue(javob({ ok: true }));
    rerender(<TolovDublikatEslatma {...tek} />);
    await waitFor(() => expect(m.oqish).toHaveBeenCalled());
    expect(container.textContent).toBe('');
  });
});
