import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { OmborSanoq } from './OmborSanoq';

const m = vi.hoisted(() => ({ qoldiq: vi.fn(), oxirgi: vi.fn(), yoz: vi.fn() }));
vi.mock('../../api/t2-ombor', () => ({ omborQoldiq: m.qoldiq, omborQaydOxirgi: m.oxirgi, omborQaydYoz: m.yoz }));
vi.mock('../../api/supabase', () => ({ yangiOperationId: () => 'op-1' }));
const QOLDIQ = { ok: true, jami: 1, qatorlar: [{ kalit: 'sement', nomi: 'Sement', birligi: 't', qoldiq: 5 }] };
const och = () => render(<OmborSanoq kompaniyaId={1} skladId={2} skladNomi="Sklad" />);
afterEach(() => { cleanup(); for (const f of Object.values(m)) f.mockReset(); localStorage.clear(); });

describe('OmborSanoq — serverda saqlash', () => {
  it('boshqa qurilmada saqlangan sanoq tiklanadi va qayta saqlanadi', async () => {
    m.qoldiq.mockResolvedValue(QOLDIQ);
    m.oxirgi.mockResolvedValue({ ok: true, qayd: { id: 1, sana: '2026-12-25', malumot: { sanaldi: { 'sement|t': '4' } } } });
    m.yoz.mockResolvedValue({ ok: true, id: 2 });
    och();
    await waitFor(() => expect((screen.getByLabelText('Sement: sanalgan miqdor') as HTMLInputElement).value).toBe('4'));
    fireEvent.click(screen.getByRole('button', { name: 'Sanoqni saqlash' }));
    await screen.findByText('Sanoq hujjati serverda saqlandi.');
    expect(m.yoz).toHaveBeenCalledWith(1, 2, expect.objectContaining({ tur: 'sanoq', operation_id: 'op-1', malumot: expect.objectContaining({ qatorlar: [{ nom: 'Sement', birlik: 't', hisobda: 5, sanaldi: 4, farq: -1 }] }) }));
  });
  it.each([
    [{ ok: true }, 'Bajarilmadi'],
    [{ ok: false, code: 'MIGRATSIYA_YOQ' }, 'faqat shu telefonda'],
  ])('javob %j — saqlandi deyilmaydi, sabab ko‘rinadi', async (javob, matn) => {
    m.qoldiq.mockResolvedValue(QOLDIQ);
    m.oxirgi.mockResolvedValue({ ok: true });
    m.yoz.mockResolvedValue(javob);
    och();
    fireEvent.change(await screen.findByLabelText('Sement: sanalgan miqdor'), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sanoqni saqlash' }));
    expect((await screen.findByRole('alert')).textContent).toContain(matn);
    expect(screen.queryByText('Sanoq hujjati serverda saqlandi.')).toBeNull();
  });
});
