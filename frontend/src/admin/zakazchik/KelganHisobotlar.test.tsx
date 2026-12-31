import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

// Sintetik ma'lumot (repo PUBLIC).
const m = vi.hoisted(() => ({ ol: vi.fn() }));
vi.mock('../../api/t2-maydon', async (orig) => ({ ...(await orig<typeof import('../../api/t2-maydon')>()), kelganHisobotlarOl: m.ol }));
import KelganHisobotlar from './KelganHisobotlar';

afterEach(() => { cleanup(); vi.clearAllMocks(); });
const H = { id: 1, obyekt_id: 8, obyekt: 'A', beruvchi: 'P', sana: '2026-12-31', raqam: 'ЕО-1/2026', versiya: 2, yuborildi: '2026-12-31T10:00:00Z', odam_soni: null, odam_soat: null, brigadalar: [], ishlar: [{ kod: 'E1', nom: 'Beton', birlik: 'm3', hajm: 12.5 }], texnika: [{ nom: 'Kran', reys: null, soat: 4 }], prostoy_soat: null, foto_soni: 0 };

it('faqat shu obyekt hisobotlari; tabel yo\'q bo\'lsa 0 emas, sababi yoziladi', async () => {
  m.ol.mockResolvedValue({ ok: true, hisobotlar: [H, { ...H, id: 2, obyekt_id: 9, raqam: 'ЕО-2/2026' }] });
  render(<KelganHisobotlar kompaniyaId={2} obyektId={8} />); const x = await screen.findAllByTestId('kelgan-hisobot');
  expect(x).toHaveLength(1); expect(x[0].textContent).toMatch(/31\.12\.2026.*ЕО-1\/2026/); expect(x[0].textContent).toMatch(/Beton12,5 m3/); expect(x[0].textContent).toContain('tabel to‘ldirilmagan'); expect(x[0].textContent).not.toMatch(/To‘xtalish/); expect(x[0].textContent).toContain('Foto: 0');
});
it('hech narsa yuborilmagan yoki server yangilanmagan - blok yo\'q; o\'qilmasa xato ko\'rinadi; boshqa oy tanlanadi', async () => {
  for (const r of [{ ok: true, hisobotlar: [] }, { ok: false, code: 'FUNKSIYA_YOQ' }]) { m.ol.mockResolvedValue(r); const { container } = render(<KelganHisobotlar kompaniyaId={2} obyektId={8} />); await waitFor(() => expect(m.ol).toHaveBeenCalled()); await Promise.resolve(); expect(container.innerHTML).toBe(''); cleanup(); m.ol.mockClear(); }
  m.ol.mockResolvedValue({ ok: false, code: 'TARMOQ' }); render(<KelganHisobotlar kompaniyaId={2} obyektId={8} />); expect((await screen.findByRole('alert')).textContent).toMatch(/Hisobotlar o‘qilmadi/);
  m.ol.mockResolvedValue({ ok: true, hisobotlar: [] }); fireEvent.change(screen.getByLabelText('Oy'), { target: { value: '2026-11' } }); await screen.findByText('Bu oyda hisobot yuborilmagan.'); expect(m.ol).toHaveBeenLastCalledWith(2, '2026-11');
});
