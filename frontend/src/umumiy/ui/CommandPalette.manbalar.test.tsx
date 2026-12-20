import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const m = vi.hoisted(() => ({ navigate: vi.fn(), qidir: vi.fn(), dm: vi.fn() }));
vi.mock('react-router-dom', async (asl) => ({ ...(await asl<typeof import('react-router-dom')>()), useNavigate: () => m.navigate }));
vi.mock('../kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ globalRejim: false, joriy: { id: 7 } }) }));
vi.mock('../../api/supabase', () => ({ sbT2ObyektlarOlKomp: vi.fn(async () => ({ ok: true, qatorlar: [{ id: 42, nom: 'Amfiteatr' }] })) }));
/* Shartnoma manbai ataylab YIQILADI: boshqa manbalar yo'qolmasligi tekshiriladi. */
vi.mock('../../api/t2-shartnoma', () => ({ sbT2ShartnomalarOl: vi.fn(async () => { throw new Error('shartnoma yiqildi'); }) }));
vi.mock('../../api/t2-hujjat-canonical', () => ({ hujjatRoyxatOl: vi.fn(async () => ({ documents: [{ id: 1, filename: 'Smeta Navoiy.pdf' }] })) }));
vi.mock('../../suhbat/api', () => ({ suhbatApi: { qidir: m.qidir, dm: m.dm } }));
import { CommandPalette } from './CommandPalette';

const BANDLAR = [{ yol: '/admin/obyektlar', nom: 'Obyektlar', guruh: 'Ish (PTO)' }];
const SOZ = [
  { kalit: 'men.maxfiylik', nom: 'Maxfiylik', izoh: 'Sozlama · Men', yol: '/q/men/maxfiylik' },
  { kalit: 'men.xizmatlar', nom: 'Mening xizmatlarim', izoh: 'Sozlama · Men', yol: '/q/men/xizmatlar' },
];

function och(odamlar = true) {
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><CommandPalette bandlar={BANDLAR} sozlamalar={SOZ} odamlar={odamlar} /></MemoryRouter></QueryClientProvider>);
  act(() => { window.dispatchEvent(new Event('palitra:och')); });
  return screen.getByRole('textbox');
}
afterEach(() => { cleanup(); m.navigate.mockReset(); m.qidir.mockReset(); m.dm.mockReset(); });

describe('CommandPalette: yangi manbalar', () => {
  it('sozlama bo‘limi topiladi (kirill yozuvda ham) va yo‘lga olib boradi', async () => {
    const inp = och();
    fireEvent.change(inp, { target: { value: 'махфийлик' } });
    expect(await screen.findByText('Maxfiylik')).toBeTruthy();
    fireEvent.keyDown(inp, { key: 'Enter' });
    expect(m.navigate).toHaveBeenCalledWith('/q/men/maxfiylik');
  });
  it('odam: 3 harfdan keyin kechiktirib qidiradi, Enter suhbatni ochadi; yiqilgan shartnoma manbai boshqalarni yashirmaydi', async () => {
    m.qidir.mockResolvedValue({ ok: true, royxat: [{ id: 9, ism: 'Alisher Karimov', username: 'alisher', umumiy_kompaniya: true }] });
    m.dm.mockResolvedValue({ ok: true, info: { id: 'sh-1' }, profillar: {} });
    const inp = och();
    fireEvent.change(inp, { target: { value: 'al' } });
    await new Promise((r) => setTimeout(r, 350));
    expect(m.qidir).not.toHaveBeenCalled();
    fireEvent.change(inp, { target: { value: 'alisher' } });
    expect(await screen.findByText('Alisher Karimov')).toBeTruthy();
    expect(m.qidir).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(inp, { key: 'Enter' });
    await waitFor(() => expect(m.navigate).toHaveBeenCalledWith('/q/suhbat?s=sh-1'));
  });
  it('odam qidiruvi yiqilsa: «qidirib bo‘lmadi» + boshqa guruhlar (obyekt, hujjat) saqlanadi', async () => {
    m.qidir.mockResolvedValue({ ok: false, code: 'TARMOQ' });
    const inp = och();
    fireEvent.change(inp, { target: { value: 'amfi' } });
    expect(await screen.findByText('Amfiteatr')).toBeTruthy();
    fireEvent.change(inp, { target: { value: 'smeta' } });
    expect(await screen.findByText('Smeta Navoiy.pdf')).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('palitra-odam-holat')).toBeTruthy());
  });
  it('odamlar o‘chiq (Admin qobig‘i) — qidir chaqirilmaydi', async () => {
    const inp = och(false);
    fireEvent.change(inp, { target: { value: 'alisher' } });
    await new Promise((r) => setTimeout(r, 350));
    expect(m.qidir).not.toHaveBeenCalled();
  });
});
