/** O'z obyekti yo'q texnik nazorat: ulashilgan obyektlar ko'rinishi. Faqat sintetik ma'lumot. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const m = vi.hoisted(() => ({ stol: vi.fn() }));
vi.mock('../api/t2-nazorat', () => ({ aosrStolOl: m.stol }));
vi.mock('../admin/zakazchik/TaqdimlarInbox', () => ({ Tafsilot: () => null }));

import UlashilganAosr from './UlashilganAosr';
import type { KorinadiganObyekt } from '../qobiq/korinadiganObyektlar';

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const ob: KorinadiganObyekt = { id: 41, nom: 'Ulashilgan bino', manba: 'ulashilgan', rol: 'texnadzor', egaNom: 'Sinov egasi', narxKorinadi: false, faqatOqish: true, aloqaId: 1, bitimId: null };
const chiz = () => render(<MemoryRouter><UlashilganAosr kompaniyaId={3} obyektlar={[ob]} /></MemoryRouter>);

describe('UlashilganAosr', () => {
  it('yagona ulashilgan obyekt o‘zi tanlanadi; yuborilgan akt ko‘rinadi; yaratish/tahrirlash yo‘q', async () => {
    m.stol.mockResolvedValue({ ok: true, natija: { qatorlar: [{ taqdim_id: 7, nom: 'АОСР № 2', holat: 'kutilmoqda', taqdim_vaqti: '2026-12-20T00:00:00Z' }] } });
    chiz();
    expect(await screen.findByText('АОСР № 2')).toBeTruthy();
    expect(m.stol).toHaveBeenCalledWith(3, { filtr: 'hammasi', obyektId: 41 });
    expect(screen.queryByRole('button', { name: /Yangi|Saqlash|Yaratish/ })).toBeNull();
  });

  it('javob buzuq ({ok:true}) — xato aytiladi, sahifa yiqilmaydi', async () => {
    m.stol.mockResolvedValue({ ok: true });
    chiz();
    expect((await screen.findByRole('alert')).textContent).toContain('Server javobi noto‘g‘ri');
  });
});
