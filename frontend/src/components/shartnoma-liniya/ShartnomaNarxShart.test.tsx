import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const m = vi.hoisted(() => ({ ol: vi.fn(), saqla: vi.fn(), toast: vi.fn() }));
vi.mock('../../api/t2-narx-indeks', async (orig) => ({ ...(await orig<typeof import('../../api/t2-narx-indeks')>()), shartnomaNarxShartOl: m.ol, shartnomaNarxShartSaqla: m.saqla }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
import { ShartnomaNarxShart } from './ShartnomaNarxShart';

const BOSH = { ok: true, natija: { shartnoma: { id: 7, raqam: 'T-1', holat: 'faol' }, shart: { saqlangan: false, rejim: 'nomalum', baza_sana: null, chegara_foiz: null, izoh: null, hujjat_ref: null, versiya: 0 } } };
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('ShartnomaNarxShart', () => {
  it('saqlanmagan shartnoma — «nomalum» (jimgina qat‘iy emas) va «kiritilmagan» belgisi', async () => {
    m.ol.mockResolvedValue(BOSH);
    render(<ShartnomaNarxShart kompaniyaId={3} shartnomaId={7} />);
    expect(await screen.findByText('kiritilmagan')).toBeTruthy();
    expect((screen.getByRole('combobox') as HTMLSelectElement).value).toBe('nomalum');
    expect(m.ol).toHaveBeenCalledWith(3, 7);
  });
  it('indeksli rejim: baza sanasiz saqlanmaydi (server so‘ralmaydi)', async () => {
    m.ol.mockResolvedValue(BOSH);
    render(<ShartnomaNarxShart kompaniyaId={3} shartnomaId={7} />);
    await screen.findByText('kiritilmagan');
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'indeksli' } });
    fireEvent.click(screen.getByText('Saqlash'));
    expect(m.saqla).not.toHaveBeenCalled();
    expect(m.toast).toHaveBeenCalledWith(expect.stringMatching(/baza sana/i), 'danger');
  });
  it('saqlash: rejim, chegara (vergul → nuqta), versiya yuboriladi; so‘ng qayta o‘qiladi', async () => {
    m.ol.mockResolvedValueOnce(BOSH).mockResolvedValue({ ok: true, natija: { ...BOSH.natija, shart: { saqlangan: true, rejim: 'indeksli', baza_sana: '2026-01-01', chegara_foiz: '5.5', izoh: 'band 7', hujjat_ref: 'DS-1', versiya: 1 } } });
    m.saqla.mockResolvedValue({ ok: true, versiya: 1 });
    render(<ShartnomaNarxShart kompaniyaId={3} shartnomaId={7} />);
    await screen.findByText('kiritilmagan');
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'indeksli' } });
    fireEvent.change(screen.getByLabelText('Baza sana'), { target: { value: '2026-01-01' } });
    fireEvent.change(screen.getByLabelText('Chegara, %'), { target: { value: '5,5' } });
    fireEvent.click(screen.getByText('Saqlash'));
    await waitFor(() => expect(m.saqla).toHaveBeenCalled());
    expect(m.saqla.mock.calls[0][0]).toMatchObject({ kompaniyaId: 3, shartnomaId: 7, versiya: 0, malumot: { rejim: 'indeksli', baza_sana: '2026-01-01', chegara_foiz: '5.5' } });
    await waitFor(() => expect(m.ol).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByText('kiritilmagan')).toBeNull());
    expect((screen.getByLabelText('Izoh') as HTMLInputElement).value).toBe('band 7');
  });
  it('versiya to‘qnashuvi va o‘qish xatosi ko‘rsatiladi', async () => {
    m.ol.mockResolvedValueOnce(BOSH);
    m.saqla.mockResolvedValue({ ok: false, code: 'VERSION_CONFLICT' });
    render(<ShartnomaNarxShart kompaniyaId={3} shartnomaId={7} />);
    await screen.findByText('kiritilmagan');
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'qatiy' } });
    fireEvent.click(screen.getByText('Saqlash'));
    await waitFor(() => expect(m.toast).toHaveBeenCalledWith(expect.stringMatching(/boshqa joyda/), 'danger'));
    cleanup();
    m.ol.mockResolvedValue({ ok: false, error: 'PERMISSION_DENIED' });
    render(<ShartnomaNarxShart kompaniyaId={3} shartnomaId={7} />);
    expect((await screen.findByRole('alert')).textContent).toMatch(/ruxsat/);
  });
});
