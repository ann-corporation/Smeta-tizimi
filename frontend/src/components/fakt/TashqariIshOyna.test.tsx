import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

// Sintetik ma'lumot (repo PUBLIC).
const m = vi.hoisted(() => ({ yoz: vi.fn() }));
vi.mock('../../api/supabase', async (orig) => ({ ...(await orig<typeof import('../../api/supabase')>()), yozAmali: m.yoz }));
import { TashqariIshOyna } from './TashqariIshOyna';

afterEach(() => { cleanup(); vi.clearAllMocks(); });
const och = () => { const p = { kompaniyaId: 1, obyektId: 8, sana: '2026-12-31', onYop: vi.fn(), onSaqlandi: vi.fn() }; render(<TashqariIshOyna {...p} />); return p; };
const yoz = (nom: string, qiymat: string) => fireEvent.change(screen.getByLabelText(nom), { target: { value: qiymat } });
const toldir = () => { yoz('Ish nomi', 'Tekislash'); yoz('Hajm', '2,5'); yoz('Birlik', 'm2'); yoz('Sabab', 'joyida aytildi'); };
const saqla = () => fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));

describe('Smetada yo‘q ish (prorab yo‘li)', () => {
  it('nom, hajm, birlik, sabab ketadi; narx va resurs so‘ralmaydi va yuborilmaydi', async () => {
    m.yoz.mockResolvedValue({ ok: true, qator_id: 5 });
    const p = och(); expect(screen.queryByLabelText(/narx/i)).toBeNull(); toldir(); saqla();
    await waitFor(() => expect(p.onSaqlandi).toHaveBeenCalled());
    const yuk = m.yoz.mock.calls[0][0];
    expect(yuk).toMatchObject({ amal: 'fakt_smetadan_tashqari_v1', command: 'additional', kompaniya_id: 1, obyekt_id: 8, nom: 'Tekislash', hajm: 2.5, birlik: 'm2', sabab: 'joyida aytildi', sana: '2026-12-31', ota_qator_id: null });
    expect(Object.keys(yuk).filter((k) => /narx|summa|resurs|katalog/.test(k))).toEqual([]);
  });
  it('to‘ldirilmagan yoki noldan kichik hajm: so‘rov ketmaydi, nima yetishmasligi aytiladi', () => {
    och(); yoz('Ish nomi', 'Tekislash'); yoz('Hajm', '0'); saqla();
    expect(m.yoz).not.toHaveBeenCalled(); expect(screen.getByRole('alert').textContent).toBe('To‘ldiring: Birlik, Hajm, Sabab');
  });
  it('aloqa uzilsa qayta bosish xuddi shu amal kaliti bilan; matn o‘zgarsa yangi kalit', async () => {
    m.yoz.mockRejectedValueOnce(new Error('tarmoq')).mockResolvedValueOnce({ ok: false, code: 'OBYEKT_DOIRA' }).mockResolvedValue({ ok: true });
    const p = och(); toldir(); saqla(); await screen.findByText(/Aloqa uzildi/);
    saqla(); await screen.findByText('Bu obyekt sizga biriktirilmagan.');
    yoz('Hajm', '3'); saqla(); await waitFor(() => expect(p.onSaqlandi).toHaveBeenCalled());
    const [a, b, c] = m.yoz.mock.calls.map((x) => x[0].operation_id); expect(a).toBe(b); expect(c).not.toBe(b);
  });
});
