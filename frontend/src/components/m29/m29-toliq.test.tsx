import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { M29Kirish } from '../../lib/m29';

const M = vi.hoisted(() => ({ kirish: vi.fn(), izi: vi.fn(), token: vi.fn(), yukla: vi.fn() }));
vi.mock('../../lib/oylik-hujjat/m29', () => ({ m29KirishOl: M.kirish }));
vi.mock('../../api/t2-m29', async (orig) => ({ ...(await orig<typeof import('../../api/t2-m29')>()), m29IziOl: M.izi }));
vi.mock('../../lib/token-hujjat', () => ({ hujjatTokenBilan: M.token }));
vi.mock('../../lib/construction-document-control/export/download-helper', () => ({ downloadBlob: M.yukla }));
vi.mock('../../umumiy/ui/SummaJuft', () => ({ SummaJuft: (p: { ustamasiz?: number | null }) => <span>{`summa ${p.ustamasiz}`}</span> }));
vi.mock('../../umumiy/ui/TokenNarx', () => ({ TokenNarx: () => null }));

import { m29Hisobla } from '../../lib/m29';
import { M29Korinish } from './M29Korinish';
import { M29Kompaniya } from './M29Kompaniya';

const kirish = (chiqim: number | null, sabab = true): M29Kirish => ({
  smeta: [{ id: 1, ota_id: null, tur: 'bl', kod: 'E1', nom: 'Poydevor', birlik: 'м3', hajm: 10, narx: null, kat: null }, { id: 2, ota_id: 1, tur: 'mat', kod: null, nom: 'Цемент', birlik: 'т', hajm: 20, narx: 100, norma: 2, kat: 'МАТ' }],
  f2: [{ qator_id: 1, oy: '2026-09-01', hajm: 5, akt_holat: 'tasdiqlangan', akt_id: 7 }],
  sklad: [{ operatsiya: 'prixod', sana: '2026-08-01', nomi: 'Цемент', birligi: 'т', obyomi: 40 }, ...(chiqim == null ? [] : [{ operatsiya: 'rasxod', sana: '2026-09-10', nomi: 'Цемент', birligi: 'т', obyomi: chiqim }])],
  sabablar: sabab ? [{ manba: 'pto', davr: '2026-09', sana: '2026-09-28', nomi: 'Цемент', birligi: 'т', sabab: 'Qayta quyildi' }] : [], kochirish: [],
});
beforeEach(() => { for (const f of Object.values(M)) f.mockReset(); });
afterEach(cleanup);

describe('M29Korinish — sabab, balans, ishlar', () => {
  it('jadvalda og‘ish sababi (kim, qachon); balans oynasida boshi/chiqim/oxiri', () => {
    render(<M29Korinish natija={m29Hisobla(kirish(13), '2026-09')} obyektId={7} />);
    expect(screen.getByText('Qayta quyildi').textContent).toMatch(/PTO · 28\.09\.2026/);
    fireEvent.click(screen.getByRole('tab', { name: 'Ombor balansi' }));
    const q = within(screen.getByTestId('m29-balans')).getAllByRole('row')[1];
    expect(q.textContent?.replace(/\s/g, '')).toMatch(/Цементт400013027/); // boshi 40, kirim 0, keldi 0, chiqim 13, berildi 0, oxiri 27
  });
  it('norma qisman noma’lum: «10 + noma’lum», ortiqcha deyilmaydi', () => {
    const k = kirish(13, false);
    k.smeta = [...k.smeta, { id: 3, ota_id: null, tur: 'bl', kod: 'E2', nom: 'Devor', birlik: 'м3', hajm: 10, narx: null, kat: null }, { id: 4, ota_id: 3, tur: 'mat', kod: null, nom: 'Цемент', birlik: 'т', hajm: null, narx: 100, norma: null, kat: 'МАТ' }] as never;
    k.f2 = [...k.f2, { qator_id: 3, oy: '2026-09-01', hajm: 5, akt_holat: 'tasdiqlangan', akt_id: 7 }] as never;
    render(<M29Korinish natija={m29Hisobla(k, '2026-09')} obyektId={7} />);
    expect(document.body.textContent).toMatch(/10 \+ noma’lum/); expect(document.body.textContent).toMatch(/normadan oshgan0.*norma noma’lum1/);
    expect(document.body.textContent).not.toMatch(/Ortiqcha sarf \(normadan ko‘p\)summa 0/); // yagona material noma'lum: 0 emas
    expect(screen.queryByText('sabab yozilmagan')).toBeNull();
  });
  it('sababsiz ortiqcha — belgisi bor', () => {
    render(<M29Korinish natija={m29Hisobla(kirish(13, false), '2026-09')} obyektId={7} />);
    expect(screen.getByText('sabab yozilmagan')).toBeTruthy();
  });
  it('faqat kirim — sklad bo‘sh holati: tejash ko‘rsatilmaydi', () => {
    render(<M29Korinish natija={m29Hisobla(kirish(null), '2026-09')} obyektId={7} />);
    expect(screen.getByTestId('m29-sklad-bosh')).toBeTruthy(); expect(screen.queryByText('Tejash (normadan kam)')).toBeNull();
  });
  it('ishlar oynasi izni faqat ochilganda o‘qiydi; taqsimlanmagan — «noma’lum»', async () => {
    M.izi.mockResolvedValue({ ok: true, natija: { jami: {}, chiqimlar: [{ sklad_harakat_id: 1, sana: '2026-09-10', nomi: 'Цемент', birligi: 'т', miqdor: 13, manba: 'm29', m29_hujjat_id: 1,
      qatorlar: [{ qator_id: 2, kod: null, nom: 'Цемент', birlik: 'т', ish_qator_id: 1, ish_kod: 'E1', ish_nom: 'Poydevor', miqdor: null, usul: 'taqsimlanmagan' }] }] } });
    render(<M29Korinish natija={m29Hisobla(kirish(13), '2026-09')} obyektId={7} kompaniyaId={1} />);
    expect(M.izi).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('tab', { name: 'Ishlar bo‘yicha' }));
    const oyna = await screen.findByTestId('m29-ishlar');
    expect(within(oyna).getByText('Poydevor')).toBeTruthy(); expect(within(oyna).getAllByText('noma’lum')).toHaveLength(2);
  });
});

describe('M29Kompaniya', () => {
  const obyektlar = [{ id: 7, nom: 'Obyekt A' }, { id: 8, nom: 'Obyekt B' }] as never;
  const y = (k: M29Kirish) => ({ kirish: k, ogoh: '', oylar: ['2026-09'], davrlar: [{ davr: '2026-09', spisaniya: 'pto_kutmoqda', bajarildi: false }] });
  it('ochilganda hech narsa o‘qilmaydi; tugma — obyektma-obyekt; bittasi yiqilsa qolgani hisoblanadi; obyektga o‘tish', async () => {
    let faol = 0, engKop = 0;
    M.kirish.mockImplementation(async (id: number) => { faol++; engKop = Math.max(engKop, faol); await new Promise((r) => setTimeout(r, 5)); faol--; if (id === 7) throw new Error('F2 o‘qilmadi'); return y(kirish(13, false)); });
    const ochildi = vi.fn();
    render(<M29Kompaniya kompaniyaId={1} kompaniyaNomi="Firma" obyektlar={obyektlar} boshOy="2026-09" onOch={ochildi} />);
    expect(M.kirish).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Hamma obyektni hisoblash' }));
    await screen.findByText('1 / 2 obyekt hisoblandi');
    expect(M.kirish.mock.calls).toEqual([[7, { kompaniyaId: 1 }], [8, { kompaniyaId: 1 }]]); expect(engKop).toBe(1);
    expect(screen.getByText('F2 o‘qilmadi')).toBeTruthy();
    expect(screen.getByText('summa 300')).toBeTruthy(); // (13 − 10) × 100
    expect(screen.getByText('Spisaniya: PTO tekshiruvida')).toBeTruthy(); expect(screen.getByText('1 ta ortiqcha sarfda sabab yozilmagan')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ochish' }));
    expect(ochildi).toHaveBeenCalledWith(8, '2026-09');
    // Oy almashsa qayta o'qilmaydi; ma'lumot yo'q oy — 0 emas.
    fireEvent.change(screen.getByLabelText('Oy', { selector: 'input' }), { target: { value: '2026-07' } });
    expect(await screen.findByText('bu oyda ma’lumot yo‘q')).toBeTruthy(); expect(M.kirish).toHaveBeenCalledTimes(2);
  });
  it('Excel — mavjud «M-29» token kaliti bilan', async () => {
    M.kirish.mockResolvedValue(y(kirish(13))); M.token.mockImplementation(async (_p: unknown, f: () => void) => { f(); return { ok: true, xabar: '' }; });
    render(<M29Kompaniya kompaniyaId={1} kompaniyaNomi="Firma" obyektlar={obyektlar} boshOy="2026-09" onOch={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Hamma obyektni hisoblash' }));
    await screen.findByText('2 / 2 obyekt hisoblandi');
    fireEvent.click(screen.getByRole('button', { name: 'Excel svod' }));
    await waitFor(() => expect(M.yukla).toHaveBeenCalled());
    expect(M.token.mock.calls[0][0]).toMatchObject({ kompaniyaId: 1, hujjat: 'M-29' });
    // Tayyorlanayotganda ikkinchi bosish ikkinchi to'lov so'rovini ochmaydi; tugagach (xato bo'lsa ham) tugma yana ochiladi
    let tugat: (x: unknown) => void = () => {}; M.token.mockReset(); M.token.mockImplementation(() => new Promise((_, rad) => { tugat = rad; }));
    const b = screen.getByRole('button', { name: 'Excel svod' }) as HTMLButtonElement; await waitFor(() => expect(b.disabled).toBe(false));
    fireEvent.click(b); fireEvent.click(b); expect(M.token).toHaveBeenCalledTimes(1); expect(b.disabled).toBe(true); tugat(new Error('uzildi')); await waitFor(() => expect(b.disabled).toBe(false));
  });
});
