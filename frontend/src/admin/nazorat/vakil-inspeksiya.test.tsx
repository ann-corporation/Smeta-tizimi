/** Buyurtmachi tayinlagan texnadzor (vakil) obyektda ishlaydi; davlat inspeksiyasida qaror tugmalari yo'q. Ma'lumot sintetik. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({
  aloqalarOl: vi.fn(), zakazchikObyektlarOl: vi.fn(), nazoratTayinlarOl: vi.fn(), taqdimTafsilotOl: vi.fn(), taqdimQarori: vi.fn(),
  nazoratUyOl: vi.fn(), nazoratQabulOl: vi.fn(), aosrStolOl: vi.fn(), tekshiruvYoz: vi.fn(), davlatKartaOl: vi.fn(),
}));
vi.mock('../zakazchik/AosrRemarklar', () => ({ AosrRemarklar: (p: { taqdimId: number; kelgan: boolean }) => <div data-testid="remarklar">{`${p.taqdimId}:${p.kelgan}`}</div> }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: vi.fn() }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: { id: 5, nom: 'Nazorat X' } }) }));
vi.mock('../../api/t2-tomon', async (asl) => ({ ...(await asl<typeof import('../../api/t2-tomon')>()), aloqalarOl: m.aloqalarOl, zakazchikObyektlarOl: m.zakazchikObyektlarOl,
  nazoratTayinlarOl: m.nazoratTayinlarOl, taqdimTafsilotOl: m.taqdimTafsilotOl, taqdimQarori: m.taqdimQarori }));
vi.mock('../../api/t2-nazorat', async (asl) => ({ ...(await asl<typeof import('../../api/t2-nazorat')>()), nazoratUyOl: m.nazoratUyOl, nazoratQabulOl: m.nazoratQabulOl, aosrStolOl: m.aosrStolOl, tekshiruvYoz: m.tekshiruvYoz }));
vi.mock('../../api/t2-davlat-nazorat', async (asl) => ({ ...(await asl<typeof import('../../api/t2-davlat-nazorat')>()), davlatKartaOl: m.davlatKartaOl }));
vi.mock('../../api/t2-lab-sorov', async (asl) => ({ ...(await asl<typeof import('../../api/t2-lab-sorov')>()), labNatijalarOl: vi.fn(async () => ({ ok: true, natija: [] })) }));
vi.mock('./KechikkanPredpisaniyalar', () => ({ KechikkanPredpisaniyalar: () => null }));
vi.mock('./TekshiruvTaklif', () => ({ TekshiruvTaklif: () => null }));
vi.mock('./KorikPanellari', () => ({ AosrDalillari: () => <div data-testid="dalillar" />, F2Tekshiruvi: () => null }));
vi.mock('../zakazchik/AosrLabPaneli', () => ({ AosrLabPaneli: () => null, LabProtokolKorinish: () => null }));
vi.mock('../zakazchik/TaqdimlarInbox', () => ({ Tafsilot: ({ id }: { id: number }) => <button type="button" data-testid="tafsilot">Qabul qilish {id}</button> }));

import NazoratUy from './NazoratUy';
import TekshiruvForma from './TekshiruvForma';
import NazoratAosrStoli from './NazoratAosrStoli';
import { DavlatNazoratKarta } from './DavlatNazoratKarta';
import { aktgaQarorMumkin, faqatInspeksiya, nomidanXaritasi } from './nazorat-rol';

/** Aloqa 70 — buyurtmachi (kompaniya 11) bilan; obyekt 101 egasi — pudratchi (kompaniya 1). */
const aloqa = (o: Record<string, unknown> = {}) => ({ id: 70, holat: 'faol', men_rol: 'texnadzor', qarshi_rol: 'zakazchik', qarshi_kompaniya_id: 11, qarshi_nom: 'Buyurtmachi B', ...o });
const vakilObyekt = { aloqa_id: 70, qarshi_kompaniya_id: 1, qarshi_nom: 'Qurilish A', qarshi_rol: 'bosh_pudratchi', obyekt_id: 101, obyekt_nom: 'Maktab', shartnoma: null, f2: null, kutayotgan_taqdim: 1, vakil: true, nomidan_kompaniya_id: 11, nomidan_nom: 'Buyurtmachi B' };
const olgan = (amallar: string[]) => ({ id: 4, nomidan_kompaniya_id: 11, nomidan_nom: 'Buyurtmachi B', obyekt_id: 101, obyekt_nom: 'Maktab', resurslar: ['obyekt_holat', 'f2', 'aosr'], amallar, boglanish_turi: 'vakil' });
const tayin = (o: Record<string, unknown> = {}) => ({ ok: true, natija: { bergan: [], olgan: [], xodimlar: [], kim_tekshiradi: [], ...o } });
const jami = { aosr_kutayotgan: 1, f2_kutayotgan: 2, pred_ochiq: 0, pred_qayta_tekshiruv: 0, pred_kechikkan: 0, bugungi_tekshiruv: 0, qoralama_tekshiruv: 0 };
const akt = { taqdim_id: 9, aloqa_id: 3, aosr_id: 6, nom: 'АОСР № 1', obyekt_id: 101, obyekt_nom: 'Maktab', holat: 'yuborilgan', taqdim_vaqti: '2027-01-01T10:00:00Z', qayta: false, ochiq_remark: 0, tekshirishda: 0, kechikkan: 0, bog_soni: 0 };

beforeEach(() => {
  Object.values(m).forEach((f) => f.mockReset());
  localStorage.clear();
  m.aloqalarOl.mockResolvedValue({ ok: true, natija: [aloqa()] });
  m.zakazchikObyektlarOl.mockResolvedValue({ ok: true, natija: [vakilObyekt] });
  m.nazoratTayinlarOl.mockResolvedValue(tayin({ olgan: [olgan(['korish', 'texnik_qaror'])] }));
  m.nazoratUyOl.mockResolvedValue({ ok: true, natija: { jami, obyektlar: [{ obyekt_id: 101, ochiq_pred: 0, tekshirishda: 0, kechikkan: 0, aosr_kutayotgan: 1, f2_kutayotgan: 2, oxirgi_tekshiruv: null }] } });
  m.nazoratQabulOl.mockResolvedValue({ ok: true, natija: { ruxsat: { smeta: true, f2: true, fakt: false, lab: false }, akt_soni: 0, xulosa: { jami: 0 }, qatorlar: [], murojaatlar: [] } });
  m.aosrStolOl.mockResolvedValue({ ok: true, natija: { filtr: 'kutayotgan', jami: { kutayotgan: 1, ochiq_remark: 0, tekshirishda: 0, tuzatishda: 0 }, qatorlar: [akt] } });
  m.taqdimTafsilotOl.mockResolvedValue({ ok: true, natija: { taqdim: { ...akt, id: 9, resurs: 'aosr', snapshot: { raqam: '1' }, kelgan: true }, qatorlar: [], qator_jami: 0, qisqartirilgan: false, butunlik_ok: true, hodisalar: [] } });
});
afterEach(cleanup);

const uy = () => render(<MemoryRouter><NazoratUy /></MemoryRouter>);

describe('tayinlangan texnadzor: uy', () => {
  it('obyekt ko‘rinadi, «X nomidan», tekshiruv havolasi buyurtmachi bilan aloqa orqali', async () => {
    uy();
    const q = await screen.findByTestId('nazorat-obyekt-101');
    expect(q.textContent).toContain('Maktab');
    expect(q.textContent).toContain('Qurilish A');
    expect(within(q).getByTestId('nomidan').textContent).toBe('Buyurtmachi B nomidan');
    expect(within(q).getByRole('link', { name: 'Tekshirish' }).getAttribute('href')).toBe('/admin/nazorat/tekshiruv?aloqa=70&obyekt=101');
    expect(screen.queryByText(/Hali sizga obyekt ochilmagan/)).toBeNull();
  });
  it('qabul oynasi shu aloqa va obyekt bilan ochiladi; АОСР/F2 navbati shu obyektga', async () => {
    uy();
    const q = await screen.findByTestId('nazorat-obyekt-101');
    fireEvent.click(await within(q).findByRole('button', { name: 'Ishlarni qabul qilish' }));
    await screen.findByTestId('nazorat-qabul');
    expect(m.nazoratQabulOl).toHaveBeenCalledWith(5, 70, 101);
    expect(within(q).getByRole('link', { name: /(AOSR|АОСР) kutmoqda/ }).getAttribute('href')).toBe('/admin/taqdimlar?tur=aosr&taqdim_obyekt=101&obyekt_nom=Maktab');
    expect(within(q).getByRole('link', { name: /F2 kutmoqda/ }).getAttribute('href')).toBe('/admin/taqdimlar?tur=f2&taqdim_obyekt=101&obyekt_nom=Maktab');
    expect(screen.getByRole('link', { name: /(AOSR|АОСР) qarori/ })).toBeTruthy();
  });
  it('tayinlangan, lekin obyekt hali ochilmagan: sababi aytiladi', async () => {
    m.zakazchikObyektlarOl.mockResolvedValue({ ok: true, natija: [] });
    uy();
    expect((await screen.findByTestId('vakolat-obyekt-yopiq')).textContent).toContain('Buyurtmachi B');
    expect(screen.getByText(/buyurtmachi sizni shu obyektga texnik nazoratchi qilib tayinlaydi/)).toBeTruthy();
  });
});

describe('tayinlangan texnadzor: tekshiruv', () => {
  it('obyekt o‘zi tanlanadi va tekshiruv buyurtmachi aloqasi bilan yakunlanadi', async () => {
    m.tekshiruvYoz.mockResolvedValue({ ok: true, natija: { id: 1, holat: 'qoralama' } });
    render(<MemoryRouter initialEntries={['/admin/nazorat/tekshiruv']}><TekshiruvForma /></MemoryRouter>);
    expect(await screen.findByRole('option', { name: 'Maktab — Qurilish A (Buyurtmachi B nomidan)' })).toBeTruthy();
    expect((await screen.findByTestId('tekshiruv-nomidan')).textContent).toContain('Qurilish A');
    fireEvent.click(screen.getByRole('button', { name: 'Qoralamani saqlash' }));
    await waitFor(() => expect(m.tekshiruvYoz).toHaveBeenCalledWith(5, expect.objectContaining({ aloqaId: 70, obyektId: 101 })));
  });
  it('obyekt yo‘q bo‘lsa bo‘sh tanlov emas, tushuntirish', async () => {
    m.zakazchikObyektlarOl.mockResolvedValue({ ok: true, natija: [] });
    render(<MemoryRouter><TekshiruvForma /></MemoryRouter>);
    expect(await screen.findByTestId('tekshiruv-obyekt-yoq')).toBeTruthy();
  });
});

describe('davlat inspeksiyasi', () => {
  beforeEach(() => { m.aloqalarOl.mockResolvedValue({ ok: true, natija: [aloqa({ men_rol: 'inspeksiya' }), aloqa({ id: 71, men_rol: 'kontakt' })] }); });

  it('qaror tugmalari yo‘q; tekshiruv va predpisaniya qoladi', async () => {
    uy();
    const q = await screen.findByTestId('nazorat-obyekt-101');
    await screen.findByTestId('davlat-qarorsiz');
    for (const nom of [/(AOSR|АОСР) qarori/, /F-?2 qarori/, /(AOSR|АОСР) kutmoqda/, /F2 kutmoqda/]) expect(screen.queryByRole('link', { name: nom })).toBeNull();
    expect(within(q).queryByRole('button', { name: 'Ishlarni qabul qilish' })).toBeNull();
    expect(within(q).getByRole('link', { name: 'Tekshirish' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Predpisaniyalar/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Yangi tekshiruv/ })).toBeTruthy();
  });
  it('rol hali noma’lum paytda ham qaror tugmasi ko‘rinmaydi', async () => {
    m.aloqalarOl.mockReturnValue(new Promise(() => undefined));
    uy();
    await screen.findByTestId('nazorat-obyekt-101');
    expect(screen.queryByRole('link', { name: /(AOSR|АОСР) qarori/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Ishlarni qabul qilish' })).toBeNull();
  });
  it('АОСР stoli: o‘ziga yuborilgan akt o‘qiladi, qabul/rad tugmasi yo‘q', async () => {
    m.aosrStolOl.mockResolvedValue({ ok: true, natija: { filtr: 'kutayotgan', jami: null, qatorlar: [{ ...akt, aloqa_id: 70 }] } });
    render(<MemoryRouter><NazoratAosrStoli /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: /АОСР № 1/ }));
    const k = await screen.findByTestId('akt-korish');
    expect(within(k).getByTestId('dalillar')).toBeTruthy();
    expect(within(k).queryAllByRole('button')).toEqual([]);
    expect(within(k).getByRole('link', { name: 'Predpisaniya berish' }).getAttribute('href')).toBe('/admin/murojaatlar?yangi=predpisaniya&aloqa=70&obyekt=101');
    expect(within(k).getByTestId('remarklar').textContent).toMatch(/:true$/); // remark shu aktning o‘ziga bog‘lanadi
    expect(screen.queryByTestId('tafsilot')).toBeNull();
  });
});

describe('АОСР stoli: vakil', () => {
  const och = async () => { render(<MemoryRouter><NazoratAosrStoli /></MemoryRouter>); fireEvent.click(await screen.findByRole('button', { name: /АОСР № 1/ })); };
  it('texnik qaror vakolati bor — qaror oynasi, «X nomidan»', async () => {
    await och();
    expect(await screen.findByTestId('tafsilot')).toBeTruthy();
    expect(screen.getByRole('button', { name: /АОСР № 1/ }).textContent).toContain('Buyurtmachi B nomidan');
  });
  it('faqat ko‘rish vakolati — qarorsiz; predpisaniya buyurtmachi aloqasi orqali (akt aloqasi emas)', async () => {
    m.nazoratTayinlarOl.mockResolvedValue(tayin({ olgan: [olgan(['korish'])] }));
    await och();
    const k = await screen.findByTestId('akt-korish');
    expect(within(k).getByRole('link', { name: 'Predpisaniya berish' }).getAttribute('href')).toContain('aloqa=70&obyekt=101');
    expect(within(k).queryByTestId('remarklar')).toBeNull(); // faqat ko‘rish vakolati
  });
});

describe('pudratchi kartasi', () => {
  it('inspektorni buyurtmachi tayinlagan bo‘lsa «ulanmagan, taklif qiling» deyilmaydi', async () => {
    m.davlatKartaOl.mockResolvedValue({ ok: true, natija: { ulangan: false, predpisaniyalar: [] } });
    m.nazoratTayinlarOl.mockResolvedValue(tayin({ kim_tekshiradi: [{ obyekt_id: 101, obyekt_nom: 'Maktab', nomidan_nom: 'Buyurtmachi B', vakil_nom: 'Inspeksiya N', amallar: ['korish'], boglanish_turi: 'vakil' }, { obyekt_id: 102, obyekt_nom: 'Boshqa', nomidan_nom: 'C', vakil_nom: 'Begona', amallar: [], boglanish_turi: 'vakil' }] }));
    render(<MemoryRouter><DavlatNazoratKarta kompaniyaId={1} obyektId={101} /></MemoryRouter>);
    const r = await screen.findByTestId('davlat-tayinlangan');
    expect(r.textContent).toBe('Inspeksiya N · Buyurtmachi B nomidan');
    expect(screen.queryByTestId('davlat-ulanmagan')).toBeNull();
  });
  it('hech kim tayinlanmagan — avvalgi tushuntirish', async () => {
    m.davlatKartaOl.mockResolvedValue({ ok: true, natija: { ulangan: false, predpisaniyalar: [] } });
    m.nazoratTayinlarOl.mockResolvedValue({ ok: false, error: 'ruxsat yo‘q' });
    render(<MemoryRouter><DavlatNazoratKarta kompaniyaId={1} obyektId={101} /></MemoryRouter>);
    expect(await screen.findByTestId('davlat-ulanmagan')).toBeTruthy();
  });
});

describe('rol qoidalari', () => {
  const a = (men_rol: string, id = 1, holat = 'faol') => ({ id, men_rol, holat }) as never;
  it('faqatInspeksiya: aralash rol yoki faol aloqa yo‘qligi — yo‘q', () => {
    expect(faqatInspeksiya([a('inspeksiya'), a('texnadzor', 2, 'yopilgan')])).toBe(true);
    expect(faqatInspeksiya([a('inspeksiya'), a('texnadzor', 2)])).toBe(false);
    expect(faqatInspeksiya([])).toBe(false);
    expect(faqatInspeksiya([a('kontakt')])).toBe(false);
  });
  it('aktgaQarorMumkin: aniqlab bo‘lmasa server hal qiladi', () => {
    expect(aktgaQarorMumkin({ aloqa_id: 9, obyekt_id: 1 }, [], [])).toBe(true);
    expect(aktgaQarorMumkin({ aloqa_id: 1, obyekt_id: 1 }, [a('inspeksiya')], [])).toBe(false);
  });
  it('nomidanXaritasi: faqat vakil qatorlari', () => {
    expect([...nomidanXaritasi([vakilObyekt, { ...vakilObyekt, obyekt_id: 5, vakil: undefined }] as never)]).toEqual([['70:101', 'Buyurtmachi B']]);
  });
});
