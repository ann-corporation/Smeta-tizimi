import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BITIM_TABLAR, bitimTablari, bitimYoli, kabinetBitimlari, tabMosmi } from './bitimTablar';

const ST = { superadmin: false };
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ globalRejim: false, joriy: { id: 7 }, superadmin: ST.superadmin }) }));
vi.mock('./BitimSahifaOyna', () => ({ default: ({ tab }: { tab: { kod: string; sahifa: string } }) => <div data-testid="sahifa-stub" data-tab={tab.kod} data-sahifa={tab.sahifa} /> }));
vi.mock('../../admin/bitim/YangiBitim', () => ({ YangiBitim: () => <div data-testid="yangi-stub" /> }));
vi.mock('../../admin/bitim/MehmonDavo', () => ({ MehmonDavo: () => <div data-testid="mehmon-stub" /> }));
import { BitimBolim } from './BitimBolim';

const holat = (joriy: string | null) => ({ joriy, qadamlar: [{ kalit: 'kelishuv', bajarildi: true }, { kalit: 'ijro', bajarildi: false }] });
const QATOR = (id: number, turi: string, rol: string, nom: string) => ({ id, turi, turi_nom: turi, nom, mening_rolim: rol, holat: 'faol', ota_bitim_id: null, qarshi_tomon: 'Qarshi MChJ', obyektlar: [{ id: 5, nom: 'Anor' }], holat_chizigi: holat('ijro') });
const ROYXAT = [QATOR(7, 'pudrat', 'vakil', 'SINOV pudrat'), QATOR(8, 'yetkazib_berish', 'ijrochi', 'Beton yetkazish'), QATOR(9, 'laboratoriya', 'buyurtmachi', 'Sinov bitimi')];
const KARTALAR = [
  { id: 2, qadam: 'kelishuv', turi: 'xabar', sarlavha: 'Salom', matn: 'Salom, shartnomani ko‘ring', malumot: null, muallif_rol: 'ijrochi', muallif_nom: 'NEW TIMES', kutilgan_rol: null, ota_karta_id: null, holat: 'bajarildi', bajardi_rol: null, bajardi_nom: null, bajarildi: null, bajardi_usul: null, yaratildi: '2026-12-10T10:00:00Z' },
  { id: 3, qadam: 'kelishuv', turi: 'imzo', sarlavha: 'Shartnomani imzolang', matn: null, malumot: null, muallif_rol: 'ijrochi', muallif_nom: 'NEW TIMES', kutilgan_rol: 'buyurtmachi', ota_karta_id: null, holat: 'ochiq', bajardi_rol: null, bajardi_nom: null, bajarildi: null, bajardi_usul: null, yaratildi: '2026-12-10T11:00:00Z' },
  { id: 4, qadam: 'ijro', turi: 'hujjat', sarlavha: 'AOSR №5', matn: null, malumot: null, muallif_rol: 'ijrochi', muallif_nom: 'NEW TIMES', kutilgan_rol: 'buyurtmachi', ota_karta_id: null, holat: 'ochiq', bajardi_rol: null, bajardi_nom: null, bajarildi: null, bajardi_usul: null, yaratildi: '2026-12-11T11:00:00Z' },
];
const TAFSILOT = (rol: string, turi = 'pudrat') => ({ ...QATOR(7, turi, rol, 'SINOV pudrat'), egasimi: false, manba_jadval: 't2_shartnoma', manba_id: 41, bosqichlar: {}, asboblar: ['fakt'], summa_qqs_siz: 1500000,
  tomonlar: [{ rol: 'buyurtmachi', nom: 'Direksiya', holat: 'faol', kirish_usuli: null, ozimiz: rol === 'vakil' }, { rol: 'ijrochi', nom: 'NEW TIMES', holat: 'faol', kirish_usuli: null, ozimiz: false }] });

let sorovlar: { url: string; method: string; body: Record<string, unknown> | null }[] = [];
let rol = 'vakil';
let tafsilotXato = false;
beforeEach(() => {
  sorovlar = []; rol = 'vakil'; tafsilotXato = false; ST.superadmin = false;
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : null;
    sorovlar.push({ url, method: init?.method ?? 'GET', body });
    const j = (d: unknown) => ({ ok: true, status: 200, json: async () => d }) as Response;
    if (init?.method === 'POST') return j({ ok: true });
    if (url.includes('suhbat=1')) return j({ ok: true, mening_rolim: rol, kartalar: KARTALAR, takliflar: [], mehmonlar: [] });
    if (url.includes('bitim_id=')) return tafsilotXato ? j({ ok: false, code: 'TOPILMADI' }) : j({ ok: true, bitim: TAFSILOT(rol) });
    return j({ ok: true, bitimlar: ROYXAT });
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const YOL = () => { const l = useLocation(); return <span data-testid="yol">{l.pathname + l.search}</span>; };
const qur = (boshlash: string) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[boshlash]}><Routes><Route path="/q/bitim/*" element={<BitimBolim />} /><Route path="/q/suhbat" element={<span data-testid="suhbat-bolim" />} /></Routes><YOL /></MemoryRouter>
  </QueryClientProvider>,
);

describe('bitimTablar (sof)', () => {
  it('13 ta tab, har biri o‘z sahifasi; tur+rol bo‘yicha tanlanadi', () => {
    expect(BITIM_TABLAR).toHaveLength(13);
    expect(new Set(BITIM_TABLAR.map((x) => x.kod)).size).toBe(13);
    expect(bitimTablari({ turi: 'laboratoriya', mening_rolim: 'buyurtmachi' }).map((x) => x.kod)).toEqual(['murojaatlar', 'laboratoriya']);
    expect(bitimTablari({ turi: 'pudrat', mening_rolim: 'vakil' }).map((x) => x.kod)).toEqual(['zakazchik', 'nazorat', 'nazorat-tekshiruv', 'nazorat-jurnal', 'taqdimlar', 'murojaatlar']);
    expect(bitimTablari({ turi: 'pudrat', mening_rolim: 'ijrochi' }).map((x) => x.kod)).toEqual(['murojaatlar']);
    expect(bitimTablari({ turi: 'yetkazib_berish', mening_rolim: 'ijrochi' }).map((x) => x.kod)).toEqual(['murojaatlar', 'yetkazuvchi']);
    expect(bitimTablari({ turi: 'subpudrat', mening_rolim: 'buyurtmachi' }).map((x) => x.kod)).toContain('subpudrat');
    expect(bitimTablari({ turi: 'subpudrat', mening_rolim: 'ijrochi' }).map((x) => x.kod)).toContain('subpudratchi');
    expect(bitimTablari({ turi: 'pudrat', mening_rolim: 'ijrochi' }, true).map((x) => x.kod)).toContain('nazorat');
  });
  it('kabinet ro‘yxati va yo‘l', () => {
    const t = BITIM_TABLAR.find((x) => x.kod === 'yetkazuvchi')!;
    expect(kabinetBitimlari(t, [{ turi: 'yetkazib_berish', mening_rolim: 'ijrochi' }, { turi: 'yetkazib_berish', mening_rolim: 'buyurtmachi' }, { turi: 'pudrat', mening_rolim: 'ijrochi' }])).toHaveLength(1);
    expect(tabMosmi(t, { turi: 'pudrat', mening_rolim: 'ijrochi' })).toBe(false);
    expect(bitimYoli(7, { tab: 'nazorat', kabinet: 'nazorat' })).toBe('/q/bitim/7?tab=nazorat&s=nazorat');
    expect(bitimYoli()).toBe('/q/bitim');
  });
});

describe('Bitim bo‘limi', () => {
  it('ro‘yxat (chat ro‘yxati): bitimlar, holat qadami; chip bilan filtr; ro‘yxat bitta so‘rov', async () => {
    qur('/q/bitim');
    expect(await screen.findAllByTestId('bitim-qator')).toHaveLength(3);
    fireEvent.click(screen.getByRole('tab', { name: 'Laboratoriya' }));
    expect(screen.getAllByTestId('bitim-qator')).toHaveLength(1);
    expect(sorovlar.filter((s) => s.url.startsWith('/api/bitim?'))).toHaveLength(1);
  });

  it('chat: qadalgan sarlavha (tomonlar, shartnoma, summa), karta lentasi va tablar (nazorat/laboratoriya sahifalari)', async () => {
    qur('/q/bitim/7');
    expect(await screen.findByTestId('bitim-nom')).toBeTruthy();
    expect((await screen.findByTestId('bitim-tomonlar')).textContent).toContain('Direksiya');
    expect(screen.getByTestId('bitim-shartnoma').textContent).toContain('41');
    expect(screen.getByTestId('bitim-summa').textContent).toMatch(/1\D?500\D?000/);
    expect(await screen.findAllByTestId('bitim-karta-qator')).toHaveLength(3);
    expect(screen.getAllByTestId('qadam-ajratgich').map((x) => x.textContent)).toEqual(['Kelishuv', 'Ijro']);
    // vakil rolida (texnadzor): nazorat tablari bor, subpudratchi yo‘q
    for (const k of ['nazorat', 'nazorat-tekshiruv', 'nazorat-jurnal', 'zakazchik']) expect(screen.getByTestId(`bitim-tab-${k}`)).toBeTruthy();
    expect(screen.queryByTestId('bitim-tab-subpudratchi')).toBeNull();
    fireEvent.click(screen.getByTestId('bitim-tab-nazorat-jurnal'));
    expect((await screen.findByTestId('sahifa-stub')).getAttribute('data-sahifa')).toBe('nazorat/jurnal');
    expect(screen.getByTestId('yol').textContent).toBe('/q/bitim/7?tab=nazorat-jurnal');
  });

  it('karta tugmalari: kutilgan rol uchun «Imzolash»/«Ko‘rdim» -> POST karta_amal; boshqasi uchun yo‘q', async () => {
    rol = 'buyurtmachi';
    qur('/q/bitim/7');
    await screen.findAllByTestId('bitim-karta-qator');
    fireEvent.click(screen.getByText('Imzolash'));
    await waitFor(() => expect(sorovlar.find((s) => s.method === 'POST')?.body).toMatchObject({ amal: 'karta_amal', bitim_id: 7, karta_id: 3, amal_turi: 'imzola', kompaniya_id: 7 }));
    fireEvent.click(screen.getByText('Ko‘rdim'));
    await waitFor(() => expect(sorovlar.filter((s) => s.method === 'POST' && s.body?.amal === 'karta_amal').at(-1)?.body).toMatchObject({ karta_id: 4, amal_turi: 'korildi' }));
  });

  it('yozish: xabar -> POST karta (sarlavha matn boshidan, operation_id bor)', async () => {
    qur('/q/bitim/7');
    await screen.findAllByTestId('bitim-karta-qator');
    fireEvent.change(screen.getByLabelText('Matn'), { target: { value: 'Ertaga tekshiruv' } });
    fireEvent.click(screen.getByLabelText('Yuborish'));
    await waitFor(() => expect(sorovlar.find((s) => s.method === 'POST')?.body).toMatchObject({ amal: 'karta', turi: 'xabar', sarlavha: 'Ertaga tekshiruv', matn: 'Ertaga tekshiruv', qadam: 'ijro' }));
    expect(sorovlar.find((s) => s.method === 'POST')?.body?.operation_id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('tomon bo‘lmasa (TOPILMADI): yopiq xabar, hech qanday tab yo‘q', async () => {
    tafsilotXato = true;
    qur('/q/bitim/99');
    expect(await screen.findByTestId('bitim-yopiq')).toBeTruthy();
    expect(screen.queryByTestId('bitim-tablar')).toBeNull();
  });

  it('kabinet (?s=yetkazuvchi): ro‘yxat shu tomonga mos bitimlar bilan cheklanadi, o‘ng oynada sahifaning o‘zi ochiladi', async () => {
    qur('/q/bitim?s=yetkazuvchi');
    const qatorlar = await screen.findAllByTestId('bitim-qator');
    expect(qatorlar).toHaveLength(1);
    expect(qatorlar[0].textContent).toContain('Beton yetkazish');
    expect(qatorlar[0].getAttribute('href')).toBe('/q/bitim/8?s=yetkazuvchi');
    expect((await screen.findByTestId('sahifa-stub')).getAttribute('data-sahifa')).toBe('yetkazuvchi');
    expect(screen.getByTestId('bitim-kabinet-filtr')).toBeTruthy();
  });

  it('Suhbatga qaytish; superadmin uchun «Yangi bitim»', async () => {
    ST.superadmin = true;
    qur('/q/bitim');
    await screen.findAllByTestId('bitim-qator');
    fireEvent.click(screen.getByTestId('yangi-bitim-tugma'));
    expect(await screen.findByTestId('yangi-stub')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Suhbatlarga qaytish'));
    expect(await screen.findByTestId('suhbat-bolim')).toBeTruthy();
  });
});
