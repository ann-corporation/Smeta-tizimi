/** Begona haydovchining yo'li: mashina kiritish → yuk topish → olish → baholash (docs/HAYDOVCHI_YOLI.md). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const m = vi.hoisted(() => ({ saqla: vi.fn(), yaqin: vi.fn(), egalar: vi.fn(), qabul: vi.fn(), ber: vi.fn(), javob: vi.fn(), profil: vi.fn(), toast: vi.fn() }));
vi.mock('../../api/t2-yuk-tashish', async (o) => ({ ...(await o<typeof import('../../api/t2-yuk-tashish')>()), ytSaqla: m.saqla, ytYaqin: m.yaqin, ytYukEgalari: m.egalar, ytQabul: m.qabul, ytBahoBer: m.ber, ytTaklifJavob: m.javob }));
vi.mock('../../api/profil', async (o) => ({ ...(await o<typeof import('../../api/profil')>()), profilOl: m.profil }));
vi.mock('../../components/yuk/TileMap', () => ({ default: ({ yorliq }: { yorliq: string }) => <div aria-label={yorliq} /> }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));

import { HaydovchiRoyxat } from './HaydovchiRoyxat';
import { YukTopish } from './YukTopish';
import { BahoSorovi } from './BahoSorovi';
import YukOchiq from './YukOchiq';

const yuk = (id: number, x: Record<string, unknown> = {}) => ({ id, nom: 'Sement', yuk_turi: 'qurilish', a_nom: 'Navoiy', b_nom: 'Buxoro', a_lat: 40.1, a_lng: 65.3, masofa_km: 120, tonna: 5, hajm_m3: null, sana_dan: null, sana_gacha: null, tolov_shakli: 'naqd',
  narx_rejim: 'qat_iy', mashina_sinf: null, narx_taklif_qqs_siz: 1500000, qqs_foiz: 12, holat: 'elon', joydan_km: 12, ...x });
const mashina = [{ id: 1, davlat_raqami: '01A123BC', turi: 'yuk', yuk_t: 10, yuk_m3: null, holat: 'faol' }];
const topish = (p: Partial<Parameters<typeof YukTopish>[0]> = {}) => <YukTopish mashinalar={mashina} takliflar={[]} oxirgiJoy={{ lat: 40, lng: 65 }} onOlindi={vi.fn()} onTaklif={vi.fn()} tez={false} {...p} />;

beforeEach(() => {
  localStorage.clear();
  m.profil.mockResolvedValue({ profil: { ism: 'Olim', telefon: '+998901234567' } });
  m.saqla.mockResolvedValue({ ok: true, natija: { tashuvchi_id: 1, daraja: 1 } });
  m.egalar.mockResolvedValue({ ok: true, natija: [] });
  m.qabul.mockResolvedValue({ ok: true, natija: { ok: true } });
  m.ber.mockResolvedValue({ ok: true, natija: { ok: true } });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.useRealTimers(); });

describe('haydovchi bo‘lish', () => {
  it('ism va telefon hisobdan olinadi; sig‘imsiz davom etib bo‘lmaydi', async () => {
    const tayyor = vi.fn(async () => {}); render(<HaydovchiRoyxat onTayyor={tayyor} />);
    expect((await screen.findByTestId('haydovchi-kim')).textContent).toContain('Olim');
    const tugma = screen.getByRole('button', { name: 'Yuklarni ko‘rish' }) as HTMLButtonElement;
    fireEvent.click(screen.getByRole('button', { name: /Samosval/ }));
    fireEvent.change(screen.getByLabelText('Davlat raqami'), { target: { value: '01 a 123 bc' } });
    expect(tugma.disabled).toBe(true); expect(screen.getByText('Sig‘imni tanlang.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^10/ })); expect(tugma.disabled).toBe(false);
    fireEvent.click(tugma); await waitFor(() => expect(tayyor).toHaveBeenCalled());
    expect(m.saqla.mock.calls[0][0]).toMatchObject({ ism: 'Olim', davlat_raqami: '01A123BC', turi: 'samosval', yuk_t: 10 });
  });
  it('ochiq sahifa: haydovchi yo‘li 3 qadam va kompaniya kerak emasligi bilan', () => {
    render(<MemoryRouter><YukOchiq /></MemoryRouter>);
    expect(screen.getByText('Mashinangizni kiriting')).toBeTruthy(); expect(screen.getByRole('link', { name: 'Haydovchi bo‘lish' })).toBeTruthy(); expect(screen.getByText(/Kompaniya ham, taklif kodi ham/)).toBeTruthy();
  });
});

describe('yuk topish', () => {
  it('yuk egasi va narx ko‘rinadi; qat’iy narx bitta bosishda olinadi', async () => {
    m.yaqin.mockResolvedValue({ ok: true, natija: { yuklar: [yuk(5)] } });
    m.egalar.mockResolvedValue({ ok: true, natija: [{ yuk_id: 5, nom: 'Qurilish MCHJ', stir_tasdiqlangan: true, yakunlangan: 37, reyting: 4.8, reyting_soni: 20 }] });
    const olindi = vi.fn(); render(topish({ onOlindi: olindi }));
    expect((await screen.findByTestId('yuk-soni')).textContent).toBe('1 ta yuk topildi');
    expect((await screen.findByTestId('yuk-egasi')).textContent).toMatch(/Qurilish MCHJ.*4,8.*37 reys/);
    fireEvent.click(screen.getByRole('button', { name: 'Olaman' })); await waitFor(() => expect(olindi).toHaveBeenCalled());
    expect(m.qabul).toHaveBeenCalledWith(5, 'bron');
  });
  it('yuk yo‘q bo‘lsa — keyingi qadam aytiladi; eski server — sababi aytiladi', async () => {
    m.yaqin.mockResolvedValue({ ok: true, natija: { yuklar: [] } }); render(topish());
    fireEvent.click(await screen.findByRole('button', { name: 'Butun O‘zbekistondan qidirish' }));
    await waitFor(() => expect(m.yaqin).toHaveBeenLastCalledWith(expect.objectContaining({ radius_km: 1500 })));
    cleanup(); m.egalar.mockResolvedValue({ ok: false, code: 'SERVER_YANGILANMAGAN' }); m.yaqin.mockResolvedValue({ ok: true, natija: { yuklar: [yuk(5)] } }); render(topish());
    expect(await screen.findByText(/server yangilangach ko‘rinadi/)).toBeTruthy();
  });
  it('liniyada yangi yuk butun ekranli karta bo‘lib keladi; o‘tkazib yuborilsa qayta chiqmaydi', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    m.yaqin.mockResolvedValueOnce({ ok: true, natija: { yuklar: [yuk(5)] } }).mockResolvedValue({ ok: true, natija: { yuklar: [yuk(5), yuk(6, { nom: 'G‘isht' })] } });
    render(topish({ tez: true })); await screen.findByTestId('yuk-soni'); expect(screen.queryByRole('dialog')).toBeNull();
    await vi.advanceTimersByTimeAsync(20500);
    expect((await screen.findByRole('dialog')).textContent).toMatch(/G‘isht/);
    fireEvent.click(screen.getByRole('button', { name: /O‘tkazib yuborish/ })); await vi.advanceTimersByTimeAsync(20500);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('baho so‘rovi', () => {
  const k = { bron_id: 9, tomon: 'tashuvchi' as const, yuk: 'Sement', a_nom: 'Navoiy', b_nom: 'Buxoro', kim: 'Qurilish MCHJ', bekor: false, berilgan: null };
  it('5 yulduz bir bosishda ketadi; 2 yulduz sababsiz ketmaydi', async () => {
    const y = vi.fn(async () => {}); const { unmount } = render(<BahoSorovi holat={{ kutilmoqda: [k], mening: null }} yangila={y} />);
    fireEvent.click(screen.getByRole('button', { name: '5 yulduz' })); await waitFor(() => expect(m.ber).toHaveBeenCalledWith(9, 5, [], false)); unmount(); m.ber.mockClear();
    render(<BahoSorovi holat={{ kutilmoqda: [k], mening: null }} yangila={y} />);
    fireEvent.click(screen.getByRole('button', { name: '2 yulduz' })); expect(m.ber).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Pul kechikdi' })); fireEvent.click(screen.getByRole('button', { name: /Yuborish/ }));
    await waitFor(() => expect(m.ber).toHaveBeenCalledWith(9, 2, ['tolov_kechikdi'], false));
  });
  it('keyinroq — karta yopiladi, reys ro‘yxatda qoladi', () => {
    render(<BahoSorovi holat={{ kutilmoqda: [k], mening: null }} yangila={vi.fn(async () => {})} />);
    fireEvent.click(screen.getByRole('button', { name: 'Keyinroq' })); expect(screen.getByText(/Baholash mumkin bo‘lgan reyslar/)).toBeTruthy();
  });
});
