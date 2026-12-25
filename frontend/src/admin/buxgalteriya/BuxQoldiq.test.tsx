import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  buxOsvOl: vi.fn(), buxJurnalOl: vi.fn(), buxTolovOl: vi.fn(), buxNdsOl: vi.fn(), buxHolatOl: vi.fn(), buxKontragentOl: vi.fn(), buxAvto: vi.fn(),
}));
vi.mock('../../api/t2-bux-hisob', async (asl) => ({ ...(await asl<Record<string, unknown>>()), ...api }));
vi.mock('../../test02/KompaniyaTanlov', () => ({ useKompaniya: () => ({ joriy: { id: 1, nom: 'Sinov Pudratchi' } }) }));
vi.mock('./EsfHolat', () => ({ EsfHolat: () => null }));

import { bankMosligi, takrorJuftlar, tekshiruvBandlari } from '../../lib/buxgalteriya/tekshiruv';
import { shartnomaKontragenti } from '../../lib/buxgalteriya/kontragent';
import type { BuxOsv, BuxProvodka, BuxShartnoma, BuxTolovRoyxat } from '../../api/t2-bux-hisob';
import type { LiniyaShartnoma } from '../../api/t2-shartnoma-liniya';
import { TekshiruvOldi } from './TekshiruvOldi';
import { Nds } from './Nds';
import { BankOgoh } from './BankMosligi';
import { Buxgalteriya } from '../sahifalar/Buxgalteriya';

const davr = { dan: '2026-12-01', gacha: '2026-12-31' };
const p = (id: number, x: Partial<BuxProvodka> = {}) => ({
  id, sana: '2026-12-03', dt: '5110', kt: '4010', summa: 1000, kontragent_id: null, shartnoma_id: 2, manba_tur: 'tolov', manba_id: id, tur: 'avto',
  storno_id: null, hujjat: null, izoh: null, ...x,
}) as BuxProvodka;
const qolda = (id: number, x: Partial<BuxProvodka> = {}) => p(id, { kt: '6310', manba_tur: 'qolda', manba_id: null, tur: 'qolda', ...x });
const osv = (dt: number) => ({ ok: true, jami_dt: dt, jami_kt: dt, qatorlar: [{ kod: '5110', tur: 'aktiv', dt, kt: 100, yopilish: dt - 100, nom_uz: 'Bank' }] }) as unknown as BuxOsv;
const tolov = (kirim: number) => ({ ok: true, limit: 500, shartnomalar: [], tolovlar: [
  { id: 1, summa: kirim, yonalish: 'kirim', tur: 'avans', provodkada: true }, { id: 2, summa: 100, yonalish: 'chiqim', tur: 'tolov', provodkada: true },
] }) as unknown as BuxTolovRoyxat;

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe('ehtimoliy takror', () => {
  it('avtomat va qo‘lda yozilgan bir xil avans juft bo‘ladi (±1 kun)', () => {
    expect(takrorJuftlar([p(1), qolda(2, { sana: '2026-12-04' })]).map(([a, b]) => [a.id, b.id])).toEqual([[1, 2]]);
  });
  it('boshqa sana, boshqa kontragent, ikkalasi avtomat yoki storno — juft emas', () => {
    expect(takrorJuftlar([p(1), qolda(2, { sana: '2026-12-09' })])).toEqual([]);
    expect(takrorJuftlar([p(1, { kontragent_id: 5 }), qolda(2, { kontragent_id: 6 })])).toEqual([]);
    expect(takrorJuftlar([p(1), p(2)])).toEqual([]);
    expect(takrorJuftlar([p(1), qolda(2), p(3, { tur: 'storno', storno_id: 2 })])).toEqual([]);
  });
  it('bir xil hujjat raqami — sana uzoq bo‘lsa ham', () => {
    expect(takrorJuftlar([p(1, { hujjat: '15' }), qolda(2, { sana: '2026-12-20', izoh: 'x; Hujjat № 15' })])).toHaveLength(1);
  });
  it('takror bor bo‘lsa «manfiy emas» yashil emas', () => {
    const b = tekshiruvBandlari(osv(2100), [p(1), qolda(2)], 2);
    expect(b.find((x) => x.id === 'takror')?.holat).toBe('farq');
    expect(b.find((x) => x.id === 'manfiy_pul')?.holat).toBe('nomalum');
  });
});

describe('bank va to‘lovlar', () => {
  it('farq ikki raqam bilan; mos bo‘lsa mos; o‘qilmasa nomalum', () => {
    expect(bankMosligi(osv(2100), tolov(1000))).toMatchObject({ holat: 'farq', kitob: 2000, reestr: 900, farq: 1100 });
    expect(bankMosligi(osv(1000), tolov(1000)).holat).toBe('mos');
    expect(bankMosligi(osv(1000), null).holat).toBe('nomalum');
    expect(bankMosligi(osv(1000), { ...tolov(1), limit: 2 }).holat).toBe('nomalum');
  });
  it('ogohlantirish faqat farqda chiqadi', async () => {
    api.buxOsvOl.mockResolvedValue({ ok: true, natija: osv(2100) });
    api.buxTolovOl.mockResolvedValue({ ok: true, natija: tolov(1000) });
    render(<BankOgoh kid={1} davr={davr} versiya={0} />);
    expect((await screen.findByTestId('bank-farq')).textContent).toMatch(/mos emas/);
  });
  it('server {ok:true} bersa — ogohlantirish ham, yashil ham yo‘q', async () => {
    api.buxOsvOl.mockResolvedValue({ ok: true, natija: {} });
    api.buxTolovOl.mockResolvedValue({ ok: true, natija: {} });
    const { container } = render(<BankOgoh kid={1} davr={davr} versiya={0} />);
    await waitFor(() => expect(api.buxTolovOl).toHaveBeenCalled());
    expect(container.textContent).toBe('');
  });
  it('panel takrorni ikkala yozuv bilan va bank farqini ko‘rsatadi', async () => {
    api.buxOsvOl.mockResolvedValue({ ok: true, natija: osv(2100) });
    api.buxJurnalOl.mockResolvedValue({ ok: true, natija: { qatorlar: [p(164), qolda(165)], jami: 2, limit: 500 } });
    api.buxTolovOl.mockResolvedValue({ ok: true, natija: tolov(1000) });
    const och = vi.fn();
    render(<MemoryRouter><TekshiruvOldi kid={1} davr={davr} versiya={0} onOch={och} /></MemoryRouter>);
    expect(await screen.findAllByTestId('takror-yozuv')).toHaveLength(2);
    expect(screen.getByTestId('bank-farq')).toBeTruthy();
  });
});

describe('QQS reyestri', () => {
  const q = (nds: number) => ({ sana: '2026-12-03', hujjat: '1', manba_tur: 'ombor_kirim', manba_id: 1, kontragent: null, inn: null, shartnoma_raqam: null, asos: 100, nds, jami: 100 + nds });
  it('F-3 yo‘q va QQS ajratilmagan — 0 emas, sabab', async () => {
    api.buxNdsOl.mockResolvedValue({ ok: true, natija: { sotuv: [], xarid: [q(0)] } });
    render(<Nds kid={1} davr={davr} versiya={0} />);
    await waitFor(() => expect(screen.getAllByTestId('qqs-yoq').map((e) => e.textContent).join(' ')).toMatch(/F-3.*ajratilmagan.*bir tomoni/s));
  });
  it('{ok:true} — reyestr o‘qilmadi', async () => {
    api.buxNdsOl.mockResolvedValue({ ok: true, natija: {} });
    render(<Nds kid={1} davr={davr} versiya={0} />);
    await waitFor(() => expect(screen.getAllByTestId('qqs-yoq')).toHaveLength(3));
  });
});

describe('qo‘lda provodka: kontragent', () => {
  const s = (x: Partial<BuxShartnoma>) => ({ id: 2, raqam: '2', nom: null, asosiy: false, kontragent_id: null, kontragent: null, inn: null, ...x }) as BuxShartnoma;
  const liniya = { tomonlar: [{ rol: 'Bosh pudratchi', nom: 'Sinov Pudratchi', inn: null, kontragent_id: 9 }, { rol: 'Subpudratchi', nom: '«Sub» MChJ', inn: null }] } as unknown as LiniyaShartnoma;
  it('o‘z kompaniyamiz olinmaydi; tomon nomi daftardan topiladi', () => {
    expect(shartnomaKontragenti(s({ kontragent_id: 9, kontragent: 'Sinov Pudratchi' }), liniya, [{ id: 4, nom: 'Sub MChJ' }], 1, 'Sinov Pudratchi')).toBe(4);
    expect(shartnomaKontragenti(s({}), liniya, [], 1, 'Sinov Pudratchi')).toBeNull();
    expect(shartnomaKontragenti(s({ kontragent_id: 7, kontragent: 'B' }), undefined, [], 1, 'Sinov Pudratchi')).toBe(7);
  });
});

describe('bo‘lim manzilda saqlanadi', () => {
  let joy = '';
  let orqaga: () => void = () => undefined;
  function Kuzat() { joy = useLocation().search; const n = useNavigate(); orqaga = () => void n(-1); return null; }
  it('jurnalga o‘tib «Orqaga» — oldingi bo‘lim; havola bilan ochilsa o‘sha bo‘lim', async () => {
    api.buxHolatOl.mockResolvedValue({ ok: true, natija: { ok: true, boshlangan: true, hisoblar: [], moslik: [], davrlar: [], provodka_soni: 0, oxirgi_sana: null } });
    api.buxAvto.mockResolvedValue({ ok: true, yangi: 0, storno: 0 });
    api.buxKontragentOl.mockResolvedValue({ ok: true, natija: { qatorlar: [], hujjatlar: null } });
    api.buxOsvOl.mockResolvedValue({ ok: true, natija: { qatorlar: [], jami_dt: 0, jami_kt: 0 } });
    api.buxTolovOl.mockResolvedValue({ ok: true, natija: { tolovlar: [], shartnomalar: [], limit: 500 } });
    render(<MemoryRouter initialEntries={['/q/a/buxgalteriya?tab=osv']}><Buxgalteriya /><Kuzat /></MemoryRouter>);
    expect((await screen.findByRole('tab', { name: 'Oborot-saldo' })).getAttribute('aria-selected')).toBe('true');
    fireEvent.click(screen.getByRole('tab', { name: 'Kontragent bilan hisob-kitob' }));
    expect(joy).toContain('tab=hisobkitob');
    orqaga();
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Oborot-saldo' }).getAttribute('aria-selected')).toBe('true'));
  });
});
