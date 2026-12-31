import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QabulQilish } from './QabulQilish';

const m = vi.hoisted(() => ({ yoz: vi.fn(), tuzat: vi.fn(), obyektSklad: vi.fn(), zayavka: vi.fn(), keldi: vi.fn(), nazorat: vi.fn(), yop: vi.fn(), qaytar: vi.fn() }));
vi.mock('../../api/supabase', () => ({ sbSkladgaYozish: m.obyektSklad, yangiOperationId: () => 'op-1' }));
vi.mock('../../api/t2-ombor', () => ({ omborYoz: m.yoz, omborTuzat: m.tuzat, omborZayavkaKeldi: m.keldi, omborZayavkaQaytar: m.qaytar }));
vi.mock('../../api/t2-zayavka', () => ({ sbZayavkalarOl: m.zayavka }));
vi.mock('../../api/t2-sifat', () => ({ kirishNazoratYoz: m.nazorat, kirishNazoratYop: m.yop }));
vi.mock('../../api/t2-hujjat-canonical', () => ({ hujjatYukla: vi.fn() }));
vi.mock('../../api/t2-obyektlar-kesh', () => ({ useT2ObyektlarRoyxati: () => ({ obyektlar: OBYEKTLAR, yuklanmoqda: false }) }));
vi.mock('../../umumiy/kontekst/PTOWorkspaceContext', () => ({ useGlobalObyektId: () => [null, () => {}] }));
const OBYEKTLAR = [{ id: 8, nom: 'Sinov obyekt' }];

const och = () => render(<MemoryRouter><QabulQilish kompaniyaId={1} skladId={2} skladNomi="Markaziy" onYozildi={() => {}} /></MemoryRouter>);
const toldir = () => {
  fireEvent.change(screen.getByLabelText('Material'), { target: { value: 'Qum' } });
  fireEvent.change(screen.getByLabelText('Birlik'), { target: { value: 'm3' } });
  fireEvent.change(screen.getByLabelText('Keldi'), { target: { value: '4' } });
  fireEvent.click(screen.getByRole('button', { name: 'Qabul qildim' }));
};
afterEach(() => { cleanup(); for (const f of Object.values(m)) f.mockReset(); });

describe('QabulQilish — ombor kirimi', () => {
  it('kirim ombor yo‘li bilan yoziladi (obyekt skladiga emas) va sabab bilan storno qilinadi', async () => {
    m.zayavka.mockResolvedValue({ ok: true, qatorlar: [] });
    m.yoz.mockResolvedValue({ ok: true, harakat_id: 77 });
    m.nazorat.mockResolvedValue({ ok: true, id: 5 });
    m.tuzat.mockResolvedValue({ ok: true, teskari_id: 78 });
    m.yop.mockResolvedValue({ ok: true });
    och(); toldir();
    await screen.findByTestId('qabul-natija');
    expect(m.yoz).toHaveBeenCalledWith(1, 2, expect.objectContaining({ operatsiya: 'prixod', nomi: 'Qum', birligi: 'm3', miqdor: '4', operation_id: 'op-1' }));
    expect(m.obyektSklad).not.toHaveBeenCalled();
    expect(m.nazorat).toHaveBeenCalledWith(expect.objectContaining({ harakatId: 77, obyektId: 8 }));
    fireEvent.click(screen.getByRole('button', { name: 'Kirimni bekor qilish (storno)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Storno qilish' }));
    expect(screen.getByRole('alert').textContent).toContain('sababini');
    expect(m.tuzat).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Sabab (majburiy)'), { target: { value: 'xato kiritildi' } });
    fireEvent.click(screen.getByRole('button', { name: 'Storno qilish' }));
    await screen.findByText(/Kirim bekor qilindi/);
    expect(m.tuzat).toHaveBeenCalledWith(1, 2, expect.objectContaining({ harakat_id: 77, yangi: null, sabab: 'xato kiritildi' }));
    expect(m.yop).toHaveBeenCalledWith(expect.objectContaining({ nazoratId: 5, amal: 'bekor' }));
  });

  it('zayavkali kirim storno qilinsa zayavka holati serverda qaytariladi', async () => {
    m.zayavka.mockResolvedValue({ ok: true, qatorlar: [{ id: 5, obyektId: 8, itemText: 'Sement', requestedQty: 10, unit: 't', status: 'ordered', deliveredQty: 0, remainingQty: 10, version: 1 }] });
    m.yoz.mockResolvedValue({ ok: true, harakat_id: 77 });
    m.keldi.mockResolvedValue({ ok: true, status: 'delivered', delivered_qty: 10 });
    m.nazorat.mockResolvedValue({ ok: true, id: 5 });
    m.tuzat.mockResolvedValue({ ok: true, teskari_id: 78 });
    m.yop.mockResolvedValue({ ok: true });
    m.qaytar.mockResolvedValue({ ok: true, status: 'ordered' });
    och();
    fireEvent.click(await screen.findByRole('radio', { name: /Sement/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Qabul qildim' }));
    await screen.findByTestId('qabul-natija');
    fireEvent.click(screen.getByRole('button', { name: 'Kirimni bekor qilish (storno)' }));
    fireEvent.change(screen.getByLabelText('Sabab (majburiy)'), { target: { value: 'xato' } });
    fireEvent.click(screen.getByRole('button', { name: 'Storno qilish' }));
    await screen.findByText(/Zayavka holati qaytdi/);
    expect(m.qaytar).toHaveBeenCalledWith(1, 2, 77, 5);
  });

  it('server {ok:true} (harakat_id siz): yiqilmaydi, storno taklif qilinmaydi, nazorat sababi aytiladi', async () => {
    m.zayavka.mockResolvedValue({ ok: true });
    m.yoz.mockResolvedValue({ ok: true });
    och(); toldir();
    await screen.findByText(/Kirish nazorati yozilmadi/);
    expect(screen.queryByRole('button', { name: 'Kirimni bekor qilish (storno)' })).toBeNull();
    expect(m.nazorat).not.toHaveBeenCalled();
  });

  it('server rad etsa sabab tugma yonida; miqdor yo‘q bo‘lsa maydonga fokus', async () => {
    m.zayavka.mockResolvedValue({ ok: true, qatorlar: [{ id: 1, status: 'submitted' }] });
    m.yoz.mockResolvedValue({ ok: false, code: 'PERMISSION_DENIED' });
    och();
    await screen.findByText(/1 ta zayavka hali tasdiqlanmagan/);
    fireEvent.change(screen.getByLabelText('Material'), { target: { value: 'Qum' } });
    fireEvent.change(screen.getByLabelText('Birlik'), { target: { value: 'm3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Qabul qildim' }));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Keldi')));
    toldir();
    expect((await screen.findByText('Bu amal uchun ruxsat yo‘q.')).getAttribute('role')).toBe('alert');
  });
});
