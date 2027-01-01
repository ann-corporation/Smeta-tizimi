// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

type Malumot = { davr: string; izoh: Record<string, string>; izohlar: Record<string, Record<string, string>>; qatorlar: Array<{ izoh: string }> };
const yoz = vi.hoisted(() => vi.fn(async (..._a: unknown[]) => ({ ok: true, id: 1 })));
const qayd = vi.hoisted(() => ({ q: null as null | { id: number; sana: string; malumot: object }, bugun: '2026-12-15', ortiqcha: false }));
vi.mock('../../lib/aosr-sana', () => ({ bugunToshkent: () => qayd.bugun }));
vi.mock('../../api/t2-ombor', () => ({ omborQaydOxirgi: async () => ({ ok: true, qayd: qayd.q }), omborQaydYoz: yoz }));
vi.mock('../../api/supabase', () => ({ sbOqi: async () => ({ ok: true, qatorlar: [] }), yangiOperationId: () => 'op' }));
vi.mock('../../lib/oylik-hujjat/m29', () => ({ m29KirishOl: async () => ({ ogoh: '', kirish: { smeta: [], sklad: [] } }) }));
vi.mock('../../lib/maydon-bugun/model', () => ({ meyorChiqim: () => [{ kalit: 'k', nom: 'Sinov sement', birlik: 't', norma: 5, chiqim: 4, farq: -1, ortiqcha: qayd.ortiqcha }] }));
vi.mock('./ObyektTanlov', () => ({ ObyektTanlov: () => null, useObyektTanlov: (_k: number, _id: number | null, tanla: (n: number) => void) => { setTimeout(() => tanla(8), 0); return { obyektlar: [], yuklanmoqda: false, nom: 'Sinov' }; } }));
import { MemoryRouter } from 'react-router-dom';
import { MeyorChiqim } from './MeyorChiqim';

afterEach(() => { cleanup(); localStorage.clear(); yoz.mockClear(); Object.assign(qayd, { q: null, bugun: '2026-12-15', ortiqcha: false }); });

describe('Me’yor va chiqim: farq sababi', () => {
  it('perasxod bo‘lmagan qatorda ham sabab yoziladi va saqlanadi', async () => {
    render(<MemoryRouter><MeyorChiqim kompaniyaId={1} skladId={9} /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Farq sababini yozish' }));
    fireEvent.change(screen.getByLabelText('Sinov sement: perasxod sababi'), { target: { value: 'tejaldi' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sabablarni saqlash' }));
    await waitFor(() => expect(yoz).toHaveBeenCalledWith(1, 9, expect.objectContaining({ tur: 'perasxod', obyekt_id: 8, malumot: expect.objectContaining({ izoh: { k: 'tejaldi' } }) })));
  });

  const och = () => render(<MemoryRouter><MeyorChiqim kompaniyaId={1} skladId={9} /></MemoryRouter>);
  const maydon = () => screen.findByLabelText('Sinov sement: perasxod sababi') as Promise<HTMLInputElement>;
  const yozilgan = (n = 0) => (yoz.mock.calls[n][2] as { sana: string; malumot: Malumot });

  it('oktabr sababi dekabrda qayta sanalanmaydi: dekabr maydoni bo‘sh, oktabrniki eslatma; saqlansa oy kaliti — dekabr, oktabr o‘zgarmaydi', async () => {
    Object.assign(qayd, { ortiqcha: true, q: { id: 5, sana: '2026-10-20', malumot: { davr: '2026-10', izoh: { k: 'qolip qiyshaygan' }, izohlar: { '2026-10': { k: 'qolip qiyshaygan' } } } } });
    och();
    expect((await screen.findByTestId('oldingi-sabab')).textContent).toMatch(/oktabr.*qolip qiyshaygan/i);
    expect((await maydon()).value).toBe(''); expect((screen.getByRole('button', { name: 'Sabablarni saqlash' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(await maydon(), { target: { value: 'yomg‘ir' } }); fireEvent.click(screen.getByRole('button', { name: 'Sabablarni saqlash' }));
    await waitFor(() => expect(yoz).toHaveBeenCalled());
    expect(yozilgan().malumot).toMatchObject({ davr: '2026-12', izoh: { k: 'yomg‘ir' }, izohlar: { '2026-10': { k: 'qolip qiyshaygan' }, '2026-12': { k: 'yomg‘ir' } } });
    expect(yozilgan().malumot.qatorlar.map((x) => x.izoh)).toEqual(['yomg‘ir']);
  });
  it('oldingi oy tanlansa — sabab o‘sha oyga yoziladi, saqlash sanasi bugun', async () => {
    Object.assign(qayd, { ortiqcha: true }); och(); await maydon();
    fireEvent.change(screen.getByLabelText(/Sabab qaysi oyga tegishli/), { target: { value: '2026-11' } });
    fireEvent.change(await maydon(), { target: { value: 'chiqindi' } }); fireEvent.click(screen.getByRole('button', { name: 'Sabablarni saqlash' }));
    await waitFor(() => expect(yoz).toHaveBeenCalled());
    expect([yozilgan().sana, yozilgan().malumot.davr]).toEqual(['2026-12-15', '2026-11']);
    fireEvent.change(screen.getByLabelText(/Sabab qaysi oyga tegishli/), { target: { value: '2027-01' } }); // kelajak oy tanlanmaydi
    expect((screen.getByLabelText(/Sabab qaysi oyga tegishli/) as HTMLInputElement).value).toBe('2026-11');
  });
  it('oyi yozilmagan eski sabab: «saqlangan sana bo‘yicha» deb belgilanadi va dekabrga ko‘chirilmaydi', async () => {
    Object.assign(qayd, { ortiqcha: true, q: { id: 5, sana: '2026-10-20', malumot: { izoh: { k: 'eski matn' } } } });
    och();
    expect((await screen.findByTestId('oldingi-sabab')).textContent).toMatch(/saqlangan sana bo‘yicha.*eski matn/);
    fireEvent.change(await maydon(), { target: { value: 'yangi' } }); fireEvent.click(screen.getByRole('button', { name: 'Sabablarni saqlash' }));
    await waitFor(() => expect(yoz).toHaveBeenCalled());
    expect(yozilgan().malumot).toMatchObject({ davr: '2026-12', izoh: { k: 'yangi' }, izohlar: { '2026-12': { k: 'yangi' } }, eski: { davr: '2026-10', izoh: { k: 'eski matn' } } });
  });
  it('shu oy sababi butunlay o‘chirilsa ham saqlanadi (serverdagi eskisi kuchda qolmasin)', async () => {
    Object.assign(qayd, { ortiqcha: true, q: { id: 5, sana: '2026-12-01', malumot: { davr: '2026-12', izoh: { k: 'xato matn' }, izohlar: { '2026-12': { k: 'xato matn' } } } } });
    och(); await waitFor(async () => expect((await maydon()).value).toBe('xato matn'));
    fireEvent.change(await maydon(), { target: { value: '' } }); fireEvent.click(screen.getByRole('button', { name: 'Sabablarni saqlash' }));
    await waitFor(() => expect(yoz).toHaveBeenCalled());
    expect(yozilgan().malumot).toMatchObject({ davr: '2026-12', izoh: { k: '' } });
  });
});
