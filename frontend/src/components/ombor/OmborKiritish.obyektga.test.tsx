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
vi.mock('../../api/t2-obyektlar-kesh', () => ({ useT2ObyektlarRoyxati: () => ({ obyektlar: [{ id: 8, nom: 'Sinov obyekt' }] }) }));
vi.mock('../../umumiy/ui/ObyektOptionlari', () => ({ ObyektOptionlari: ({ obyektlar }: { obyektlar: Array<{ id: number; nom: string }> }) => <>{obyektlar.map((o) => <option key={o.id} value={o.id}>{o.nom}</option>)}</> }));
import { OmborKiritish } from './OmborKiritish';

beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset()); toast.mockReset(); localStorage.clear();
  api.omborTaklif.mockResolvedValue({ ok: true, tur: 'chiqim', qqs_foiz: 12, takliflar: [], kontragentlar: [] });
  api.omborJoriyNarx.mockResolvedValue({ ok: true, narx: null, yorliq: 'nomalum' });
});
afterEach(cleanup);

async function ber(javob: Record<string, unknown>) {
  api.omborYoz.mockResolvedValue(javob);
  render(<OmborKiritish kompaniyaId={1} skladId={9} onYozildi={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Chiqim' }));
  const qator = screen.getByLabelText('Material yoki buyruq');
  fireEvent.change(qator, { target: { value: 'Sinov sement' } });
  fireEvent.keyDown(qator, { key: 'Enter' });
  fireEvent.change(await screen.findByLabelText('Miqdor'), { target: { value: '3' } });
  fireEvent.change(screen.getByLabelText('Birlik'), { target: { value: 't' } });
  fireEvent.change(screen.getByLabelText('Obyektga berish'), { target: { value: '8' } });
  fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
  const skip = screen.queryByRole('button', { name: 'O‘tkazib yuborish' });
  if (skip) fireEvent.click(skip);
  await waitFor(() => expect(api.omborYoz).toHaveBeenCalled());
}

describe('Ombordan obyektga berish', () => {
  it('obyekt_id yuboriladi va «Obyektga berildi» aytiladi', async () => {
    await ber({ ok: true, kochirildi: true });
    expect(api.omborYoz.mock.calls[0][2]).toMatchObject({ operatsiya: 'chiqim', obyekt_id: 8 });
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.stringContaining('Obyektga berildi'), 'ok'));
  });
  it('server hali yangilanmagan bo‘lsa — obyekt qoldig‘iga tushmagani aytiladi', async () => {
    await ber({ ok: true });
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.stringContaining('obyekt qoldig‘iga qo‘shilmadi'), 'warn'));
  });
});
