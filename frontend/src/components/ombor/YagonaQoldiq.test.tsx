/** Yagona «Qoldiq» — faqat sintetik ma'lumot. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const m = vi.hoisted(() => ({ kontekst: vi.fn(), qoldiq: vi.fn(), tarix: vi.fn(), royxat: vi.fn(), oqi: vi.fn() }));
vi.mock('../../api/t2-ombor', () => ({ omborKontekst: m.kontekst, omborQoldiq: m.qoldiq, omborTarix: m.tarix, omborRoyxat: m.royxat }));
vi.mock('../../api/supabase', async (o) => ({ ...(await o<typeof import('../../api/supabase')>()), sbOqi: m.oqi }));

import { YagonaQoldiq, YagonaQoldiqBolimi } from './YagonaQoldiq';

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const OBYEKT = [{ id: 5, nom: 'Sinov obyekt' }];
const tayyorla = () => {
  m.kontekst.mockResolvedValue({ ok: true, omborlar: [{ id: 8, kompaniya_id: 3, nomi: 'A', yozish: true }, { id: 9, kompaniya_id: 99, nomi: 'Begona', yozish: true }] });
  m.qoldiq.mockResolvedValue({ ok: true, jami: 1, qatorlar: [{ kalit: 'sement', nomi: 'Sement', birligi: 't', qoldiq: 12 }] });
  m.oqi.mockResolvedValue({ ok: true, qatorlar: [
    { id: 1, operatsiya: 'prixod', sana: '2026-12-02', nomi: 'Sement', birligi: 't', obyomi: 8, manba: 'c11_berdim_obyekt_v1' },
    { id: 2, operatsiya: 'rasxod', sana: '2026-12-03', nomi: 'Sement', birligi: 't', obyomi: 3, manba: 'x' },
  ] });
};

describe('YagonaQoldiq', () => {
  it('bitta jadval: markaz va obyekt alohida joy bilan, qo‘shilmaydi; begona ombor yo‘q', async () => {
    tayyorla();
    render(<YagonaQoldiq kompaniyaId={3} obyektlar={OBYEKT} obyektId={5} />);
    expect(await screen.findByText('Markaziy ombor: A')).toBeTruthy();
    expect(screen.getByText('Obyekt: Sinov obyekt')).toBeTruthy();
    expect(screen.getByText('12 t')).toBeTruthy();
    expect(screen.getByText('5 t')).toBeTruthy();
    expect(screen.queryByText(/Begona/)).toBeNull();
    expect(m.qoldiq).toHaveBeenCalledTimes(1);
  });

  it('harakat izi: kirim → obyektga berildi → ishga sarflandi (transfer «sarflandi» emas)', async () => {
    tayyorla();
    m.tarix.mockResolvedValue({ ok: true, qatorlar: [
      { id: 11, sana: '2026-12-02', operatsiya: 'rasxod', obyomi: 8, birligi: 't', teskari: false },
      { id: 10, sana: '2026-12-01', operatsiya: 'prixod', obyomi: 20, birligi: 't', teskari: false },
    ] });
    m.royxat.mockResolvedValue({ ok: true, qatorlar: [{ id: 11, obyekt_id: 5 }] });
    render(<YagonaQoldiq kompaniyaId={3} obyektlar={OBYEKT} obyektId={5} />);
    await screen.findByText('Markaziy ombor: A');
    const tugmalar = screen.getAllByRole('button', { name: 'Sement' });
    fireEvent.click(tugmalar[0]);
    await waitFor(() => expect(screen.getByTestId('qoldiq-iz').textContent).toContain('Obyektga berildi: Sinov obyekt'));
    const iz = screen.getByTestId('qoldiq-iz').textContent ?? '';
    expect(iz.indexOf('Omborga keldi')).toBeLessThan(iz.indexOf('Obyektga berildi'));
    expect(iz).not.toContain('sarflandi');
    fireEvent.click(screen.getAllByRole('button', { name: 'Sement' })[1]);
    await waitFor(() => expect(screen.getByTestId('qoldiq-iz').textContent).toContain('Ishga sarflandi'));
    expect(screen.getByTestId('qoldiq-iz').textContent).toContain('Markaziy ombordan keldi');
  });

  it('javob buzuq ({ok:true}) — sahifa yiqilmaydi, noma’lum deyiladi, 0 emas', async () => {
    m.kontekst.mockResolvedValue({ ok: true });
    m.oqi.mockResolvedValue({ ok: true });
    render(<YagonaQoldiq kompaniyaId={3} obyektlar={OBYEKT} obyektId={5} />);
    expect(await screen.findByText(/Markaziy ombor qoldig‘i o‘qilmadi/)).toBeTruthy();
    expect(screen.getByText('Obyekt qoldig‘i o‘qilmadi.')).toBeTruthy();
    expect(screen.queryByText(/^0 /)).toBeNull();
  });

  it('yopiq bo‘lim hech narsa o‘qimaydi', () => {
    render(<YagonaQoldiqBolimi kompaniyaId={3} obyektlar={OBYEKT} obyektId={5} />);
    expect(m.kontekst).not.toHaveBeenCalled();
    expect(m.oqi).not.toHaveBeenCalled();
  });
});
