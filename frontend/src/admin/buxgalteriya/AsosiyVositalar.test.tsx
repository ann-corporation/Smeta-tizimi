import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const m = vi.hoisted(() => ({ osOl: vi.fn(), osSaqla: vi.fn(), yurgiz: vi.fn() }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: vi.fn() }));
vi.mock('../../umumiy/ui/Tasdiq', () => ({ tasdiqSora: vi.fn().mockResolvedValue(true) }));
vi.mock('../../api/t2-bux-hisob', async (orig) => ({ ...(await orig<typeof import('../../api/t2-bux-hisob')>()), buxOsOl: m.osOl, buxOsSaqla: m.osSaqla, buxAmortYurgiz: m.yurgiz }));
import { AsosiyVositalar } from './AsosiyVositalar';

const royxat = {
  ok: true as const, gacha: '2026-12-04',
  qatorlar: [
    { id: 1, inv_raqam: 'T-1', nom: 'Ekskavator', hisob_kod: '0100', eskirish_kod: '0200', xarajat_kod: '2010', obyekt_id: 7, boshlangich_qiymat: 1200, qoldiq_qiymat: 0, foydalanish_sanasi: '2026-01-15', muddat_oy: 12, usul: 'togri_chiziqli' as const, tezlik: 2, chiqarilgan_sana: null, izoh: null, yigilgan: 300, balans_qiymat: 900, muammo: null },
    { id: 2, inv_raqam: 'T-4', nom: 'Qiymatsiz', hisob_kod: '0100', eskirish_kod: '0200', xarajat_kod: '2010', obyekt_id: 7, boshlangich_qiymat: null, qoldiq_qiymat: 0, foydalanish_sanasi: null, muddat_oy: null, usul: 'togri_chiziqli' as const, tezlik: 2, chiqarilgan_sana: null, izoh: null, yigilgan: 0, balans_qiymat: null, muammo: 'qiymat_yoq' as const },
  ],
  jami: { soni: 2, qiymatsiz: 1, boshlangich: 1200, yigilgan: 300, balans: 900, muammoli: 1 },
};
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('Buxgalteriya: Asosiy vositalar', () => {
  it('reestr: noma‘lum qiymat tire (0 emas) va sabab matni; jami qiymatsiz soni', async () => {
    m.osOl.mockResolvedValue({ ok: true, natija: royxat });
    render(<AsosiyVositalar kid={1} versiya={0} yozadi tasdiqlaydi onOzgardi={() => {}} />);
    await waitFor(() => expect(screen.getByText('Ekskavator')).toBeTruthy());
    expect(screen.getByText(/amortizatsiya yozilmaydi/)).toBeTruthy();
    expect(screen.getAllByTitle('Noma‘lum (kiritilmagan)').length).toBeGreaterThan(0);
    expect(screen.getByText(/qiymati noma‘lum: 1/)).toBeTruthy();
  });
  it('ko‘rikdan keyingina «yozish» yoqiladi va yozish dry=false bilan chaqiriladi', async () => {
    m.osOl.mockResolvedValue({ ok: true, natija: royxat });
    m.yurgiz.mockResolvedValueOnce({ ok: true, dry: true, yangi: 3, storno: 0, jami: 300, qatorlar: [{ os_id: 1, inv_raqam: 'T-1', oy: '2026-02-01', dt: '2010', kt: '0200', obyekt_id: 7, farq: 100, yopiq: false }], otkazilgan: { qiymat_yoq: 1, sana_yoq: 0, muddat_yoq: 0, obyekt_yoq: 0, hisob_yoq: 0 } })
      .mockResolvedValueOnce({ ok: true, dry: false, yangi: 3, storno: 0, jami: 300, yozildi: 3, qatorlar: [] });
    render(<AsosiyVositalar kid={1} versiya={0} yozadi tasdiqlaydi onOzgardi={() => {}} />);
    await waitFor(() => expect(screen.getByText('Ekskavator')).toBeTruthy());
    const yoz = screen.getByRole('button', { name: 'Amortizatsiyani yozish' }) as HTMLButtonElement;
    expect(yoz.disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Ko‘rik' }));
    await waitFor(() => expect(yoz.disabled).toBe(false));
    expect(m.yurgiz.mock.calls[0][0]).toMatchObject({ kompaniyaId: 1, dry: true });
    fireEvent.click(yoz);
    await waitFor(() => expect(m.yurgiz).toHaveBeenCalledTimes(2));
    expect(m.yurgiz.mock.calls[1][0]).toMatchObject({ dry: false });
  });
  it('tasdiqlash ruxsati yo‘q bo‘lsa «yozish» tugmasi ko‘rinmaydi', async () => {
    m.osOl.mockResolvedValue({ ok: true, natija: royxat });
    render(<AsosiyVositalar kid={1} versiya={0} yozadi={false} tasdiqlaydi={false} onOzgardi={() => {}} />);
    await waitFor(() => expect(screen.getByText('Ekskavator')).toBeTruthy());
    expect(screen.queryByRole('button', { name: 'Amortizatsiyani yozish' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Yangi vosita/ })).toBeNull();
  });
});
