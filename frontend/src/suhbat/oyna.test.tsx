/** Suhbat oynasi: eski server (sozlamalarsiz), `{ok:true}` dan boshqa narsa bermagan server, aloqa uzilishi, ruxsat etilgan amallar. */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SuhbatlarSahifa from './SuhbatlarSahifa';

const S = 'g-11111111-1111-4111-8111-111111111111';
const xabar = (seq: number, muallif: number, matn: string, o = {}) => ({ suhbat: S, seq, klient_id: `k${seq}`, muallif, vaqt: Date.now() - 60_000, turi: 'matn', matn, javob_seq: null, tahrirlandi: null, ochirildi: false, ...o });
type Soz = Record<string, unknown>;
let javoblar: Record<string, (b: Soz) => unknown>; let sorovlar: Soz[]; let uzildi: boolean; let sokets: { yop(): void }[];
const asos = (kengaytma: boolean): typeof javoblar => ({
  royxat: () => ({ ok: true, men: 1, profillar: { 1: { id: 1, ism: 'Sinov Bir', username: 'bir1' }, 2: { id: 2, ism: 'Sinov Ikki', username: 'ikki2' } }, ...(kengaytma ? { sozlamalar: {} } : {}),
    royxat: [{ suhbat: S, turi: 'guruh', nom: 'Sinov guruh', kompaniya_id: 7, hamroh: null, oxirgi_seq: 2, oxirgi_vaqt: Date.now(), oxirgi_muallif: 1, oxirgi_korinish: 'men', oqilgan: 2, oqilmagan: 0 }] }),
  tarix: () => ({ ok: true, yana: false, xabarlar: [xabar(1, 2, 'Begona gap'), xabar(2, 1, 'Mening gapim')] }),
  info: () => ({ ok: true, profillar: {}, info: { id: S, turi: 'guruh', nom: 'Sinov guruh', kompaniya_id: 7, azolar: [{ u: 1, rol: 'azo' }, { u: 2, rol: 'egasi' }] } }),
});
class Ws {
  static OPEN = 1; readyState = 0; onopen?: () => void; onmessage?: unknown; onclose?: () => void;
  constructor() { sokets.push({ yop: () => { this.readyState = 3; this.onclose?.(); } }); setTimeout(() => { if (!uzildi) { this.readyState = 1; this.onopen?.(); } }); }
  send() { /* javob bermaydi: HTTP yo'lini sinaymiz */ } close() { this.readyState = 3; this.onclose?.(); }
}
beforeEach(() => {
  localStorage.clear(); sorovlar = []; uzildi = false; sokets = [];
  vi.stubGlobal('WebSocket', Ws);
  vi.stubGlobal('fetch', async (_u: string, i: { body: string }) => { if (uzildi) throw new TypeError('tarmoq'); const b = JSON.parse(i.body) as Soz; sorovlar.push(b); return Response.json(javoblar[String(b.amal)]?.(b) ?? { ok: true }); });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const och = async (yol = `/?s=${S}`) => { render(<MemoryRouter initialEntries={[yol]}><SuhbatlarSahifa /></MemoryRouter>); if (yol !== '/') await screen.findByTestId('xabar-maydoni'); };

describe('suhbat oynasi', () => {
  it('eski server: yozish va javob ishlaydi, yangi tugmalar chiqmaydi', async () => {
    javoblar = asos(false); await och();
    fireEvent.contextMenu(await screen.findByText('Mening gapim'));
    expect(screen.getAllByRole('menuitem').map(e => e.textContent)).toEqual(['Javob berish', 'Matnni nusxalash']);
    expect(screen.queryByTestId('biriktirish')).toBeNull(); expect(screen.queryByLabelText('Suhbat ichida qidirish')).toBeNull();
  });
  it('yangi server: o\'zinikini tahrirlash/o\'chirish bor, birovnikini oddiy a\'zo o\'chira olmaydi', async () => {
    javoblar = asos(true); await och();
    fireEvent.contextMenu(await screen.findByText('Mening gapim'));
    expect(screen.getAllByRole('menuitem').map(e => e.textContent)).toEqual(['Javob berish', 'Matnni nusxalash', 'Tahrirlash', 'Uzatish', 'O‘chirish']);
    fireEvent.keyDown(document.body, { key: 'Escape' }); expect(screen.queryByRole('menu')).toBeNull(); expect(screen.getByTestId('suhbat-oynasi')).toBeTruthy();
    fireEvent.contextMenu(screen.getByText('Begona gap'));
    expect(screen.getAllByRole('menuitem').map(e => e.textContent)).toEqual(['Javob berish', 'Matnni nusxalash', 'Uzatish']);
  });
  it('aloqa uzilib qayta ulanish yiqilsa ham suhbat ekranda qoladi va yozilgani saqlanadi', async () => {
    javoblar = asos(true); await och(); await screen.findByText('Begona gap');
    uzildi = true; await act(async () => { sokets.forEach(s => s.yop()); document.dispatchEvent(new Event('visibilitychange')); await new Promise(r => setTimeout(r, 30)); });
    const m = screen.getByTestId('xabar-maydoni'); fireEvent.change(m, { target: { value: 'Oflayn gap' } }); fireEvent.keyDown(m, { key: 'Enter' });
    expect(await screen.findByTestId('navbat-xabar')).toBeTruthy(); expect(screen.getByText('Begona gap')).toBeTruthy();
    await waitFor(() => expect(localStorage.getItem('suhbat-navbat:1')).toContain('Oflayn gap'));
  });
  it('server faqat {ok:true} qaytarsa sahifa yiqilmaydi', async () => {
    javoblar = { ...asos(true), tarix: () => ({ ok: true }), info: () => ({ ok: true }) }; await och();
    expect(await screen.findByText(/Xabarlarni yuklab bo‘lmadi/)).toBeTruthy();
  });
  it('ro\'yxatning o\'zi {ok:true} bo\'lsa — xato holati va qayta urinish', async () => { javoblar = {}; await och('/'); expect(await screen.findByText('Qayta urinish')).toBeTruthy(); });
});
