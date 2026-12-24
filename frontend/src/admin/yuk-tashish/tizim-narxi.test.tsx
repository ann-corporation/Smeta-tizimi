import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const m = vi.hoisted(() => ({ chaqir: vi.fn(), sozlama: vi.fn(), yoz: vi.fn(), yuklarim: vi.fn(), qosh: vi.fn(), marshrut: vi.fn(), toast: vi.fn() }));
vi.mock('../../api/t2-yuk-birjasi', async (orig) => ({ ...(await orig<typeof import('../../api/t2-yuk-birjasi')>()), ybSozlama: m.sozlama, ybYoz: m.yoz, ybYuklarim: m.yuklarim }));
vi.mock('../../api/t2-yuk-tashish', async (orig) => ({ ...(await orig<typeof import('../../api/t2-yuk-tashish')>()), ytChaqir: m.chaqir, ytYukQosh: m.qosh }));
vi.mock('../../lib/yuk-tashish/geo', async (orig) => { const o = await orig<typeof import('../../lib/yuk-tashish/geo')>(); return { ...o, GEO_PROVAYDER: { ...o.GEO_PROVAYDER, marshrut: m.marshrut } }; });
vi.mock('../../components/yuk/TileMap', () => ({ default: () => <div /> }));
vi.mock('./YukKuzatuv', () => ({ default: () => <div>KUZATUV</div> }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
vi.mock('../../test02/KompaniyaTanlov', () => ({ useKompaniya: () => ({ joriy: { id: 8 } }) }));

import YukChaqirish from './YukChaqirish';
import YukTariflari from './YukTariflari';
import { NarxBelgisi } from './TizimNarxi';

// Raqamlar o'ylab topilgan.
const HISOB = { narx: 950000, sabab: null, sinf: 'sochma', sinf_manba: 'nom', km: 190, taxminiy: false, tolanadigan_t: 10, tonna_sabab: 'ogirlik', stavka_tkm: 500, hisob: 950000, yol_narxi: 950000, qoida: 'hisob', qoshimcha: [], mumkin: ['qaytish'], tarif: { versiya: 1, manba: 'kompaniya' } };
const URL = '/x?nom=Qum&tonna=10&a_nom=Karyer&a_lat=40.1&a_lng=65.4&b_nom=Obyekt&b_lat=41.2&b_lng=66.4';
const ochish = () => render(<MemoryRouter initialEntries={[URL]}><YukChaqirish /></MemoryRouter>);
const raqam = (id: string) => (screen.getByTestId(id).textContent ?? '').replace(/,\d\d/, '').replace(/\D/g, '');
const hisobJavobi = (x: Record<string, unknown> | null) => m.chaqir.mockImplementation(async (amal: string) => (x == null ? { ok: false, code: 'SERVER_YANGILANMAGAN' } : amal.startsWith('narx_') ? { ok: true, natija: x } : { ok: false, code: 'X' }));

beforeEach(() => {
  localStorage.clear();
  m.sozlama.mockResolvedValue({ ok: true, natija: { parametrlar: {}, komissiya_foiz: 0 } });
  m.yuklarim.mockResolvedValue({ ok: true, natija: { yuklar: [] } });
  m.marshrut.mockResolvedValue({ km: 190, daqiqa: 200, manba: 'yol' });
  m.yoz.mockImplementation(async (_k: number, amal: string) => (amal === 'saqla' ? { ok: true, id: 77, versiya: 1 } : { ok: true }));
  m.qosh.mockResolvedValue({ ok: true, natija: { id: 77 } });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('buyurtma shaklida tizim narxi', () => {
  it('bitta raqam, bir qatorli izoh; qabul qilish — hech narsa yozmasdan; hisob e‘londan OLDIN yukka yoziladi', async () => {
    hisobJavobi({ ok: true, hisob: HISOB }); ochish();
    await waitFor(() => expect(raqam('narx')).toBe('950000'));
    expect(screen.getByTestId('tizim-narx-izoh').textContent?.replace(/\s/g, ' ')).toContain('190 km × 10 t × 500 so‘m = 950 000 so‘m');
    fireEvent.click(screen.getByRole('button', { name: 'Mashina chaqirish' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tasdiqlash' }));
    await screen.findByText('KUZATUV');
    expect(m.yoz.mock.calls[0][2]).toMatchObject({ narx_taklif_qqs_siz: 950000, narx_tavsiya_qqs_siz: 950000 });
    const yozuv = m.chaqir.mock.calls.find((c) => c[0] === 'narx_yoz');
    expect(yozuv?.[1]).toMatchObject({ kompaniya_id: 8, data: { yuk_id: 77, km_manba: 'yol' } });
    const tartib = (f: ReturnType<typeof vi.fn>, k: number) => f.mock.invocationCallOrder[k];
    expect(tartib(m.chaqir, m.chaqir.mock.calls.findIndex((c) => c[0] === 'narx_yoz'))).toBeLessThan(tartib(m.yoz, 1));
  });
  it('o‘z narxi yozilsa — u ustun; bir bosishda tizim narxiga qaytadi', async () => {
    hisobJavobi({ ok: true, hisob: HISOB }); ochish();
    await waitFor(() => expect(raqam('narx')).toBe('950000'));
    fireEvent.change(screen.getByLabelText('Narx (QQS siz)'), { target: { value: '800000' } });
    expect(raqam('narx')).toBe('800000');
    fireEvent.click(screen.getByRole('button', { name: /Tizim narxiga qaytish/ }));
    expect(raqam('narx')).toBe('950000');
  });
  it('tarif yo‘q — «tarif kiritilmagan», taxminiy raqam chiqmaydi', async () => {
    hisobJavobi({ ok: true, hisob: { narx: null, sabab: 'TARIF_YOQ', sinf: 'sochma', sinf_manba: 'nom' } }); ochish();
    await screen.findByText('Narx hisoblanmadi: tarif kiritilmagan');
    expect(screen.queryByTestId('narx')).toBeNull();
  });
  it('masofa taxminiy bo‘lsa — aytiladi; yengil yuk va eng kam narx izohi', async () => {
    hisobJavobi({ ok: true, hisob: { ...HISOB, taxminiy: true, tonna_sabab: 'hajm', qoida: 'minimum', yol_narxi: 960000, narx: 960000 } }); ochish();
    await screen.findByText('Tizim narxi, taxminiy');
    expect(screen.getByText(/to‘g‘ri chiziqdan olingan/)).toBeTruthy(); expect(screen.getByText(/ko‘p joy oladi/)).toBeTruthy(); expect(screen.getByText(/eng kam reys narxi/)).toBeTruthy();
  });
  it('yuk turi va qo‘shimcha tanlansa server qayta so‘raladi', async () => {
    hisobJavobi({ ok: true, hisob: HISOB }); ochish();
    await waitFor(() => expect(raqam('narx')).toBe('950000'));
    fireEvent.change(screen.getByLabelText('Narx uchun yuk turi'), { target: { value: 'metall' } });
    await waitFor(() => expect(m.chaqir.mock.calls.at(-1)?.[1]).toMatchObject({ data: { sinf: 'metall' } }));
    fireEvent.click(await screen.findByLabelText('Bo‘sh qaytish'));
    await waitFor(() => expect(m.chaqir.mock.calls.at(-1)?.[1]).toMatchObject({ data: { sinf: 'metall', qaytish: true } }));
  });
  it('chala javob ({ok:true}) va eski server — shakl avvalgidek, yiqilmaydi', async () => {
    for (const x of [{ ok: true }, null]) {
      hisobJavobi(x); ochish();
      await screen.findByText(/Sabab: 190 km yo‘l/);
      expect(screen.queryByTestId('tizim-narx-izoh')).toBeNull(); cleanup();
    }
  });
});

describe('haydovchi belgisi', () => {
  it('past, tizim narxida, baland; ma‘lumot yo‘q — belgi yo‘q', () => {
    const b = { tizimNarx: 1000, taxminiy: true, egaTarifi: false };
    const { rerender, container } = render(<NarxBelgisi b={b} narx={900} />); expect(container.textContent).toMatch(/Tizim narxidan 10% past.*1.000 \(taxminiy\)/);
    rerender(<NarxBelgisi b={b} narx={1000} />); expect(container.textContent).toMatch(/^Tizim narxidaTizim narxi: /);
    rerender(<NarxBelgisi b={{ ...b, egaTarifi: true }} narx={1000} />); expect(container.textContent).toContain('Tizim narxi (yuk egasi tarifi)');
    rerender(<NarxBelgisi b={b} narx={1500} />); expect(container.textContent).toContain('50% baland');
    rerender(<NarxBelgisi b={b} narx={null} />); expect(container.textContent).toMatch(/^Tizim narxi/);
    rerender(<NarxBelgisi b={undefined} narx={900} />); expect(container.textContent).toBe('');
  });
});

describe('tarif ekrani', () => {
  const BOSH = { ok: true, tarif: null, platforma: null, asos: [{ manba: 'smeta', sinf: 'sochma', soni: 12, stavka_tkm: 480, doira: 'kompaniya' }], yozish: true };
  it('sukut raqam yo‘q; taklif «Olish» bilan manbasi va soni saqlanadi', async () => {
    m.chaqir.mockImplementation(async (a: string) => (a === 'tarif_ol' ? { ok: true, natija: BOSH } : { ok: true, natija: { ok: true, versiya: 1 } }));
    render(<YukTariflari kompaniyaId={8} />);
    const s = await screen.findByRole('region', { name: 'Qum, shag‘al, tuproq' });
    expect(within(s).getByText('tarif kiritilmagan')).toBeTruthy(); expect(screen.queryAllByLabelText('1 t·km narxi, so‘m')).toHaveLength(0);
    fireEvent.click(within(s).getByRole('button', { name: 'Olish' }));
    fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(m.chaqir.mock.calls.find((c) => c[0] === 'tarif_saqla')?.[1]).toMatchObject({ kompaniya_id: 8, data: { versiya: 0, qatorlar: [{ sinf: 'sochma', mashina_sinf: null, km_dan: 0, stavka_tkm: 480, manba: 'smeta', manba_soni: 12 }] } }));
  });
  it('huquqsiz — faqat ko‘rish; eski server — sababi; platforma — alohida amal; {ok:true} — xato', async () => {
    m.chaqir.mockResolvedValue({ ok: true, natija: { ...BOSH, yozish: false } }); render(<YukTariflari kompaniyaId={8} />);
    await screen.findByText(/Faqat ko‘rish/); expect(screen.queryByRole('button', { name: 'Saqlash' })).toBeNull(); cleanup();
    m.chaqir.mockResolvedValue({ ok: false, code: 'SERVER_YANGILANMAGAN' }); render(<YukTariflari kompaniyaId={null} />);
    await screen.findByText('Tariflar server yangilangach ochiladi.'); expect(m.chaqir.mock.calls.at(-1)?.[0]).toBe('platforma_tarif_ol'); cleanup();
    m.chaqir.mockResolvedValue({ ok: true, natija: { ok: true } }); render(<YukTariflari kompaniyaId={8} />);
    await screen.findByText(/Server javobi kutilgandek emas/);
  });
});
