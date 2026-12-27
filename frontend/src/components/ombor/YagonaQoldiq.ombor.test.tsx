/** Ombor «Qoldiq» — bitta jadval: eski jadvaldagi hamma imkoniyat shu yerda (kirim/chiqim, sana, filtr, Excel, sahifalash, karta). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const api = vi.hoisted(() => ({
  omborKontekst: vi.fn(), omborQoldiq: vi.fn(), omborQoldiqSana: vi.fn(), omborRoyxat: vi.fn(), omborTarix: vi.fn(), omborTuzat: vi.fn(), omborEksport: vi.fn(),
}));
vi.mock('../../api/t2-ombor', () => api);
vi.mock('../../umumiy/ui/Toast', () => ({ toast: vi.fn() }));
import { YagonaQoldiq } from './YagonaQoldiq';

const G = { kalit: 'k', nomi: 'Sement', birligi: 't', tur: null, kirim: 20, chiqim: 8, qoldiq: 12, variantlar_soni: 3, harakatlar: 3, oxirgi_sana: '2026-11-01' };
const chiz = () => render(<YagonaQoldiq kompaniyaId={3} obyektlar={[{ id: 5, nom: 'Sinov obyekt' }]} sklad={{ id: 9, nom: 'Bosh ombor', yozishMumkin: true, yangilash: 0, onOzgardi: vi.fn() }} />);
const tayyorla = () => {
  api.omborKontekst.mockResolvedValue({ ok: true, omborlar: [{ id: 9, nom: 'Bosh ombor', kompaniya_id: 3 }] });
  api.omborQoldiq.mockResolvedValue({ ok: true, jami: 120, limit: 50, offset: 0, turlar: ['Bog‘lovchi'], qatorlar: [G] });
};

afterEach(() => { cleanup(); Object.values(api).forEach((f) => f.mockReset()); });

describe('ombor yagona qoldiq', () => {
  it('kirim/chiqim, yozuvlar soni, sahifalash; tanlangan ombor ikki marta o‘qilmaydi; ikkinchi jadval yo‘q', async () => {
    tayyorla(); chiz();
    await screen.findByText('Sement');
    for (const x of ['Kirim', 'Chiqim', 'Qoldiq']) expect(screen.getByRole('columnheader', { name: x })).toBeTruthy();
    expect(screen.getByText(/3 yozuv/)).toBeTruthy();
    expect(screen.getAllByRole('table')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Keyingi' }));
    await waitFor(() => expect(api.omborQoldiq.mock.calls.at(-1)![4]).toBe(50));
    expect(api.omborQoldiq.mock.calls.every((c) => c[1] === 9)).toBe(true);
  });
  it('server qidiruvi, «faqat ostatkasi bor» va Excel filtri', async () => {
    tayyorla(); api.omborEksport.mockResolvedValue({ ok: false, code: 'X' }); chiz();
    await screen.findByText('Sement');
    expect(api.omborQoldiq.mock.calls[0][2]).toMatchObject({ musbat: '1' });
    fireEvent.change(screen.getByLabelText('Material qidirish'), { target: { value: 'cem' } });
    await waitFor(() => expect(api.omborQoldiq.mock.calls.at(-1)![2]).toMatchObject({ qidir: 'cem' }));
    fireEvent.click(screen.getByRole('checkbox'));
    await waitFor(() => expect(api.omborQoldiq.mock.calls.at(-1)![2]).toMatchObject({ musbat: '0' }));
    fireEvent.click(screen.getByRole('button', { name: 'Excel' }));
    await waitFor(() => expect(api.omborEksport).toHaveBeenCalledWith(3, 9, expect.objectContaining({ qidir: 'cem', musbat: '0' }), 'qoldiq', undefined));
  });
  it('karta: chiqim qaysi obyektga berilgani ko‘rinadi', async () => {
    tayyorla();
    api.omborTarix.mockResolvedValue({ ok: true, qatorlar: [{ id: 7, sana: '2026-11-02', operatsiya: 'rasxod', nomi: 'Sement', birligi: 't', obyomi: 8, manba: 'x', teskari: false }] });
    api.omborRoyxat.mockResolvedValue({ ok: true, qatorlar: [{ id: 7, operatsiya: 'rasxod', obyekt_id: 5 }] });
    chiz();
    fireEvent.click(await screen.findByText('Sement'));
    expect(await screen.findByText(/Obyektga berildi: Sinov obyekt/)).toBeTruthy();
  });
  it('buzuq javob ({ok:true}) — sahifa yiqilmaydi', async () => {
    api.omborKontekst.mockResolvedValue({ ok: true });
    api.omborQoldiq.mockResolvedValue({ ok: true });
    chiz();
    expect(await screen.findByRole('alert')).toBeTruthy();
  });
});
