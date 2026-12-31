/** Summa huquqi yo'q xodim: server null + `summa_yashirin` beradi - ekran 0 yoki bo'sh emas, «yopiq» deydi va yozishni to'xtatadi. */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ xabarlar: vi.fn(), kafolatlar: vi.fn(), liniya: vi.fn(), saqla: vi.fn(), toast: vi.fn() }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
vi.mock('../../test02/KompaniyaTanlov', () => ({ useKompaniya: () => ({ joriy: { id: 1 } }) }));
vi.mock('../../api/t2-tomon', async (o) => ({ ...(await o<typeof import('../../api/t2-tomon')>()), tolovXabarlariOl: m.xabarlar }));
vi.mock('../../api/t2-uk-topshirish', async (o) => ({ ...(await o<typeof import('../../api/t2-uk-topshirish')>()), kafolatlarOl: m.kafolatlar }));
vi.mock('../../api/t2-shartnoma-liniya', async (o) => ({ ...(await o<typeof import('../../api/t2-shartnoma-liniya')>()), shartnomaLiniyaOl: m.liniya, shartnomaSaqlaV2: m.saqla }));

import { SUMMA_YOPIQ_XATO, type LiniyaShartnoma } from '../../api/t2-shartnoma-liniya';
import { tomonRekvizitSaqla } from '../../api/t2-shartnoma-tuzish';
import type { BitimTafsilot } from '../../lib/bitim/bitim';
import { BitimSarlavha } from '../../qobiq/bitim/BitimChat';
import { KafolatPanel } from '../bitim/KafolatPanel';
import { ShartnomaLiniya } from '../sahifalar/ShartnomaLiniya';
import { TolovXabarlariKelgan } from './TolovXabarlari';

afterEach(() => { cleanup(); vi.clearAllMocks(); });
const YOPIQ = 'Summa sizga yopiq';

describe('bitim sarlavhasi', () => {
  const b = (o: Partial<BitimTafsilot>) => ({
    id: 1, nom: 'Sinov bitim', turi: 'pudrat', turi_nom: 'Pudrat', holat: 'yangi', holat_chizigi: [], mening_rolim: 'buyurtmachi', tomonlar: [], asboblar: [], bosqichlar: {}, manba_jadval: 't2_boshqa', manba_id: 5, egasimi: true, ...o,
  }) as unknown as BitimTafsilot;
  const chiz = (o: Partial<BitimTafsilot>) => render(<MemoryRouter><BitimSarlavha b={b(o)} orqaga="/" /></MemoryRouter>);
  it('yashirin summa: yozuv chiqadi, son yo‘q', () => { chiz({ summa_qqs_siz: null, summa_yashirin: true }); expect(screen.getByTestId('bitim-summa-yopiq').textContent).toBe(YOPIQ); expect(screen.queryByTestId('bitim-summa')).toBeNull(); });
  it('huquqi bor: summa, «yopiq» yo‘q; summa umuman bo‘lmasa ikkalasi ham yo‘q', () => {
    chiz({ summa_qqs_siz: 1500 }); expect(screen.getByTestId('bitim-summa').textContent).toMatch(/1\s500/); expect(screen.queryByTestId('bitim-summa-yopiq')).toBeNull();
    cleanup(); chiz({}); expect(screen.queryByTestId('bitim-summa')).toBeNull(); expect(screen.queryByTestId('bitim-summa-yopiq')).toBeNull();
  });
});

it('kafolat ro‘yxati: yashirin summa «yopiq», boshqa ma‘lumot joyida', async () => {
  const k = { id: 1, turi: 'avans', sinf: 'kafolat', emitent_nom: 'Sinov bank', raqam: 'A-1', summa: null, summa_yashirin: true, shartnoma_id: null, shartnoma_raqam: null, obyekt_id: 1, obyekt_nom: 'Uy', predmet: null, muddat_boshi: null, muddat_tugash: '2027-05-01', holat: 'faol', izoh: null, versiya: 1, holat_hosila: 'amal', qolgan_kun: 90 };
  m.kafolatlar.mockResolvedValue({ ok: true, natija: [k, { ...k, id: 2, summa_yashirin: false }] });
  render(<KafolatPanel kompaniyaId={1} obyektId={1} />);
  const [a, b] = await screen.findAllByTestId('kafolat-qator');
  expect(a.textContent).toContain(YOPIQ); expect(a.textContent).toContain('Sinov bank'); expect(a.textContent).not.toContain('null');
  expect(b.textContent).not.toContain(YOPIQ); // kiritilmagan summa «yopiq» deb ko'rsatilmaydi
});

it('kelgan to‘lov xabari: yashirin summa «yopiq», ko‘rmagan summani tasdiqlab bo‘lmaydi', async () => {
  const x = { id: 3, aloqa_id: 1, obyekt_id: 1, obyekt_nom: 'Uy', qarshi_nom: 'Hamkor', summa: null, summa_yashirin: true, sana: '2027-01-10', hujjat_raqam: null, izoh: null, holat: 'xabar', forma3_id: null, forma3_raqam: null, kelgan: true, qaror_izoh: null, qaror_vaqti: null, yaratildi: '2027-01-10' };
  m.xabarlar.mockResolvedValue({ ok: true, natija: [x] });
  render(<TolovXabarlariKelgan kompaniyaId={1} />);
  expect(await screen.findByText(YOPIQ)).toBeTruthy();
  expect((screen.getByRole('button', { name: 'Tasdiqlash' }) as HTMLButtonElement).disabled).toBe(true);
  cleanup();
  m.xabarlar.mockResolvedValue({ ok: true, natija: [{ ...x, summa: 7000, summa_yashirin: undefined }] });
  render(<TolovXabarlariKelgan kompaniyaId={1} />);
  expect(await screen.findByText(/7\s000/)).toBeTruthy();
  expect((screen.getByRole('button', { name: 'Tasdiqlash' }) as HTMLButtonElement).disabled).toBe(false);
});

describe('shartnoma: yashirin summa ustiga bo‘sh summa yozilmaydi', () => {
  const sh = (o: Partial<LiniyaShartnoma> = {}): LiniyaShartnoma => ({ id: 10, loyiha_id: 1, raqam: '45', nom: 'Bosh pudrat', turi: null, asosiy: true, holat: 'faol', summa_bez_nds: null, nds: null, jami_nds_bilan: null, izoh: null, versiya: 3, tomonlar: [{ rol: 'Buyurtmachi', nom: 'Sinov', inn: null }], obyektlar: [100], ...o });
  const liniya = (s: LiniyaShartnoma) => ({ ok: true, natija: { loyihalar: [{ id: 1, nom: 'Loyiha A', holat: 'faol' }], shartnomalar: [s], obyektlar: [{ id: 100, nom: 'Uy 1', loyiha_id: 1, asosiy_shartnoma_id: 10 }, { id: 101, nom: 'Uy 2', loyiha_id: 1, asosiy_shartnoma_id: null }], rollar: [], turlar: [] } });
  it('ro‘yxatda «yopiq», «kiritilmagan» emas; biriktirish serverga ketmaydi va sababi aytiladi', async () => {
    m.liniya.mockResolvedValue(liniya(sh({ summa_yashirin: true })));
    render(<ShartnomaLiniya />);
    expect(await screen.findByText(YOPIQ)).toBeTruthy(); expect(screen.queryByText('summa kiritilmagan')).toBeNull();
    fireEvent.change(screen.getByLabelText('Biriktirish: Uy 2'), { target: { value: '10' } });
    await waitFor(() => expect(m.toast).toHaveBeenCalledWith(SUMMA_YOPIQ_XATO, 'danger'));
    expect(m.saqla).not.toHaveBeenCalled();
  });
  it('rekvizit saqlash: yashirin bo‘lsa rad, ochiq bo‘lsa avvalgidek', async () => {
    m.saqla.mockResolvedValue({ ok: true, id: 10, versiya: 4 });
    expect(await tomonRekvizitSaqla(1, sh({ summa_yashirin: true }), [])).toEqual({ ok: false, error: SUMMA_YOPIQ_XATO }); expect(m.saqla).not.toHaveBeenCalled();
    expect(await tomonRekvizitSaqla(1, sh({ summa_bez_nds: 100 }), sh().tomonlar)).toMatchObject({ ok: true }); expect(m.saqla).toHaveBeenCalledTimes(1);
  });
});
