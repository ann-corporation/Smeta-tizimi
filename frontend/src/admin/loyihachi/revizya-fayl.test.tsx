import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ toast: vi.fn(), chizmalarOl: vi.fn(), revizyaYarat: vi.fn(), hujjatYukla: vi.fn() }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
/* Barqaror obyektlar: har chizishda yangi qiymat qaytarilsa effektlar aylanib qoladi. */
const k = vi.hoisted(() => ({ kompaniya: { joriy: { id: 3, nom: 'Loyiha', rol: 'loyihachi' } }, tur: { profil: [] as string[], kutilmoqda: false } }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => k.kompaniya }));
vi.mock('../../qobiq/tomon/TomonIshingiz', () => ({ useTomonTuri: () => k.tur }));
vi.mock('../../api/t2-loyiha', () => ({ sbLoyihaUmumiy: async () => ({ ok: true, id: 55 }) }));
vi.mock('../../api/t2-hujjat-canonical', () => ({ hujjatYukla: m.hujjatYukla, hujjatYuklabOlishUrl: (id: number) => `/d/${id}` }));
vi.mock('../../api/t2-tomon', async (asl) => ({ ...(await asl<typeof import('../../api/t2-tomon')>()), aloqalarOl: async () => ({ ok: true, natija: [] }), zakazchikObyektlarOl: async () => ({ ok: true, natija: [] }), murojaatlarOl: async () => ({ ok: true, natija: [] }) }));
vi.mock('../../api/supabase', async (asl) => ({ ...(await asl<typeof import('../../api/supabase')>()), sbT2ObyektlarOlKomp: async () => ({ ok: true, qatorlar: [] }) }));
vi.mock('../../api/t2-loyihachi', async (asl) => ({ ...(await asl<typeof import('../../api/t2-loyihachi')>()), chizmalarOl: m.chizmalarOl, revizyaYarat: m.revizyaYarat,
  chizmaTaasiriOl: async () => ({ ok: true, natija: { boglanishlar: [] } }) }));
vi.mock('../../hujjat-maydoni/DiskdanTanlash', () => ({ DiskdanTanlashTugma: () => null }));
vi.mock('../../umumiy/ui/Tanlov', () => ({ Tanlov: () => null }));

import ChizmaReestri from './ChizmaReestri';

const toplam = { id: 9, bosqich: 'RD', marka: 'КЖ', varaq: '1', nom: 'Plan', obyekt_id: 100, obyekt_nom: 'Obyekt A', aloqa_id: 2, egasi: true, egasi_nom: 'Loyiha', boglanish_soni: 0, revizyalar: [] };
const qur = () => render(<MemoryRouter><ChizmaReestri /></MemoryRouter>);
beforeEach(() => { Object.values(m).forEach((f) => f.mockReset()); m.chizmalarOl.mockResolvedValue({ ok: true, natija: { toplamlar: [toplam] } }); });
afterEach(cleanup);

describe('revizya faylsiz yaratilmaydi', () => {
  it('fayl yo‘q — maydon ostida xabar, so‘rov ketmaydi; fayl bilan ketadi', async () => {
    m.hujjatYukla.mockResolvedValue({ ok: true, data: { document_id: 77 } });
    m.revizyaYarat.mockResolvedValue({ ok: true, natija: { id: 1, revizya: 0 } });
    qur();
    fireEvent.click(await screen.findByText('Ochish'));
    fireEvent.click(screen.getByText('Qoralama yaratish'));
    expect(screen.getByTestId('xato-fayl').textContent).toContain('chizma faylini biriktiring');
    expect(m.revizyaYarat).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Chizma fayli'), { target: { files: [new File(['%PDF'], 'k.pdf', { type: 'application/pdf' })] } });
    fireEvent.click(screen.getByText('Qoralama yaratish'));
    await waitFor(() => expect(m.revizyaYarat).toHaveBeenCalledWith(3, expect.objectContaining({ toplamId: 9, documentId: 77 })));
  });
  it('server FAYL_KERAK — maydon ostida, muvaffaqiyat xabari yo‘q', async () => {
    m.hujjatYukla.mockResolvedValue({ ok: true, data: { document_id: 77 } });
    m.revizyaYarat.mockResolvedValue({ ok: false, code: 'FAYL_KERAK', error: 'x' });
    qur();
    fireEvent.click(await screen.findByText('Ochish'));
    fireEvent.change(screen.getByLabelText('Chizma fayli'), { target: { files: [new File(['%PDF'], 'k.pdf', { type: 'application/pdf' })] } });
    fireEvent.click(screen.getByText('Qoralama yaratish'));
    expect(await screen.findByTestId('xato-fayl')).toBeTruthy();
    expect(m.toast).not.toHaveBeenCalled();
  });
  it('ro‘yxat xatosi — qayta urinish', async () => {
    m.chizmalarOl.mockResolvedValueOnce({ ok: false, error: 'Server xatosi' });
    qur();
    fireEvent.click(await screen.findByText('Qayta urinish'));
    expect(await screen.findByText(/КЖ-1/)).toBeTruthy();
  });
});
