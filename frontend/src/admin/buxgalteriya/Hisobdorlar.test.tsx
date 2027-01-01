import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { BuxHisob } from '../../api/t2-bux-hisob';
import { hisobdorTekshir, kunOtdi, type Hisobdor } from '../../lib/buxgalteriya/hisobdor';

const m = vi.hoisted(() => ({ ol: vi.fn(), yoz: vi.fn(), tasdiq: vi.fn(), toast: vi.fn(), kitob: vi.fn(), kassa: vi.fn() }));
vi.mock('../../api/t2-bux-hisobdor', () => ({ hisobdorOl: m.ol, hisobdorYoz: m.yoz }));
vi.mock('../../umumiy/ui/Tasdiq', () => ({ tasdiqSora: m.tasdiq }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
vi.mock('../../test02/KompaniyaTanlov', () => ({ useKompaniya: () => ({ joriy: { id: 1, nom: 'Sinov' } }) }));
vi.mock('../../api/supabase', async (orig) => ({ ...(await orig<typeof import('../../api/supabase')>()), sbT2ObyektlarOlKomp: vi.fn(async () => ({ ok: true, qatorlar: [{ id: 2, nom: 'Sinov obyekt' }] })) }));
vi.mock('../../api/t2-bux-hisob', async (orig) => ({ ...(await orig<typeof import('../../api/t2-bux-hisob')>()), buxKassaKitobOl: m.kitob, buxKassaYoz: m.kassa, buxTolovOl: vi.fn(async () => ({ ok: false })), buxKontragentOl: vi.fn(async () => ({ ok: false })) }));
import { Hisobdorlar } from './Hisobdorlar';
import { Kassa } from './Kassa';

const hisob = (kod: string, kontragent_analitika = false): BuxHisob => ({ kod, nom_uz: `h${kod}`, nom_ru: `h${kod}`, tur: 'aktiv', faol: true, kontragent_analitika } as unknown as BuxHisob);
const HISOBLAR = ['4230', '9420', '2010', '6310'].map((k) => hisob(k));
const d = (q: Partial<Hisobdor> = {}): Hisobdor => ({
  ok: true, tor: false, hisob: '4230', hisob_bor: true, jami: 400000, jurnal: 500000, xodimsiz_jami: 100000, boshqa_yozuv: 0,
  xodimlar: [{ kadr_id: 4, ism: 'Sinov Birinchi', lavozim: 'usta', faol: true, qoldiq: 500000, berilgan: 700000, qaytgan: 0, hisobot: 200000, eng_eski: '2026-11-02' }, { kadr_id: 5, ism: 'Sinov Ikkinchi', faol: false, qoldiq: -100000, berilgan: 100000, qaytgan: 0, hisobot: 200000, eng_eski: null }, { kadr_id: 6, ism: 'Pulsiz', faol: true, qoldiq: 0, berilgan: 0, qaytgan: 0, hisobot: 0 }],
  xodimsiz: [{ id: 31, tur: 'chiqim', raqam: 3, yil: 2026, sana: '2026-11-04', summa: 100000, asos: null }], kadr_id: null, orderlar: null, hisobotlar: null, kirimlar: null, xarajatlar: null, ...q,
});
const birinchi = () => d({ kadr_id: 4, orderlar: [{ id: 1, tur: 'chiqim', raqam: 1, yil: 2026, sana: '2026-11-02', summa: 700000, asos: null, holat: 'faol' }],
  hisobotlar: [{ id: 8, raqam: 1, yil: 2026, sana: '2026-11-05', summa: 200000, izoh: null, holat: 'faol', cheklar: [{ id: 1, tur: 'ombor', chek_raqam: '5', chek_sana: '2026-11-05', summa: 200000, dt_kod: '1010', izoh: null, obyekt: null, material: 'Mix', keyin_qarzga: true }] }],
  kirimlar: [], xarajatlar: [{ id: 77, sana: '2026-11-06', kat: 'МАШ', summa: 300000, hujjat: null, izoh: 'kran', obyekt: 'Sinov obyekt' }] });
beforeEach(() => { m.ol.mockImplementation(async (_k: number, kadr?: number | null) => ({ ok: true, d: kadr === 4 ? birinchi() : d() })); m.yoz.mockResolvedValue({ ok: true, raqam: 2, yil: 2026, xodimda: 200000 }); m.tasdiq.mockResolvedValue(true); m.kitob.mockResolvedValue({ ok: true, natija: { ok: true, kassa_hisob: '5010', ochilish: 0, yopilish: 9e6, kunlar: [], orderlar: [] } }); });
afterEach(() => { cleanup(); vi.clearAllMocks(); });
const och = (yozadi = true) => render(<Hisobdorlar kid={1} versiya={0} hisoblar={HISOBLAR} yozadi={yozadi} onOzgardi={vi.fn()} />);

describe('Xodimdagi naqd pul', () => {
  it('kimda qancha qolgani, qarz tomoni va xodimsiz order ko‘rinadi', async () => {
    och();
    const j = within(await screen.findByRole('table', { name: 'Kimda qancha qolgan' }));
    expect(j.getAllByRole('row')).toHaveLength(3); expect(j.queryByText('Pulsiz')).toBeNull();
    expect(j.getByText('kompaniya unga qarz')).toBeTruthy(); expect(j.getByText('ishdan ketgan')).toBeTruthy(); expect(j.getByText(/^02\.11\.2026 dan/)).toBeTruthy();
    fireEvent.change(screen.getByRole('combobox', { name: 'РКО № 3/2026: xodim' }), { target: { value: '5' } });
    await waitFor(() => expect(m.yoz).toHaveBeenCalledWith(1, { amal: 'bogla', order_id: 31, kadr_id: 5 }, expect.any(String)));
  });
  it('chek oldin yozilgan xarajatni yopadi; shubha odamdan so‘raladi va o‘sha operatsiya bilan ketadi', async () => {
    m.yoz.mockResolvedValueOnce({ ok: false, code: 'SHUBHA', shubha: [{ kod: 'TAKROR_CHEK', qator: 1 }] });
    och(); fireEvent.click(await screen.findByRole('button', { name: 'Sinov Birinchi' }));
    fireEvent.change(await screen.findByRole('textbox', { name: '1-chek raqami' }), { target: { value: '12' } });
    await screen.findByRole('option', { name: /kran/ });
    fireEvent.change(screen.getByRole('combobox', { name: '1-chek hujjati' }), { target: { value: '77' } });
    fireEvent.click(screen.getByRole('button', { name: 'Hisobotni yozish' }));
    await waitFor(() => expect(m.yoz).toHaveBeenCalledTimes(2));
    expect(m.tasdiq.mock.calls[0][0].matn).toContain('1-chek: shu raqam, sana va summadagi chek oldin yozilgan');
    const [a, b] = m.yoz.mock.calls; expect(a[2]).toBe(b[2]); expect(a[1]).not.toHaveProperty('tasdiq');
    expect(b[1]).toMatchObject({ amal: 'hisobot', kadr_id: 4, tasdiq: ['TAKROR_CHEK'], cheklar: [{ tur: 'xarajat', chek_raqam: '12', summa: '300000', xarajat_id: 77 }] });
  });
  it('shubha rad etilsa hech narsa yozilmaydi; xato qaysi chekdaligini aytadi', async () => {
    m.yoz.mockResolvedValueOnce({ ok: false, code: 'SHUBHA', shubha: [{ kod: 'QOLDIQDAN_KOP', jami: 9, qoldiq: 5 }] }); m.tasdiq.mockResolvedValueOnce(false);
    och(); fireEvent.click(await screen.findByRole('button', { name: 'Sinov Birinchi' }));
    fireEvent.change(await screen.findByRole('textbox', { name: '1-chek raqami' }), { target: { value: '12' } });
    fireEvent.change(screen.getByRole('combobox', { name: '1-chek hujjati' }), { target: { value: '77' } });
    fireEvent.click(screen.getByRole('button', { name: 'Hisobotni yozish' }));
    await waitFor(() => expect(m.tasdiq).toHaveBeenCalled()); expect(m.yoz).toHaveBeenCalledTimes(1);
    m.yoz.mockResolvedValueOnce({ ok: false, code: 'HUJJATDAN_KOP', qator: 1, qolgan: 50 });
    await waitFor(() => expect((screen.getByRole('button', { name: 'Hisobotni yozish' }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: 'Hisobotni yozish' }));
    expect((await screen.findByRole('alert')).textContent).toContain('1-chek: summa hujjatning yopilmagan qismidan ko‘p (qolgani 50)');
  });
  it('keyin qarzga yozilgan kirim ogohlantiradi; bekor qilish tasdiq so‘raydi', async () => {
    och(); fireEvent.click(await screen.findByRole('button', { name: 'Sinov Birinchi' }));
    expect(await screen.findByText(/omborda ikki marta turibdi/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Hisobot №1/2026 ni bekor qilish' }));
    await waitFor(() => expect(m.yoz).toHaveBeenCalledWith(1, { amal: 'hisobot_bekor', id: 8 }, expect.any(String)));
  });
  it('yozish huquqi yo‘q odamda forma yo‘q; server tayyor bo‘lmasa aytiladi', async () => {
    och(false); fireEvent.click(await screen.findByRole('button', { name: 'Sinov Birinchi' })); await screen.findByText('Avans hisobotlari');
    expect(screen.queryByRole('button', { name: 'Hisobotni yozish' })).toBeNull(); expect(screen.queryByRole('button', { name: 'Orderni yozish' })).toBeNull(); cleanup();
    m.ol.mockResolvedValue({ ok: false, code: 'FUNKSIYA_YOQ' }); och(); expect((await screen.findByRole('status')).textContent).toContain('hali yoqilmagan');
  });
  it('shakl va kun hisobi', () => {
    expect(hisobdorTekshir(d())).not.toBeNull(); expect(hisobdorTekshir({ ...d(), jami: null })).toBeNull(); expect(hisobdorTekshir({ ok: true, tor: true, hisob: '4230', xodimlar: [] })).not.toBeNull();
    expect([kunOtdi('2026-11-02', '2026-11-12'), kunOtdi(null, '2026-11-12'), kunOtdi('2026-11-12', '2026-11-12')]).toEqual([10, null, 0]);
  });
});

describe('Kassa: 4230 hisobi', () => {
  const kassa = () => render(<Kassa kid={1} davr={{ dan: '2026-11-01', gacha: '2026-11-30' }} versiya={0} hisoblar={HISOBLAR} yozadi onOzgardi={vi.fn()} />);
  const tola = async (q: string) => { fireEvent.change(await screen.findByRole('combobox', { name: 'Qarshi hisob' }), { target: { value: q } }); fireEvent.change(screen.getByRole('textbox', { name: 'Summa' }), { target: { value: '5000' } }); };
  it('xodim tanlanmaguncha yozilmaydi, keyin xodim bilan ketadi', async () => {
    kassa(); await tola('4230');
    const s = await screen.findByRole('combobox', { name: 'Xodim' }); expect((screen.getByRole('button', { name: 'Yozish' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(s, { target: { value: '4' } }); m.yoz.mockResolvedValueOnce({ ok: false, code: 'QAYTIM_KOP', qoldiq: 10 }); fireEvent.click(screen.getByRole('button', { name: 'Yozish' }));
    await waitFor(() => expect(m.yoz).toHaveBeenCalledTimes(2)); expect(m.kassa).not.toHaveBeenCalled();
    expect(m.yoz.mock.calls[0][1]).toMatchObject({ amal: 'order', kadr_id: 4, summa: '5000' }); expect(m.yoz.mock.calls[1][1]).toMatchObject({ qaytim_tasdiq: true });
  });
  it('boshqa hisobda va server tayyor bo‘lmaganda avvalgi yo‘l', async () => {
    m.kassa.mockResolvedValue({ ok: true, raqam: 1 }); m.ol.mockResolvedValue({ ok: false, code: 'FUNKSIYA_YOQ' });
    kassa(); await tola('4230'); await waitFor(() => expect(m.ol).toHaveBeenCalled()); expect(screen.queryByRole('combobox', { name: 'Xodim' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Yozish' })); await waitFor(() => expect(m.kassa).toHaveBeenCalledTimes(1)); expect(m.yoz).not.toHaveBeenCalled();
  });
});
