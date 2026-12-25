import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const api = vi.hoisted(() => ({ sbBirjaSorovOl: vi.fn(), sbBirjaTakliflarOl: vi.fn(), sbBirjaRfqYarat: vi.fn(), sbBirjaTaklifBer: vi.fn() }));
const toast = vi.hoisted(() => vi.fn());
vi.mock('../api/t2-birja', () => api);
vi.mock('./KompaniyaTanlov', () => ({ useKompaniya: () => ({ joriy: { id: 17, nom: 'Sinov' } }) }));
vi.mock('../umumiy/ui/Toast', () => ({ toast }));
vi.mock('../components/buyurtma/BuyurtmaKabinet', () => ({ BuyurtmaKabinet: () => null }));
vi.mock('./BirjaTaqqoslash', () => ({ BirjaTaqqoslash: () => null }));

import TestBirja from './TestBirja';

const rfq = { id: 42, kompaniya_id: 99, nom: 'Sement M400', birlik: 'tonna', hajm: 24, izoh: null, holat: 'faol', versiya: 1, kim: null, yaratilgan_vaqt: '2026-12-25T10:00:00Z' };

beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset()); toast.mockReset();
  api.sbBirjaSorovOl.mockResolvedValue({ ok: true, qatorlar: [rfq] });
  api.sbBirjaTakliflarOl.mockResolvedValue({ ok: true, qatorlar: [] });
});
afterEach(cleanup);

async function formaniOch() {
  render(<MemoryRouter><TestBirja /></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', { name: /Batafsil va takliflar/ }));
  return screen.findByPlaceholderText('masalan: 1200000');
}
const yubor = () => fireEvent.click(screen.getByRole('button', { name: /^\s*Yuborish/ }));

describe('Birja taklifi: yozuv natijasi tekshiriladi', () => {
  it.each(['-5000', '0', ''])('«%s» narx so‘rovdan oldin to‘xtatiladi va maydon fokuslanadi', async (v) => {
    const narx = await formaniOch();
    fireEvent.change(narx, { target: { value: v } });
    yubor();
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(narx.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(narx);
    expect(api.sbBirjaTaklifBer).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();
  });

  it.each([
    [{ ok: false, code: 'NARX_NOTOGRI' }, /manfiy yoki juda katta/],
    [{ ok: false, error: 'NARX_NOTOGRI: narx 0 dan katta bo\'lishi kerak' }, /manfiy yoki juda katta/],
    [{ ok: false, error: 'boshqa sabab' }, /Saqlanmadi: boshqa sabab/],
  ])('server rad etsa sabab ko‘rinadi, muvaffaqiyat xabari yo‘q', async (javob, matn) => {
    api.sbBirjaTaklifBer.mockResolvedValue(javob);
    const narx = await formaniOch();
    fireEvent.change(narx, { target: { value: '5000' } });
    yubor();
    expect((await screen.findByRole('alert')).textContent).toMatch(matn);
    expect(toast).not.toHaveBeenCalled();
    expect((narx as HTMLInputElement).value.replace(/\s/g, '')).toBe('5000');
  });

  it('{ok:true} dan keyin ro‘yxat yangilanadi va yangi taklif ko‘rinadi', async () => {
    api.sbBirjaTaklifBer.mockResolvedValue({ ok: true });
    const narx = await formaniOch();
    api.sbBirjaTakliflarOl.mockResolvedValue({ ok: true, qatorlar: [{ id: 1, rfq_id: 42, kompaniya_id: 17, narx: 9850000, izoh: 'yangi taklif izohi', holat: 'berildi', kim: null, yaratilgan_vaqt: '2026-12-25T11:00:00Z' }] });
    fireEvent.change(narx, { target: { value: '9850000' } });
    yubor();
    expect(await screen.findByText('yangi taklif izohi')).toBeTruthy();
    expect(api.sbBirjaTaklifBer).toHaveBeenCalledWith(42, 17, 9850000, '');
    await waitFor(() => expect(toast).toHaveBeenCalledWith('Taklif yuborildi!', 'ok'));
  });

  it('yangi so‘rov: manfiy hajm yuborilmaydi; server rad etsa oyna ochiq qoladi', async () => {
    render(<MemoryRouter><TestBirja /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: /Yangi RFQ/ }));
    fireEvent.change(screen.getByPlaceholderText('masalan: M400 sement'), { target: { value: 'Armatura' } });
    const hajm = screen.getByPlaceholderText('100');
    fireEvent.change(hajm, { target: { value: '-3' } });
    fireEvent.click(screen.getByRole('button', { name: /Tenderga e’lon qilish/ }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Hajm 0 dan katta/);
    expect(api.sbBirjaRfqYarat).not.toHaveBeenCalled();
    api.sbBirjaRfqYarat.mockResolvedValue({ ok: false, error: 'huquq yo‘q' });
    fireEvent.change(hajm, { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: /Tenderga e’lon qilish/ }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/huquq yo‘q/);
    expect(screen.getByPlaceholderText('100')).toBeTruthy();
    expect(toast).not.toHaveBeenCalled();
  });
});
