// @vitest-environment jsdom
/** Haydovchi sahifasi tor qobiqda: har tabda faqat o'z ishi; oddiy qobiqda hammasi bir varaqda va «Haydovchi rejimi» tugmasi. Rasmli tanlov. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { TorKontekst, type TorKontekstQiymat } from '../../qobiq/tor/torKontekst';
import { holatQadamlari, sanaToshkent } from '../../lib/yuk-tashish/holat-qatori';
import { RasmTanlov } from './RasmTanlov';
import { MashinaMaydonlari } from './HaydovchiRoyxat';
vi.mock('../../components/yuk/TileMap', () => ({ default: () => null }));
vi.mock('./YukTopish', () => ({ YukTopish: () => <div>YUK-TOPISH</div> }));
import HaydovchiSahifa from './HaydovchiSahifa';

const bron = (x = {}) => ({ id: 90, yuk_id: 1, holat: 'yopildi', qadam: 'yetkazdi', narx_qqs_siz: 1800000, yuk: 'Sement', a_nom: 'Navoiy', b_nom: 'Buxoro', a_lat: null, a_lng: null, b_lat: null, b_lng: null, yetkazildi_vaqt: '2026-12-22T20:30:00Z', haydovchi: null, haydovchi_id: null, mening: true, ...x });
let bronlar: unknown[] = [];
const otish = vi.fn(), och = vi.fn();
const tor = (tab: string | null, rejim: 'tor' | 'oddiy' = 'tor'): TorKontekstQiymat => ({ rejim, tab, faqat: true, otish, och, yop: vi.fn() });
const ol = (t: TorKontekstQiymat | null) => render(<MemoryRouter><TorKontekst.Provider value={t}><HaydovchiSahifa /></TorKontekst.Provider></MemoryRouter>);
beforeEach(() => {
  localStorage.clear(); otish.mockReset(); och.mockReset(); bronlar = [bron()];
  vi.stubGlobal('fetch', vi.fn(async (_u: string, i?: RequestInit) => {
    const { amal } = JSON.parse(String(i?.body ?? '{}')) as { amal?: string }; const j = (n: object) => Response.json({ ok: true, natija: { ok: true, ...n } });
    if (amal === 'profil') return j({ tashuvchi: { id: 5, ism: 'Vali', telefon: '+998901234567', tur: 'yakka', kompaniya_id: null, onlayn: false, daraja: 1, reyting_ortacha: 4.8, reyting_soni: 3, joy_lat: null, joy_lng: null, joy_vaqt: null }, mashinalar: [{ id: 1, davlat_raqami: '01A123BC', turi: 'tent', yuk_t: 10, yuk_m3: null, holat: 'faol' }] });
    if (amal === 'reys') return j({ bronlar });
    return Response.json({ ok: false, code: 'SERVER_YANGILANMAGAN' });
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('Haydovchi tablari', () => {
  it('Yuklar: liniya va yuk topish; daromad va mashinalar yo‘q', async () => { ol(tor('yuklar')); expect(await screen.findByText('YUK-TOPISH')).toBeTruthy(); expect(screen.getByRole('switch')).toBeTruthy(); expect(screen.queryByText('Mashinalarim')).toBeNull(); expect(screen.queryByText('Shu hafta')).toBeNull(); });
  it('Reys: faol reys yo‘q — keyingi qadam tugmasi va o‘tgan reyslar (Toshkent sanasi)', async () => { ol(tor('reys')); fireEvent.click(await screen.findByRole('button', { name: 'Yuk topish' })); expect(otish).toHaveBeenCalledWith('yuklar'); expect(await screen.findByText(/23\.12\.2026/)).toBeTruthy(); expect(screen.queryByText('YUK-TOPISH')).toBeNull(); });
  it('faol reys ochilishi bilan Reys tabiga o‘tadi', async () => { bronlar = [bron({ holat: 'yolda', qadam: 'yolda', yetkazildi_vaqt: null })]; ol(tor('yuklar')); await waitFor(() => expect(otish).toHaveBeenCalledWith('reys')); expect(screen.getByText(/Sizda faol reys bor/)).toBeTruthy(); });
  it('Daromad va Men — faqat o‘zlariniki', async () => {
    const r = ol(tor('daromad')); expect(await screen.findByText('Shu hafta')).toBeTruthy(); expect(screen.queryByRole('switch')).toBeNull(); r.unmount();
    ol(tor('men')); expect(await screen.findByText('Chiqish')).toBeTruthy(); expect(screen.getByText('01A123BC')).toBeTruthy(); expect(screen.getByText('+998901234567')).toBeTruthy(); expect(screen.queryByText('Shu hafta')).toBeNull();
  });
  it('firma tayinlagan haydovchi: narx yopiq — daromad 0 yoki chiziqcha emas, izoh; faol reysda ham narx yo‘q', async () => {
    bronlar = [bron({ narx_qqs_siz: null, pul_korinadi: false, mening: true })];
    const r = ol(tor('daromad')); expect(await screen.findByText(/Reys narxini firma dispetcheri ko‘radi/)).toBeTruthy(); expect(screen.getByText('Sement')).toBeTruthy();
    expect(screen.queryByText('Shu hafta')).toBeNull(); expect(screen.queryByText('QQS siz')).toBeNull(); r.unmount();
    bronlar = [bron({ holat: 'yolda', qadam: 'yolda', yetkazildi_vaqt: null, narx_qqs_siz: null, pul_korinadi: false })];
    ol(tor('reys')); expect((await screen.findAllByText('Navoiy')).length).toBeGreaterThan(0); expect(screen.queryByText(/UZS/)).toBeNull();
  });
  it('oddiy qobiq: hammasi bir varaqda, «Haydovchi rejimi» bor; darvozasiz (Android oynasi) — tugma yo‘q', async () => {
    const r = ol(tor(null, 'oddiy')); fireEvent.click(await screen.findByRole('button', { name: 'Haydovchi rejimi' })); expect(och).toHaveBeenCalled(); expect(screen.getByText('YUK-TOPISH')).toBeTruthy(); expect(screen.getByText('Shu hafta')).toBeTruthy(); r.unmount();
    ol(null); expect(await screen.findByText('YUK-TOPISH')).toBeTruthy(); expect(screen.queryByRole('button', { name: 'Haydovchi rejimi' })).toBeNull();
  });
});

describe('Rasmli tanlov va holat vaqti', () => {
  it('har mashina turining o‘z rasmi bor; tanlov bosiladi', () => {
    const onQ = vi.fn(); const { container } = render(<MashinaMaydonlari q={{ turi: null, yuk_t: '', davlat_raqami: '' }} onQ={onQ} />);
    expect([...container.querySelectorAll('svg[data-rasm]')].map((x) => x.getAttribute('data-rasm'))).toEqual(['yuk', 'samosval', 'tent', 'ref', 'boshqa']);
    fireEvent.click(screen.getByRole('button', { name: /Tentli/ })); expect(onQ).toHaveBeenCalledWith(expect.objectContaining({ turi: 'tent' }));
  });
  it('ixtiyoriy tanlov qayta bosilsa bekor; majburiysi — yo‘q', () => {
    const f = vi.fn(), v = [{ kod: 'a', nom: 'A', rasm: null }]; const r = render(<RasmTanlov yorliq="X" qiymat="a" variantlar={v} onTanla={f} ixtiyoriy />); fireEvent.click(screen.getByRole('button')); expect(f).toHaveBeenLastCalledWith(null); r.unmount();
    render(<RasmTanlov yorliq="X" qiymat="a" variantlar={v} onTanla={f} />); fireEvent.click(screen.getByRole('button')); expect(f).toHaveBeenLastCalledWith('a');
  });
  it('«Qabul qilindi» vaqti e’londan; yo‘q bo‘lsa — null', () => {
    const v = { qabul: null, keldi: null, yuklandi: null, yetkazildi: null };
    expect(holatQadamlari('elon', null, { ...v, elon: '2026-12-22T05:00:00Z' })[0]).toMatchObject({ nom: 'Qabul qilindi', vaqt: '2026-12-22T05:00:00Z' });
    expect(holatQadamlari('elon', null, v)[0].vaqt).toBeNull(); expect(sanaToshkent(null)).toBeNull(); expect(sanaToshkent('2026-12-22T20:30:00Z')).toBe('23.12.2026');
  });
});
