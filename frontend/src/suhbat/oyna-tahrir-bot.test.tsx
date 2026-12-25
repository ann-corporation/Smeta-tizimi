/** Tahrir joyida (xatoda matn yo'qolmaydi, yangi xabar ketmaydi) va xizmat boti suhbati faqat o'qiladi. */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SuhbatlarSahifa from './SuhbatlarSahifa';

type Soz = Record<string, unknown>;
const G = 'g-22222222-2222-4222-8222-222222222222';
const B = 'dm-1-9000000001';
let sorovlar: Soz[]; let tahrirJavob: () => unknown;
const xabar = (suhbat: string, seq: number, muallif: number, matn: string) => ({ suhbat, seq, klient_id: `k${seq}`, muallif, vaqt: Date.now() - 60_000, turi: 'matn', matn, javob_seq: null, tahrirlandi: null, ochirildi: false });
class Ws { static OPEN = 1; readyState = 0; send() {} close() {} }

beforeEach(() => {
  localStorage.clear(); sorovlar = [];
  vi.stubGlobal('WebSocket', Ws);
  vi.stubGlobal('fetch', async (_u: string, i: { body: string }) => {
    const b = JSON.parse(i.body) as Soz; sorovlar.push(b);
    const sid = String(b.suhbat ?? '');
    const javob: Record<string, () => unknown> = {
      royxat: () => ({ ok: true, men: 1, profillar: {}, sozlamalar: {}, royxat: [
        { suhbat: G, turi: 'guruh', nom: 'Guruh', kompaniya_id: 7, hamroh: null, oxirgi_seq: 1, oxirgi_vaqt: Date.now(), oxirgi_muallif: 1, oxirgi_korinish: 'x', oqilgan: 1, oqilmagan: 0 },
        { suhbat: B, turi: 'dm', nom: null, kompaniya_id: null, hamroh: 9000000001, oxirgi_seq: 1, oxirgi_vaqt: Date.now(), oxirgi_muallif: 9000000001, oxirgi_korinish: 'x', oqilgan: 1, oqilmagan: 0 }] }),
      tarix: () => ({ ok: true, yana: false, xabarlar: [sid === B ? xabar(B, 1, 9000000001, 'Bot xabari') : xabar(G, 1, 1, 'Eski matn')] }),
      info: () => ({ ok: true }),
      tahrir: () => tahrirJavob(),
    };
    return Response.json(javob[String(b.amal)]?.() ?? { ok: true });
  });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const och = (s: string) => render(<MemoryRouter initialEntries={[`/?s=${s}`]}><SuhbatlarSahifa /></MemoryRouter>);
const tahrirBoshla = async (matn: string) => {
  fireEvent.contextMenu(await screen.findByText('Eski matn'));
  fireEvent.click(screen.getByText('Tahrirlash'));
  const m = screen.getByTestId('xabar-maydoni') as HTMLTextAreaElement;
  await waitFor(() => expect(m.value).toBe('Eski matn'));
  fireEvent.change(m, { target: { value: matn } });
  fireEvent.keyDown(m, { key: 'Enter' });
  return m;
};

describe('suhbat tahriri', () => {
  it('server rad etsa tahrir rejimi va yozilgan matn qoladi, yuborish ketmaydi', async () => {
    tahrirJavob = () => ({ ok: false, code: 'RUXSAT_YOQ' });
    och(G);
    const m = await tahrirBoshla('Yangi matn');
    await waitFor(() => expect(sorovlar.some((s) => s.amal === 'tahrir')).toBe(true));
    await new Promise((r) => setTimeout(r, 30));
    expect(m.value).toBe('Yangi matn');
    expect(screen.getByLabelText('Saqlash')).toBeTruthy();
    expect(sorovlar.some((s) => s.amal === 'yubor')).toBe(false);
  });

  it('muvaffaqiyatda tahrir yopiladi va yangi xabar yuborilmaydi', async () => {
    tahrirJavob = () => ({ ok: true, xabar: { ...xabar(G, 1, 1, 'Yangi matn'), tahrirlandi: Date.now() } });
    och(G);
    const m = await tahrirBoshla('Yangi matn');
    await waitFor(() => expect(m.value).toBe(''));
    expect(screen.queryByLabelText('Saqlash')).toBeNull();
    expect(sorovlar.some((s) => s.amal === 'yubor')).toBe(false);
  });

  it('xizmat boti: yozish maydoni, javob va reaksiya yo‘q', async () => {
    och(B);
    fireEvent.contextMenu(await screen.findByText('Bot xabari'));
    expect(screen.queryByText('Javob berish')).toBeNull();
    expect(screen.queryByLabelText(/Reaksiya/)).toBeNull();
    expect(screen.queryByTestId('xabar-maydoni')).toBeNull();
    expect(screen.getByTestId('bot-yozilmaydi')).toBeTruthy();
  });
});
