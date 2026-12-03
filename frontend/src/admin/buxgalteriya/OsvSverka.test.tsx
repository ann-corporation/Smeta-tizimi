import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const m = vi.hoisted(() => ({ tolovOl: vi.fn(), osvOl: vi.fn() }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: vi.fn() }));
vi.mock('../../api/t2-bux-hisob', async (orig) => ({ ...(await orig<typeof import('../../api/t2-bux-hisob')>()), buxTolovOl: m.tolovOl, buxOsvOl: m.osvOl }));
import { OsvSverka } from './OsvSverka';

afterEach(() => { cleanup(); vi.clearAllMocks(); });

// SINTETIK 1C ОСВ (CSV, nuqtali vergul emas — vergul; sarlavha qatori «Дебет,Кредит» x3)
const CSV = [
  'Оборотно-сальдовая ведомость за период 01.01.2026 - 30.11.2026,,,,,,,',
  'Счет,Наименование,Дебет,Кредит,Дебет,Кредит,Дебет,Кредит',
  '5110,Расчетный счет,1000,,300,500,800,',
  '8310,Нераспределенная прибыль,,800,,,,800',
  'Итого,,1000,800,300,500,800,800',
].join('\n');

describe('OsvSverka: 1C bilan sverka', () => {
  it('fayl o‘qiladi, ko‘rik xatosi chiqadi, QURAI bilan solishtiriladi', async () => {
    m.tolovOl.mockResolvedValue({ ok: false, error: 'x' });
    m.osvOl.mockResolvedValue({ ok: true, natija: { dan: '2026-01-01', gacha: '2026-11-30', jami_dt: 0, jami_kt: 0, jami_ochilish: 0, qatorlar: [
      { kod: '5110', nom_uz: null, nom_ru: null, tur: null, ochilish: 1000, dt: 300, kt: 500, yopilish: 800 },
    ] } });
    render(<OsvSverka kid={1} onOzgardi={() => {}} tasdiqlaydi />);
    const inp = screen.getByLabelText('1C ОСВ fayli') as HTMLInputElement;
    fireEvent.change(inp, { target: { files: [new File([CSV], 'osv.csv', { type: 'text/csv' })] } });
    await waitFor(() => expect(screen.getByText('osv.csv')).toBeTruthy());
    // Σ Dt ≠ Σ Kt ochilishda (1000 vs 800): ko'rik xatosi
    await waitFor(() => expect(screen.getByText(/JAMI_OCHILISH_DT_KT/)).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'QURAI ОСВ bilan solishtirish' }));
    await waitFor(() => expect(m.osvOl).toHaveBeenCalledWith(1, { dan: '2026-01-01', gacha: '2026-11-30' }));
    await waitFor(() => expect(screen.getByRole('table', { name: 'Sverka jadvali' })).toBeTruthy());
    expect(screen.getByText('Faqat 1C da', { selector: 'td' })).toBeTruthy(); // 8310 QURAI da yo'q
  });
});
