// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

// Faqat sintetik ma'lumot.
const api = vi.hoisted(() => ({ omborRoyxat: vi.fn(), omborYoz: vi.fn(), omborTahlilMatn: vi.fn(), omborTahlilOvoz: vi.fn(), omborTasdiq: vi.fn(), omborTaklif: vi.fn(), omborJoriyNarx: vi.fn() }));
vi.mock('../../api/t2-ombor', () => api);
vi.mock('../../umumiy/ui/Toast', () => ({ toast: vi.fn() }));
vi.mock('../../api/t2-obyektlar-kesh', () => ({ useT2ObyektlarRoyxati: () => ({ obyektlar: [{ id: 8, nom: 'Sinov obyekt' }] }) }));
vi.mock('../../umumiy/ui/ObyektOptionlari', () => ({ ObyektOptionlari: ({ obyektlar }: { obyektlar: Array<{ id: number; nom: string }> }) => <>{obyektlar.map((o) => <option key={o.id} value={o.id}>{o.nom}</option>)}</> }));
import { OmborKiritish } from './OmborKiritish';

beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset()); localStorage.clear();
  api.omborTaklif.mockResolvedValue({ ok: true, tur: 'prixod', qqs_foiz: 12, takliflar: [], kontragentlar: [] });
  api.omborJoriyNarx.mockResolvedValue({ ok: true, narx: null, yorliq: 'nomalum' }); api.omborYoz.mockResolvedValue({ ok: true });
});
afterEach(cleanup);
async function karta() {
  render(<OmborKiritish kompaniyaId={1} skladId={9} onYozildi={vi.fn()} />);
  const qator = screen.getByLabelText('Material yoki buyruq'); fireEvent.change(qator, { target: { value: 'Sinov sement' } }); fireEvent.keyDown(qator, { key: 'Enter' });
  fireEvent.change(await screen.findByLabelText('Miqdor'), { target: { value: '3' } }); fireEvent.change(screen.getByLabelText('Birlik'), { target: { value: 't' } });
}
const EGASI = 'Buyurtmachi bergan materialmi (davalcheskiy)?';

it('buyurtmachi bergan: narx maydonlari yo‘qoladi, narx so‘ralmaydi, yozilgan narx yuborilmaydi', async () => {
  await karta(); fireEvent.change(screen.getByLabelText('Narx (ixtiyoriy)'), { target: { value: '500' } });
  fireEvent.change(screen.getByLabelText(EGASI, { exact: false }), { target: { value: '8' } });
  expect(screen.queryByLabelText('Narx (ixtiyoriy)')).toBeNull(); expect(screen.queryByLabelText('Yoki jami summa')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Saqlash' })); await waitFor(() => expect(api.omborYoz).toHaveBeenCalled());
  const y = api.omborYoz.mock.calls[0][2]; expect(y).toMatchObject({ operatsiya: 'prixod', egasi_obyekt_id: 8 }); expect(y).not.toHaveProperty('narx'); expect(y).not.toHaveProperty('nds_holati');
});
it('sukut: o‘zimizniki, oddiy kirim o‘zgarmagan', async () => {
  await karta(); fireEvent.change(screen.getByLabelText('Narx (ixtiyoriy)'), { target: { value: '500' } });
  fireEvent.click(screen.getByRole('button', { name: 'Saqlash' })); await waitFor(() => expect(api.omborYoz).toHaveBeenCalled());
  const y = api.omborYoz.mock.calls[0][2]; expect(y).not.toHaveProperty('egasi_obyekt_id'); expect(y.narx).toBe('500');
});
