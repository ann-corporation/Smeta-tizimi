/** Zayavka qatoridagi holat tugmalari ham o'ng tugma menyusi kabi avval so'raydi. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { sinovUlagichOrnat } from '../umumiy/ui/tasdiq-yadro';

const zay = vi.hoisted(() => ({ sbZayavkalarOl: vi.fn(), sbZayavkaYoz: vi.fn(), sbZayavkaHolatYoz: vi.fn() }));
vi.mock('./KompaniyaTanlov', () => { const joriy = { id: 17, nom: 'Sinov', permissions: ['control.company.write', 'smeta.read', 'procurement.write'] }; return { useKompaniya: () => ({ joriy }) }; });
vi.mock('../api/t2-zayavka', () => zay);
vi.mock('../api/t2-xarid', () => ({ materialSora: vi.fn() }));
vi.mock('../api/supabase', () => ({ sbOqi: vi.fn(async () => ({ ok: true, qatorlar: [] })), sbT2ObyektlarOlKomp: vi.fn(async () => ({ qatorlar: [{ id: 5, nom: 'Obyekt A' }] })), yangiOperationId: () => 'op-1' }));
vi.mock('../components/buyurtma/aloqalar', () => ({ useFaolAloqalar: () => ({ aloqalar: [], yuklanmoqda: false }) }));
vi.mock('../components/buyurtma/BuyurtmaRoyxati', () => ({ BuyurtmaRoyxati: () => null }));
vi.mock('../umumiy/ui/Toast', () => ({ toast: vi.fn() }));
import TestZayavka from './TestZayavka';

afterEach(() => { cleanup(); sinovUlagichOrnat(null); });

describe('zayavka holati', () => {
  it('tugma: «yo‘q» — yozilmaydi, «ha» — yoziladi', async () => {
    zay.sbZayavkalarOl.mockResolvedValue({ qatorlar: [{ id: 3, obyektId: 5, itemText: 'Sement', requestedQty: 1, deliveredQty: 0, unit: 'т', status: 'draft', createdAt: '2026-12-01', requiredDate: '', note: '' }] });
    zay.sbZayavkaHolatYoz.mockResolvedValue({ ok: true });
    render(<MemoryRouter><TestZayavka /></MemoryRouter>);
    const tugma = () => screen.getByRole('row', { name: /Sement/ }).querySelector<HTMLButtonElement>('td:last-child button')!;
    await screen.findByText('Sement');
    for (const ha of [false, true]) {
      const savol = vi.fn(() => ha);
      sinovUlagichOrnat({ tasdiq: savol });
      await act(async () => { fireEvent.click(tugma()); });
      expect(savol).toHaveBeenCalledWith(expect.stringMatching(/^#3 zayavka: «.+» bajarilsinmi\?$/));
      expect(zay.sbZayavkaHolatYoz).toHaveBeenCalledTimes(ha ? 1 : 0);
    }
  });
});
