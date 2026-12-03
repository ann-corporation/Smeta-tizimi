import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PtoNazoratKartaKorinish } from './PtoNazoratKarta';
import type { PtoNazorat } from '../../api/t2-document-control';

const bosh = { soni: 0, kesilgan: false, royxat: [] as any[] };
const data: PtoNazorat = {
  ok: true, obyekt_id: 7, obyekt_nom: 'Test', limit: 50, jami: 9, generated_at: '2026-12-03T00:00:00Z',
  bolimlar: {
    f2_reestr_farq: { soni: 1, nomalum_soni: 2, reestr_yoq_soni: 3, kesilgan: false, royxat: [{ akt_id: 11, akt_raqam: '6', reestr_raqam: '6', reestr_qqssiz: 500, ustamali: 440, farq: -60 }] },
    f2_fakt_ortiqcha: { soni: 2, kesilgan: true, royxat: [{ qator_id: 4, kod: 'A-2', nom: 'Ish', birlik: 'm3', f2_hajm: 5, fakt_hajm: 3, ortiqcha_hajm: 2, ortiqcha_summa: null, aktlar: [11] }] },
    reestr_yetim: { soni: 1, kesilgan: false, royxat: [{ reestr_id: 1, raqam: '7', qqssiz: null, sabab: 'akt_yoq', kop_obyektli: true, taxminiy_aktlar: [3] }] },
    narxsiz: { soni: 4, kesilgan: false, royxat: [{ akt_qator_id: 1, akt_id: 3, akt_raqam: '7', kod: 'N', nom: 'Narxsiz', hajm: 4, narx: null, summa: null, tur: 'narx_yoq' }] },
    dublikat_gumon: { soni: 1, kesilgan: false, royxat: [{ tur: 'akt_aro', kod: 'DUP-1', hajm: 4, marta: 2, aktlar: [2, 3], summa: null, gumon: true }] },
  },
};
const korsat = (d: PtoNazorat) => render(<MemoryRouter><PtoNazoratKartaKorinish data={d} /></MemoryRouter>);
afterEach(cleanup);

describe('PTO nazorat kartasi', () => {
  it('har toifa sonini va jamini ko‘rsatadi; bo‘sh toifa tugmasi o‘chiq', () => {
    korsat({ ...data, bolimlar: { ...data.bolimlar, narxsiz: bosh as any } });
    expect(screen.getByTestId('pto-jami').textContent).toBe('9');
    expect(screen.getByTestId('pto-soni-f2_reestr_farq').textContent).toBe('1');
    expect(screen.getByTestId('pto-soni-f2_fakt_ortiqcha').textContent).toBe('2');
    expect((screen.getByRole('button', { name: /Narxsiz/ }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('ro‘yxat ochiladi; akt havolasi f2-tarix ga; NULL pul «—», 0 emas', () => {
    korsat(data);
    fireEvent.click(screen.getByRole('button', { name: /Narxsiz/ }));
    const r = screen.getByTestId('pto-royxat-narxsiz');
    expect(within(r).getByRole('link').getAttribute('href')).toBe('/admin/f2-tarix?obyekt=7&akt=3');
    expect(r.textContent).toContain('—');
    expect(r.textContent).not.toMatch(/summa: 0(\D|$)/);
    fireEvent.click(screen.getByRole('button', { name: /F-2 > fakt/ }));
    expect(screen.getByTestId('pto-royxat-f2_fakt_ortiqcha').textContent).toContain('(—)');
    expect(screen.getByText(/qisqartirilgan/)).toBeTruthy();
  });

  it('dublikat «gumon» deb ataladi, yetim reestrda taxminiy akt havolasi bor', () => {
    korsat(data);
    fireEvent.click(screen.getByRole('button', { name: /Dublikat/ }));
    expect(screen.getByTestId('pto-royxat-dublikat_gumon').textContent).toContain('gumon');
    fireEvent.click(screen.getByRole('button', { name: /Yetim/ }));
    const y = screen.getByTestId('pto-royxat-reestr_yetim');
    expect(within(y).getByRole('link').getAttribute('href')).toBe('/admin/f2-tarix?obyekt=7&akt=3');
  });
});
