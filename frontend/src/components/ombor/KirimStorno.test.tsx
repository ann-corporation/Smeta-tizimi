// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

// Faqat sintetik ma'lumot.
const api = vi.hoisted(() => ({ tuzat: vi.fn(), qaytar: vi.fn(), royxat: vi.fn() }));
vi.mock('../../api/t2-ombor', () => ({ omborTuzat: api.tuzat, omborZayavkaQaytar: api.qaytar }));
vi.mock('../../api/t2-sklad-kirim', () => ({ sbSkladKirimRoyxat: api.royxat, sbSkladKirimStorno: vi.fn() }));
vi.mock('./OmborKirimSifatBolim', () => ({ OmborKirimSifatBolim: () => null }));
import { KirimStornoOyna, zayavkaRaqami } from './KirimStorno';
import { OmborKirimJadval } from './OmborKirimJadval';

beforeEach(() => { Object.values(api).forEach((f) => f.mockReset()); api.tuzat.mockResolvedValue({ ok: true, teskari_id: 2 }); api.qaytar.mockResolvedValue({ ok: true, status: 'approved' }); });
afterEach(cleanup);

describe('Keyin qilingan storno', () => {
  it('zayavka raqami kirim izohidan', () => {
    expect(zayavkaRaqami('Накладная № 7; заявка №20')).toBe(20);
    expect(zayavkaRaqami(null)).toBeNull();
  });
  it('sabab majburiy; keyin storno va zayavka qaytarish chaqiriladi', async () => {
    const yop = vi.fn(); const tayyor = vi.fn();
    render(<KirimStornoOyna kompaniyaId={1} skladId={9} qator={{ id: 5, nomi: 'Sinov sement', izoh: 'заявка №20' }} onYop={yop} onTayyor={tayyor} />);
    fireEvent.click(screen.getByRole('button', { name: 'Storno qilish' }));
    expect(screen.getByRole('alert').textContent).toContain('sababini yozing');
    expect(api.tuzat).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'xato kirim' } });
    fireEvent.click(screen.getByRole('button', { name: 'Storno qilish' }));
    await waitFor(() => expect(tayyor).toHaveBeenCalled());
    expect(api.tuzat).toHaveBeenCalledWith(1, 9, expect.objectContaining({ harakat_id: 5, yangi: null, sabab: 'xato kirim' }));
    expect(api.qaytar).toHaveBeenCalledWith(1, 9, 5, 20);
    expect(yop).toHaveBeenCalled();
  });
  it('server rad etsa oyna qoladi va zayavkaga tegilmaydi', async () => {
    api.tuzat.mockResolvedValue({ ok: false, code: 'QOLDIQ_YETMAYDI' });
    render(<KirimStornoOyna kompaniyaId={1} skladId={9} qator={{ id: 5, nomi: 'Sinov sement' }} onYop={vi.fn()} onTayyor={vi.fn()} />);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'xato' } });
    fireEvent.click(screen.getByRole('button', { name: 'Storno qilish' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(api.qaytar).not.toHaveBeenCalled();
  });
  it('kirim ro‘yxatidagi omborchi kirimi: qator tugmasi va o‘ng tugma storno ochadi', async () => {
    api.royxat.mockResolvedValue({ ok: true, jami: 1, jami_materiallar: [], qatorlar: [{ id: 5, sana: '2026-01-02', nomi: 'Sinov sement', birligi: 't', obyomi: 3, postavshik: null,
      turi: null, manba_turi: null, manba_fayl_id: null, manba_varaq: null, manba_qator: null, storno: false, manba: 'ombor_prixod_v1', yaratildi: '2025-01-01T00:00:00Z' }] });
    render(<OmborKirimJadval kompaniyaId={1} skladId={9} yozishMumkin yangilash={0} />);
    fireEvent.contextMenu(await screen.findByRole('cell', { name: 'Sinov sement' }));
    expect(screen.getByRole('menuitem', { name: 'Storno' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Storno' }));
    expect(screen.getByRole('button', { name: 'Storno qilish' })).toBeTruthy();
  });
});
