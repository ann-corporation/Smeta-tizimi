// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

// Faqat sintetik ma'lumot.
const api = vi.hoisted(() => ({
  omborRoyxat: vi.fn(), omborYoz: vi.fn(), omborTahlilMatn: vi.fn(), omborTahlilOvoz: vi.fn(), omborTasdiq: vi.fn(), omborTaklif: vi.fn(), omborJoriyNarx: vi.fn(),
}));
const toast = vi.hoisted(() => vi.fn());
vi.mock('../../api/t2-ombor', () => api);
vi.mock('../../umumiy/ui/Toast', () => ({ toast }));
import { OmborKiritish } from './OmborKiritish';
import { OmborOxirgiHarakat } from './OmborOxirgiHarakat';

beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset()); toast.mockReset(); localStorage.clear();
  api.omborTaklif.mockResolvedValue({ ok: true, tur: 'prixod', qqs_foiz: 12, takliflar: [], kontragentlar: [] });
  api.omborJoriyNarx.mockResolvedValue({ ok: true, narx: null, yorliq: 'nomalum' });
});
afterEach(cleanup);

async function kartaOchVaSaqla() {
  render(<OmborKiritish kompaniyaId={1} skladId={9} onYozildi={vi.fn()} />);
  const qator = screen.getByLabelText('Material yoki buyruq');
  fireEvent.change(qator, { target: { value: 'Sinov sement' } });
  fireEvent.keyDown(qator, { key: 'Enter' });
  fireEvent.change(await screen.findByLabelText('Miqdor'), { target: { value: '3' } });
  fireEvent.change(screen.getByLabelText('Birlik'), { target: { value: 't' } });
  fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
  fireEvent.click(await screen.findByRole('button', { name: 'O‘tkazib yuborish' }));
}

describe('Ombor kirimi: server birinchi urinishda javob bermasa', () => {
  it('AYNAN shu operation_id bilan bir marta o‘zi qayta yuboradi, «Bajarilmadi» chiqmaydi', async () => {
    api.omborYoz.mockResolvedValueOnce({ ok: false, code: 'SERVER_XATO' }).mockResolvedValueOnce({ ok: true });
    await kartaOchVaSaqla();
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.stringContaining('Kirim yozildi'), 'ok'));
    expect(api.omborYoz).toHaveBeenCalledTimes(2);
    expect(api.omborYoz.mock.calls[1][2]).toEqual(api.omborYoz.mock.calls[0][2]);
    expect(api.omborYoz.mock.calls[0][2].operation_id).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it('ikkinchisi ham javobsiz: karta qoladi, sababi va qayta bosish xavfsizligi aytiladi', async () => {
    api.omborYoz.mockResolvedValue({ ok: false, code: 'SERVER_XATO' });
    await kartaOchVaSaqla();
    expect((await screen.findByRole('alert')).textContent).toMatch(/Server javob bermadi.*ikki marta tushmaydi/);
    expect(api.omborYoz).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('form', { name: 'Tasdiq kartasi' })).toBeTruthy();
  });
  it('biznes rad javobi qayta yuborilmaydi', async () => {
    api.omborYoz.mockResolvedValue({ ok: false, code: 'PERMISSION_DENIED' });
    await kartaOchVaSaqla();
    expect((await screen.findByRole('alert')).textContent).toMatch(/ruxsat yo‘q/);
    expect(api.omborYoz).toHaveBeenCalledTimes(1);
  });
});

describe('Omborda oxirgi harakat — ombor harakatlari ro‘yxatidan', () => {
  it('birinchi qator sanasi', async () => {
    api.omborRoyxat.mockResolvedValue({ ok: true, qatorlar: [{ sana: '2026-01-25' }] });
    render(<OmborOxirgiHarakat kompaniyaId={1} skladId={9} yangilash={0} />);
    await waitFor(() => expect(screen.getByTestId('ombor-oxirgi-harakat').textContent).toBe('25.01.2026'));
    expect(api.omborRoyxat).toHaveBeenCalledWith(1, 9, {}, 1, 0);
  });
  it('faqat {ok:true} javobi: sahifa yiqilmaydi, «—»', async () => {
    api.omborRoyxat.mockResolvedValue({ ok: true });
    render(<OmborOxirgiHarakat kompaniyaId={1} skladId={9} yangilash={0} />);
    await waitFor(() => expect(api.omborRoyxat).toHaveBeenCalled());
    expect(screen.getByTestId('ombor-oxirgi-harakat').textContent).toBe('—');
  });
});
