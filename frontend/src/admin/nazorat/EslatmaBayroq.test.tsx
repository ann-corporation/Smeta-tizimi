import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';

const bayroq = vi.fn();
vi.mock('../../api/t2-nazorat', () => ({ f2EslatmaBayrogiOl: (...a: unknown[]) => bayroq(...a) }));

import { EslatmaBayroq } from './EslatmaBayroq';

afterEach(() => { cleanup(); bayroq.mockReset(); });
const toliq = (o: object) => ({ ok: true, natija: { ogohlantirish: true, bloklaydi: false, obyekt_id: 9, akt_id: null, tekshirishda: 0, kechikkan: 0, ...o } });

describe('EslatmaBayroq (F-2 qizil bayrog‘i)', () => {
  it('ochiq kritik eslatma bo‘lsa qizil ogohlantirish ko‘rsatiladi va hech narsani to‘smaydi', async () => {
    bayroq.mockResolvedValue(toliq({ bayroq: 'qizil', kritik_soni: 2, eslatmalar: [
      { id: 1, sarlavha: 'Beton sinfi mos emas', muddat: '2027-03-01', holat: 'ochiq', qator_id: 5, joy: 'A o‘qi', menga: true, manba: null },
      { id: 2, sarlavha: 'Sinov mos emas: № P-2', muddat: null, holat: 'bajarildi', qator_id: null, joy: null, menga: true, manba: 'lab_avto' }] }));
    render(<EslatmaBayroq kompaniyaId={3} obyektId={9} aktId={4} />);
    const el = await screen.findByTestId('eslatma-bayroq');
    expect(el.textContent).toContain('2');
    expect(el.textContent).toContain('Beton sinfi mos emas');
    expect(el.textContent).toContain('P-2');
    expect(el.getAttribute('role')).toBe('alert');
    expect(el.querySelector('button, a, input')).toBeNull();   // faqat ogohlantirish: amal tugmasi yo'q
    expect(bayroq).toHaveBeenCalledWith(3, { obyektId: 9, aktId: 4 });
  });
  it('bayroq yo‘q yoki xato bo‘lsa hech narsa chizilmaydi', async () => {
    bayroq.mockResolvedValue(toliq({ bayroq: 'yoq', kritik_soni: 0, eslatmalar: [] }));
    const { container, rerender } = render(<EslatmaBayroq kompaniyaId={3} obyektId={9} />);
    await waitFor(() => expect(bayroq).toHaveBeenCalledTimes(1));
    expect(container.innerHTML).toBe('');
    bayroq.mockResolvedValue({ ok: false, error: 'x' });
    rerender(<EslatmaBayroq kompaniyaId={3} obyektId={10} />);
    await waitFor(() => expect(bayroq).toHaveBeenCalledTimes(2));
    expect(container.innerHTML).toBe('');
  });
});