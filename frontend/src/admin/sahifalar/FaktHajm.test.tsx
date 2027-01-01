// @vitest-environment jsdom
/** Omborchi va sifat nazoratchisi «Fakt»ni ochganda xato emas, hajm ro'yxatini ko'radi; smeta daraxti (t2_qator) so'ralmaydi. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const m = vi.hoisted(() => ({ soro: [] as Record<string, unknown>[], ok: true, rol: 'omborchi' }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', async () => {
  const { ROLE_PERMISSIONS } = await import('../../lib/company-authorization/effective-authorization');
  return { useKompaniya: () => ({ joriy: { id: 1, rol: m.rol, permissions: ROLE_PERMISSIONS[m.rol as 'omborchi'] }, yuklanmoqda: false }) };
});
vi.mock('../../api/t2-obyektlar-kesh', () => ({ useT2ObyektlarRoyxati: () => ({ obyektlar: [{ id: 8, nom: 'Sinov obyekt' }] }) }));
vi.mock('../../api/supabase', async (asl) => ({ ...await asl<object>(), sbOqi: async (s: Record<string, unknown>) => {
  m.soro.push(s);
  const qatorlar = [{ qator_id: 1, kod: 'E1', nom: 'Beton ishi', birlik: 'm3', smeta_hajm: 200, fakt_hajm: 50 }, { qator_id: 2, kod: 'E2', nom: 'Suvoq', birlik: 'm2', smeta_hajm: 10, fakt_hajm: 0 }];
  return m.ok ? { ok: true, qatorlar, soni: 2, toliq: true, jamiServerda: 2 } : { ok: false, error: 'Tarmoq uzildi' };
} }));
import FaktSahifa from './FaktNative';

const och = (yol = '/admin/fakt?obyekt=8') => render(<MemoryRouter initialEntries={[yol]}><FaktSahifa /></MemoryRouter>);
afterEach(() => { cleanup(); m.soro = []; m.ok = true; });
describe('Fakt - faqat hajm', () => {
  it.each(['omborchi', 'sifat'])('%s: ishlar hajmi va foizi, faqat hajm ustunlari so‘raladi', async (rol) => {
    m.rol = rol; och();
    expect(await screen.findByText('Beton ishi')).toBeTruthy(); expect(screen.getByText('25%')).toBeTruthy();
    expect(screen.queryByText('Smeta qatorlari yuklanmadi.')).toBeNull(); expect(screen.queryByText('Obyekt holatiga qaytish')).toBeNull();
    expect(m.soro.every((s) => s.jadval === 't2_qator_holat')).toBe(true); expect(JSON.stringify(m.soro)).not.toMatch(/summa|narx/);
  });
  it('qidiruv va «faqat bajarilganlar»', async () => {
    m.rol = 'sifat'; och(); await screen.findByText('Suvoq');
    fireEvent.click(screen.getByLabelText('faqat bajarilganlar')); expect(screen.queryByText('Suvoq')).toBeNull();
    fireEvent.change(screen.getByLabelText('Ish qidirish'), { target: { value: 'yo‘q ish' } }); expect(screen.getByText('Mos ish topilmadi.')).toBeTruthy();
  });
  it('obyekt tanlanmagan: so‘rov ketmaydi; o‘qish yiqilsa sababi chiqadi', async () => {
    m.rol = 'sifat'; och('/admin/fakt'); expect(screen.getByText('Obyektni tanlang')).toBeTruthy(); expect(m.soro).toEqual([]); cleanup();
    m.ok = false; och(); expect((await screen.findByRole('alert')).textContent).toContain('Tarmoq uzildi');
  });
});
