/** «Sifat rejasi» ekrani: PPR reestri, nuqtalar, andoza, ruxsat va server yangilanmagan holat. Sintetik ma'lumot, tarmoq yo'q. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const m = vi.hoisted(() => ({ ppr: vi.fn(), nuqta: vi.fn(), royxat: vi.fn(), meta: vi.fn(), cov: vi.fn(), toast: vi.fn(), ruxsat: vi.fn(), faqat: vi.fn(), yukla: vi.fn() }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
vi.mock('../../umumiy/kontekst/useRuxsat', () => ({ useRuxsat: m.ruxsat }));
vi.mock('../../umumiy/kontekst/FaqatOqish', () => ({ useFaqatOqish: m.faqat }));
vi.mock('../../api/t2-sifat-reja', async (asl) => ({ ...await asl<object>(), rejaRoyxatOl: m.royxat, pprYoz: m.ppr, nuqtaYoz: m.nuqta }));
vi.mock('../../api/t2-aosr', async (asl) => ({ ...await asl<object>(), sbQatorMetaOl: m.meta, sbAosrCoverageOl: m.cov }));
vi.mock('./sifat-korinish', async (asl) => ({ ...await asl<object>(), sifatFaylYukla: m.yukla }));

import { SifatRejaKorinish } from './SifatRejaKorinish';
import type { NuqtaYozuv, PprYozuv } from '../../lib/quruvchi/sifat-reja';

const META = [{ id: 1, ota_id: null, tartib: 1, tur: 'rz', nom: 'Razdel' }, { id: 11, ota_id: 1, tartib: 1, tur: 'bl', nom: 'Устройство бетонной подготовки' }, { id: 12, ota_id: 1, tartib: 2, tur: 'bl', nom: 'Окраска стен' }];
const P = (o: Partial<PprYozuv>): PprYozuv => ({ id: 1, tur: 'ppr', nom: 'Sintetik PPR', raqam: 'P-1', reviziya: '0', holat: 'tasdiqlangan', tasdiqladi: 'Bosh muhandis', tasdiqSana: '2027-01-05', amalBoshi: '2027-01-05', amalTugash: null,
  oldingiId: null, documentId: 500, fayl: 'ppr.pdf', izoh: null, versiya: 3, ishlar: [11], eskiIshlar: 1, ...o });
const N = (o: Partial<NuqtaYozuv>): NuqtaYozuv => ({ id: 1, qatorId: 11, ishKod: 'E1', ishNom: 'Beton ishi', ishFaol: true, tur: 'qabul', nima: 'Akt', masul: null, dalil: 'aosr', talab: null, davriylik: null, versiya: 1, bajarilish: 'ochiq',
  dalilSoni: 0, dalilRaqamlar: null, belgiFio: null, belgiSana: null, belgiIzoh: null, ...o });
const berish = (pprlar: PprYozuv[], nuqtalar: NuqtaYozuv[]) => m.royxat.mockResolvedValue({ ok: true, data: { pprlar, nuqtalar }, tashlandi: 0 });
const och = async () => { render(<MemoryRouter><SifatRejaKorinish kompaniyaId={5} obyektId={7} bugun="2027-03-10" /></MemoryRouter>); await screen.findByTestId('maydon-reja'); };

beforeEach(() => { for (const f of Object.values(m)) f.mockReset(); m.ruxsat.mockReturnValue(true); m.faqat.mockReturnValue(false); m.meta.mockResolvedValue(META); m.cov.mockResolvedValue({ ok: true, qatorlar: [] }); m.ppr.mockResolvedValue({ ok: true, id: 1, ogoh: [], chetda: null, qayta: false }); m.nuqta.mockResolvedValue({ ok: true, id: null, ogoh: [], chetda: null, qayta: false, qoshildi: 3, otkazildi: 1 }); });
afterEach(cleanup);

describe('PPR bo‘limi', () => {
  it('nechta ish hujjatsiz ekani ko‘rinadi; fakt to‘silmasligi yozilgan', async () => {
    berish([P({}), P({ id: 2, raqam: 'P-2', holat: 'qoralama', tasdiqladi: null, tasdiqSana: null, amalBoshi: null, ishlar: [12], documentId: null, fayl: null })], []);
    await och();
    expect(screen.getByTestId('ppr-qamrov').textContent).toBe('2 ta ishdan 1 tasi tasdiqlangan PPR yoki texnologik karta bilan');
    const d = screen.getByText(/Tasdiqlangan hujjati yo‘q ishlar/).closest('details')!;
    d.open = true; fireEvent(d, new Event('toggle'));
    expect((await screen.findByTestId('pprsiz')).textContent).toBe('Окраска стенPPR / texkarta tasdiqlanmagan');
    expect(screen.getByText('Bu faqat ko‘rsatma: fakt kiritish to‘xtatilmaydi.')).toBeTruthy();
    expect(screen.getAllByTestId('ppr-karta')[0].textContent).toContain('eski smetada qolgan: 1');
  });
  it('yangi hujjat: fayl yuklanadi, tanlangan ish va rekvizitlar yuboriladi; aloqa uzilib qayta bosilsa o‘sha operation_id', async () => {
    berish([], []); m.yukla.mockResolvedValue({ ok: true, id: 501 });
    m.ppr.mockResolvedValueOnce({ ok: false, yoq: false, code: null, xato: 'Tarmoq: uzildi' });
    await och();
    fireEvent.click(screen.getByTestId('reja-ppr'));
    const f = screen.getByTestId('ppr-forma');
    expect(within(f).getByTestId('ppr-forma-saqla')).toHaveProperty('disabled', true);
    fireEvent.change(within(f).getByLabelText('Raqami'), { target: { value: ' PPR-7 ' } });
    fireEvent.change(within(f).getByLabelText('Nomi'), { target: { value: 'Beton ishlari' } });
    const fayl = new File(['x'], 'ppr.pdf');
    fireEvent.change(within(f).getByLabelText(/Fayl/), { target: { files: [fayl] } });
    fireEvent.click(within(f).getByLabelText(/Устройство бетонной/));
    fireEvent.click(within(f).getByTestId('ppr-forma-saqla'));
    await waitFor(() => expect(m.toast).toHaveBeenCalledWith('Tarmoq: uzildi', 'danger'));
    fireEvent.click(within(f).getByTestId('ppr-forma-saqla'));
    await waitFor(() => expect(m.toast).toHaveBeenCalledWith('Saqlandi', 'ok'));
    expect(m.yukla).toHaveBeenCalledTimes(1);
    expect(m.yukla).toHaveBeenCalledWith(5, fayl, 'loyiha_ish_ishlab_chiqarish');
    expect(m.ppr.mock.calls[1][0]).toEqual({ kompaniyaId: 5, obyektId: 7, amal: 'saqla', id: null, documentId: 501, ishlar: [11], malumot: { tur: 'ppr', nom: 'Beton ishlari', raqam: 'PPR-7', reviziya: '', izoh: '' } });
    expect(m.ppr.mock.calls[1][1]).toBe(m.ppr.mock.calls[0][1]);
    await waitFor(() => expect(m.royxat).toHaveBeenCalledTimes(2));
  });
  it('tasdiq: kim va qachon majburiy; yangi reviziya eskisini almashtirishi oldindan aytiladi', async () => {
    berish([P({}), P({ id: 2, holat: 'qoralama', reviziya: '1', oldingiId: 1, versiya: 1, tasdiqladi: null, tasdiqSana: null, amalBoshi: null })], []);
    await och();
    const [eski, yangi] = screen.getAllByTestId('ppr-karta');
    expect(within(eski).queryByText('Yangi reviziya')).toBeNull(); // ochiq qoralama reviziya bor
    fireEvent.click(within(yangi).getByText('Tasdiqni belgilash'));
    const f = within(yangi).getByTestId('ppr-tasdiq');
    expect(f.textContent).toContain('Oldingi reviziya (0) shu kundan almashtirilgan bo‘ladi.');
    expect(within(f).getByTestId('ppr-tasdiq-saqla')).toHaveProperty('disabled', true);
    fireEvent.change(within(f).getByLabelText(/Kim tasdiqlagan/), { target: { value: 'Bosh muhandis' } });
    // Oldingi reviziya 05.01.2027 dan amalda: undan erta boshlanadigan reviziya yuborilmaydi (bo'sh sana — tasdiqlangan kundan)
    fireEvent.change(within(f).getByLabelText('Tasdiqlangan sana'), { target: { value: '2027-01-04' } });
    expect(within(f).getByTestId('ppr-tasdiq-saqla')).toHaveProperty('disabled', true); expect(f.textContent).toContain('Oldingi reviziya 2027-01-05 dan amal qiladi');
    fireEvent.change(within(f).getByLabelText('Tasdiqlangan sana'), { target: { value: '2027-03-09' } });
    fireEvent.click(within(f).getByTestId('ppr-tasdiq-saqla'));
    await waitFor(() => expect(m.ppr).toHaveBeenCalledTimes(1));
    expect(m.ppr.mock.calls[0][0]).toEqual({ kompaniyaId: 5, obyektId: 7, amal: 'tasdiqla', id: 2, malumot: { versiya: 1, tasdiqladi_fio: 'Bosh muhandis', tasdiq_sana: '2027-03-09', amal_boshi: undefined } });
  });
});

describe('Nazorat nuqtalari', () => {
  it('bajarilgani dalil bilan ko‘rinadi; dalilli nuqtada qo‘lda belgi yo‘q, dalilsizida bor', async () => {
    berish([], [N({ id: 1 }), N({ id: 2, dalil: 'lab', tur: 'laboratoriya', nima: 'Protokol', bajarilish: 'muammo', dalilSoni: 2, dalilRaqamlar: 'LP-1, LP-2' }), N({ id: 3, dalil: null, tur: 'operatsion', nima: 'Qolip', dalilSoni: null }), N({ id: 4, bajarilish: 'bajarildi', dalilSoni: 1, dalilRaqamlar: 'AK-70', nima: 'Boshqa akt' })]);
    await och();
    expect(['ochiq', 'kutilmoqda', 'muammo', 'bajarildi'].map((k) => within(screen.getByTestId(`son-${k}`)).getByText(/^\d+$/).textContent)).toEqual(['2', '0', '1', '1']);
    let q = screen.getAllByTestId('nuqta');
    expect(q.map((x) => x.getAttribute('data-bajarilish'))).toEqual(['ochiq', 'muammo', 'ochiq']); // bajarilgani sukutda yashirin
    expect(q[1].textContent).toContain('LP-1, LP-2');
    expect(within(q[0]).queryByText('Bajarildi deb belgilash')).toBeNull();
    fireEvent.click(within(q[2]).getByText('Bajarildi deb belgilash'));
    const f = within(q[2]).getByTestId('belgi-forma');
    fireEvent.change(within(f).getByLabelText(/Kim tekshirdi/), { target: { value: 'Prorab' } });
    fireEvent.click(within(f).getByTestId('belgi-forma-saqla'));
    await waitFor(() => expect(m.nuqta).toHaveBeenCalledTimes(1));
    expect(m.nuqta.mock.calls[0][0]).toEqual({ kompaniyaId: 5, obyektId: 7, amal: 'belgila', id: 3, malumot: { belgi_fio: 'Prorab', belgi_sana: '2027-03-10', belgi_izoh: '', versiya: 1 } });
    fireEvent.click(screen.getByTestId('son-bajarildi'));
    q = screen.getAllByTestId('nuqta');
    expect(q.map((x) => x.textContent!.includes('AK-70'))).toEqual([true]);
  });
  it('andoza: taklif ko‘rsatiladi, foydalanuvchi turini olib tashlashi mumkin, keyin yuboriladi', async () => {
    berish([], [N({ id: 1, dalil: 'aosr' })]);
    await och();
    fireEvent.click(screen.getByTestId('reja-shablon'));
    const f = screen.getByTestId('shablon-forma');
    fireEvent.click(within(f).getByText('Topilganlarning hammasini tanlash (2)'));
    expect(within(f).getByTestId('shablon-taklif').textContent).toBe('Taklif qilinadiIjro sxemasi: 1Laboratoriya protokoli: 1'); // АОСР rejada bor; bo'yoq yashirin emas
    fireEvent.click(within(f).getByLabelText(/Ijro sxemasi/));
    fireEvent.change(within(f).getByLabelText(/Mas‘ul/), { target: { value: 'PTO' } });
    fireEvent.click(within(f).getByTestId('shablon-forma-saqla'));
    await waitFor(() => expect(m.nuqta).toHaveBeenCalledTimes(1));
    expect(m.nuqta.mock.calls[0][0].nuqtalar).toEqual([{ qator_id: 11, tur: 'laboratoriya', dalil: 'lab', nima: 'Laboratoriya protokoli: бетон', manba: 'shablon', masul: 'PTO' }]);
    expect(m.toast).toHaveBeenCalledWith('3 ta nuqta qo‘shildi · 1 tasi oldindan bor edi', 'ok');
  });
  it('eski smeta versiyasida qolgan nuqta ogohlantiriladi, songa kirmaydi', async () => {
    berish([], [N({ ishFaol: false })]);
    await och();
    expect(screen.getByTestId('nuqta-eski').textContent).toContain('1 ta nuqta eski smeta');
    expect(within(screen.getByTestId('son-ochiq')).getByText('0')).toBeTruthy();
  });
});

describe('chegaralar', () => {
  it('server yangilanmagan: sabab ko‘rinadi, ekran yiqilmaydi', async () => {
    m.royxat.mockResolvedValue({ ok: false, yoq: true, sabab: 'Sifat rejasi va PPR reestri bu bazada hali yoqilmagan (server yangilanishi kutilmoqda).' });
    await och();
    expect(screen.getByTestId('sifat-yoq').textContent).toMatch(/hali yoqilmagan/);
    expect(screen.queryByTestId('reja-ppr')).toBeNull();
  });
  it('faqat o‘qiydigan odamda yozish tugmalari yo‘q', async () => {
    m.ruxsat.mockReturnValue(false); berish([P({}), P({ id: 2, holat: 'qoralama', raqam: 'P-2' })], [N({ dalil: null })]);
    await och();
    for (const x of ['Hujjat qo‘shish', 'Tasdiqni belgilash', 'Bekor qilish', 'Bajarildi deb belgilash', 'Olib tashlash', 'Andozadan taklif']) expect(screen.queryByText(x)).toBeNull();
  });
});
