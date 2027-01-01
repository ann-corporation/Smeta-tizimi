import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const m = vi.hoisted(() => ({ manba: vi.fn(), yarat: vi.fn(), toast: vi.fn() }));
vi.mock('../../api/t2-pretenziya', () => ({ pretenziyaManbaOl: m.manba, pretenziyaYarat: m.yarat }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
import { PretenziyaQoralama } from './PretenziyaQoralama';
import { manbaNamuna } from '../../lib/pretenziya/namuna.fixture';
import type { Javobgar, MProstoy } from '../../lib/quruvchi/maydon';

const T = (id: number, javobgar: Javobgar, soat: number): MProstoy => ({ id, sana: '2026-12-02', soat, sabab: 'front_yoq', javobgar, qator_id: null, ish: null, brigada_id: null, brigada: null, odam_soni: null, izoh: null, holat: 'faol', bekor_sabab: null });
const HAMMA = [T(1, 'subpudratchi', 3), T(2, 'subpudratchi', 1.5), T(3, 'pudratchi', 8), T(4, 'tabiat', 8), T(5, 'nomalum', 8), T(6, 'buyurtmachi', 2)];
const ok = <D,>(data: D) => ({ ok: true as const, data });
beforeEach(() => { m.manba.mockResolvedValue(ok(manbaNamuna())); m.yarat.mockResolvedValue({ ok: true, id: 21 }); });
afterEach(() => { cleanup(); vi.resetAllMocks(); });
const chiz = (toxtash = HAMMA) => { render(<MemoryRouter><PretenziyaQoralama kompaniyaId={1} obyektId={5} obyektNom="O-5" toxtash={toxtash} /></MemoryRouter>); fireEvent.click(screen.getByRole('button', { name: 'Pretenziya qoralamasi' })); };

describe('kechikishdan pretenziya qoralamasi', () => {
  it('faqat qarshi tomonning to‘xtalishlari biriktiriladi (4,5 soat); keyin pretenziya havolasi', async () => {
    chiz(); const b = await screen.findByRole('button', { name: 'Qoralamani saqlash (2)' }); expect(m.manba).toHaveBeenCalledWith(1, { obyektId: 5 }); expect(screen.getByTestId('qoralama-matn').textContent).toContain('4,5 ч');
    fireEvent.click(b); await waitFor(() => expect(m.yarat).toHaveBeenCalledTimes(1));
    expect(m.yarat.mock.calls[0][0]).toMatchObject({ kompaniyaId: 1, shartnomaId: 9, dalillar: [{ tur: 'prostoy', id: 1 }, { tur: 'prostoy', id: 2 }], malumot: { yonalish: 'bizdan', mavzu: 'kechikish', tomon_nom: 'ООО Субподряд', obyekt_id: 5 } });
    expect((await screen.findByRole('link', { name: 'Pretenziyani ochish' })).getAttribute('href')).toBe('/admin/shartnoma-liniya?shartnoma=9&pretenziya=21'); expect(screen.getByTestId('qoralama-tayyor').textContent).toContain('Hech narsa yuborilmadi');
  });
  it('foydalanuvchi tanlovi: olib tashlansa saqlab bo‘lmaydi', async () => {
    chiz(); await screen.findByRole('button', { name: 'Qoralamani saqlash (2)' }); fireEvent.click(screen.getByLabelText(/^Subpudratchi/)); expect((screen.getByRole('button', { name: 'Qoralamani saqlash (0)' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByLabelText(/^Buyurtmachi/)); expect((screen.getByRole('button', { name: 'Qoralamani saqlash (1)' }) as HTMLButtonElement).disabled).toBe(false);
  });
  it('bir nechta shartnoma — oldindan tanlanmaydi; shartnomasiz, ruxsatsiz va yoqilmagan holatlar aytiladi', async () => {
    const s = manbaNamuna().shartnomalar[0]; m.manba.mockResolvedValue(ok(manbaNamuna({ shartnomalar: [s, { ...s, id: 10, raqam: 'T-10' }] }))); chiz(); expect((await screen.findByLabelText('Shartnoma') as HTMLSelectElement).value).toBe(''); cleanup();
    m.manba.mockResolvedValue(ok(manbaNamuna({ shartnomalar: [] }))); chiz(); expect(await screen.findByText(/Obyekt shartnomaga bog‘lanmagan/)).toBeTruthy(); cleanup();
    m.manba.mockResolvedValue(ok(manbaNamuna({ yozish: false }))); chiz(); expect(await screen.findByText(/shartnomani yuritish huquqi kerak/)).toBeTruthy(); cleanup();
    m.manba.mockResolvedValue({ ok: false, code: 'FUNKSIYA_YOQ', error: 'x' }); chiz(); expect((await screen.findByRole('alert')).textContent).toContain('hali yoqilmagan');
  });
  it('200 tadan ko‘p yozuv jimgina kesilmaydi', async () => {
    chiz(Array.from({ length: 201 }, (_, i) => T(i + 1, 'subpudratchi', 1))); expect((await screen.findByRole('button', { name: 'Qoralamani saqlash (201)' }) as HTMLButtonElement).disabled).toBe(true); expect(screen.getByRole('alert').textContent).toContain('200');
  });
});
