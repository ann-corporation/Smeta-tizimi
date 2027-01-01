// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

// Sintetik ma'lumot (repo PUBLIC): kadr oyni ochib turganda brigadir davomat yozadi.
const m = vi.hoisted(() => ({ yoz: vi.fn(), toast: vi.fn(), qayta: vi.fn(async () => undefined) }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
vi.mock('../../umumiy/kontekst/useRuxsat', () => ({ useRuxsat: () => true }));
vi.mock('../../umumiy/ui/SaqlashPaneli', () => ({ SaqlashPaneli: ({ soni, saqla }: { soni: number; saqla: () => void }) => <button type="button" onClick={saqla}>{`saqla ${soni}`}</button> }));
vi.mock('./HrHujjatPanel', () => ({ TabelHujjatTugma: () => null }));
vi.mock('../../api/t2-hr', async (orig) => ({ ...(await orig<typeof import('../../api/t2-hr')>()), hrTabelSaqla: m.yoz }));
import { HrTabel } from './HrTabelKalendar';

beforeEach(() => { Object.defineProperty(window, 'innerWidth', { value: 1200, configurable: true }); });
afterEach(() => { cleanup(); vi.clearAllMocks(); });
const oy = (kunlar: Record<string, string>) => ({ norma: { 5: { kun: 23, soat: 184 }, 6: { kun: 27, soat: 184 } }, istisnolar: [], tatillar: [], tuzatmalar: [], tabel: [{ kadr_id: 7, kunlar, holat: 'tasdiqlangan', yopiq: false }],
  kunlar: [1, 2, 3].map((k) => ({ sana: `2026-12-0${k}`, hafta: k, tur5: 'ish', tur6: 'ish', nom: null })) }) as never;
const D = { xodimlar: [{ kadr_id: 7, ism: 'Ali', hr_bor: true, grafik: 5 }], obyektlar: [], sxemalar: [] } as never;
const el = (kunlar: Record<string, string>) => <HrTabel kid={1} oy="2026-12" d={D} o={oy(kunlar)} qayta={m.qayta} />;
const kun = (k: number) => screen.getByRole('button', { name: `${k}-kun belgisi` });

it('faqat o‘zgartirilgan kun va ko‘ringan qiymat ketadi, holat aytilmaydi', async () => {
  m.yoz.mockResolvedValue({ ok: true, saqlandi: 1, otkazildi: [] }); render(el({ 1: 'K' }));
  fireEvent.click(kun(2)); fireEvent.click(screen.getByText('saqla 1')); await waitFor(() => expect(m.yoz).toHaveBeenCalled());
  expect(m.yoz.mock.calls[0][0].qatorlar).toEqual([{ kadr_id: 7, kunlar: { 1: 'K', 2: 'K' }, kun_asos: { 2: [''] } }]); await screen.findByText('saqla 0');
});
it('orada boshqa odam yozgan: kim ekani aytiladi, o‘zgarish qoladi va yangi qiymat ustidan ongli saqlanadi', async () => {
  m.yoz.mockResolvedValueOnce({ ok: true, saqlandi: 0, otkazildi: [{ kadr_id: 7, sabab: 'ozgargan', hozir: { 2: 'N' } }] }).mockResolvedValue({ ok: true, saqlandi: 1, otkazildi: [] });
  const { rerender } = render(el({ 1: 'K' })); fireEvent.click(kun(2)); fireEvent.click(screen.getByText('saqla 1'));
  await waitFor(() => expect(m.toast).toHaveBeenCalled()); expect(m.toast.mock.calls[0][0]).toContain('Orada boshqa odam o‘zgartirgan: Ali'); expect(m.toast.mock.calls[0][1]).toBe('warn');
  rerender(el({ 1: 'K', 2: 'N' })); fireEvent.click(await screen.findByText('saqla 1')); await waitFor(() => expect(m.yoz).toHaveBeenCalledTimes(2)); expect(m.yoz.mock.calls[1][0].qatorlar[0].kun_asos).toEqual({ 2: ['N'] });
});
it('tasdiqlash: oyning hamma kuni ko‘ringan holatda yuboriladi', async () => {
  m.yoz.mockResolvedValue({ ok: true, saqlandi: 1, otkazildi: [] }); render(el({ 1: 'K' })); fireEvent.click(screen.getByRole('button', { name: /Tabelni tasdiqlash/ })); await waitFor(() => expect(m.yoz).toHaveBeenCalled());
  expect(m.yoz.mock.calls[0][0].qatorlar).toEqual([{ kadr_id: 7, kunlar: { 1: 'K' }, holat: 'tasdiqlangan', kun_asos: { 1: ['K'], 2: [''], 3: [''] } }]);
});
