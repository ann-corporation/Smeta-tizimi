import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

// Faqat sintetik ma'lumot.
const ctx = vi.hoisted(() => ({ joriy: { id: 17, nom: 'Sinov', permissions: ['control.company.write', 'smeta.read', 'procurement.write'] } }));
const zay = vi.hoisted(() => ({ sbZayavkalarOl: vi.fn(), sbZayavkaYoz: vi.fn(), sbZayavkaHolatYoz: vi.fn() }));
const toast = vi.hoisted(() => vi.fn());
vi.mock('./KompaniyaTanlov', () => ({ useKompaniya: () => ({ joriy: ctx.joriy }) }));
vi.mock('../api/t2-zayavka', () => zay);
vi.mock('../api/t2-xarid', () => ({ materialSora: vi.fn() }));
vi.mock('../api/supabase', () => ({ sbOqi: vi.fn(async () => ({ ok: true, qatorlar: [] })), sbT2ObyektlarOlKomp: vi.fn(async () => ({ qatorlar: [{ id: 5, nom: 'Obyekt A' }] })), yangiOperationId: () => 'op-1' }));
vi.mock('../components/buyurtma/aloqalar', () => ({ useFaolAloqalar: () => ({ aloqalar: [], yuklanmoqda: false }) }));
vi.mock('../components/buyurtma/BuyurtmaRoyxati', () => ({ BuyurtmaRoyxati: () => null }));
vi.mock('../umumiy/ui/Toast', () => ({ toast }));

import TestZayavka from './TestZayavka';

const och = (url: string) => render(<MemoryRouter initialEntries={[url]}><TestZayavka /></MemoryRouter>);
beforeEach(() => {
  Object.values(zay).forEach((f) => f.mockReset()); toast.mockReset();
  zay.sbZayavkalarOl.mockResolvedValue({ qatorlar: [] });
  zay.sbZayavkaYoz.mockResolvedValue({ ok: true });
});
afterEach(cleanup);

describe('Zayavka: Fakt qatoridan, birlik majburiy, keyingi qadam', () => {
  it('Fakt’dan kelgan nom, birlik va qoldiq tayyor turadi va shular bilan saqlanadi', async () => {
    och('/admin/logistika?yarat=1&obyekt=5&material=Sinov+material&birlik=t&miqdor=4.5');
    expect((screen.getByPlaceholderText('M400 beton') as HTMLInputElement).value).toBe('Sinov material');
    expect((screen.getByPlaceholderText('tonna, m3') as HTMLInputElement).value).toBe('t');
    expect((screen.getByPlaceholderText('0.00') as HTMLInputElement).value).toBe('4.5');
    expect(screen.getByTestId('zayavka-faktdan')).toBeTruthy();
    await waitFor(() => expect((screen.getAllByRole('combobox')[0] as HTMLSelectElement).value).toBe('5'));
    fireEvent.click(screen.getByRole('button', { name: /^\s*Yuborish/ }));
    await waitFor(() => expect(zay.sbZayavkaYoz).toHaveBeenCalledWith(17, expect.objectContaining({ obyektId: 5, itemText: 'Sinov material', unit: 't', requestedQty: 4.5 })));
  });
  it('birliksiz zayavka saqlanmaydi: aniq xabar va birlik maydoni fokusda', async () => {
    och('/admin/logistika?yarat=1&obyekt=5&material=Sinov+material&miqdor=2');
    await waitFor(() => expect((screen.getAllByRole('combobox')[0] as HTMLSelectElement).value).toBe('5'));
    fireEvent.click(screen.getByRole('button', { name: /^\s*Yuborish/ }));
    expect(toast).toHaveBeenCalledWith(expect.stringMatching(/Birlikni kiriting/), 'warn');
    expect(document.activeElement).toBe(screen.getByPlaceholderText('tonna, m3'));
    expect(zay.sbZayavkaYoz).not.toHaveBeenCalled();
  });
  it('«Yuborildi» qatorida kim tasdiqlashi va qayerda ko‘rinishi yozilgan', async () => {
    zay.sbZayavkalarOl.mockResolvedValue({ qatorlar: [{ id: 1, obyektId: 5, itemText: 'Sinov material', requestedQty: 2, deliveredQty: 0, unit: 't', status: 'submitted', priority: 'orta', note: '', requiredDate: '', createdAt: '2026-01-02T00:00:00Z', version: 1 }] });
    och('/admin/logistika');
    const qadam = await screen.findByTestId('zayavka-keyingi-qadam');
    expect(qadam.textContent).toMatch(/tasdiqlovchi.*Xarid/);
    expect(qadam.querySelector('a')?.getAttribute('href')).toBe('/admin/xarid');
  });
});
