/** Slichitelniy tayyorligi: oldingi aktda hajm yo'q qator «o'tkazib yuborildi» deb yo'qolmaydi — hajm kiritiladi va davom etadi. Sintetik ma'lumot. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const m = vi.hoisted(() => ({ yarat: vi.fn(), asos: vi.fn(), toast: vi.fn() }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
vi.mock('../../api/t2-slichitelniy-asos', async (asl) => ({ ...await asl<object>(), aosrQoralamalarYarat: m.yarat, slichitelniyAsosOl: m.asos }));
vi.mock('../../api/t2-tomon', () => ({ aloqalarOl: async () => ({ ok: true, natija: [] }) }));
vi.mock('../../api/t2-aosr-imzo', () => ({ aosrKomissiyaToldir: async () => null }));

import { SlichitelniyTayyorlik } from './SlichitelniyTayyorlik';

const qator = { qator_id: 3, kod: 'E1', nom: 'Fundament bloki', birlik: 'шт', smeta_hajm: 40, fakt_hajm: 40, amal: 'aosr_yarat' };
beforeEach(() => { for (const f of Object.values(m)) f.mockReset(); m.asos.mockResolvedValue({ ok: true, yetishmaydi: [qator], yetishmaydi_jami: 1, asoslar: [], aosrlar: [] }); });
afterEach(cleanup);

it('oldingi hajm so‘raladi, tasdiqlangach shu qatorga qoralama ochiladi', async () => {
  m.yarat.mockResolvedValueOnce({ ok: true, yaratildi: [], otkazildi: [{ qator_id: 3, sabab: 'oldingi_hajm_nomalum', maydon: 'oldingi_hajm', birlik: 'шт', jami: 40, aktlar: [{ id: 5, raqam: '5', holat: 'tasdiqlangan' }] }] })
    .mockResolvedValueOnce({ ok: true, yaratildi: [{ qator_id: 3, aosr_id: 9, raqam: 'A-0009', hajm: 24, yetishmaydi_soni: 0 }], otkazildi: [] });
  render(<SlichitelniyTayyorlik kompaniyaId={1} obyektId={7} />);
  fireEvent.click(await screen.findByRole('checkbox')); fireEvent.click(screen.getByRole('button', { name: /qoralamalarini yaratish/ }));
  const forma = within(await screen.findByTestId('oldingi-hajm'));
  expect(screen.getByText('E1 Fundament bloki')).toBeTruthy(); expect(forma.getByText(/№ 5/)).toBeTruthy();
  fireEvent.change(forma.getByRole('textbox'), { target: { value: '16' } }); fireEvent.click(forma.getByRole('button'));
  await waitFor(() => expect(m.yarat).toHaveBeenLastCalledWith(1, 7, [3], expect.any(String), { 3: { oldingi_hajm: 16 } }));
  await waitFor(() => expect(screen.queryByTestId('oldingi-hajm')).toBeNull());
});
it('server hamon rad etsa — forma qoladi va sabab aytiladi', async () => {
  const otkaz = { qator_id: 3, sabab: 'oldingi_hajm_nomalum', maydon: 'oldingi_hajm', birlik: 'шт', jami: 40, aktlar: [] };
  m.yarat.mockResolvedValueOnce({ ok: true, yaratildi: [], otkazildi: [otkaz] }).mockResolvedValueOnce({ ok: true, yaratildi: [], otkazildi: [{ qator_id: 3, sabab: 'oldingi_hajm_notogri' }] });
  render(<SlichitelniyTayyorlik kompaniyaId={1} obyektId={7} />);
  fireEvent.click(await screen.findByRole('checkbox')); fireEvent.click(screen.getByRole('button', { name: /qoralamalarini yaratish/ }));
  const forma = within(await screen.findByTestId('oldingi-hajm'));
  fireEvent.change(forma.getByRole('textbox'), { target: { value: '16' } }); fireEvent.click(forma.getByRole('button'));
  await waitFor(() => expect(m.toast).toHaveBeenLastCalledWith('Oldingi hajm noto‘g‘ri: jami hajmdan ko‘p yoki 0', 'warn'));
  expect(screen.getByTestId('oldingi-hajm')).toBeTruthy();
});
