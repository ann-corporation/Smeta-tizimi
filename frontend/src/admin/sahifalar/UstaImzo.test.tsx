// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

// Sintetik ma'lumot (repo PUBLIC).
const m = vi.hoisted(() => ({ ol: vi.fn(), imzola: vi.fn(), toast: vi.fn() }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
vi.mock('../../api/t2-maydon', async (orig) => ({ ...(await orig<typeof import('../../api/t2-maydon')>()), naryadImzolariOl: m.ol, naryadImzola: m.imzola }));
import { UstaImzo } from './UstaImzo';

afterEach(() => { cleanup(); vi.clearAllMocks(); });
const nar = (id: number) => ({ id, raqam: `N-${id}`, usta_nom: 'Brigadir', brigada: 'Beton', holat: 'bajarildi', ishlar: `Ish ${id}`, versiya: 3 });
const imzo = (naryad_id: number, rol: string, ozgargan = false) => ({ naryad_id, rol, imzolandi: '2026-12-31T10:00:00Z', ozgargan });

it('faqat o‘z o‘rnida imzosi yo‘q yoki eskirgan naryad chiqadi; bosilganda o‘sha o‘rin yuboriladi', async () => {
  m.ol.mockResolvedValue({ ok: true, naryadlar: [nar(1), nar(2), nar(3)], qatorlar: [imzo(1, 'brigadir'), imzo(2, 'master'), imzo(3, 'master', true)] }); m.imzola.mockResolvedValue({ ok: true });
  render(<UstaImzo kompaniyaId={1} obyektId={8} orin="master" />); expect(await screen.findByText('Ish 1')).toBeTruthy(); expect(screen.queryByText('Ish 2')).toBeNull(); expect(screen.getByText('Ish 3')).toBeTruthy(); expect(screen.getByText(/qayta imzolang/)).toBeTruthy();
  fireEvent.click(screen.getAllByRole('button', { name: 'Imzolayman' })[0]); await waitFor(() => expect(m.imzola).toHaveBeenCalledWith({ kompaniyaId: 1, naryadId: 1, rol: 'master', versiya: 3 })); await waitFor(() => expect(m.ol).toHaveBeenCalledTimes(2));
});
it('qabul qilingan yoki hisoblangan naryad imzo kutmaydi', async () => {
  m.ol.mockResolvedValue({ ok: true, naryadlar: [{ ...nar(1), holat: 'qabul' }, { ...nar(2), holat: 'hisoblandi' }, nar(3)], qatorlar: [imzo(1, 'master', true)] });
  render(<UstaImzo kompaniyaId={1} obyektId={8} orin="master" />); await screen.findByText('Ish 3'); expect(screen.getAllByRole('button', { name: 'Imzolayman' })).toHaveLength(1);
});
it('server yangilanmagan yoki rad etsa: bo‘lim chiqmaydi; imzo rad etilsa sababi aytiladi', async () => {
  m.ol.mockResolvedValue({ ok: true, naryadlar: null, qatorlar: [] }); const { container, unmount } = render(<UstaImzo kompaniyaId={1} obyektId={8} orin="master" />); await waitFor(() => expect(m.ol).toHaveBeenCalled()); expect(container.textContent).toBe(''); unmount();
  m.ol.mockResolvedValue({ ok: true, naryadlar: [nar(1)], qatorlar: [] }); m.imzola.mockResolvedValue({ ok: false, code: 'IKKI_IMZO_BIR_ODAM' }); render(<UstaImzo kompaniyaId={1} obyektId={8} orin="brigadir" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Imzolayman' })); await waitFor(() => expect(m.toast).toHaveBeenCalledWith(expect.any(String), 'danger'));
});
it('boshqa brigadirga yozilgan naryad unga chiqmaydi (ustaga chiqadi); bir ishning mashina satri ham ko‘rinadi', async () => {
  const x = { ...nar(1), boshqa_brigadirniki: true, satrlar: [{ nom: 'Beton', birlik: 'm3', hajm: 4, kat: 'ЧЕЛ' }, { nom: 'Beton', birlik: 'm3', hajm: 400, kat: 'МАШ' }] };
  m.ol.mockResolvedValue({ ok: true, naryadlar: [x, nar(2)], qatorlar: [] });
  const b = render(<UstaImzo kompaniyaId={1} obyektId={8} orin="brigadir" />); expect(await screen.findByText('Ish 2')).toBeTruthy(); expect(screen.queryByText('Ish 1')).toBeNull(); b.unmount();
  render(<UstaImzo kompaniyaId={1} obyektId={8} orin="master" />); await screen.findByText('Ish 1'); expect(screen.getByTestId('usta-imzo-hajm').textContent).toMatch(/4.*400.*Mashina/);
});
