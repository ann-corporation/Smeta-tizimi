// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

// Sintetik ma'lumot (repo PUBLIC): 1000 so'mlik naryad, ikki a'zo va a'zo bo'lmagan brigadir.
const m = vi.hoisted(() => ({ ol: vi.fn(), yoz: vi.fn(), toast: vi.fn() }));
const naryad = vi.hoisted(() => ({ id: 5, raqam: 'N-5', obyekt_id: 8, holat: 'berildi', usta_nom: 'B', brigada: 'Beton', davr_dan: '2026-12-01', davr_gacha: '2026-12-20', yaratildi: '2026-12-01T00:00:00Z', versiya: 1, qatorlar: [] as unknown[] }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
vi.mock('../../umumiy/kontekst/useRuxsat', () => ({ useRuxsat: () => true }));
vi.mock('../../api/t2-naryad', () => ({ naryadlarOl: vi.fn(async () => [naryad]), naryadOl: vi.fn(async () => naryad), naryadYarat: vi.fn() }));
vi.mock('../../lib/naryad', async (orig) => ({ ...(await orig<typeof import('../../lib/naryad')>()), naryadJami: () => ({ ustaSumma: 1000, narxsizSoni: 0, smetaMehnat: 1500, smetasizSoni: 0 }) }));
vi.mock('../../api/t2-hr', async (orig) => ({ ...(await orig<typeof import('../../api/t2-hr')>()), hrTaqsimOl: m.ol }));
vi.mock('../../api/t2-maydon', async (orig) => ({ ...(await orig<typeof import('../../api/t2-maydon')>()), naryadTaqsimYoz: m.yoz, davomatOl: vi.fn(async () => ({ ok: true, qatorlar: [] })),
  brigadalarOl: vi.fn(async () => ({ ok: true, sana: '2026-12-31', kadrlar: [], brigadalar: [{ id: 1, nom: 'Beton', brigadir_kadr_id: 3, holat: 'faol', versiya: 1,
    azolar: [{ azo_id: 1, kadr_id: 1, ism: 'Ali', dan: '2026-01-01', gacha: null }, { azo_id: 2, kadr_id: 2, ism: 'Vali', dan: '2026-01-01', gacha: null }] }] })) }));
import { HrBrigada } from './HrBrigada';

beforeEach(() => { globalThis.localStorage?.clear(); m.yoz.mockResolvedValue({ ok: true, versiya: 1 }); });
afterEach(() => { cleanup(); vi.clearAllMocks(); });
const och = async () => { render(<MemoryRouter><HrBrigada kid={1} oy="2026-12" d={{ obyektlar: [{ id: 8, nom: 'A blok' }], xodimlar: [], sxemalar: [] } as never} /></MemoryRouter>); fireEvent.click(await screen.findByRole('button', { name: 'Taqsimlash' })); await waitFor(() => expect(screen.getAllByLabelText('KTU')).toHaveLength(2)); };

it('KTU bilan bo\'linadi va serverga yoziladi: yig\'indi naryad summasi, a\'zo bo\'lmagan brigadir 0 bilan; brauzer xotirasiga yozilmaydi', async () => {
  m.ol.mockResolvedValue({ ok: true, hammasi: true, taqsimlar: [] }); await och();
  expect((screen.getByRole('button', { name: 'Taqsimotni saqlash' }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(screen.getAllByLabelText('KTU')[0], { target: { value: '1,5' } }); fireEvent.click(screen.getByRole('button', { name: /KTU/ })); fireEvent.click(screen.getByRole('button', { name: 'Taqsimotni saqlash' }));
  await waitFor(() => expect(m.yoz).toHaveBeenCalled());
  expect(m.yoz.mock.calls[0][0]).toMatchObject({ kompaniyaId: 1, naryadId: 5, kutilganVersiya: 0, usul: 'ktu', asos: 'narx', jami: 1000,
    qatorlar: [{ kadr_id: 1, ktu: 1.5, soat: null, summa: 600 }, { kadr_id: 2, ktu: 1, soat: null, summa: 400 }, { kadr_id: 3, ktu: 0, soat: null, summa: 0 }] });
  expect(globalThis.localStorage.length).toBe(0); await waitFor(() => expect(m.ol).toHaveBeenCalledTimes(2));
});

it('saqlangan taqsimot boshqa qurilmada ham ochiladi: usul, KTU, versiya; naryad summasi o\'zgargan bo\'lsa aytiladi', async () => {
  m.ol.mockResolvedValue({ ok: true, hammasi: true, taqsimlar: [{ naryad_id: 5, raqam: 'N-5', oy: '2026-12', usul: 'ktu', asos: 'narx', jami: 900, versiya: 4, qatorlar: [{ kadr_id: 1, ktu: 2, soat: null, summa: 600 }, { kadr_id: 2, ktu: 1, soat: null, summa: 300 }] }] }); await och();
  expect((screen.getAllByLabelText('KTU')[0] as HTMLInputElement).value).toBe('2'); expect(screen.getByText(/qayta saqlang/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Taqsimotni saqlash' })); await waitFor(() => expect(m.yoz.mock.calls[0][0]).toMatchObject({ kutilganVersiya: 4, jami: 1000 }));
});

it('server «eskirgan» desa summa teng ko\'rinsa ham qayta saqlash so\'raladi; o\'z ulushi rad etilsa sababi chiqadi', async () => {
  m.ol.mockResolvedValue({ ok: true, hammasi: true, taqsimlar: [{ naryad_id: 5, raqam: 'N-5', oy: '2026-12', usul: 'teng', asos: 'narx', jami: 1000, versiya: 1, eskirgan: true, qatorlar: [{ kadr_id: 1, ktu: 1, soat: null, summa: 500 }, { kadr_id: 2, ktu: 1, soat: null, summa: 500 }] }] });
  m.yoz.mockResolvedValue({ ok: false, code: 'OZIGA_ULUSH', error: 'server matni' }); await och(); expect(screen.getByText(/Ungacha ulushlar daromadga kirmaydi/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Taqsimotni saqlash' })); await waitFor(() => expect(m.toast).toHaveBeenCalled()); expect(m.toast.mock.calls[0][0]).toMatch(/ulushingizni o‘zingiz yozmaysiz|server matni/);
});

it('o\'qilmasa saqlash yopiq va sababi ko\'rinadi; server yangilanmagan bo\'lsa eskicha ishlaydi', async () => {
  m.ol.mockResolvedValue({ ok: false, error: 'Tarmoq xatosi' }); await och(); expect(screen.getByText(/Saqlangan taqsimotlar o‘qilmadi/)).toBeTruthy(); expect(screen.queryByRole('button', { name: 'Taqsimotni saqlash' })).toBeNull(); cleanup();
  m.ol.mockResolvedValue({ ok: false, code: 'FUNKSIYA_YOQ', error: 'x' }); await och(); expect(screen.queryByRole('button', { name: 'Taqsimotni saqlash' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /^Teng/ })); expect(globalThis.localStorage.length).toBe(1);
});
