/** Laboratoriya stoli: namuna / protokol raqami bo'yicha qidiruv; rus tilida «Mos» = «Соответствует». */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ru from '../../i18n/lugat/ru.json';

const m = vi.hoisted(() => ({ labStolOl: vi.fn() }));
vi.mock('../../api/t2-lab-sorov', async (asl) => ({ ...(await asl<typeof import('../../api/t2-lab-sorov')>()), labStolOl: m.labStolOl }));
vi.mock('../zakazchik/TaqdimlarInbox', () => ({ Tafsilot: () => null }));
import { LabStol } from './LabStol';

const qator = (id: number, namuna: string, raqam: string) => ({ id, sinov_nom: `Sinov ${id}`, natija: 'mos', protokol_raqam: raqam, protokol_sana: '2027-02-01', namuna, obyekt_id: 1, obyekt_nom: 'A', holat: 'bajarildi', taqdim_id: null, taqdim_holat: null, qayta_sinov: false, versiya: 1 });
afterEach(cleanup);

describe('lab qidiruvi', () => {
  it('namuna va protokol raqami bo‘yicha saralaydi', async () => {
    m.labStolOl.mockResolvedValue({ ok: true, natija: { filtr: 'hammasi', jami: { hammasi: 2, kutayotgan: 0, tuzatish: 0, nomos: 0, kutilmoqda: 0 }, qatorlar: [qator(1, 'Kub-17', 'P-1'), qator(2, 'Armatura-3', 'P-2')] } });
    render(<LabStol kompaniyaId={3} yangilash={0} />);
    await screen.findByText(/Sinov 1/);
    const q = screen.getByLabelText('Namuna yoki protokol raqami');
    fireEvent.change(q, { target: { value: 'kub-17' } });
    expect(screen.queryByText(/Sinov 2/)).toBeNull();
    expect(screen.getByText(/Sinov 1/)).toBeTruthy();
    fireEvent.change(q, { target: { value: 'p-2' } });
    expect(screen.queryByText(/Sinov 1/)).toBeNull();
    expect(screen.getByText(/Sinov 2/)).toBeTruthy();
  });
  it('ru: «Mos» — «Соответствует»', () => {
    expect((ru as Record<string, string>).Mos).toBe('Соответствует');
  });
});
