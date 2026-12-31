import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { OmborAmallar } from './OmborAmallar';

const m = vi.hoisted(() => ({ yoz: vi.fn(), zayavka: vi.fn(), keldi: vi.fn(), nazorat: vi.fn(), kirim: vi.fn(), qoldiq: vi.fn() }));
vi.mock('../../api/supabase', () => ({ sbSkladgaYozish: m.yoz, yangiOperationId: () => 'op-1', sbOqi: async () => ({ ok: true, qatorlar: [] }) }));
vi.mock('../../api/t2-zayavka', () => ({ sbZayavkalarOl: m.zayavka }));
vi.mock('../../api/t2-obyekt-kirim', () => ({ obyektKirimlariOl: m.kirim }));
vi.mock('../../api/t2-sifat', () => ({ kirishNazoratYoz: m.nazorat }));
vi.mock('../../api/t2-hujjat-canonical', () => ({ hujjatYukla: vi.fn() }));
vi.mock('../../api/t2-ombor', () => ({ omborQoldiq: m.qoldiq, omborYoz: m.yoz, omborZayavkaKeldi: m.keldi }));
vi.mock('../../api/t2-obyektlar-kesh', () => ({ useT2ObyektlarRoyxati: () => ({ obyektlar: OBYEKTLAR, yuklanmoqda: false }) }));
vi.mock('../../umumiy/kontekst/PTOWorkspaceContext', () => ({ useGlobalObyektId: () => [null, () => {}] }));
const OBYEKTLAR = [{ id: 8, nom: 'Sinov obyekt' }];

const och = (nom: string) => {
  render(<MemoryRouter><OmborAmallar kompaniyaId={1} skladId={2} skladNomi="Sklad" yozishMumkin onOzgardi={() => {}} /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: nom }));
};
afterEach(() => { cleanup(); for (const f of Object.values(m)) f.mockReset(); localStorage.clear(); });

describe('OmborAmallar', () => {
  it('yopiq holatda hech narsa o‘qilmaydi', () => {
    render(<OmborAmallar kompaniyaId={1} skladId={2} skladNomi="Sklad" yozishMumkin onOzgardi={() => {}} />);
    expect(m.qoldiq).not.toHaveBeenCalled();
    expect(m.zayavka).not.toHaveBeenCalled();
  });

  it('zayavkadan qabul: kam kelgani yoziladi, holat qisman, nazorat ulanadi, M-7 chiqadi', async () => {
    m.zayavka.mockResolvedValue({ ok: true, qatorlar: [{ id: 5, obyektId: 8, itemText: 'Sement', requestedQty: 10, unit: 't', status: 'ordered', deliveredQty: 0, remainingQty: 10, version: 1 }] });
    m.yoz.mockResolvedValue({ ok: true, harakat_id: 77 });
    m.keldi.mockResolvedValue({ ok: true, status: 'partially_delivered', delivered_qty: 9 });
    m.kirim.mockResolvedValue([{ id: 77, sana: '2026-12-26', nomi: 'Sement', birligi: 't', obyomi: 9, postavshik: null, izoh: 'Накладная № 15; заявка №5' }]);
    m.nazorat.mockResolvedValue({ ok: true });
    och('Qabul qilish');
    fireEvent.click(await screen.findByRole('radio', { name: /Sement/ }));
    fireEvent.change(screen.getByLabelText('Keldi'), { target: { value: '9' } });
    fireEvent.change(screen.getByLabelText('Nakladnoy raqami'), { target: { value: '15' } });
    fireEvent.click(screen.getByRole('button', { name: 'Qabul qildim' }));
    await screen.findByTestId('qabul-natija');
    expect(m.keldi).toHaveBeenCalledWith(1, 2, 77, 5);
    expect(screen.getByText(/qisman yetkazildi/)).toBeTruthy();
    expect(m.nazorat).toHaveBeenCalledWith(expect.objectContaining({ harakatId: 77, forma: expect.objectContaining({ natija: 'izohli' }) }));
    expect(screen.getByRole('button', { name: 'M-7 farq dalolatnomasini ko‘rish' })).toBeTruthy();
  });

  it('server faqat {ok:true} qaytarsa ham ekran yiqilmaydi', async () => {
    m.zayavka.mockResolvedValue({ ok: true });
    m.yoz.mockResolvedValue({ ok: true });
    m.kirim.mockResolvedValue(null);
    och('Qabul qilish');
    fireEvent.change(screen.getByLabelText('Material'), { target: { value: 'Qum' } });
    fireEvent.change(screen.getByLabelText('Birlik'), { target: { value: 'm3' } });
    fireEvent.change(screen.getByLabelText('Keldi'), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: 'Qabul qildim' }));
    await screen.findByText(/Kirish nazorati yozilmadi/);
    cleanup();
    m.qoldiq.mockResolvedValue({ ok: true });
    och('Sanoq');
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
  });

  it('sanoq: sanalgan son farqni ko‘rsatadi va varaqni ochadi', async () => {
    m.qoldiq.mockResolvedValue({ ok: true, jami: 1, qatorlar: [{ kalit: 'sement', nomi: 'Sement', birligi: 't', qoldiq: 5 }] });
    och('Sanoq');
    fireEvent.change(await screen.findByLabelText('Sement: sanalgan miqdor'), { target: { value: '4' } });
    expect(screen.getByTestId('sanoq-qator').textContent).toContain('farq');
    expect((screen.getByRole('button', { name: 'Inventarizatsiya varag‘ini ko‘rish' }) as HTMLButtonElement).disabled).toBe(false);
  });
});
