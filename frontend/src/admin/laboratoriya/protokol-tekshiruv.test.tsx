import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ toast: vi.fn(), labObyektlarOl: vi.fn(), sinovTurlariOl: vi.fn(), protokolYukla: vi.fn(), sorovTafsilotOl: vi.fn(), natijaYubor: vi.fn(), sorovlarOl: vi.fn(), hujjatYukla: vi.fn() }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
vi.mock('../../api/t2-loyiha', () => ({ sbLoyihaUmumiy: async () => ({ ok: true, id: 55 }) }));
vi.mock('../../api/t2-hujjat-canonical', () => ({ hujjatYukla: m.hujjatYukla, hujjatYuklabOlishUrl: (id: number) => `/d/${id}` }));
vi.mock('../../api/t2-lab-sorov', async (asl) => ({ ...(await asl<typeof import('../../api/t2-lab-sorov')>()), labObyektlarOl: m.labObyektlarOl, sinovTurlariOl: m.sinovTurlariOl,
  protokolYukla: m.protokolYukla, sorovTafsilotOl: m.sorovTafsilotOl, natijaYubor: m.natijaYubor, sorovlarOl: m.sorovlarOl }));

import { LabProtokolYuklash } from './LabProtokolYuklash';
import { ProtokolForma } from './ProtokolForma';
import { SorovlarRoyxati } from './SorovlarRoyxati';
import { ortacha, protokolTekshir, serverXatosi, sonXatosi, yoshKun } from './protokol-tekshiruv';

const maydonlar = [
  { kalit: 'marka_sinf', nom: 'Beton markasi / sinfi', tur: 'matn' as const, majburiy: true },
  { kalit: 'quyma_sana', nom: 'Quyma sanasi', tur: 'sana' as const },
  { kalit: 'yosh_kun', nom: 'Yosh', tur: 'son' as const, birlik: 'kun', majburiy: true },
  { kalit: 'olchangan_mpa', nom: 'O‘lchangan mustahkamlik', tur: 'son' as const, birlik: 'MPa', majburiy: true },
  { kalit: 'talab_mpa', nom: 'Loyiha talabi', tur: 'son' as const, birlik: 'MPa', majburiy: true },
];
const tekshir = (o: { qiymat?: Record<string, string>; kublar?: string[]; natija?: string; sana?: string }) => protokolTekshir({ sinovTuri: 'beton_kub', maydonlar,
  qiymat: { marka_sinf: 'B25', yosh_kun: '28', talab_mpa: '25', ...o.qiymat }, kublar: o.kublar ?? ['30', '', ''], natija: o.natija ?? 'mos', sana: o.sana ?? '2026-01-29', bugun: '2026-02-01' });

beforeEach(() => { Object.values(m).forEach((f) => f.mockReset()); });
afterEach(cleanup);

describe('o‘rtacha va yosh', () => {
  it('uch kub o‘rtachasi 2 xonagacha pastga; bo‘sh kublar hisobga kirmaydi; xato kubda o‘rtacha yo‘q', () => {
    expect(ortacha(['34,1', '33,5', '34,8'])).toBe(34.13);
    expect(ortacha(['24', '26', ''])).toBe(25);
    expect(ortacha(['20.1', '', ''])).toBe(20.1);
    expect(ortacha(['24,999', '24,999', '24,999'])).toBe(24.99);
    expect(ortacha(['34', 'abc', ''])).toBeNull();
    expect(ortacha(['34', '-1', ''])).toBeNull();
    expect(ortacha(['', '', ''])).toBeNull();
  });
  it('yosh = sinov sanasi − quyma sanasi', () => {
    expect(yoshKun('2026-12-20', '2026-12-25')).toBe(5);
    expect(yoshKun('2026-11-27', '2026-12-25')).toBe(28);
    expect(yoshKun('2026-12-26', '2026-12-25')).toBeNull();
  });
});

describe('tekshiruvlar', () => {
  it('manfiy va bema’ni qiymat rad etiladi', () => {
    expect(sonXatosi('talab_mpa', '-25')).toBeTruthy();
    expect(sonXatosi('olchangan_mpa', '99999')).toBeTruthy();
    expect(sonXatosi('namuna_soni', '-3abc')).toBeTruthy();
    expect(sonXatosi('namuna_soni', '2,5')).toBeTruthy();
    expect(sonXatosi('bosim_pasayishi_mpa', '0')).toBeNull();
    expect(tekshir({ qiymat: { talab_mpa: '-25' } }).talab_mpa).toBeTruthy();
    expect(tekshir({ kublar: ['99999', '', ''] }).olchangan_mpa).toBeTruthy();
  });
  it('20,1 < 25 «Mos» bo‘lmaydi; o‘rtacha bo‘yicha hisoblanadi; «Mos emas» o‘tadi', () => {
    expect(tekshir({ kublar: ['20,1', '', ''] }).natija.matn).toMatch(/20\.1 < 25/);
    expect(tekshir({ kublar: ['26', '26', '20'] }).natija).toBeTruthy();   // o‘rtacha 24
    expect(tekshir({ kublar: ['24', '26', ''] }).natija).toBeUndefined();  // o‘rtacha 25
    expect(tekshir({ kublar: ['20,1', '', ''], natija: 'mos_emas' })).toEqual({});
  });
  it('sana: sinov quymadan oldin va kelajakda bo‘lmaydi; yosh sanalardan oshmaydi', () => {
    expect(tekshir({ qiymat: { quyma_sana: '2026-01-30' } }).quyma_sana).toBeTruthy();
    expect(tekshir({ sana: '2026-02-02' }).protokol_sana).toBeTruthy();
    expect(tekshir({ qiymat: { quyma_sana: '2026-01-24' } }).yosh_kun).toBeTruthy();   // 5 kun, «28» yozilgan
    expect(tekshir({ qiymat: { quyma_sana: '2026-01-01' } }).yosh_kun).toBeUndefined();
  });
  it('server kodlari maydonga tushadi', () => {
    expect(serverXatosi('LAB_QIYMAT', 'Qiymat noto\'g\'ri (talab_mpa): 0 dan katta').maydon).toBe('talab_mpa');
    expect(serverXatosi('LAB_NATIJA_ZID', 'x').maydon).toBe('natija');
    expect(serverXatosi('LAB_SANA', 'Quyma sanasi noto\'g\'ri').maydon).toBe('quyma_sana');
    expect(serverXatosi('LAB_SANA', 'Sinov (protokol) sanasi quyma sanasidan oldin bo\'lmaydi').maydon).toBe('protokol_sana');
    expect(serverXatosi('LAB_YOSH', 'x').maydon).toBe('yosh_kun');
    expect(serverXatosi('NARX_NOTOGRI', 'x').maydon).toBe('summa');
    expect(serverXatosi('FAYL_KERAK', 'x').maydon).toBe('fayl');
    expect(serverXatosi('MAYDON', 'Son kerak: Yosh', maydonlar).maydon).toBe('yosh_kun');
    expect(serverXatosi(undefined, 'Server xatosi')).toEqual({ maydon: null, matn: 'Server xatosi' });
  });
});

const turlar = { ok: true, natija: [{ kalit: 'beton_kub', nom: 'Beton kub', nom_ru: null, standart: null, norma_izoh: null, maydonlar }] };
const obyektlar = { ok: true, natija: [{ aloqa_id: 2, obyekt_id: 100, obyekt_nom: 'Obyekt A', pudratchi_id: 1, pudratchi_nom: 'Pudratchi', aosrlar: [] }] };

async function toldir() {
  m.labObyektlarOl.mockResolvedValue(obyektlar); m.sinovTurlariOl.mockResolvedValue(turlar);
  m.hujjatYukla.mockResolvedValue({ ok: true, data: { document_id: 77 } });
  const tayyor = vi.fn();
  const r = render(<LabProtokolYuklash kompaniyaId={3} onTayyor={tayyor} onYopish={vi.fn()} />);
  await screen.findByTestId('lab-yuklash');
  fireEvent.change(screen.getByLabelText(/Sinov turi/), { target: { value: 'beton_kub' } });
  fireEvent.change(screen.getByLabelText(/Beton markasi/), { target: { value: 'B25' } });
  fireEvent.change(screen.getByLabelText(/Quyma sanasi/), { target: { value: '2026-01-01' } });
  fireEvent.change(screen.getByLabelText(/Loyiha talabi/), { target: { value: '25' } });
  ['24', '26', '28'].forEach((v, i) => fireEvent.change(screen.getByLabelText(`${i + 1}-kub`), { target: { value: v } }));
  fireEvent.change(screen.getByLabelText(/Protokol sanasi/), { target: { value: '2026-01-29' } });
  fireEvent.change(screen.getByLabelText(/Protokol №/), { target: { value: 'P-9' } });
  fireEvent.change(r.container.querySelector('input[type="file"]')!, { target: { files: [new File(['%PDF'], 'p.pdf', { type: 'application/pdf' })] } });
  return { tayyor };
}

describe('LabProtokolYuklash', () => {
  it('o‘rtacha va sanalardan yosh yuboriladi; namuna soni bir marta so‘raladi', async () => {
    m.protokolYukla.mockResolvedValue({ ok: true, natija: { id: 5 } });
    const { tayyor } = await toldir();
    expect(screen.getByTestId('kub-ortacha').textContent).toContain('26');
    expect(screen.getByTestId('yosh-hisob').textContent).toBe('28');
    expect(screen.getAllByText(/Namuna soni/).length).toBe(1);
    fireEvent.click(screen.getByLabelText('Mos'));
    fireEvent.click(screen.getByText('Yuklash va taqdim qilish'));
    await waitFor(() => expect(tayyor).toHaveBeenCalled());
    expect(m.protokolYukla.mock.calls[0][1].maydon).toMatchObject({ olchangan_mpa: 26, yosh_kun: 28, talab_mpa: 25 });
  });
  it('talabdan past qiymatda «Mos» yuborilmaydi va maydon ostida aytiladi', async () => {
    await toldir();
    fireEvent.change(screen.getByLabelText(/Loyiha talabi/), { target: { value: '40' } });
    fireEvent.click(screen.getByLabelText('Mos'));
    expect(screen.getByTestId('xato-natija').textContent).toMatch(/26 < 40/);
    fireEvent.click(screen.getByText('Yuklash va taqdim qilish'));
    await waitFor(() => expect(m.toast).toHaveBeenCalledWith(expect.stringMatching(/26 < 40/), 'danger'));
    expect(m.hujjatYukla).not.toHaveBeenCalled();
    expect(m.protokolYukla).not.toHaveBeenCalled();
  });
  it('server rad etsa maydon ostida ko‘rinadi, muvaffaqiyat xabari yo‘q', async () => {
    m.protokolYukla.mockResolvedValue({ ok: false, code: 'LAB_YOSH', error: 'Yosh 28 kun bo\'lolmaydi' });
    const { tayyor } = await toldir();
    fireEvent.click(screen.getByLabelText('Mos'));
    fireEvent.click(screen.getByText('Yuklash va taqdim qilish'));
    expect((await screen.findByTestId('server-rad')).textContent).toContain('Yosh quyma va sinov sanalariga zid');
    expect(screen.getByTestId('xato-yosh_kun')).toBeTruthy();
    expect(m.toast.mock.calls.every((c) => c[1] === 'danger')).toBe(true);
    expect(tayyor).not.toHaveBeenCalled();
  });
});

const tafsilot = (o: Record<string, unknown> = {}) => ({ ok: true, natija: { hujjatlar: [], sorov: { id: 1, sinov_turi: 'beton_kub', sinov_nom: 'Beton kub', standart: 'ГОСТ 10180', maydonlar, holat: 'bajarildi', natija: 'mos',
  matn: null, joy: '2-qavat', konstruksiya: 'Fm-1', namuna_soni: null, obyekt_nom: 'Obyekt A', aosr_raqam: null, protokol_raqam: 'P-1', protokol_sana: '2026-12-25', xulosa: 'Xulosa matni',
  natija_maydon: { marka_sinf: 'B25', quyma_sana: '2026-12-20', yosh_kun: 28, olchangan_mpa: 20.1, talab_mpa: 25 }, predpisaniya_id: null, men_laboratoriyaman: false, beruvchi_nom: 'Pudratchi', lab_nom: 'Lab A', ...o } } });

describe('yuborilgan protokol kartasi', () => {
  it('hamma ma’lumot, ziddiyat ogohlantirishi va QURAI belgili chop ko‘rinishi', async () => {
    m.sorovTafsilotOl.mockResolvedValue(tafsilot());
    render(<ProtokolForma kompaniyaId={3} id={1} onTayyor={vi.fn()} />);
    const k = await screen.findByTestId('protokol-karta');
    for (const s of ['Obyekt A', 'Fm-1', 'B25', '20.1 MPa', '25 MPa', '20.12.2026', '25.12.2026', 'Lab A', 'Pudratchi', 'Xulosa matni']) expect(k.textContent).toContain(s);
    expect(k.textContent).toContain('Sanalar bo‘yicha: 5 kun');
    expect(k.textContent).toContain('talabni qanoatlantirmaydi');
    fireEvent.click(screen.getByText('Chop ko‘rinishi'));
    expect(screen.getByTestId('lab-chop').querySelector('[data-qurai-belgi]')).toBeTruthy();
  });
  it('ro‘yxat yuklanmasa «yo‘q» demaydi — xato va qayta urinish', async () => {
    m.sorovlarOl.mockResolvedValueOnce({ ok: false, error: 'Tarmoq' }).mockResolvedValue({ ok: true, natija: [] });
    render(<SorovlarRoyxati kompaniyaId={3} yonalish="kelgan" />);
    expect((await screen.findByRole('alert')).textContent).toContain('Tarmoq');
    expect(screen.queryByText('Hozircha kelgan sinov so‘rovi yo‘q')).toBeNull();
    fireEvent.click(screen.getByText('Qayta urinish'));
    expect(await screen.findByText('Hozircha kelgan sinov so‘rovi yo‘q')).toBeTruthy();
  });
});
