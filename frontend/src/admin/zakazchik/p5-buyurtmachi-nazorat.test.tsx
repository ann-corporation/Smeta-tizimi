/** P5: buyurtmachi va texnik nazorat — sinovchi shikoyatlari bo'yicha regressiyalar. Sintetik ma'lumot. */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({
  murojaatlarOl: vi.fn(), murojaatTafsilotOl: vi.fn(), zakazchikObyektlarOl: vi.fn(), taqdimlarOl: vi.fn(), taqdimTafsilotOl: vi.fn(), aloqalarOl: vi.fn(),
  labNatijalarOl: vi.fn(), bugunOl: vi.fn(),
}));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: vi.fn() }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: { id: 5, nom: 'Sinov', rol: 'boss' } }) }));
vi.mock('../../api/supabase', async (asl) => ({ ...(await asl<typeof import('../../api/supabase')>()), sbT2ObyektlarOlKomp: vi.fn(async () => ({ ok: true, qatorlar: [] })) }));
vi.mock('../../api/t2-lab-sorov', async (asl) => ({ ...(await asl<typeof import('../../api/t2-lab-sorov')>()), labNatijalarOl: m.labNatijalarOl }));
vi.mock('../../api/t2-token', async (asl) => ({ ...(await asl<typeof import('../../api/t2-token')>()), tokenHolatOl: vi.fn().mockResolvedValue({ ok: false, error: 'x' }) }));
vi.mock('./qator-izohlari-hook', () => ({ useQatorIzohlari: () => ({ qator: new Map(), ochiqSoni: () => 0, yukla: vi.fn() }) }));
vi.mock('../../api/t2-tomon', async (asl) => ({
  ...(await asl<typeof import('../../api/t2-tomon')>()),
  murojaatlarOl: m.murojaatlarOl, murojaatTafsilotOl: m.murojaatTafsilotOl, murojaatTurlariOl: vi.fn(async () => ({ ok: true, natija: [] })), aloqalarOl: m.aloqalarOl,
  zakazchikObyektlarOl: m.zakazchikObyektlarOl, taqdimlarOl: m.taqdimlarOl, taqdimTafsilotOl: m.taqdimTafsilotOl, bugunOl: m.bugunOl,
  tolovXabarlariOl: vi.fn(async () => ({ ok: true, natija: [] })),
}));

import Murojaatlar from './Murojaatlar';
import QabulTayyorlik from './QabulTayyorlik';
import ObyektPortali from './ObyektPortali';
import BugunBolimi from './BugunBolimi';
import TaqdimlarInbox from './TaqdimlarInbox';
import { murojaatOzgardi } from './murojaat-signal';
import { rolMatni } from './tomon-yordam';

const qisqa = (o: Record<string, unknown> = {}) => ({ id: 3, aloqa_id: 1, turi: 'predpisaniya', sarlavha: 'Birinchi yozuv', muhimlik: 'yuqori', muddat: null, holat: 'ochiq', raund: 1, menga: false,
  men_beruvchiman: true, qarshi_nom: 'Qurilish A', obyekt_nom: 'Maktab', yaratildi: '2026-09-30T10:00:00Z', yangilandi: '2026-09-30T10:00:00Z', kechikkan: false, ...o });
const tafsilot = (id: number) => ({ ok: true, natija: { murojaat: { ...qisqa({ id, sarlavha: `Tafsilot ${id}` }), matn: null, joy: null, beruvchi_nom: 'Nazorat', ijrochi_nom: 'Qurilish A', javob_matn: null, yopish_izoh: null }, hujjatlar: [], hodisalar: [] } });
const taqdim = (o: Record<string, unknown> = {}) => ({ id: 7, aloqa_id: 1, resurs: 'f2', nom: 'Ф-2 № 1', oy: '2026-09-01', summa: 1500, holat: 'qabul', kelgan: true, qarshi_nom: 'Qurilish A', obyekt_nom: 'Maktab',
  obyekt_id: 3, manba_jadval: 't2_akt', manba_id: 11, taqdim_vaqti: '2026-10-05T10:00:00Z', qaror_vaqti: null, qaror_izoh: null, oldingi_taqdim_id: null, ...o });

beforeEach(() => {
  Object.values(m).forEach((f) => f.mockReset());
  m.aloqalarOl.mockResolvedValue({ ok: true, natija: [] });
  m.zakazchikObyektlarOl.mockResolvedValue({ ok: true, natija: [] });
  m.taqdimlarOl.mockResolvedValue({ ok: true, natija: [] });
  m.murojaatlarOl.mockResolvedValue({ ok: true, natija: [qisqa()] });
  m.murojaatTafsilotOl.mockImplementation(async (_k: number, id: number) => tafsilot(id));
  m.labNatijalarOl.mockResolvedValue({ ok: true, natija: [] });
});
afterEach(cleanup);

let otish: (yol: string) => void = () => {};
function Navigator() { const n = useNavigate(); otish = (y) => n(y); return null; }
const murojaatlar = (yol = '/admin/murojaatlar') => render(<MemoryRouter initialEntries={[yol]}><Navigator /><Murojaatlar /></MemoryRouter>);

describe('Murojaatlar: ochiq turgan sahifa', () => {
  it('manzildagi ?id= o‘zgarsa aynan shu yozuv ochiladi va ro‘yxat shu tomonga o‘tadi', async () => {
    murojaatlar();
    fireEvent.click(await screen.findByText('Birinchi yozuv'));
    await screen.findByText('Tafsilot 3');
    act(() => otish('/admin/murojaatlar?id=77'));
    await screen.findByText('Tafsilot 77');
    await waitFor(() => expect(m.murojaatlarOl).toHaveBeenLastCalledWith(5, { yonalish: 'mendan', holat: undefined }));
  });

  it('boshqa oynada predpisaniya yaratilsa ro‘yxat qayta yuklashsiz yangilanadi', async () => {
    murojaatlar();
    await screen.findByText('Birinchi yozuv');
    m.murojaatlarOl.mockResolvedValue({ ok: true, natija: [qisqa(), qisqa({ id: 77, sarlavha: 'Yangi predpisaniya' })] });
    act(() => { murojaatOzgardi(); window.dispatchEvent(new StorageEvent('storage', { key: 'fz-murojaat-ozgardi' })); });
    await screen.findByText('Yangi predpisaniya');
  });

  it('yuklanmasa haqiqiy sabab va qayta urinish, «yo‘q» emas', async () => {
    m.murojaatlarOl.mockResolvedValueOnce({ ok: false, error: 'server band' });
    murojaatlar();
    expect((await screen.findByTestId('yuklash-xatosi')).textContent).toContain('server band');
    expect(screen.queryByText('Murojaat yo‘q')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Qayta urinish' }));
    await screen.findByText('Birinchi yozuv');
  });
});

const tayyorlik = (taqdimlar: unknown[]) => render(<MemoryRouter><QabulTayyorlik kompaniyaId={5} aloqaId={1} obyektId={3} obyektNom="Maktab" taqdimlar={taqdimlar as never} /></MemoryRouter>);

describe('Qabul tayyorligi', () => {
  it('hujjatsiz obyekt «Qabulga tayyor» emas', async () => {
    m.murojaatlarOl.mockResolvedValue({ ok: true, natija: [] });
    tayyorlik([]);
    await waitFor(() => expect(screen.getByTestId('qabul-xulosa').textContent).toContain('ma’lumot yetarli emas'));
    expect(screen.getByTestId('qabul-xulosa').textContent).not.toContain('✓');
    expect(screen.getByTestId('qabul-xulosa').className).not.toContain('text-ok');
  });
  it('lab manbasi yuklanmasa yashil emas, sabab va qayta urinish bor', async () => {
    m.murojaatlarOl.mockResolvedValue({ ok: true, natija: [] });
    m.labNatijalarOl.mockResolvedValue({ ok: false, error: 'lab yiqildi' });
    tayyorlik([taqdim(), taqdim({ id: 8, resurs: 'aosr' })]);
    expect((await screen.findByTestId('yuklash-xatosi')).textContent).toContain('lab yiqildi');
    expect(screen.getByTestId('qabul-xulosa').textContent).not.toContain('✓');
  });
  it('ochiq murojaat havolasi shu obyektga va to‘g‘ri tomonga ochiladi', async () => {
    tayyorlik([]);
    await screen.findByText('1 ta band tayyor emas');
    expect(screen.getAllByTestId('qabul-qator')[2].querySelector('a')?.getAttribute('href')).toBe('/admin/murojaatlar?yonalish=mendan&obyekt_nom=Maktab');
  });
});

describe('Buyurtmachi', () => {
  const obyekt = { aloqa_id: 1, qarshi_kompaniya_id: 9, qarshi_nom: 'Qurilish A', qarshi_rol: 'bosh_pudratchi', obyekt_id: 3, obyekt_nom: 'Maktab', shartnoma: null,
    f2: { soni: 1, jami: 1500, oxirgi_oy: '2026-09-01', royxat: [{ akt_id: 11, raqam: '1', oy: '2026-09-01', jami: 1500 }] }, kutayotgan_taqdim: 0 };

  it('yuborilgan F-2 akt qatorlari ochiladi; narx/summa va o‘ylab topilgan qoldiq yo‘q; rol odam tilida', async () => {
    m.zakazchikObyektlarOl.mockResolvedValue({ ok: true, natija: [obyekt] });
    m.taqdimlarOl.mockResolvedValue({ ok: true, natija: [taqdim()] });
    m.taqdimTafsilotOl.mockResolvedValue({ ok: true, natija: { taqdim: taqdim(), butunlik_ok: true, qator_jami: 1, qisqartirilgan: false, hodisalar: [],
      qatorlar: [{ akt_qator_id: 41, qator_id: 4, tartib: 1, kod: 'E6-1', nom: 'Beton quyish', birlik: 'm3', hajm: 12.5, narx: 777, summa: 9712.5 }] } });
    render(<MemoryRouter initialEntries={['/admin/zakazchik/obyekt/1/3']}><Routes><Route path="/admin/zakazchik/obyekt/:aloqaId/:obyektId" element={<ObyektPortali />} /></Routes></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: '1 — Qatorlarni ochish' }));
    const q = await screen.findByTestId('akt-qatorlari');
    expect(m.taqdimTafsilotOl).toHaveBeenCalledWith(5, 7);
    expect(q.textContent).toContain('Beton quyish');
    expect(q.textContent).toContain('12,5');
    expect(q.textContent).not.toMatch(/777|9\s?712/);
    expect(screen.queryByText(/bosh_pudratchi/)).toBeNull();
    expect(screen.getByRole('link', { name: 'Qaror chiqarish' }).getAttribute('href')).toBe('/admin/taqdimlar?taqdim_obyekt=3&obyekt_nom=Maktab');
  });

  it('obyektdan ochilgan navbat faqat shu obyektni ko‘rsatadi; raqam bo‘yicha qidiruv «topilmadi» deydi', async () => {
    m.taqdimlarOl.mockResolvedValue({ ok: true, natija: [taqdim(), taqdim({ id: 9, nom: 'AOSR boshqa', resurs: 'aosr', obyekt_id: 4, obyekt_nom: 'Boshqa' })] });
    render(<MemoryRouter initialEntries={['/admin/taqdimlar?taqdim_obyekt=3&obyekt_nom=Maktab']}><TaqdimlarInbox /></MemoryRouter>);
    await screen.findByText('Ф-2 № 1');
    expect(screen.queryByText('AOSR boshqa')).toBeNull();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'BP-2026/015' } });
    expect(screen.getByText('«BP-2026/015» bo‘yicha topilmadi')).toBeTruthy();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '' } });
    fireEvent.click(screen.getByTestId('obyekt-filtr'));
    await screen.findByText('AOSR boshqa');
  });

  it('to‘lov xabari katta tugmadan ochilganda obyekt tanlanmagan', async () => {
    const o = (id: number) => ({ aloqa_id: 1, qarshi_kompaniya_id: 9, qarshi_nom: 'Qurilish A', obyekt_id: id, obyekt_nom: `Obyekt ${id}`, shartnoma_id: null, shartnoma_raqam: null, shartnoma_summa: null,
      smeta: null, fakt: null, f2: null, f3: null, tolangan: { summa: 100 }, qarz: null, xabar_kutilmoqda: 0, kutayotgan_taqdim: 0, ochiq_murojaat: 0 });
    m.bugunOl.mockResolvedValue({ ok: true, natija: { sana: '2026-10-05', obyektlar: [o(1), o(2)], kutayotgan: { taqdim: {}, murojaat_menga_ochiq: 0, murojaat_tekshiruv: 0, murojaat_kechikkan: 0, tolov_xabar_kutilmoqda: 0 } } });
    render(<MemoryRouter><BugunBolimi kompaniyaId={5} kompaniyaNomi="Sinov" /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: /Forma-3 bo‘yicha to‘lagan/ }));
    expect((screen.getByLabelText('Obyekt') as HTMLSelectElement).value).toBe('');
  });

  it('rol kaliti odam tiliga o‘giriladi, noma’lum matn o‘zicha', () => {
    expect(rolMatni('bosh_pudratchi')).toBe('Bosh pudratchi');
    expect(rolMatni('Maxsus rol')).toBe('Maxsus rol');
  });
});
