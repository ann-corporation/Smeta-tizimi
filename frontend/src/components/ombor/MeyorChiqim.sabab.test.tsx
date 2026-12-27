// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const yoz = vi.hoisted(() => vi.fn(async () => ({ ok: true, id: 1 })));
vi.mock('../../api/t2-ombor', () => ({ omborQaydOxirgi: async () => ({ ok: true, qayd: null }), omborQaydYoz: yoz }));
vi.mock('../../api/supabase', () => ({ sbOqi: async () => ({ ok: true, qatorlar: [] }), yangiOperationId: () => 'op' }));
vi.mock('../../lib/oylik-hujjat/m29', () => ({ m29KirishOl: async () => ({ ogoh: '', kirish: { smeta: [], sklad: [] } }) }));
vi.mock('../../lib/maydon-bugun/model', () => ({ meyorChiqim: () => [{ kalit: 'k', nom: 'Sinov sement', birlik: 't', norma: 5, chiqim: 4, farq: -1, ortiqcha: false }] }));
vi.mock('./ObyektTanlov', () => ({ ObyektTanlov: () => null, useObyektTanlov: (_k: number, _id: number | null, tanla: (n: number) => void) => { setTimeout(() => tanla(8), 0); return { obyektlar: [], yuklanmoqda: false, nom: 'Sinov' }; } }));
import { MemoryRouter } from 'react-router-dom';
import { MeyorChiqim } from './MeyorChiqim';

afterEach(() => { cleanup(); localStorage.clear(); });

describe('Me’yor va chiqim: farq sababi', () => {
  it('perasxod bo‘lmagan qatorda ham sabab yoziladi va saqlanadi', async () => {
    render(<MemoryRouter><MeyorChiqim kompaniyaId={1} skladId={9} /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Farq sababini yozish' }));
    fireEvent.change(screen.getByLabelText('Sinov sement: perasxod sababi'), { target: { value: 'tejaldi' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sabablarni saqlash' }));
    await waitFor(() => expect(yoz).toHaveBeenCalledWith(1, 9, expect.objectContaining({ tur: 'perasxod', obyekt_id: 8, malumot: expect.objectContaining({ izoh: { k: 'tejaldi' } }) })));
  });
});
