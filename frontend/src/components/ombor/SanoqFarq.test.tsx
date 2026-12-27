import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SanoqFarq } from './SanoqFarq';
import { raqamEslabQol, tezRaqamlar } from '../../admin/darvoza/raqamlar';

const m = vi.hoisted(() => ({ yoz: vi.fn() }));
vi.mock('../../api/t2-ombor', () => ({ omborYoz: m.yoz }));
vi.mock('../../api/supabase', () => ({ yangiOperationId: () => 'op-9' }));
afterEach(() => { cleanup(); m.yoz.mockReset(); localStorage.clear(); });

describe('sanoq tuzatishi', () => {
  it('tasdiqlanmaguncha yozilmaydi; tasdiqda omborYoz; takror bosilmaydi', async () => {
    m.yoz.mockResolvedValue({ ok: true });
    render(<SanoqFarq kompaniyaId={1} skladId={2} skladNomi="S" onYozildi={() => undefined} qatorlar={[{ kalit: 'a', nom: 'Sement', birlik: 't', hisobda: 5, sanaldi: 4, farq: -1 }]} />);
    fireEvent.click(screen.getByRole('button', { name: /Qoldiqni sanoqqa moslash/ }));
    expect(m.yoz).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Tasdiqlash va yozish' }));
    await waitFor(() => expect(screen.getByText('Yozildi')).toBeTruthy());
    expect(m.yoz).toHaveBeenCalledWith(1, 2, expect.objectContaining({ operatsiya: 'chiqim', nomi: 'Sement', birligi: 't', miqdor: '1', operation_id: 'op-9', izoh: expect.stringContaining('Инвентаризация') }));
    expect((screen.getByRole('button', { name: 'Tasdiqlash va yozish' }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('darvoza tez raqamlari', () => {
  it('ko‘p kirgani oldinda, tuzatilgan yozuv kirmaydi', () => {
    raqamEslabQol(1, '85 a 1'); raqamEslabQol(1, '85 A 2'); raqamEslabQol(1, '85 A 2');
    expect(tezRaqamlar(1, [{ tur: 'mashina_kirdi', raqam: '01 B', tuzatildi: null }] as never)).toEqual(['85 A 2', '85 A 1', '01 B']);
  });
});
