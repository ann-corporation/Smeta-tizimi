import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const api = vi.hoisted(() => ({ narxManbaniYukla: vi.fn(), sbNarxManbaBekor: vi.fn(), sbNarxManbalarOl: vi.fn() }));
const toast = vi.hoisted(() => vi.fn());
vi.mock('../../api/t2-narx-dalil', () => ({ ...api, NARX_MANBA_TUR_NOMI: { katalog: 'Katalog' } }));
vi.mock('../../api/t2-asl-fayl', () => ({ aslFaylSaqla: vi.fn() }));
vi.mock('../../api/supabase', () => ({ yangiOperationId: () => 'op-1' }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: { id: 17, nom: 'Sinov' } }) }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast }));
vi.mock('../sahifalar/KatalogQidiruv', () => ({ KatalogQidiruv: () => null }));
vi.mock('../../hujjat-maydoni/DiskdanTanlash', () => ({ DiskdanTanlashTugma: () => null }));
vi.mock('../../umumiy/ui/SaqlashPaneli', () => ({ SaqlashPaneli: ({ saqla }: { saqla: () => unknown }) => <button type="button" onClick={() => void saqla()}>SAQLA</button> }));

import NarxManbalari from '../sahifalar/NarxManbalari';

beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset()); toast.mockReset();
  api.sbNarxManbalarOl.mockResolvedValue({ ok: true, qatorlar: [] });
});
afterEach(cleanup);

async function formaniToldir(narx: string) {
  render(<MemoryRouter><NarxManbalari /></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', { name: /Yangi manba/ }));
  fireEvent.change(screen.getByPlaceholderText(/Каталог текущих цен/), { target: { value: 'Prays' } });
  fireEvent.click(screen.getByRole('button', { name: /qo‘lda pozitsiya/ }));
  fireEvent.change(screen.getAllByPlaceholderText('Nomi *')[0], { target: { value: 'Sement' } });
  const maydon = screen.getByRole('textbox', { name: 'Narx' });
  fireEvent.change(maydon, { target: { value: narx } });
  return maydon;
}
const saqla = () => fireEvent.click(screen.getByRole('button', { name: 'SAQLA' }));

describe('Narx manbasi: yozuv natijasi tekshiriladi', () => {
  it('manfiy narx so‘rovdan oldin to‘xtatiladi', async () => {
    const m = await formaniToldir('-950000');
    saqla();
    expect((await screen.findByRole('alert')).textContent).toMatch(/manfiy/);
    expect(m.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(m);
    expect(api.narxManbaniYukla).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();
  });

  it('server rad etsa sabab qator yonida, muvaffaqiyat xabari yo‘q, forma qoladi', async () => {
    api.narxManbaniYukla.mockResolvedValue({ ok: false, code: 'NARX_NOTOGRI', qator: 1 });
    await formaniToldir('100');
    saqla();
    expect((await screen.findByRole('alert')).textContent).toMatch(/manfiy yoki juda katta/);
    expect(screen.getByRole('textbox', { name: 'Narx' })).toBeTruthy();
    expect(toast).not.toHaveBeenCalled();
  });

  it('0 narx ruxsat: saqlanadi va ro‘yxat yangilanadi', async () => {
    api.narxManbaniYukla.mockResolvedValue({ ok: true });
    await formaniToldir('0');
    api.sbNarxManbalarOl.mockResolvedValue({ ok: true, qatorlar: [{ id: 1, versiya: 1, tur: 'katalog', nom: 'Yangi prays manbasi', nds_holati: 'nomalum', qator_soni: 1, dalil_soni: 0 }] });
    saqla();
    expect(await screen.findByText('Yangi prays manbasi')).toBeTruthy();
    expect(api.narxManbaniYukla.mock.calls[0][2][0].narx).toBe(0);
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.stringContaining('Manba saqlandi'), 'ok'));
  });
});
