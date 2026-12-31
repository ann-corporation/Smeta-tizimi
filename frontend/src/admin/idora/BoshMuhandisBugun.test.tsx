// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sinovUlagichOrnat } from '../../umumiy/ui/Tasdiq';
import type { QarorKartasi } from '../../lib/idora/texnik-navbat';

const kont = vi.hoisted(() => ({ k: { globalRejim: false, superadmin: false, joriy: { id: 7, rol: 'bosh_muhandis' } as { id: number; rol: string } | null } }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => kont.k }));
import BoshMuhandisBugun from './BoshMuhandisBugun';

const karta = (o: Partial<QarorKartasi>): QarorKartasi => ({ tur: 'f2', manba_jadval: 't2_akt', manba_id: 5, obyekt_id: 3, obyekt_nom: 'Sinov bino', sarlavha: 'F-2 № 12', kimdan: null, muddat: null, kun: 4, kechikkan: false, meniki: true, holat: 'f2_yakunlash', kim: null, soni: 1, meta: {}, bildirishnoma_idlar: [], ...o });
const NAVBAT = { ok: true, jami: 4, kechikkan: 1, kuzatuv: 1, boshqa: 2, toliq: true, tanlangan: 5,
  turlar: [{ tur: 'aosr', soni: 1, kechikkan: 0, kuzatuv: 0 }, { tur: 'chizma', soni: 1, kechikkan: 0, kuzatuv: 0 }, { tur: 'f2', soni: 1, kechikkan: 0, kuzatuv: 0 }, { tur: 'predpisaniya', soni: 1, kechikkan: 1, kuzatuv: 0 }, { tur: 'zamena', soni: 0, kechikkan: 0, kuzatuv: 1 }],
  qatorlar: [
    karta({ tur: 'predpisaniya', manba_jadval: 't2_tomon_murojaat', manba_id: 11, sarlavha: 'Himoya qatlami', holat: 'javob', muddat: '2026-12-01', kechikkan: true, kimdan: 'Sinov nazorat', bildirishnoma_idlar: [8] }),
    karta({}),
    karta({ tur: 'aosr', manba_jadval: 't2_nazorat_ichki_sorov', manba_id: 21, sarlavha: 'АОСР 5: Qolip', holat: 'ichki_nazorat', meta: { resurs: 'aosr', hujjat_id: 77 } }),
    karta({ tur: 'chizma', manba_jadval: 't2_chizma_taklif', manba_id: 31, sarlavha: 'КЖ-12 rev. 1', holat: 'chizma_taklif', soni: 2, meta: { varaq: 'КЖ-12' } }),
    karta({ tur: 'zamena', manba_jadval: 't2_smeta_ozgarish', manba_id: 41, sarlavha: '#41: chiqarildi', holat: 'ozgarish_tasdiq', meniki: false, kim: 'rahbar', meta: { ozgarish_tur: 'olib_tashlash' } }),
  ] };
type Soro = { url: string; body: Record<string, unknown> | null };
let soro: Soro[]; let javob: (s: Soro) => { b: unknown; s?: number };
beforeEach(() => {
  soro = []; kont.k.joriy = { id: 7, rol: 'bosh_muhandis' };
  javob = (s) => (s.url.startsWith('/api/kutilmoqda') ? { b: NAVBAT } : s.body?.soro === 'f2_portfel_summa_v1' ? { b: { ok: true, natija: { ok: true, aktlar: [{ id: 5, paket: { qqs_bilan: 134.4, qqs: 14.4, ustamali: 120, ustamasiz: 100 } }] } } } : { b: { ok: true, natija: { ok: true } } });
  vi.stubGlobal('fetch', vi.fn(async (u: string, o?: { body?: string }) => { const s = { url: String(u), body: o?.body ? JSON.parse(o.body) : null }; soro.push(s); const r = javob(s); return Response.json(r.b, { status: r.s ?? 200 }); }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); sinovUlagichOrnat(null); });
const Joy = () => <div data-testid="joy">{useLocation().pathname + useLocation().search}</div>;
const och = () => render(<MemoryRouter initialEntries={['/admin/bugun']}><Routes><Route path="/admin/bugun" element={<BoshMuhandisBugun />} /><Route path="*" element={<Joy />} /></Routes></MemoryRouter>);
const navbatSorovlari = () => soro.filter((s) => s.url.startsWith('/api/kutilmoqda'));

describe('Bosh muhandis: texnik qarorlar', () => {
  it('birinchi satr nechta qaror va nechtasi kechikkanini aytadi; tartib serverniki; birovning navbati alohida', async () => {
    och();
    expect((await screen.findByTestId('qaror-xulosa')).textContent).toBe('4 ta qaror sizni kutyapti, 1 tasi kechikkan');
    expect(navbatSorovlari().map((s) => s.url)).toEqual(['/api/kutilmoqda?kompaniya_id=7&korinish=texnik&limit=50']);
    const royxat = within(screen.getByTestId('qaror-royxat')).getAllByTestId('qaror-karta');
    expect(royxat.map((x) => x.getAttribute('data-tur'))).toEqual(['predpisaniya', 'f2', 'aosr', 'chizma']);
    expect(royxat[0].textContent).toContain('Muddati o‘tgan: 2026-12-01');
    expect(royxat[1].textContent).toContain('4 kundan beri kutyapti'); // muddatsiz ish «kechikkan» emas
    const boshqa = screen.getByTestId('qaror-boshqaniki');
    expect(boshqa.textContent).toContain('Boshqa odam hal qiladi: 1 ta'); expect(boshqa.textContent).toContain('Qarorni rahbar chiqaradi');
  });

  it('har karta qaror joyiga to‘g‘ridan olib boradi', async () => {
    och(); await screen.findByTestId('qaror-royxat');
    const yol = screen.getAllByTestId('qaror-karta').map((x) => within(x).getAllByRole('link', { hidden: true })[0].getAttribute('href'));
    expect(yol).toEqual(['/admin/murojaatlar?id=11', '/admin/f2-tarix?obyekt=3&akt=5', '/admin/aosr?obyekt=3', `/admin/chizmalar?taklif=1&varaq=${encodeURIComponent('КЖ-12')}`, '/admin/holat?obyekt=3&panel=istisno']);
    fireEvent.click(screen.getByText('Himoya qatlami'));
    expect((await screen.findByTestId('joy')).textContent).toBe('/admin/murojaatlar?id=11');
    await waitFor(() => expect(soro.some((s) => s.body?.amal === 'bildirishnoma_oqildi')).toBe(true));
  });

  it('F-2 summasi QQS siz, ustamali va ustamasiz; olinmasa 0 emas', async () => {
    och();
    expect((await screen.findByText(/QQS siz/)).textContent).toMatch(/Ustamali: 120,00 · Ustamasiz: 100,00/);
    cleanup(); javob = (s) => (s.url.startsWith('/api/kutilmoqda') ? { b: NAVBAT } : { b: { ok: false, error: 'x' }, s: 500 });
    och(); expect((await screen.findByText('Summa olinmadi: F-2 sahifasida ko‘ring')).textContent).not.toMatch(/\d,\d/);
  });

  it('tur filtri serverdan so‘raladi, umumiy son o‘zgarmaydi', async () => {
    och(); fireEvent.click(await screen.findByRole('button', { name: /^Predpisaniya/ }));
    await waitFor(() => expect(navbatSorovlari().at(-1)!.url).toBe('/api/kutilmoqda?kompaniya_id=7&korinish=texnik&tur=predpisaniya&limit=50'));
    expect(screen.getByRole('button', { name: /^Predpisaniya/ }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByRole('button', { name: /^Smeta o‘zgarishi/ })).toBeNull(); // sizni kutmayotgan tur filtrda yo'q
    expect(screen.getByTestId('qaror-xulosa').textContent).toContain('4 ta');
  });

  it('ichki nazorat shu yerda: «O‘tdi» mavjud buyruq bilan; «Tuzatilsin» sababsiz ketmaydi', async () => {
    och(); fireEvent.click(await screen.findByRole('button', { name: 'O‘tdi' }));
    await waitFor(() => expect(soro.find((s) => s.body?.amal === 'ichki_qaror')?.body).toMatchObject({ kompaniya_id: 7, resurs: 'aosr', manba_id: 77, qaror: 'qabul' }));
    await waitFor(() => expect(navbatSorovlari()).toHaveLength(2)); // ro'yxat yangilanadi
    const oldin = soro.length;
    sinovUlagichOrnat({ matn: () => '' }); fireEvent.click(await screen.findByRole('button', { name: 'Tuzatilsin' }));
    await new Promise((r) => setTimeout(r, 0)); expect(soro).toHaveLength(oldin);
    sinovUlagichOrnat({ matn: () => 'o‘lcham xato' }); fireEvent.click(screen.getByRole('button', { name: 'Tuzatilsin' }));
    await waitFor(() => expect(soro.filter((s) => s.body?.amal === 'ichki_qaror').at(-1)?.body).toMatchObject({ qaror: 'tuzatish', izoh: 'o‘lcham xato' }));
  });

  it('bo‘sh navbat, server to‘liq sanamagani, sahifalash', async () => {
    javob = () => ({ b: { ...NAVBAT, jami: 0, kechikkan: 0, kuzatuv: 0, boshqa: 0, tanlangan: 0, turlar: [], qatorlar: [] } });
    och(); expect((await screen.findByTestId('qaror-xulosa')).textContent).toBe('Hozircha sizni kutayotgan qaror yo‘q');
    expect(screen.queryByTestId('qaror-filtr')).toBeNull(); cleanup();
    javob = (s) => (s.url.includes('offset=1') ? { b: { ...NAVBAT, jami: 120, toliq: false, tanlangan: 2, qatorlar: [karta({ manba_id: 6, sarlavha: 'Ikkinchi' })] } } : { b: { ...NAVBAT, jami: 120, toliq: false, tanlangan: 2, qatorlar: [karta({})] } });
    och(); expect((await screen.findByTestId('qaror-xulosa')).textContent).toContain('120+ ta');
    fireEvent.click(screen.getByRole('button', { name: 'Yana ko‘rsatish' }));
    expect(await screen.findByText('Ikkinchi')).toBeTruthy(); expect(screen.getByText('F-2 № 12')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Yana ko‘rsatish' })).toBeNull();
  });

  it('xato va buzuq javobda oq ekran emas: qayta urinish va eski navbatga yo‘l', async () => {
    javob = () => ({ b: { ok: false, code: 'SERVER_YANGILANMAGAN', error: 'Bu navbat serverda hali yoqilmagan' }, s: 503 });
    och(); const a = await screen.findByRole('alert');
    expect(a.textContent).toContain('Bu navbat serverda hali yoqilmagan'); expect(within(a).getByRole('link').getAttribute('href')).toBe('/admin/kutilmoqda');
    javob = () => ({ b: { ok: true } }); fireEvent.click(within(a).getByRole('button', { name: 'Qayta urinish' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Server javobi tushunarsiz'));
    javob = () => ({ b: NAVBAT }); fireEvent.click(screen.getByRole('button', { name: 'Qayta urinish' }));
    expect(await screen.findByTestId('qaror-xulosa')).toBeTruthy(); expect(screen.queryByRole('alert')).toBeNull();
  });

  it('kompaniya tanlanmagan: so‘rov ketmaydi', () => { kont.k.joriy = null; och(); expect(screen.getByText('Avval kompaniyani tanlang')).toBeTruthy(); expect(soro).toHaveLength(0); });
});
