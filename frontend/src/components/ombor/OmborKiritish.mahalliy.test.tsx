// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

// Faqat sintetik ma'lumot.
const api = vi.hoisted(() => ({
  omborQoldiq: vi.fn(), omborQoldiqSana: vi.fn(), omborRoyxat: vi.fn(), omborTarix: vi.fn(), omborYoz: vi.fn(), omborTuzat: vi.fn(), omborEksport: vi.fn(),
  omborTahlilMatn: vi.fn(), omborTahlilOvoz: vi.fn(), omborTasdiq: vi.fn(), omborTaklif: vi.fn(), omborHisobot: vi.fn(), omborNarxQoy: vi.fn(), omborJoriyNarx: vi.fn(),
}));
vi.mock('../../api/t2-ombor', () => api);
vi.mock('../../umumiy/ui/Toast', () => ({ toast: vi.fn() }));
import { OmborIshJoyi } from './OmborIshJoyi';

const sement = { nomi: 'Sement M400', birligi: 'qop', soni: 1, oxirgi_sana: null, miqdor_oxirgi: 5, miqdor_median: 5, narx_oxirgi: null, narx_ortacha: null, narx_oxirgi_qqs: null, narx_ortacha_qqs: null, kontragent: null, kontragent_oxirgi: null, kontragentlar: [], ball: 1 };

beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset());
  localStorage.clear();
  api.omborTaklif.mockResolvedValue({ ok: true, tur: 'prixod', qqs_foiz: 12, takliflar: [sement], kontragentlar: [] });
  api.omborHisobot.mockResolvedValue({ ok: false, code: 'NETWORK' });
  api.omborJoriyNarx.mockResolvedValue({ ok: true, narx: null, yorliq: 'nomalum' });
});
afterEach(cleanup);

describe('«10 qop sement» AI siz', () => {
  it('Enter mavjud materialni yozilgan miqdor bilan tasdiq kartasiga ochadi, AI chaqirilmaydi', async () => {
    render(<OmborIshJoyi kompaniyaId={1} skladId={9} skladNomi="Test ombor" yozishMumkin />);
    const qator = await screen.findByLabelText('Material yoki buyruq');
    fireEvent.change(qator, { target: { value: '10 qop sement' } });
    fireEvent.keyDown(qator, { key: 'Enter' });
    const miqdor = await screen.findByLabelText('Miqdor') as HTMLInputElement;
    await waitFor(() => expect(miqdor.value).toBe('10'));
    expect(screen.getAllByText(/Sement M400/).length).toBeGreaterThan(0);
    expect(api.omborTahlilMatn).not.toHaveBeenCalled();
    expect(api.omborYoz).not.toHaveBeenCalled();
  });
});
