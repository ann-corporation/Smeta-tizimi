import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { PaketXom } from '../../ombor/paket';
import type { NavKontekst } from '../../lib/nav/navFiltr';

const KONTEKST = vi.hoisted(() => ({ kid: 1 as number | null }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: KONTEKST.kid == null ? null : { id: KONTEKST.kid }, globalRejim: KONTEKST.kid == null }) }));
vi.mock('../../umumiy/ui/PortfelSummaJuft', () => ({ PortfelSummaJuft: ({ ustamasiz }: { ustamasiz: number | null }) => <span data-testid="summa-stub">{String(ustamasiz)}</span> }));
const PAKET_CHAQIRUV = vi.hoisted(() => ({ n: 0, etaglar: [] as (string | undefined)[] }));
const PAKET: PaketXom = {
  format: 't2-paket/1', obyekt_id: 5, obyekt_nom: 'Anor', kompaniya_id: 1, soni: 3,
  lugat: { nom: ['Bo‘lim', 'Ish A'], kod: ['K1'], birlik: ['m3'], tur: ['rz', 'bl'], kat: [] },
  q: { id: [10, 11, 12], ota_id: [null, 10, 10], daraja: [0, 1, 1], tartib: [1, 2, 3], tur: [0, 1, 1], kat: [null, null, null], kod: [null, 0, 0], nom: [0, 1, 1], birlik: [null, 0, 0],
    hajm: [null, 10, 4], narx: [null, 1, 1], summa: [null, 10, 4], norma: [null, null, null], narx_usul: [null, null, null], versiya: [1, 1, 1], qoshimcha: [0, 0, 0], zamena: [0, 0, 0], xom_qator: {} },
  h: { fakt_hajm: [0, 4, 4], fakt_summa: [0, 4, 4], f2_hajm: [0, 0, 0], f2_summa: [0, 0, 0], f2_summa_nomalum: [0, 0, 0], direct_fakt_hajm: [0, 4, 4], fakt_manbasi: [0, 0, 0], almashtirilgan_hajm: {}, almashtirilgan_summa: {} },
  f2: [], meta: {},
};
vi.mock('../../api/t2-obyekt-paket', () => ({
  obyektPaketTekshir: vi.fn(async (_id: number, etag?: string) => { PAKET_CHAQIRUV.n += 1; PAKET_CHAQIRUV.etaglar.push(etag); return { ok: true, notModified: false, paket: PAKET, etag: 'W/"1"' }; }),
}));
/* Native A pane (qobiq/nativ) o'z testida tekshiriladi; bu yerda faqat OgirOyna unga to'g'ri manzil beradimi. */
vi.mock('../nativ/NativOyna', () => ({
  default: ({ manzil, orqaga }: { manzil: string; orqaga?: () => void }) => (
    <div data-testid="nativ-stub" data-manzil={manzil}><button type="button" data-testid="nativ-stub-orqaga" onClick={orqaga}>Orqaga</button></div>
  ),
}));
import { paketXotiraTozala } from './api';
import { ObyektSahifa } from './ObyektSahifa';

const SUPER: NavKontekst = { superadmin: true, rol: 'superadmin' };
const OBYEKT = { id: 5, nom: 'Anor residence', loyihaId: null, vaqt: 0, holat: { kod: 'qator' as const, son: 3 }, kutilmoqda: 1 };
const PASPORT = (egasimi: boolean) => ({ obyekt_id: 5, nom: 'Anor residence', tur: 'turar-joy', hudud: 'Navoiy', manzil: null, holat: 'faol', bosqich: 'qurilish', boshqaruvchi: 'NEW TIMES', egasimi, mening_bitimlarim: 2 });
const BITIM = (id: number, ota: number | null, turi = 'pudrat') => ({ id, turi, turi_nom: 'Pudrat', nom: `B${id}`, mening_rolim: 'ijrochi', holat: 'faol', ota_bitim_id: ota, qarshi_tomon: 'Buyurtmachi MChJ', obyektlar: [{ id: 5, nom: 'Anor' }],
  holat_chizigi: { joriy: 'ijro', qadamlar: [{ kalit: 'kelishuv', bajarildi: true }] } });
const KARTA = { tur: 'imzo', manba_jadval: 't2_tomon_taqdim', manba_id: 1, obyekt_id: 5, sarlavha: 'F-2 imzosi', kimdan: null, muddat: null, holat: 'yuborildi', amallar: ['ochish'], summa: null, yaratilgan: '2026-12-01', kechikkan: false, oqilmagan: false, bildirishnoma_idlar: [] };

const sorovlar: string[] = [];
let egasimi = true;
function fetchMock(url: string, init?: RequestInit) {
  const body = init?.body ? String(init.body) : '';
  sorovlar.push(`${init?.method ?? 'GET'} ${url}${body ? ' ' + body : ''}`);
  const j = (x: unknown) => Promise.resolve(new Response(JSON.stringify(x), { headers: { 'Content-Type': 'application/json' } }));
  if (url.startsWith('/api/bitim') && url.includes('sarlavha=1')) return j({ ok: true, pasport: PASPORT(egasimi), bitimlar: [BITIM(1, null), BITIM(2, 1, 'subpudrat')] });
  if (url.startsWith('/api/bitim') && url.includes('bitim_id=')) return j({ ok: true, bitim: { ...BITIM(1, null), egasimi: true, manba_jadval: 'x', manba_id: 1, bosqichlar: {}, asboblar: ['fakt'], tomonlar: [{ rol: 'ijrochi', nom: 'NEW TIMES', holat: 'faol', kirish_usuli: null, ozimiz: true }] } });
  if (url.startsWith('/api/kutilmoqda')) return j({ ok: true, qatorlar: [KARTA], jami: 1, oqilmagan: 0 });
  if (url === '/api/sb') return j({ ok: true, qatorlar: [{ qator_id: 1, obyekt_id: 5, nom: 'a', birlik: 'dona', jami_natural: 302, qamralgan_natural: 222, tasdiqlangan_natural: 0, qoldiq_natural: 80, akt_soni: 1, ochiq_akt_soni: 1 }] });
  if (url.startsWith('/api/hujjat-maydoni')) return j({ ok: true, daraja: 0, kompaniya_id: 1, shaxsiy: false, yol: [], papkalar: [{ id: 1, nom: 'Loyiha' }], fayllar: [{ id: 9, nom: 'shartnoma.pdf', obyekt_id: 5 }], kvota: { ishlatilgan: 10, limit: 100, chegara: 90, ortiqcha: false, foiz: 10 } });
  if (url === '/api/kesh') return j({ ok: true, natija: { ok: true, kompaniya_id: 1, objects: [{ obyekt_id: 5, smeta: { known: 1000, unknown: 0 }, fakt: { known: 400, unknown: 2 }, f2: { known: null, unknown: 0 }, ostatka: { known: 600, unknown: 0 } }] } });
  return Promise.resolve(new Response('{}', { status: 404 }));
}

const Joy = () => <span data-testid="joy">{useLocation().search}</span>;
function qur(tab: string | null = null, nk: NavKontekst = SUPER) {
  const qs = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qs}>
      <MemoryRouter initialEntries={[`/q/bosh?o=5${tab ? `&tab=${tab}` : ''}`]}><ObyektSahifa obyekt={OBYEKT} tab={tab} nk={nk} /><Joy /></MemoryRouter>
    </QueryClientProvider>,
  );
}
const faktSoni = () => sorovlar.filter((s) => !s.includes('/api/kutilmoqda'));
/** Paket so'rovi obyektPaketTekshir orqali mock qilingan (fetch emas) — byudjetga alohida qo'shiladi. */
const jami = () => faktSoni().length + PAKET_CHAQIRUV.n;

beforeEach(() => { KONTEKST.kid = 1; sorovlar.length = 0; PAKET_CHAQIRUV.n = 0; PAKET_CHAQIRUV.etaglar = []; egasimi = true; paketXotiraTozala(); vi.stubGlobal('fetch', vi.fn(fetchMock)); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('Obyekt sahifasi (F2) — sarlavha', () => {
  it('pasport, bitim zanjiri va navbat; sarlavha BITTA so‘rov (+ Bosh bilan umumiy Kutilmoqda)', async () => {
    qur('bitimlar');
    expect((await screen.findByTestId('pasport-holat')).textContent).toBe('faol');
    expect(screen.getByTestId('pasport-bosqich').textContent).toBe('qurilish');
    expect(screen.getAllByTestId('zanjir-band')).toHaveLength(2);
    expect((await screen.findByTestId('obyekt-navbat')).textContent).toContain('F-2 imzosi');
    expect(sorovlar.filter((s) => s.includes('/api/bitim?') && s.includes('sarlavha=1'))).toHaveLength(1);
    expect(faktSoni().length).toBe(1);
  });
  it('5 tab (Boshqa — eski F-2/Pul/Ombor); egasi uchun birinchisi — Smeta va fakt', async () => {
    qur();
    await screen.findByTestId('pasport-holat');
    expect(screen.getByTestId('obyekt-tablar').querySelectorAll('button')).toHaveLength(5);
    expect(screen.getByTestId('obyekt-tab-holat').getAttribute('aria-current')).toBe('page');
  });
  it('egasi bo‘lmagan tomon: faqat Bitimlar; paket (smeta) hech qachon so‘ralmaydi', async () => {
    egasimi = false;
    qur();
    await screen.findByTestId('pasport-tomon');
    expect([...screen.getByTestId('obyekt-tablar').querySelectorAll('button')].map((b) => b.getAttribute('data-testid'))).toEqual(['obyekt-tab-bitimlar']);
    expect(await screen.findByTestId('tab-bitimlar')).toBeTruthy();
    expect(PAKET_CHAQIRUV.n).toBe(0);
  });
});

describe('Sarlavha holatlari', () => {
  it('kompaniya yo‘q (kid == null): skelet abadiy aylanmaydi', async () => {
    KONTEKST.kid = null;
    qur();
    expect(await screen.findByText('Bu obyektda ochiladigan bo‘lim yo‘q.')).toBeTruthy();
    expect(screen.queryByTestId('obyekt-skelet')).toBeNull();
  });
  it('sarlavha xatosi: egasi-tablar yashiriladi (fail-closed), faqat Bitimlar qoladi', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: false, error: 'Server xatosi' }), { headers: { 'Content-Type': 'application/json' } })));
    qur();
    await screen.findByTestId('sarlavha-xato');
    expect([...screen.getByTestId('obyekt-tablar').querySelectorAll('button')].map((b) => b.getAttribute('data-testid'))).toEqual(['obyekt-tab-bitimlar']);
  });
  it('Boshqa tabi: F-2 tayyorlash, Pul, Ombor plitkalari mavjud sahifani shu obyekt bilan ochadi', async () => {
    qur('boshqa');
    expect(await screen.findByTestId('tab-boshqa')).toBeTruthy();
    expect(['boshqa-f2', 'boshqa-pul', 'boshqa-ombor'].map((k) => !!screen.queryByTestId(k))).toEqual([true, true, true]);
    fireEvent.click(screen.getByTestId('boshqa-pul'));
    expect((await screen.findByTestId('obyekt-ogir-oyna')).querySelector('iframe')?.getAttribute('src')).toBe('/admin/moliya?obyekt=5');
  });
});

describe('Smeta va fakt / Fakt (so‘rov byudjeti)', () => {
  it('Smeta va fakt: sarlavha 1 + paket 1 = 2; moliya FAQAT karta bosilganda (keshdan /api/kesh)', async () => {
    qur('holat');
    expect(await screen.findByTestId('tab-holat')).toBeTruthy();
    expect(PAKET_CHAQIRUV.n).toBe(1);
    expect(faktSoni().filter((s) => s.includes('/api/kesh') || s.includes('object-financials'))).toHaveLength(0);
    expect(jami()).toBe(2);
    fireEvent.click(screen.getByTestId('karta-fakt'));
    // Fakt/F-2/Qoldiq: faqat ustamasiz (smeta ustamali/QQS aralashmaydi), PortfelSummaJuft (rahbar-panel) chaqirilmaydi.
    expect((await screen.findByTestId('moliya-panel')).textContent).toContain('400');
    expect(screen.queryByTestId('summa-stub')).toBeNull();
    fireEvent.click(screen.getByTestId('karta-f2'));
    expect(screen.queryByTestId('summa-stub')).toBeNull();
    fireEvent.click(screen.getByTestId('karta-ostatka'));
    expect(screen.queryByTestId('summa-stub')).toBeNull();
    fireEvent.click(screen.getByTestId('karta-smeta')); // faqat Smeta kartasi portfel ko'rinishini ishlatadi
    expect((await screen.findByTestId('summa-stub')).textContent).toBe('1000');
    const kesh = faktSoni().filter((s) => s.includes('/api/kesh'));
    expect(kesh).toHaveLength(1);
    expect(JSON.parse(kesh[0].split(' ').slice(2).join(' '))).toEqual({ rpc: 't2_kesh_financials_v1', kompaniya_id: 1, object_ids: [5] });
  });
  it('Fakt tabi paketni Smeta va fakt bilan BO‘LISHADI: qo‘shimcha so‘rov 0; filtr ishlaydi', async () => {
    qur('holat');
    await screen.findByTestId('tab-holat');
    fireEvent.click(screen.getByTestId('obyekt-tab-fakt'));
    await waitFor(() => expect(screen.getByTestId('joy').textContent).toContain('tab=fakt'));
    cleanup();
    qur('fakt');
    expect(await screen.findAllByTestId('fakt-qator')).toHaveLength(2);
    expect(PAKET_CHAQIRUV.n).toBe(2); // yangi QueryClient (yangi sessiya) — ETag bilan; bitta sessiyada tablar bitta natijani bo'lishadi (quyida)
    expect(PAKET_CHAQIRUV.etaglar[1]).toBe('W/"1"');
    fireEvent.click(screen.getByRole('button', { name: 'Tugagan' }));
    expect(screen.getAllByTestId('fakt-qator').every((e) => e.getAttribute('data-holat') === 'tugagan')).toBe(true);
  });
  it('bitta sessiyada Smeta va fakt -> Fakt: paket bir marta', async () => {
    const qs = new QueryClient();
    const App = ({ tab }: { tab: string }) => <QueryClientProvider client={qs}><MemoryRouter><ObyektSahifa obyekt={OBYEKT} tab={tab} nk={SUPER} /></MemoryRouter></QueryClientProvider>;
    const r = render(<App tab="holat" />);
    await screen.findByTestId('tab-holat');
    r.rerender(<App tab="fakt" />);
    expect((await screen.findAllByTestId('fakt-qator')).length).toBe(2);
    expect(PAKET_CHAQIRUV.n).toBe(1);
  });
});

describe('Hujjatlar', () => {
  it('AOSR agregat + Disk = 2 so‘rov (jami 3 sarlavha bilan); og‘ir bandlar tugma orqali; fonda yangilanish YO‘Q', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      qur('hujjatlar');
      expect((await screen.findByTestId('aosr-belgi')).textContent).toContain('0 / 1');
      expect(screen.getByTestId('aosr-belgi').textContent).toContain('yetishmaydi');
      expect((await screen.findByTestId('disk-xulosa')).textContent).toContain('1 ta papka');
      expect(faktSoni()).toHaveLength(3);
      expect(faktSoni().some((s) => s.includes('t2_aosr_natural_qamrov_v1') && s.includes('obyekt_id=eq.5'))).toBe(true);
      expect(faktSoni().some((s) => s.includes('/api/kesh') || s.includes('nakopitelniy') || s.includes('f2-reestr'))).toBe(false);
      await vi.advanceTimersByTimeAsync(10 * 60_000);
      expect(faktSoni()).toHaveLength(3);
      expect(PAKET_CHAQIRUV.n).toBe(0);
    } finally { vi.useRealTimers(); }
  });
  it('og‘ir tugma bosilganda sahifa iframesiz (native A pane) ochiladi — obyekt bilan; «Orqaga» qaytaradi', async () => {
    qur('hujjatlar');
    fireEvent.click(await screen.findByTestId('hujjat-nakopitelniy'));
    const oyna = await screen.findByTestId('obyekt-ogir-oyna');
    expect(oyna.querySelector('iframe')).toBeNull();
    expect((await screen.findByTestId('nativ-stub')).getAttribute('data-manzil')).toBe('/admin/nakopitelniy?obyekt=5');
    fireEvent.click(screen.getByTestId('nativ-stub-orqaga'));
    await waitFor(() => expect(screen.queryByTestId('obyekt-ogir-oyna')).toBeNull());
  });
  it('«Yangilash» — qo‘lda, ikkala so‘rovni qayta yuboradi', async () => {
    qur('hujjatlar');
    await screen.findByTestId('disk-xulosa');
    const oldin = faktSoni().length;
    fireEvent.click(screen.getByTestId('hujjat-yangila'));
    await waitFor(() => expect(faktSoni().length).toBe(oldin + 2));
  });
});

describe('Bitimlar (faqat o‘qish)', () => {
  it('ro‘yxat sarlavha so‘rovidan (qo‘shimcha so‘rov 0); Ochish — tafsilot 1 so‘rov', async () => {
    qur('bitimlar');
    expect(await screen.findAllByTestId('bitim-karta')).toHaveLength(2);
    expect(faktSoni()).toHaveLength(1);
    fireEvent.click(screen.getAllByText('Ochish').find((e) => e.tagName === 'BUTTON' && e.closest('[data-testid="bitim-karta"]'))!);
    expect((await screen.findByTestId('bitim-tomonlar')).textContent).toContain('NEW TIMES');
    expect(faktSoni().filter((s) => s.includes('bitim_id=1'))).toHaveLength(1);
    expect(screen.queryByText('Saqlash')).toBeNull(); // yozish tugmasi yo'q
  });
  it('sarlavha xatosi: aniq xabar + qayta urinish (jim bo‘sh emas)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: false, code: 'TOPILMADI' }), { headers: { 'Content-Type': 'application/json' } })));
    qur();
    expect((await screen.findByTestId('sarlavha-xato')).textContent).toContain('Obyekt topilmadi');
  });
});
