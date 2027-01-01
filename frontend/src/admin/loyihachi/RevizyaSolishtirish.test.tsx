// @vitest-environment jsdom
/** Revizyalarni solishtirish oynasi: PDF/rasm yonma-yon va ustma-ust, DWG — faqat ma'lumot, xato/faylsiz/betlar soni, klaviatura. Ma'lumot sintetik. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { RevizyaKorinishi, ToplamKorinishi } from '../../api/t2-loyihachi';

const m = vi.hoisted(() => ({ pdfOch: vi.fn(), faylOl: vi.fn() }));
vi.mock('../../lib/loyihachi/chizma-pdf', () => ({ pdfOch: m.pdfOch }));
vi.mock('../../umumiy/koruvchi/manba', async (asl) => ({ ...(await asl<typeof import('../../umumiy/koruvchi/manba')>()), faylOl: m.faylOl }));
import RevizyaSolishtirish from './RevizyaSolishtirish';
import { ManbaXato } from '../../umumiy/koruvchi/manba';

const PDF = new TextEncoder().encode('%PDF-1.7 sinov');
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2]);
const chizilgan: Array<[string, number]> = [];
const hujjat = (nom: string, betlar: number) => ({ numPages: betlar, destroy: vi.fn(), getPage: async (n: number) => ({
  getViewport: ({ scale }: { scale: number }) => ({ width: 100 * scale, height: 50 * scale }),
  render: () => { chizilgan.push([nom, n]); return { promise: Promise.resolve(), cancel: () => {} }; } }) });
const rev = (id: number, revizya: number, fayl: string | null, x: Partial<RevizyaKorinishi> = {}) =>
  ({ id, revizya, holat: 'ruxsat', fayl, document_id: fayl == null ? null : id, ozgarish_izohi: null, taasir_izoh: null, ruxsat_vaqti: `2026-0${revizya + 1}-01T00:00:00Z`, ...x }) as RevizyaKorinishi;
const top = (revizyalar: RevizyaKorinishi[], x: Partial<ToplamKorinishi> = {}) =>
  ({ id: 1, bosqich: 'RD', marka: 'КЖ', varaq: '12', nom: null, obyekt_id: 1, egasi: false, egasi_nom: 'Sinov loyiha', revizyalar, ...x }) as ToplamKorinishi;
const och = (t: ToplamKorinishi, boshqa: ToplamKorinishi[] = [], onYop = vi.fn()) => { render(<RevizyaSolishtirish toplam={t} toplamlar={[t, ...boshqa]} onYop={onYop} />); return onYop; };

beforeEach(() => {
  chizilgan.length = 0;
  m.faylOl.mockReset().mockImplementation(async (f: { nom: string }) => ({ bayt: /\.png$/.test(f.nom) ? PNG : PDF, mime: '', nom: f.nom }));
  let k = 0; m.pdfOch.mockReset().mockImplementation(async () => ({ doc: hujjat(`h${++k}`, k === 1 ? 1 : 3) }));
  URL.createObjectURL = vi.fn(() => 'blob:sinov'); URL.revokeObjectURL = vi.fn();
});
afterEach(cleanup);

describe('PDF va rasm', () => {
  it('yonma-yon ikkala revizya chiziladi; fayl faqat mavjud yuklab olish manzilidan', async () => {
    och(top([rev(10, 0, 'a.pdf'), rev(11, 1, 'b.pdf')]));
    await screen.findByTestId('yonma-yon');
    await waitFor(() => expect(chizilgan.map((x) => x[1])).toEqual([1, 1]));
    expect(m.faylOl.mock.calls.map((c) => c[0].url)).toEqual([expect.stringMatching(/10$|10\D/), expect.stringMatching(/11$|11\D/)]);
    expect(new Set(m.faylOl.mock.calls.map((c) => String(c[0].url).split('?')[0].replace(/\d+$/, ''))).size).toBe(1);
  });
  it('ustma-ust: shaffoflik surgichi yuqori qatlamga ta’sir qiladi, farq rejimi', async () => {
    och(top([rev(10, 0, 'a.png'), rev(11, 1, 'b.png')]));
    fireEvent.click(await screen.findByRole('button', { name: 'Ustma-ust' }));
    const rasmlar = within(screen.getByTestId('ustma-ust')).getAllByRole('img') as HTMLImageElement[];
    expect(rasmlar.map((r) => r.style.opacity)).toEqual(['', '0.5']);
    fireEvent.change(screen.getByRole('slider'), { target: { value: '80' } });
    expect(rasmlar[1].style.opacity).toBe('0.8');
    fireEvent.click(screen.getByLabelText('Faqat farqni ko‘rsatish'));
    expect(rasmlar[1].style.mixBlendMode).toBe('difference');
    expect((screen.getByRole('slider') as HTMLInputElement).disabled).toBe(true);
  });
  it('betlar soni har xil: ogohlantirish, yo‘q bet aytiladi, bet alohida tanlanadi', async () => {
    och(top([rev(10, 0, 'a.pdf'), rev(11, 1, 'b.pdf')]));
    expect(await screen.findByText(/Betlar soni har xil: rev\. 0 — 1 bet, rev\. 1 — 3 bet/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Keyingi bet' }));
    expect(await screen.findByText('rev. 0 da 2-bet yo‘q (jami 1 bet)')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('rev. 1 beti'), { target: { value: '3' } });
    await waitFor(() => expect(chizilgan.at(-1)?.[1]).toBe(3));
  });
  it('istalgan juftlik tanlanadi; eski tomon doim pastroq revizya', async () => {
    och(top([rev(10, 0, 'a.png'), rev(11, 1, 'b.png'), rev(12, 2, 'c.png')]));
    const [eski, yangi] = screen.getAllByRole('combobox') as HTMLSelectElement[];
    expect([eski.value, yangi.value]).toEqual(['11', '12']);
    expect([...eski.options].map((o) => o.value)).toEqual(['10', '11']);
    fireEvent.change(eski, { target: { value: '10' } });
    expect([...yangi.options].map((o) => o.value)).toEqual(['11', '12']);
    fireEvent.change(yangi, { target: { value: '11' } });
    await waitFor(() => expect(screen.getByTestId('revizya-malumot').textContent).toMatch(/rev\. 0rev\. 1/));
    await screen.findByTestId('yonma-yon');
  });
});

describe('chizib bo‘lmaydigan, faylsiz va xato', () => {
  it('DWG: yuklab olinmaydi, ochiq aytiladi, ma’lumot va varaqlar farqi bor', async () => {
    const boshqa = top([rev(20, 0, 'x.dwg', { ruxsat_vaqti: '2026-01-15T00:00:00Z' })], { id: 2, varaq: '13' });
    och(top([rev(10, 0, 'a.dwg'), rev(11, 1, 'b.dwg', { ozgarish_izohi: 'o‘qlar surildi' })]), [boshqa]);
    expect(await screen.findByText(/shu yerda solishtirib bo‘lmaydi/)).toBeTruthy();
    expect(m.faylOl).not.toHaveBeenCalled();
    expect(screen.queryByTestId('yonma-yon')).toBeNull();
    expect(screen.getByTestId('revizya-malumot').textContent).toContain('o‘qlar surildi');
    const farq = screen.getByTestId('royxat-farqi').textContent!;
    expect(farq).toContain('13'); expect(farq).toContain('Yangi varaq'); expect(farq).toContain('rev. 0 → 1');
  });
  it('fayl biriktirilmagan revizya', async () => {
    och(top([rev(10, 0, null), rev(11, 1, 'b.png')]));
    expect(await screen.findByText('rev. 0: fayl biriktirilmagan')).toBeTruthy();
  });
  it('ruxsat xatosi ko‘rsatiladi, qayta urinish ishlaydi', async () => {
    m.faylOl.mockRejectedValueOnce(new ManbaXato('RUXSAT'));
    och(top([rev(10, 0, 'a.png'), rev(11, 1, 'b.png')]));
    expect((await screen.findByRole('alert')).textContent).toContain('ruxsatingiz yo‘q');
    fireEvent.click(screen.getByRole('button', { name: 'Qayta urinish' }));
    await screen.findByTestId('yonma-yon');
  });
  it('kutilmagan format (nomi pdf, ichi emas) — xato', async () => {
    m.pdfOch.mockRejectedValue(new Error('bad'));
    och(top([rev(10, 0, 'a.pdf'), rev(11, 1, 'b.pdf')]));
    expect((await screen.findAllByRole('alert'))).toHaveLength(2);
  });
});

describe('klaviatura', () => {
  it('Esc yopadi; PageDown betni almashtiradi; fokus oyna ichida', async () => {
    m.pdfOch.mockImplementation(async () => ({ doc: hujjat('h', 2) }));
    const yop = och(top([rev(10, 0, 'a.pdf'), rev(11, 1, 'b.pdf')]));
    await screen.findByTestId('yonma-yon');
    const oyna = screen.getByRole('dialog');
    expect(document.activeElement).toBe(oyna);
    fireEvent.keyDown(oyna, { key: 'PageDown' });
    expect((screen.getByLabelText('rev. 0 beti') as HTMLSelectElement).value).toBe('2');
    fireEvent.keyDown(oyna, { key: 'Escape' });
    expect(yop).toHaveBeenCalledTimes(1);
  });
});
