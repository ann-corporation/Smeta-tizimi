// PTO oylik yo'lining oxiri: Forma 3 panelida nima ko'radi va ish buxgalterga qanday boradi. Sintetik ma'lumot.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const m = vi.hoisted(() => ({ joriy: { rol: 'prorab', permissions: ['f2.read', 'fakt.write'] } as { rol: string; permissions: string[] } | null, azolar: vi.fn(), ber: vi.fn(), royxat: vi.fn(), aktlar: vi.fn(), f3lar: vi.fn() }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: m.joriy, joriyId: 7, superadmin: false }) }));
vi.mock('../../api/t2-men', () => ({ kompaniyaAzolariOl: m.azolar }));
vi.mock('../../api/t2-topshiriq', () => ({ topshiriqBer: m.ber, topshiriqlarOl: m.royxat, topshiriqXato: () => 'Topshirib bo‘lmadi' }));
vi.mock('../../api/t2-shartnoma', () => ({ sbT2ShartnomalarOl: async () => ({ ok: true, qatorlar: [{ id: 3, raqam: 'SINOV-1', nom: 'Sinov', holat: 'faol', loyiha_id: 1 }] }), zakazchikRekvizit: () => null }));
vi.mock('../../api/t2-document-control', () => ({ forma3ShartnomaAktlarOl: m.aktlar, forma3ShartnomaRoyxatOl: m.f3lar, forma3Yarat: vi.fn(), forma3QaytaHisobla: vi.fn(), forma3DastlabkiOl: vi.fn() }));
vi.mock('./Forma3EsfBolim', () => ({ Forma3EsfBolim: () => null }));
import { Forma3ShartnomaPanel } from './Forma3ShartnomaPanel';

const akt = (band: boolean) => ({ akt_id: 11, obyekt_id: 5, obyekt_nom: 'Sinov obyekt', raqam: 'F2-11', oy: '2026-11-01', band, forma3_id: band ? 9 : null });
const f3 = { id: 9, raqam: 'F3-11', davr_boshi: '2026-11-01', davr_oxiri: '2026-11-30', holat: 'qoralama', esf_holat: null, f2_eskirgan: false, aktlar: [11] };
const azo = (id: number, rol: string) => ({ azolik_id: id, foydalanuvchi_id: id, rol, holat: 'faol', login: `u${id}`, ism: `Sinov ${rol}` });
const ochish = () => render(<Forma3ShartnomaPanel companyId={7} pudratchi={null} kompaniyalar={[]} />);
const tayyorla = (band: boolean) => { m.aktlar.mockResolvedValue({ ok: true, aktlar: [akt(band)], obyektlar: [{ obyekt_id: 5, nom: 'Sinov obyekt' }] }); m.f3lar.mockResolvedValue({ ok: true, forma3lar: band ? [f3] : [] }); };

beforeEach(() => {
  m.joriy = { rol: 'prorab', permissions: ['f2.read', 'fakt.write'] };
  window.history.replaceState(null, '', '/admin/nakopitelniy?f3=shartnoma&shartnoma=3&davr=2026-11');
  m.azolar.mockResolvedValue([azo(2, 'boss'), azo(1, 'bugalter')]); m.royxat.mockResolvedValue({ ok: true, qatorlar: [] }); m.ber.mockResolvedValue({ ok: true });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); window.history.replaceState(null, '', '/'); });

describe('Forma 3 paneli: yaratolmaydigan odam', () => {
  it('ishlamaydigan «Forma 3 yaratish» o‘rniga topshirish; bitta bosishda buxgalterga boradi, summa yozilmaydi', async () => {
    tayyorla(false); ochish();
    const tugma = await screen.findByTestId('f3-topshirish-tugma');
    expect(screen.queryByText('Forma 3 yaratish')).toBeNull();
    expect(tugma.textContent).toContain('Sinov bugalter');
    m.royxat.mockImplementation(async () => ({ ok: true, qatorlar: [{ id: 1, matn: m.ber.mock.calls[0][0].matn, holat: 'berildi', ijrochi_foydalanuvchi_id: 1 }] }));
    fireEvent.click(tugma);
    expect((await screen.findByTestId('f3-topshirildi')).textContent).toContain('Sinov bugalter');
    const p = m.ber.mock.calls[0][0];
    expect(p).toMatchObject({ kompaniyaId: 7, ijrochiFoydalanuvchiId: 1, obyektId: 5 });
    expect(p.matn).toContain('/admin/nakopitelniy?f3=shartnoma&shartnoma=3&davr=2026-11&obyekt=5');
    expect(p.matn).not.toContain('forma3=');
  });
  it('aloqa uzilsa sabab ko‘rinadi, qayta bosish o‘sha operation_id bilan ketadi (ikkinchi topshiriq yo‘q)', async () => {
    tayyorla(false); m.ber.mockResolvedValueOnce({ ok: false, code: 'X' }); ochish();
    fireEvent.click(await screen.findByTestId('f3-topshirish-tugma'));
    expect((await screen.findByRole('alert')).textContent).toContain('Topshirib bo‘lmadi');
    fireEvent.click(screen.getByTestId('f3-topshirish-tugma'));
    await waitFor(() => expect(m.ber).toHaveBeenCalledTimes(2));
    expect(m.ber.mock.calls[1][0].operationId).toBe(m.ber.mock.calls[0][0].operationId);
  });
  it('tayyor qoralama: ESF va qayta hisoblash tugmalari yo‘q, topshirish bor', async () => {
    tayyorla(true); ochish();
    expect(await screen.findByTestId('f3-topshirish-tugma')).toBeTruthy();
    expect(screen.queryByText('ESF tayyorlash')).toBeNull();
    expect(screen.queryByText('Dastlabki')).toBeNull();
  });
  it('«rahbar» roli darvozada to‘xtaydi: yaratish tugmasi yo‘q, topshiriq bera olmagani uchun faqat izoh', async () => {
    m.joriy = { rol: 'rahbar', permissions: ['f2.read', 'financial.read'] }; tayyorla(false); ochish();
    expect(await screen.findByTestId('f3-yaratolmaydi')).toBeTruthy();
    expect(screen.queryByText('Forma 3 yaratish')).toBeNull(); expect(screen.queryByTestId('f3-topshirish-tugma')).toBeNull();
    expect(m.azolar).not.toHaveBeenCalled();
  });
  it('buxgalter ham, direktor ham yo‘q — kim qo‘shishi aytiladi, tugma yo‘q', async () => {
    tayyorla(false); m.azolar.mockResolvedValue([azo(4, 'pto')]); ochish();
    expect(await screen.findByTestId('f3-oluvchi-yoq')).toBeTruthy();
    expect(screen.queryByTestId('f3-topshirish-tugma')).toBeNull();
  });
});

describe('Forma 3 paneli: buxgalter', () => {
  it('avvalgidek yaratadi; havoladagi shartnoma va oy tanlangan; topshirish so‘rovlari ketmaydi', async () => {
    m.joriy = { rol: 'bugalter', permissions: ['financial.write'] }; tayyorla(false); ochish();
    expect(await screen.findByText('Forma 3 yaratish')).toBeTruthy();
    expect(m.aktlar).toHaveBeenCalledWith({ shartnomaId: 3, davrBoshi: '2026-11-01', davrOxiri: '2026-11-30' });
    expect(m.azolar).not.toHaveBeenCalled(); expect(m.royxat).not.toHaveBeenCalled();
  });
  it('hamma F‑2 Forma 3 da bo‘lsa o‘chiq tugma sababi yoziladi', async () => {
    m.joriy = { rol: 'bugalter', permissions: ['financial.write'] }; tayyorla(true); ochish();
    expect((await screen.findByTestId('f3-yaratish-sabab')).textContent).toContain('Forma 3 ga kirgan');
    expect(await screen.findByText('ESF tayyorlash')).toBeTruthy();
  });
});
