import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

// Faqat sintetik ma'lumot.
const ctx = vi.hoisted(() => ({ joriy: { id: 17, nom: 'Sinov', permissions: ['control.company.write', 'smeta.read', 'procurement.write'] } }));
const zay = vi.hoisted(() => ({ sbZayavkalarOl: vi.fn(), sbZayavkaYoz: vi.fn(), sbZayavkaHolatYoz: vi.fn() }));
const oby = vi.hoisted(() => vi.fn());
vi.mock('./KompaniyaTanlov', () => ({ useKompaniya: () => ({ joriy: ctx.joriy }) }));
vi.mock('../api/t2-zayavka', () => zay);
vi.mock('../api/t2-xarid', () => ({ materialSora: vi.fn() }));
vi.mock('../api/supabase', () => ({ sbOqi: vi.fn(async () => ({ ok: true, qatorlar: [] })), sbT2ObyektlarOlKomp: oby, yangiOperationId: () => 'op-1' }));
vi.mock('../components/buyurtma/aloqalar', () => ({ useFaolAloqalar: () => ({ aloqalar: [], yuklanmoqda: false }) }));
vi.mock('../components/buyurtma/BuyurtmaRoyxati', () => ({ BuyurtmaRoyxati: () => null }));
vi.mock('../umumiy/ui/Toast', () => ({ toast: vi.fn() }));

import TestZayavka from './TestZayavka';

const och = (url: string) => render(<MemoryRouter initialEntries={[url]}><TestZayavka /></MemoryRouter>);
const kpi = () => [...document.querySelectorAll('.fz-kpi__value')].map((e) => e.textContent);
beforeEach(() => { zay.sbZayavkalarOl.mockReset(); oby.mockReset(); });
afterEach(cleanup);

describe('Zayavka: yuklanayotganda', () => {
  it('ro‘yxat o‘qilmaguncha «0» emas, «yuklanmoqda»', () => {
    zay.sbZayavkalarOl.mockReturnValue(new Promise(() => {})); oby.mockReturnValue(new Promise(() => {}));
    och('/admin/logistika');
    expect(kpi()).toEqual(['…', '…', '…', '…']);
    expect(screen.getByText('Zayavkalar yuklanmoqda…')).toBeTruthy();
    expect(screen.queryByText('0 ta ko‘rsatilmoqda')).toBeNull();
  });
  it('o‘qib bo‘lmasa son o‘rniga «—» va sabab', async () => {
    zay.sbZayavkalarOl.mockResolvedValue({ error: 'x', qatorlar: [] }); oby.mockResolvedValue({ qatorlar: [] });
    och('/admin/logistika');
    await waitFor(() => expect(screen.getByText('Zayavkalar ro‘yxati yuklanmadi.')).toBeTruthy());
    expect(kpi()).toEqual(['—', '—', '—', '—']);
  });
  it('o‘qilgach haqiqiy son (0 ham) ko‘rinadi', async () => {
    zay.sbZayavkalarOl.mockResolvedValue({ qatorlar: [] }); oby.mockResolvedValue({ qatorlar: [] });
    och('/admin/logistika');
    await waitFor(() => expect(kpi()).toEqual(['0', '0', '0', '0']));
    expect(screen.getByText('0 ta ko‘rsatilmoqda')).toBeTruthy();
  });
  it('Fakt’dan kelgan obyekt nomi darhol tanlangan; tugma «Yuborilmoqda» demaydi', async () => {
    let tugat: (v: unknown) => void = () => {};
    zay.sbZayavkalarOl.mockResolvedValue({ qatorlar: [] }); oby.mockReturnValue(new Promise((r) => { tugat = r; }));
    och('/admin/logistika?yarat=1&obyekt=5&obyektNom=Obyekt+A&material=M&birlik=t&miqdor=1');
    const s = screen.getAllByRole('combobox')[0] as HTMLSelectElement;
    expect(s.value).toBe('5');
    expect(s.selectedOptions[0].textContent).toBe('Obyekt A');
    expect(screen.getByTestId('zayavka-yuklanmoqda')).toBeTruthy();
    expect(screen.queryByText('Yuborilmoqda…')).toBeNull();
    tugat({ qatorlar: [{ id: 5, nom: 'Obyekt A' }] });
    await waitFor(() => expect(screen.queryByTestId('zayavka-yuklanmoqda')).toBeNull());
    expect((screen.getAllByRole('combobox')[0] as HTMLSelectElement).value).toBe('5');
  });
});
