import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ tafsilot: vi.fn(), taklif: vi.fn(), buyRoyxat: vi.fn(), buyTafsilot: vi.fn(), otish: vi.fn(), tolov: vi.fn(), toast: vi.fn() }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
vi.mock('../../api/t2-tender', async (a) => ({ ...(await a<typeof import('../../api/t2-tender')>()), tenderTafsilotOl: m.tafsilot, tenderTaklifBer: m.taklif }));
vi.mock('../../api/t2-buyurtma', async (a) => ({ ...(await a<typeof import('../../api/t2-buyurtma')>()), buyurtmalarOl: m.buyRoyxat, buyurtmaTafsilotOl: m.buyTafsilot, buyurtmaOtish: m.otish, buyurtmaTolovHolatiOl: m.tolov }));
vi.mock('../../api/t2-tomon', async (a) => ({ ...(await a<typeof import('../../api/t2-tomon')>()), aloqalarOl: async () => ({ ok: true, natija: [] }) }));
vi.mock('../../api/t2-yuk-tashish', async (a) => ({ ...(await a<typeof import('../../api/t2-yuk-tashish')>()), ytBuyurtmaYuklar: async () => ({ ok: true, natija: {} }) }));

import { SorovTaklif } from './SorovTaklif';
import { BuyurtmaKabinet } from '../../components/buyurtma/BuyurtmaKabinet';
import { BuyurtmaRoyxati } from '../../components/buyurtma/BuyurtmaRoyxati';
import { jonatmaIzohi } from '../../components/buyurtma/Jonatma';
import { amalKuni, ozTarixi, ozNarx } from '../../lib/yetkazuvchi/taklif-tarix';
import { xaridorQarzlari } from '../../lib/yetkazuvchi/qarz';
import type { TenderTafsilot } from '../../api/t2-tender';
import type { TolovHolatiQator } from '../../api/t2-buyurtma';

const tender = (id: number, nom: string, takliflar: unknown[]) => ({
  rfq: { id, nom, raqam: null, valyuta: 'UZS', qqs_foiz: 12, tolov_sharti: null, izoh: null, muddat: null, obyekt_id: null },
  ruxsat: { taklif: true },
  qatorlar: [{ id: id * 10, nom: 'Sement M400', birlik: 'тн', miqdor: 10, talab_sana: '2026-02-01', yetkazish_joyi: 'Sklad 1', spets: null }],
  takliflar,
}) as unknown as TenderTafsilot;
const taklif = (kompaniya: number, narx: number, rfqQator: number, yaratildi = '2026-01-01T00:00:00Z') => ({
  yetkazuvchi_kompaniya_id: kompaniya, holat: 'yutqazdi', yaratildi, yetkazish_narx: null, tolov_sharti: '50% oldindan', amal_kun: 10, kafolat_oy: null,
  qatorlar: [{ rfq_qator_id: rfqQator, narx, muddat_kun: 3 }],
});

beforeEach(() => Object.values(m).forEach((f) => f.mockReset()));
afterEach(cleanup);

describe('o‘z narx tarixi', () => {
  it('faqat o‘z kompaniyasi, eng yangisi; boshqa yetkazuvchi narxi olinmaydi', () => {
    const { narxlar } = ozTarixi([tender(1, 'A', [taklif(7, 900, 10, '2026-01-01'), taklif(8, 1, 10, '2026-03-01')]), tender(2, 'B', [taklif(7, 950, 20, '2026-02-01')])], 7, 99);
    expect(ozNarx(narxlar, 'Sement  M400', 'тн', 'UZS')?.narx).toBe(950);
    expect(ozNarx(narxlar, 'Sement M400', 'тн', 'USD')).toBeNull();
  });
  it('amal sanasi kunlarga aylanadi', () => {
    expect(amalKuni('2026-01-11', '2026-01-01')).toBe(10);
    expect(amalKuni('2026-01-01', '2026-01-01')).toBeNull();
  });
  it('narx QQS bilan yozilsa aynan o‘sha narx yuboriladi, taklif ko‘rinishida ham o‘sha jami; server bilmasa tanlov chiqmaydi', async () => {
    const yangi = tender(5, 'Yangi', []); yangi.rfq.qqs_bilan_narx = true; yangi.qatorlar[0].miqdor = 25;
    m.tafsilot.mockImplementation(async (_k: number, id: number) => ({ ok: true, natija: id === 5 ? yangi : tender(1, 'Eski tender', [taklif(7, 900, 10)]) }));
    m.taklif.mockResolvedValue({ ok: true });
    const r = render(<SorovTaklif kompaniyaId={7} kompaniyaNom="Biz" egasiNom="X" rfqId={5} tarixIdlar={[1]} yuborildi={() => {}} />);
    await screen.findByDisplayValue('900');
    fireEvent.click(screen.getByRole('radio', { name: 'QQS bilan' }));
    const kirit = screen.getByLabelText('Narx (QQS bilan): Sement M400') as HTMLInputElement;
    expect(kirit.value.replace(/\D/g, '')).toBe('1008');
    fireEvent.change(kirit, { target: { value: '1150000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tijorat taklifi ko‘rinishi' }));
    expect(screen.getByTestId('hujjat-jami').textContent!.replace(/\s/g, '')).toContain('28750000');
    fireEvent.click(screen.getByRole('button', { name: 'Taklif yuborish' }));
    await waitFor(() => expect(m.taklif).toHaveBeenCalled());
    expect(m.taklif.mock.calls[0][1].qatorlar[0]).toMatchObject({ narx: 1026785.71, narx_qqs_bilan: 1150000 });
    r.unmount(); m.tafsilot.mockImplementation(async (_k: number, id: number) => ({ ok: true, natija: tender(id, 'Eski server', []) }));
    render(<SorovTaklif kompaniyaId={7} kompaniyaNom="Biz" egasiNom="X" rfqId={5} tarixIdlar={[]} yuborildi={() => {}} />);
    await screen.findByLabelText('Narx (QQS siz): Sement M400'); expect(screen.queryByTestId('narx-usuli')).toBeNull();
  });
  it('forma oxirgi narxdan to‘ladi va yuboriladi', async () => {
    m.tafsilot.mockImplementation(async (_k: number, id: number) => ({ ok: true, natija: id === 5 ? tender(5, 'Yangi', []) : tender(1, 'Eski tender', [taklif(7, 900, 10)]) }));
    m.taklif.mockResolvedValue({ ok: true });
    const yuborildi = vi.fn();
    render(<SorovTaklif kompaniyaId={7} kompaniyaNom="Biz" egasiNom="Xaridor MChJ" rfqId={5} tarixIdlar={[1]} yuborildi={yuborildi} />);
    await screen.findByDisplayValue('900');
    expect(screen.getByTestId('narx-manba-50').textContent).toContain('Eski tender');
    expect(screen.getByText(/Sklad 1/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Taklif yuborish' }));
    await waitFor(() => expect(yuborildi).toHaveBeenCalled());
    expect(m.taklif.mock.calls[0][1]).toMatchObject({ rfqId: 5, qatorlar: [{ rfq_qator_id: 50, narx: 900, muddat_kun: 3 }], shart: { qqs_foiz: 12, tolov_sharti: '50% oldindan' } });
  });
});

describe('qarz xaridor bo‘yicha', () => {
  const q = (p: Partial<TolovHolatiQator>) => ({ buyurtma_id: 1, xaridor_kompaniya_id: 2, xaridor_nom: 'X MChJ', ruxsat: true, shartnoma_id: 4, qabul_qqs_bilan: 100, tolangan_qqs_bilan: 40, qarz_qqs_bilan: 260, ...p }) as TolovHolatiQator;
  it('bitta shartnoma ikki buyurtmada bir marta olinadi; qabul buyurtmalar bo‘yicha qo‘shiladi', () => {
    expect(xaridorQarzlari([q({}), q({ buyurtma_id: 2, qabul_qqs_bilan: 200 })])[0]).toMatchObject({ qabul: 300, tolangan: 40, qarz: 260, sabab: null });
  });
  it('ruxsat yo‘q yoki shartnoma yo‘q — null va sabab (0 emas)', () => {
    expect(xaridorQarzlari([q({ ruxsat: false })])[0]).toMatchObject({ qarz: null, sabab: 'Xaridor to‘lov holatini sizga ochmagan' });
    expect(xaridorQarzlari([q({ shartnoma_id: null })])[0].qarz).toBeNull();
  });
});

describe('buyurtma', () => {
  const b = { id: 4, holat: 'tayyor', versiya: 7, xaridor_kompaniya_id: 2, ijrochi_kompaniya_id: 7, qator_soni: 1, summa_nds_siz: null };
  it('«Yuk xati bilan jo‘natdim»: eski izoh saqlanadi, raqam/sana/miqdor qo‘shiladi', async () => {
    expect(jonatmaIzohi('Eshik oldiga', { raqam: '15', sana: '2026-01-05', miqdor: 'Sement: 10 т' })).toBe('Eshik oldiga\nYuk xati № 15 · 05.01.2026 · Sement: 10 т');
    m.buyRoyxat.mockResolvedValue({ ok: true, qatorlar: [b] });
    m.tolov.mockResolvedValue({ ok: true, qatorlar: [] });
    m.buyTafsilot.mockResolvedValue({ ok: true, buyurtma: { id: 4, izoh: null, shart: {}, olish: {} }, qatorlar: [{ id: 1, nom: 'Sement', birlik: 'т', miqdor: 10, narx: null, qabul_miqdor: null, qabul_holat: null }] });
    m.otish.mockResolvedValue({ ok: true });
    render(<MemoryRouter><BuyurtmaKabinet kompaniyaId={7} /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Yuk xati bilan jo‘natdim' }));
    fireEvent.change(await screen.findByLabelText('Yuk xati №'), { target: { value: '15' } });
    fireEvent.click(screen.getByRole('button', { name: 'Jo‘natildi deb belgilash' }));
    await waitFor(() => expect(m.otish).toHaveBeenCalled());
    expect(m.otish.mock.calls[0][1]).toMatchObject({ buyurtmaId: 4, kutilganVersiya: 7, holat: 'topshirildi' });
    expect(m.otish.mock.calls[0][1].izoh).toContain('Yuk xati № 15');
  });
  it('ro‘yxatsiz javobda sahifa yiqilmaydi (xaridor va yetkazuvchi tomoni)', async () => {
    m.buyRoyxat.mockResolvedValue({ ok: true });
    m.tolov.mockResolvedValue({ ok: true });
    render(<MemoryRouter><BuyurtmaRoyxati kompaniyaId={7} yetkazuvchilar={[]} yangilash={0} /><BuyurtmaKabinet kompaniyaId={7} /></MemoryRouter>);
    await waitFor(() => expect(screen.getAllByRole('alert').length).toBe(2));
    expect(screen.getAllByRole('alert')[0].textContent).toBe('Server noto‘g‘ri javob qaytardi');
  });
});
