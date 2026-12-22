import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { OmborKirimSifatBolim } from './OmborKirimSifatBolim';
import type { KirimRoyxat } from '../../api/t2-sklad-kirim';

vi.mock('../../api/t2-kontragent', () => ({
  sbKontragentlarOl: vi.fn(async () => ({ ok: true, qatorlar: [
    { id: 1, inn: '123456789', nom: 'Alfa' }, { id: 2, inn: '123456789', nom: 'Beta' },
  ] })),
}));
afterEach(cleanup);

const data = (sana: string): KirimRoyxat => ({
  ok: true, jami: 1, limit: 50, offset: 0, rasxod_kiritilgan: false,
  qatorlar: [{ id: 1, sklad_id: 1, sana, nomi: 'Qum', birligi: 'м3', obyomi: 1, postavshik: null, turi: null, manba_turi: null, sf_tasdiq: null, yaratildi: sana, manba_fayl_id: null, manba_sha256: null, manba_varaq: null, manba_qator: null, storno: false, storno_id: null }],
  jami_materiallar: [{ nomi: 'Qum', birligi: 'м3', kirim: 1, storno: 0, sof_kirim: 1 }, { nomi: 'Qum', birligi: 'рулон', kirim: 1, storno: 0, sof_kirim: 1 }],
});

describe('OmborKirimSifatBolim', () => {
  it('eski kirim signali, birlik nizosi va STIR takrori; provodka ustuni yo‘qligi aytiladi', async () => {
    render(<OmborKirimSifatBolim kompaniyaId={1} data={data('2020-01-01')} filtrBor={false} offset={0} />);
    fireEvent.click(screen.getByText('Ma’lumot sifati'));
    fireEvent(document.querySelector('details')!, new Event('toggle'));
    expect(screen.getByRole('alert').textContent).toContain('7 kundan eski');
    expect(screen.getByText(/Provodka bo‘yicha tekshiruv mavjud emas/)).toBeTruthy();
    expect(screen.getByText(/m3 \/ rulon/)).toBeTruthy();
    await waitFor(() => expect(screen.getByText(/Bir STIR — bir necha nom/)).toBeTruthy());
  });
  it('filtr bo‘lsa signal ko‘rsatilmaydi', () => {
    render(<OmborKirimSifatBolim kompaniyaId={1} data={data('2020-01-01')} filtrBor offset={0} />);
    expect(screen.getByText(/filtrsiz birinchi sahifada/)).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
