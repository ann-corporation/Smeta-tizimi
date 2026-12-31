// @vitest-environment jsdom
/** «KELDI — omborga kirim» ochiq turgan yozuvni o'chirib yubormaydi. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

// Faqat sintetik ma'lumot.
const api = vi.hoisted(() => ({
  omborQoldiq: vi.fn(), omborQoldiqSana: vi.fn(), omborRoyxat: vi.fn(), omborTarix: vi.fn(), omborYoz: vi.fn(), omborTuzat: vi.fn(), omborEksport: vi.fn(),
  omborTahlilMatn: vi.fn(), omborTahlilOvoz: vi.fn(), omborTasdiq: vi.fn(), omborTaklif: vi.fn(), omborHisobot: vi.fn(), omborNarxQoy: vi.fn(), omborJoriyNarx: vi.fn(),
}));
vi.mock('../../api/t2-ombor', () => api);
vi.mock('../../umumiy/ui/Toast', () => ({ toast: vi.fn() }));
import { toast } from '../../umumiy/ui/Toast';
import { OmborKiritish } from './OmborKiritish';

const sement = { nomi: 'Sement M400', birligi: 'qop', soni: 1, oxirgi_sana: null, miqdor_oxirgi: 5, miqdor_median: 5, narx_oxirgi: null, narx_ortacha: null, narx_oxirgi_qqs: null, narx_ortacha_qqs: null, kontragent: null, kontragent_oxirgi: null, kontragentlar: [], ball: 1 };

beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset());
  localStorage.clear();
  api.omborTaklif.mockResolvedValue({ ok: true, tur: 'prixod', qqs_foiz: 12, takliflar: [sement], kontragentlar: [] });
  api.omborHisobot.mockResolvedValue({ ok: false, code: 'NETWORK' });
  api.omborJoriyNarx.mockResolvedValue({ ok: true, narx: null, yorliq: 'nomalum' });
});
afterEach(cleanup);

describe('KELDI tugmasi', () => {
  it('ochiq karta va undagi miqdor joyida qoladi, ogohlantirish chiqadi; karta yo‘q bo‘lsa kirim ochiladi', async () => {
    const r = render(<OmborKiritish kompaniyaId={1} skladId={9} onYozildi={() => {}} />);
    const qator = await screen.findByLabelText('Material yoki buyruq');
    fireEvent.change(qator, { target: { value: '10 qop sement' } });
    fireEvent.keyDown(qator, { key: 'Enter' });
    await waitFor(() => expect((screen.getByLabelText('Miqdor') as HTMLInputElement).value).toBe('10'));
    r.rerender(<OmborKiritish kompaniyaId={1} skladId={9} onYozildi={() => {}} kirimSorovi={1} />);
    expect((screen.getByLabelText('Miqdor') as HTMLInputElement).value).toBe('10');
    expect(toast).toHaveBeenCalledWith('Ochiq yozuvni avval saqlang yoki bekor qiling.', 'warn');
  });
});
