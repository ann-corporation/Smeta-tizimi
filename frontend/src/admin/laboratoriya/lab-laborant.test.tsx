/** Laborantning kuni: bugungi ro'yxat, internetsiz namuna, protokol qoralamasi, o'z laboratoriyasi, akt egasining «Uzish / qaysi aktga» kartasi. */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ toast: vi.fn(), rol: { v: 'laborant' } }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: { id: 8, nom: 'Sintetik qurilish', rol: m.rol.v }, foydalanuvchi: { id: 7 } }) }));
vi.mock('../../api/t2-loyiha', () => ({ sbLoyihaUmumiy: async () => ({ ok: true, id: 55 }) }));
vi.mock('../../lib/aosr-sana', async (asl) => ({ ...(await asl<typeof import('../../lib/aosr-sana')>()), bugunToshkent: () => '2026-12-29' }));

import LabKabinet from './LabKabinet';
import { LabProtokolYuklash } from './LabProtokolYuklash';
import { ProtokolForma } from './ProtokolForma';
import { LabIlova } from './LabIlova';
import { keshYoz } from '../../lib/usta/navbat';

type Yuk = Record<string, any>;
const maydonlar = [{ kalit: 'marka_sinf', nom: 'Klass', tur: 'matn', majburiy: true }, { kalit: 'quyma_sana', nom: 'Quyma sanasi', tur: 'sana' }, { kalit: 'yosh_kun', nom: 'Yosh', tur: 'son' }, { kalit: 'namuna_soni', nom: 'Namuna soni', tur: 'son' },
  { kalit: 'olchangan_mpa', nom: 'Olchangan', tur: 'son', birlik: 'MPa', majburiy: true }, { kalit: 'talab_mpa', nom: 'Loyiha talabi', tur: 'son', birlik: 'MPa', majburiy: true }];
const namuna = (o: Yuk = {}) => ({ id: 1, aloqa_id: null, obyekt_id: 21, obyekt_nom: 'Obyekt O', konstruksiya: 'Fm-1', klass: 'B25', quyish_sana: '2026-12-01', kub_soni: 3, izoh: null, oraliq: {}, sinov7_id: null, sinov7_natija: null, sinov28_id: null, sinov28_natija: null, protokol7_id: 5, protokol28_id: null, ...o });
const sorov = (o: Yuk = {}) => ({ id: 40, sinov_turi: 'beton_kub', sinov_nom: 'Beton kub', sarlavha: 's', holat: 'ochiq', natija: 'kutilmoqda', muddat: '2026-12-30', kechikkan: false, majburiy: true, qayta_sinov: false, obyekt_id: 31, obyekt_nom: 'Obyekt P', aosr_id: null, aosr_raqam: null, qator_id: 3,
  joy: null, konstruksiya: 'Ustun K-1 B30', qarshi_nom: 'Pudratchi', protokol_raqam: null, summa: null, versiya: 1, ish_nomi: 'Ustunlarni betonlash', namuna_soni: 6, namuna_id: null, ...o });
let oflayn = false; let javob: Record<string, unknown> = {}; let yozildi: Yuk[] = []; let oqildi: string[] = [];

beforeEach(async () => {
  oflayn = false; yozildi = []; oqildi = []; m.toast.mockReset(); m.rol.v = 'laborant'; sessionStorage.clear();
  javob = {
    ish: { ok: true, sozlama: { klass_talab: { B25: 25 }, standart: null, versiya: 1 }, namunalar: [namuna()] }, royxat: { ok: true, natija: [] }, beton_fakt: { ok: true, natija: [] },
    obyektlar: { ok: true, obyektlar: [] }, oz_obyektlar: { ok: true, natija: [{ obyekt_id: 21, obyekt_nom: 'Obyekt O', aosrlar: [] }] }, turlar: { ok: true, natija: [{ kalit: 'beton_kub', nom: 'Beton kub', nom_ru: null, standart: null, norma_izoh: null, maydonlar }] },
    namuna_ol: { ok: true, id: 9 }, oz_protokol: { ok: true, id: 11, aosr_id: 4, aosr_raqam: '12' }, natija: { ok: true, id: 40, natija: 'mos', qarz: 'summa_yoq', versiya: 2 },
  };
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (oflayn) throw new TypeError('Failed to fetch');
    const u = new URL(String(url), 'https://t.test');
    if (u.pathname === '/api/hujjat-yukla') return Response.json({ ok: true, document_id: 77 });
    if (u.pathname !== '/api/laboratoriya') return Response.json({ ok: false, code: 'YOQ', error: 'yoq' });
    if (init?.method === 'POST') { const b = JSON.parse(String(init.body)) as Yuk; yozildi.push(b); return Response.json(javob[b.amal] ?? { ok: false, code: 'YOQ', error: 'yoq' }); }
    oqildi.push(u.search);
    return Response.json(javob[u.searchParams.get('bolim')!] ?? { ok: false, code: 'YOQ', error: 'yoq' });
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const kesh = (k: string) => keshYoz(k, null);
beforeEach(async () => { for (const k of ['lab-ish:8:7', 'lab-kelgan:8:7', 'lab-obyektlar:8:7', 'lab-turlar:8:7', 'lab-qoralama:8:7:n1-28', 'lab-qoralama:8:7:s40', 'lab-sorov:8:7:40']) await kesh(k); });

describe('laborant: birinchi ekran', () => {
  it('sinov kuni kelgan namuna birinchi, muddati o‘tgani aytiladi, tugma to‘ldirilgan protokolni ochadi', async () => {
    javob.royxat = { ok: true, natija: [sorov()] };
    render(<LabKabinet />);
    expect(await screen.findByText(/Bugun sinaladi/)).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Bugun' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText('Fm-1')).toBeTruthy();
    expect(screen.queryByText(/Muddati o‘tgan/)).toBeNull();   // 1-dekabr + 28 kun = bugun
    expect(screen.getByText(/Ustunlarni betonlash/)).toBeTruthy();
    fireEvent.click(screen.getAllByText('Protokol yozish')[0]);
    await screen.findByTestId('lab-yuklash');
    expect((screen.getByLabelText(/^Klass/) as HTMLInputElement).value).toBe('B25');
    expect((screen.getByLabelText(/Quyma sanasi/) as HTMLInputElement).value).toBe('2026-12-01');
    expect(screen.getByTestId('yosh-hisob').textContent).toBe('28');
    await waitFor(() => expect((screen.getByLabelText(/Loyiha talabi/) as HTMLInputElement).value).toBe('25'));
    /* O'zi to'lgan maydon qoralama emas: qo'l tegmagan forma qayta ochilsa «tiklandi» demaydi. */
    await new Promise((x) => setTimeout(x, 700));
    fireEvent.click(screen.getByText('Yopish'));
    fireEvent.click((await screen.findAllByText('Protokol yozish'))[0]);
    await screen.findByTestId('lab-yuklash'); await new Promise((x) => setTimeout(x, 50));
    expect(screen.queryByTestId('qoralama-tiklandi')).toBeNull();
  });
  it('o‘z laboratoriyasi: protokol o‘z reestriga ketadi, pul va «noma‘lum» yo‘q, qaysi aktga ilova bo‘lgani aytiladi', async () => {
    render(<LabKabinet />);
    fireEvent.click(await screen.findByText('Protokol yozish'));
    await screen.findByTestId('lab-yuklash');
    expect(screen.queryByLabelText('Noma‘lum')).toBeNull();
    expect(screen.queryByText(/Hisob summasi/)).toBeNull();
    for (const i of [1, 2, 3]) fireEvent.change(screen.getByLabelText(`${i}-kub`), { target: { value: '27' } });
    fireEvent.change(screen.getByLabelText(/Protokol №/), { target: { value: 'L-1' } });
    fireEvent.change(screen.getByLabelText('Protokol fayli'), { target: { files: [new File(['%PDF'], 'p.pdf', { type: 'application/pdf' })] } });
    fireEvent.click(screen.getByText('Protokolni saqlash'));
    await waitFor(() => expect(yozildi.map((x) => x.amal)).toEqual(['oz_protokol']));
    expect(yozildi[0]).toMatchObject({ obyekt_id: 21, namuna_id: 1, kun: 28, natija: 'mos', document_ids: [77], maydon: { olchangan_mpa: 27, talab_mpa: 25 } });
    expect(JSON.stringify(yozildi[0])).not.toMatch(/summa|invoys/);
    await waitFor(() => expect(m.toast).toHaveBeenCalledWith('Protokol yozildi va AOSR № 12 ga ilova qilindi', 'ok'));
  });
  it('bir necha varaq: surat va fayllar bir-birini o‘chirmaydi, tartibi bilan hammasi ketadi, ulanmagan sababi aytiladi', async () => {
    let n = 100; const asl = fetch as unknown as (u: string, i?: RequestInit) => Promise<Response>;
    vi.stubGlobal('fetch', vi.fn(async (u: string, i?: RequestInit) => (String(u).includes('/api/hujjat-yukla') ? Response.json({ ok: true, document_id: ++n }) : asl(u, i))));
    javob.oz_protokol = { ok: true, id: 11, aosr_id: null, aosr_sabab: 'tasdiqlangan' };
    render(<LabKabinet />);
    fireEvent.click(await screen.findByText('Protokol yozish')); await screen.findByTestId('lab-yuklash');
    for (const i of [1, 2, 3]) fireEvent.change(screen.getByLabelText(`${i}-kub`), { target: { value: '27' } });
    fireEvent.change(screen.getByLabelText(/Protokol №/), { target: { value: 'L-2' } });
    const pdf = (nom: string) => new File(['%PDF'], nom, { type: 'application/pdf' });
    fireEvent.change(screen.getByLabelText('Protokol surati'), { target: { files: [new File(['x'], 'bet-1.jpg', { type: 'image/jpeg' })] } });
    await screen.findByText('bet-1.jpg');
    fireEvent.change(screen.getByLabelText('Protokol fayli'), { target: { files: [pdf('bet-2.pdf'), pdf('bet-3.pdf')] } });
    expect(screen.getByTestId('tanlangan-fayllar').textContent).toMatch(/1-varaqbet-1\.jpg.*2-varaqbet-2\.pdf.*3-varaqbet-3\.pdf/);
    const ochildi = vi.fn(); vi.stubGlobal('open', ochildi); URL.createObjectURL = vi.fn(() => 'blob:x'); URL.revokeObjectURL = vi.fn();
    fireEvent.click(screen.getByText('bet-2.pdf')); expect(ochildi).toHaveBeenCalledWith('blob:x', '_blank', 'noopener');
    fireEvent.click(screen.getByText('Protokolni saqlash'));
    await waitFor(() => expect(yozildi).toHaveLength(1));
    expect(yozildi[0].document_ids).toEqual([101, 102, 103]);
    await waitFor(() => expect(m.toast).toHaveBeenCalledWith(expect.stringMatching(/PTO tasdiqlagan.*PTO ulaydi/), 'warn'));
  });
  it('10 tadan ko‘p varaq yuborilmaydi, sababi aytiladi', async () => {
    render(<LabKabinet />);
    fireEvent.click(await screen.findByText('Protokol yozish')); await screen.findByTestId('lab-yuklash');
    for (const i of [1, 2, 3]) fireEvent.change(screen.getByLabelText(`${i}-kub`), { target: { value: '27' } });
    fireEvent.change(screen.getByLabelText(/Protokol №/), { target: { value: 'L-3' } });
    fireEvent.change(screen.getByLabelText('Protokol fayli'), { target: { files: Array.from({ length: 11 }, (_, i) => new File(['x'], `b${i}.pdf`, { type: 'application/pdf' })) } });
    expect(screen.getByTestId('xato-fayl').textContent).toMatch(/ko‘pi bilan 10 ta varaq/);
    fireEvent.click(screen.getByText('Protokolni saqlash'));
    await waitFor(() => expect(m.toast).toHaveBeenCalledWith(expect.stringMatching(/ko‘pi bilan 10 ta varaq/), 'danger')); expect(yozildi).toEqual([]);
  });
  it('yozilgan protokolning hamma varag‘i ochiladi; talab jadvalida laborant faqat bo‘sh qiymatni kiritadi, rahbar hammasini', async () => {
    javob.ish = { ...(javob.ish as Yuk), protokollar: [{ id: 5, raqam: 'L-1', sana: '2026-12-08', sinov_turi: 'beton', konstruksiya: 'Fm-1', natija: 'mos', obyekt_nom: 'Obyekt O', aosr_raqam: null, varaqlar: [{ document_id: 71, fayl: 'a.pdf' }, { document_id: 72, fayl: 'b.jpg' }] }] };
    const r = render(<LabKabinet />); fireEvent.click(screen.getByRole('tab', { name: 'Sinov navbati' }));
    const oz = await screen.findByTestId('oz-protokollar');
    expect([...oz.querySelectorAll('a')].map((a) => [a.textContent, a.getAttribute('href')])).toEqual([['1-varaq', expect.stringContaining('71')], ['2-varaq', expect.stringContaining('72')]]);
    expect(oz.textContent).toMatch(/aktga ulanmagan/);
    expect((screen.getByLabelText('Talab B25') as HTMLInputElement).readOnly).toBe(true); expect((screen.getByLabelText('Talab B30') as HTMLInputElement).readOnly).toBe(false);
    expect(screen.getByTestId('talab-qulf')).toBeTruthy(); r.unmount(); sessionStorage.clear();
    m.rol.v = 'boss'; render(<LabKabinet />); fireEvent.click(screen.getByRole('tab', { name: 'Sinov navbati' }));
    expect((await screen.findByLabelText('Talab B25') as HTMLInputElement).readOnly).toBe(false); expect(screen.queryByTestId('talab-qulf')).toBeNull();
  });
  it('server talabni o‘zgartirishni rad etsa maydon ostida aytiladi', async () => {
    javob.oz_protokol = { ok: false, code: 'TALAB_OZGARMAYDI', error: 'Talab jadvalida B25 uchun 25 MPa. Uni rahbar yoki PTO o‘zgartiradi' };
    render(<LabKabinet />);
    fireEvent.click(await screen.findByText('Protokol yozish')); await screen.findByTestId('lab-yuklash');
    for (const i of [1, 2, 3]) fireEvent.change(screen.getByLabelText(`${i}-kub`), { target: { value: '27' } });
    fireEvent.change(screen.getByLabelText(/Protokol №/), { target: { value: 'L-4' } });
    fireEvent.change(screen.getByLabelText('Protokol fayli'), { target: { files: [new File(['%PDF'], 'p.pdf', { type: 'application/pdf' })] } });
    fireEvent.click(screen.getByText('Protokolni saqlash'));
    expect((await screen.findByTestId('xato-talab_mpa')).textContent).toMatch(/laborant faqat natijani yozadi/);
  });
  it('so‘rovdan namuna: obyekt so‘ralmaydi, klass nomdan; namunasi olingan so‘rov qayta so‘ralmaydi', async () => {
    javob.ish = { ok: true, sozlama: { klass_talab: {}, standart: null, versiya: 0 }, namunalar: [] }; javob.royxat = { ok: true, natija: [sorov()] };
    render(<LabKabinet />);
    fireEvent.click(await screen.findByText('Namuna oldim'));
    fireEvent.change(screen.getByLabelText('Quyish sanasi'), { target: { value: '2026-12-28' } });
    expect((screen.getByLabelText('Klass') as HTMLSelectElement).value).toBe('B30');
    javob.ish = { ok: true, sozlama: { klass_talab: {}, standart: null, versiya: 0 }, namunalar: [namuna({ id: 9, obyekt_id: 31, aloqa_id: 2, quyish_sana: '2026-12-28', sinov28_id: 40, sinov28_natija: 'kutilmoqda', protokol7_id: null })] };
    fireEvent.click(screen.getByText('Namunani yozish'));
    await waitFor(() => expect(yozildi.length).toBe(1));
    expect(yozildi[0]).toMatchObject({ amal: 'namuna_ol', sorov_id: 40, klass: 'B30', quyish_sana: '2026-12-28', kub_soni: 6 });
    expect(yozildi[0].operation_id).toMatch(/^[0-9a-f-]{36}$/);
    await waitFor(() => expect(screen.queryByText(/Javob kutayotgan so‘rovlar/)).toBeNull());
    expect(screen.getByTestId('lab-keyin').textContent).toContain('1');
  });
  it('internet yo‘q: namuna telefonda qoladi va aytiladi, aloqa kelganda shu operation_id bilan bir marta ketadi', async () => {
    javob.ish = { ok: true, sozlama: { klass_talab: {}, standart: null, versiya: 0 }, namunalar: [] }; javob.royxat = { ok: true, natija: [sorov()] };
    render(<LabKabinet />);
    fireEvent.click(await screen.findByText('Namuna oldim'));
    oflayn = true;
    fireEvent.click(screen.getByText('Namunani yozish'));
    expect((await screen.findByTestId('lab-telefonda')).textContent).toMatch(/1 ta namuna telefonda/);
    expect(m.toast).toHaveBeenCalledWith(expect.stringMatching(/Internet yo‘q/), 'warn');
    expect(await screen.findByText('Namuna telefonda, hali yuborilmagan')).toBeTruthy();
    const yuborilgan = () => (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.filter((c) => c[1]?.method === 'POST').map((c) => JSON.parse(String(c[1].body)).operation_id as string);
    const oldin = yuborilgan(); expect(new Set(oldin).size).toBe(1);
    oflayn = false; window.dispatchEvent(new Event('online'));
    await waitFor(() => expect(yozildi.map((x) => x.operation_id)).toEqual([oldin[0]]));
    await waitFor(() => expect(screen.queryByTestId('lab-telefonda')).toBeNull());
  });
  it('server rad etsa sababi ko‘rinadi, navbatda qolmaydi', async () => {
    javob.ish = { ok: true, sozlama: { klass_talab: {}, standart: null, versiya: 0 }, namunalar: [] }; javob.royxat = { ok: true, natija: [sorov()] };
    javob.namuna_ol = { ok: false, code: 'TOPILMADI', error: 'So‘rov topilmadi yoki yopilgan' };
    render(<LabKabinet />);
    fireEvent.click(await screen.findByText('Namuna oldim'));
    fireEvent.click(screen.getByText('Namunani yozish'));
    await waitFor(() => expect(m.toast).toHaveBeenCalledWith('So‘rov topilmadi yoki yopilgan', 'danger'));
    expect(screen.queryByTestId('lab-telefonda')).toBeNull();
    expect(screen.getByTestId('sorov-namunasi')).toBeTruthy();   // forma yopilmaydi
  });
  it('internetsiz ochilsa oxirgi ro‘yxat; ruxsat yopilgan bo‘lsa eski ro‘yxat ko‘rsatilmaydi', async () => {
    const r = render(<LabKabinet />); await screen.findByText('Fm-1'); r.unmount();
    oflayn = true;
    const r2 = render(<LabKabinet />);
    expect(await screen.findByText('Fm-1')).toBeTruthy(); expect(screen.getByTestId('lab-telefonda').textContent).toMatch(/oxirgi saqlangan/); r2.unmount();
    oflayn = false; javob.ish = { ok: false, code: 'PERMISSION_DENIED', error: 'Ruxsat yo‘q' };
    render(<LabKabinet />);
    expect(await screen.findByText(/Namunalar o‘qilmadi/)).toBeTruthy(); expect(screen.queryByText('Fm-1')).toBeNull();
  });
  it('server yangilanmagan: ekran yiqilmaydi, so‘rovlar ishlayveradi', async () => {
    const yoq = { ok: false, code: 'FUNKSIYA_YOQ', error: 'yo‘q' };
    javob.ish = yoq; javob.beton_fakt = yoq; javob.oz_obyektlar = yoq; javob.royxat = { ok: true, natija: [sorov({ ish_nomi: undefined, namuna_soni: undefined, namuna_id: undefined })] };
    render(<LabKabinet />);
    expect(await screen.findByText(/server yangilangandan keyin/)).toBeTruthy();
    expect(screen.queryByText('Namuna oldim')).toBeNull();
    expect(screen.getByText('Protokol yozish')).toBeTruthy();
  });
  it('hamkor obyekti filtri alohida nom bilan ketadi (umumiy darvoza 403 bermasin)', async () => {
    javob.obyektlar = { ok: true, obyektlar: [{ aloqa_id: 2, obyekt_id: 31, obyekt_nom: 'Obyekt P', pudratchi_id: 9, pudratchi_nom: 'Pudratchi', aosrlar: [] }] };
    render(<LabKabinet />);
    fireEvent.click(screen.getByRole('tab', { name: 'So‘rovlar' }));
    fireEvent.change(await screen.findByTestId('lab-obyekt-filtr'), { target: { value: '31' } });
    await waitFor(() => expect(oqildi.some((x) => /hamkor_obyekt_id=31/.test(x))).toBe(true));
    expect(oqildi.some((x) => /[?&]obyekt_id=31/.test(x))).toBe(false);
  });
});

const tafsilot = (o: Yuk = {}) => ({ ok: true, hujjatlar: [], sorov: { id: 40, sinov_turi: 'beton_kub', sinov_nom: 'Beton kub', standart: null, maydonlar, holat: 'ochiq', natija: 'kutilmoqda', matn: null, joy: null, muddat: null, konstruksiya: 'Ustun K-1', namuna_soni: null, majburiy: true, asl_sorov_id: null,
  obyekt_nom: 'Obyekt P', aosr_id: null, aosr_raqam: null, qator_id: 3, protokol_raqam: null, protokol_sana: null, natija_maydon: {}, xulosa: null, summa: null, invoys_raqam: null, invoys_sana: null, fayl_document_id: null, predpisaniya_id: null, qarz_yozildi: false, versiya: 1, men_laboratoriyaman: true, beruvchi_nom: 'P', lab_nom: 'L', ish_nomi: 'Ustunlar', pul_korinadi: false, ...o } });

describe('protokol qoralamasi', () => {
  const ochish = () => render(<ProtokolForma kompaniyaId={8} uid={7} id={40} onTayyor={vi.fn()} namuna={{ quymaSana: '2026-12-01', klass: 'B25', kubSoni: 3 }} />);
  it('yozilgani va surati sahifa yopilsa ham qoladi; internetsiz yuborish aytiladi; yuborilgach tozalanadi', async () => {
    javob.tafsilot = tafsilot();
    const r = ochish(); await screen.findByTestId('protokol-forma');
    expect(screen.queryByText(/Hisob summasi/)).toBeNull();
    expect((screen.getByLabelText(/Quyma sanasi/) as HTMLInputElement).value).toBe('2026-12-01');
    await waitFor(() => expect(screen.queryByTestId('qoralama-tiklandi')).toBeNull());
    for (const i of [1, 2, 3]) fireEvent.change(screen.getByLabelText(`${i}-kub`), { target: { value: '27' } });
    fireEvent.change(screen.getByLabelText(/Protokol №/), { target: { value: 'L-7' } });
    fireEvent.change(screen.getByLabelText('Protokol surati'), { target: { files: [new File(['x'], 'IMG.jpg', { type: 'image/jpeg' })] } });
    await screen.findByText('IMG.jpg');
    oflayn = true;
    fireEvent.click(screen.getByText('Protokolni yuborish'));
    await waitFor(() => expect(m.toast).toHaveBeenCalledWith(expect.stringMatching(/telefonda saqlandi/), 'danger'));
    r.unmount();

    const r2 = ochish();   // internet hali yo'q: forma saqlangan ko'rinishdan ochiladi
    await screen.findByTestId('qoralama-tiklandi');
    expect((screen.getByLabelText(/Protokol №/) as HTMLInputElement).value).toBe('L-7');
    expect((screen.getByLabelText('1-kub') as HTMLInputElement).value).toBe('27');
    expect(screen.getByText('IMG.jpg')).toBeTruthy();
    oflayn = false;
    fireEvent.click(screen.getByText('Protokolni yuborish'));
    await waitFor(() => expect(yozildi.length).toBe(1));
    expect(yozildi[0]).toMatchObject({ amal: 'natija', murojaat_id: 40, natija: 'mos', protokol_raqam: 'L-7', document_ids: [77], summa: null });
    await waitFor(() => expect(m.toast).toHaveBeenCalledWith('Protokol yuborildi', 'ok'));
    r2.unmount();
    ochish(); await screen.findByTestId('protokol-forma');
    await waitFor(() => expect((screen.getByLabelText(/Protokol №/) as HTMLInputElement).value).toBe(''));
    expect(screen.queryByTestId('qoralama-tiklandi')).toBeNull();
  });
  it('boshqa odam (umumiy telefon) birovning qoralamasini ko‘rmaydi; «Boshidan boshlash» tozalaydi', async () => {
    javob.tafsilot = tafsilot();
    const r = ochish(); await screen.findByTestId('protokol-forma');
    await new Promise((x) => setTimeout(x, 20));
    fireEvent.change(screen.getByLabelText(/Protokol №/), { target: { value: 'L-8' } });
    await new Promise((x) => setTimeout(x, 700)); r.unmount();
    const b = render(<ProtokolForma kompaniyaId={8} uid={99} id={40} onTayyor={vi.fn()} />); await screen.findByTestId('protokol-forma');
    await new Promise((x) => setTimeout(x, 50));
    expect(screen.queryByTestId('qoralama-tiklandi')).toBeNull(); b.unmount();
    ochish(); await screen.findByTestId('qoralama-tiklandi');
    fireEvent.click(screen.getByText('Boshidan boshlash'));
    await waitFor(() => expect((screen.getByLabelText(/Protokol №/) as HTMLInputElement).value).toBe(''));
    await new Promise((x) => setTimeout(x, 700)); cleanup();
    ochish(); await screen.findByTestId('protokol-forma'); await new Promise((x) => setTimeout(x, 50));
    expect(screen.queryByTestId('qoralama-tiklandi')).toBeNull();
  });
  it('pul ko‘rish huquqi bor odamda hisob maydonlari avvalgidek', async () => {
    javob.tafsilot = tafsilot({ pul_korinadi: true });
    ochish(); expect(await screen.findByText(/Hisob summasi/)).toBeTruthy();
  });
  it('ruxsati yo‘q obyekt: so‘rovdan olingan namunaning 7 kunligi faqat jurnalga yoziladi, protokol yuborilmaydi', async () => {
    javob.namuna_yoz = { ok: true, id: 9 };
    render(<LabProtokolYuklash kompaniyaId={8} uid={7} onTayyor={vi.fn()} onYopish={vi.fn()} oldindan={{ aloqaId: 2, obyektId: 31, namuna: 'Ustun K-1', quymaSana: '2026-12-22', klass: 'B30', namunaId: 9, kun: 7, kubSoni: 3 }} />);
    await screen.findByTestId('oraliq-natija');
    expect(screen.queryByText('Yuklash va taqdim qilish')).toBeNull();
    fireEvent.change(await screen.findByLabelText('1-kub'), { target: { value: '18' } });
    fireEvent.click(screen.getByText('Oraliq natijani jurnalga yozish'));
    await waitFor(() => expect(yozildi).toHaveLength(1));
    expect(yozildi[0]).toMatchObject({ amal: 'namuna_yoz', oraliq_namuna_id: 9, oraliq_kun: 7, kublar: ['18'] });
  });
});

describe('akt egasining kartasi', () => {
  const holat = (o: Yuk = {}) => ({ ok: true, yoza_oladi: true, ilovalar: [{ protokol_id: 5, raqam: 'L-1', sana: '2026-12-29', konstruksiya: 'Fm-1', aosr_id: 4, aosr_raqam: '12', ish_nomi: 'Beton' }],
    takliflar: [{ protokol_id: 6, raqam: 'L-2', sana: null, konstruksiya: 'Fm-2', aktlar: [{ id: 7, raqam: '13', sana: null, ish_nomi: 'A' }, { id: 8, raqam: '14', sana: null, ish_nomi: 'B' }] }], ...o });
  it('bir bosishda tanlaydi va uzadi', async () => {
    javob.aosr_ilova = holat(); javob.aosr_ilova_yoz = { ok: true };
    const ozgardi = vi.fn(); render(<LabIlova kompaniyaId={8} obyektId={21} onOzgardi={ozgardi} />);
    fireEvent.click(await screen.findByText(/AOSR № 14 ga/));
    await waitFor(() => expect(yozildi[0]).toMatchObject({ amal: 'aosr_ilova_yoz', protokol_id: 6, aosr_id: 8, ilova_amal: 'ula' }));
    await waitFor(() => expect(ozgardi).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByText('Uzish'));
    await waitFor(() => expect(yozildi[1]).toMatchObject({ protokol_id: 5, aosr_id: 4, ilova_amal: 'uz' }));
  });
  it('sababi yoziladi: ulab bo‘lmaydigan aktda tugma yo‘q, tasdiqlanganini PTO ulaydi; varaqlar ochiladi', async () => {
    const varaqlar = [{ document_id: 71, fayl: 'a.pdf' }, { document_id: 72, fayl: null }];
    const a = (id: number, sabab: string | null) => ({ id, raqam: String(id), sana: null, ish_nomi: 'I', boshlanish_sana: '2025-05-01', tugash_sana: null, sabab });
    javob.aosr_ilova = holat({ ilovalar: [], takliflar: [{ protokol_id: 6, raqam: 'L-2', sana: '2026-12-29', namuna_sana: '2026-12-01', konstruksiya: 'Fm-2', varaqlar, aktlar: [a(21, 'sana_tashqari'), a(22, 'yopiq'), a(23, 'tasdiqlangan'), a(24, null), a(25, 'sana_nomalum')] }] });
    render(<LabIlova kompaniyaId={8} obyektId={21} onOzgardi={vi.fn()} />);
    const karta = await screen.findByTestId('lab-ilova');
    expect(screen.getAllByRole('button').map((b) => /№ (\d+)/.exec(b.textContent!)![1])).toEqual(['23', '24', '25']);
    expect(screen.getAllByTestId('ilova-sabab').map((x) => x.textContent)).toEqual([expect.stringMatching(/№ 21 .*davridan tashqarida/), expect.stringMatching(/№ 22 .*imzolangan/), expect.stringMatching(/№ 23 .*tasdiqlangan/), expect.stringMatching(/№ 25 .*noma‘lum/)]);
    expect([...karta.querySelectorAll('a')].map((x) => x.textContent)).toEqual(['1-varaq', '2-varaq']);
  });
  it('huquqi yo‘qda tugma yo‘q; funksiya yo‘q yoki bo‘sh bo‘lsa hech narsa chizilmaydi', async () => {
    javob.aosr_ilova = holat({ yoza_oladi: false });
    const r = render(<LabIlova kompaniyaId={8} obyektId={21} onOzgardi={vi.fn()} />);
    await screen.findByTestId('lab-ilova'); expect(screen.queryAllByRole('button')).toHaveLength(0); r.unmount();
    for (const j of [{ ok: false, code: 'FUNKSIYA_YOQ', error: 'x' }, holat({ ilovalar: [], takliflar: [] }), { ok: true }]) {
      javob.aosr_ilova = j; const n = oqildi.length; const x = render(<LabIlova kompaniyaId={8} obyektId={21} onOzgardi={vi.fn()} />);
      await waitFor(() => expect(oqildi.length).toBeGreaterThan(n)); await new Promise((y) => setTimeout(y, 10));
      expect(x.container.innerHTML).toBe(''); x.unmount();
    }
  });
});
