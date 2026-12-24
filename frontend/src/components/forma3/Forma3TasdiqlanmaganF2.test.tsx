// Tasdiqlanmagan F-2 dan Forma 3 qoralamasi: belgi, bloklangan qadamlar, har ochilganda yangi jami. Sintetik ma'lumot.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ROLE_PERMISSIONS } from '../../lib/company-authorization/effective-authorization';
import { f2Nomlari, f3TasdiqlanmaganF2 } from '../../lib/forma3-shartnoma';

const m = vi.hoisted(() => ({ rol: 'pto' as 'pto' | 'bugalter', ruxsat: [] as string[], aktHolat: 'qoralama', yarat: vi.fn(), f3lar: vi.fn(), dast: vi.fn(), hujjat: vi.fn(), token: vi.fn() }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: { rol: m.rol, permissions: m.ruxsat }, joriyId: 7, superadmin: false }) }));
vi.mock('../../api/t2-men', () => ({ kompaniyaAzolariOl: async () => [{ azolik_id: 1, foydalanuvchi_id: 1, rol: 'bugalter', holat: 'faol', login: 'u1', ism: 'Sinov buxgalter' }] }));
vi.mock('../../api/t2-topshiriq', () => ({ topshiriqBer: vi.fn(), topshiriqlarOl: async () => ({ ok: true, qatorlar: [] }), topshiriqXato: () => '' }));
vi.mock('../../api/t2-shartnoma', () => ({ sbT2ShartnomalarOl: async () => ({ ok: true, qatorlar: [{ id: 3, raqam: 'SINOV-1', nom: 'Sinov', holat: 'faol', loyiha_id: 1 }] }), zakazchikRekvizit: () => ({}) }));
vi.mock('../../api/t2-document-control', () => ({
  forma3ShartnomaAktlarOl: async () => ({ ok: true, aktlar: [{ akt_id: 11, obyekt_id: 5, obyekt_nom: 'Sinov obyekt', raqam: '12', oy: '2026-11-01', band: m.yarat.mock.calls.length > 0, forma3_id: null, holat: m.aktHolat }], obyektlar: [{ obyekt_id: 5, nom: 'Sinov obyekt' }] }),
  forma3ShartnomaRoyxatOl: m.f3lar, forma3Yarat: m.yarat, forma3QaytaHisobla: vi.fn(), forma3DastlabkiOl: m.dast,
}));
vi.mock('../../lib/oylik-hujjat/forma3-shartnoma', () => ({ forma3ShartnomaManbalari: async () => ({ ok: true, obyektlar: [] }) }));
vi.mock('../../lib/pto-markazi/forma3-tayyorgarlik', () => ({ forma3Tayyorgarlik: async () => ({ yetishmaydi: [], zakazchik: null, raqam: '11' }) }));
vi.mock('../../lib/forma3-export', () => ({ forma3ShartnomaHujjat: m.hujjat }));
vi.mock('../../lib/token-hujjat', () => ({ hujjatTokenBilan: m.token }));
vi.mock('./Forma3EsfBolim', () => ({ Forma3EsfBolim: () => <i data-testid="esf" /> }));
import { Forma3ShartnomaPanel } from './Forma3ShartnomaPanel';

const XOM = [{ akt_id: 11, raqam: '12', obyekt_nom: 'Sinov obyekt', oy: '2026-11-01' }];
const f3 = (tasdiqlanmagan?: typeof XOM) => ({ id: 9, raqam: '11', davr_boshi: '2026-11-01', davr_oxiri: '2026-11-30', holat: 'qoralama', esf_holat: null, esf_tashqi_id: null, aktlar: [11], ...(tasdiqlanmagan ? { tasdiqlanmagan } : {}) });
const jami = (a: number, b: number) => ({ ok: true, rasmiy: { ustamasiz: b, soni: 0 }, dastlabki: { ustamasiz: a, qoralama_soni: 1 } });
const och = (rol: typeof m.rol = 'pto') => { m.rol = rol; m.ruxsat = [...ROLE_PERMISSIONS[rol]]; render(<Forma3ShartnomaPanel companyId={7} pudratchi={null} kompaniyalar={[]} />); };

beforeEach(() => {
  m.aktHolat = 'qoralama'; m.token.mockResolvedValue({ ok: true }); m.dast.mockResolvedValue(jami(5000, 0)); m.f3lar.mockResolvedValue({ ok: true, forma3lar: [] });
  m.hujjat.mockReturnValue({ bytes: new Uint8Array(1), faylNomi: 'sinov.xlsx', diqqat: [], yigindi: { obyektlar: [], jami: { H: { vsego: null } } } });
  window.history.replaceState(null, '', '/admin/nakopitelniy?f3=shartnoma&shartnoma=3&davr=2026-11');
});
afterEach(() => { cleanup(); vi.resetAllMocks(); window.history.replaceState(null, '', '/'); });

describe('Tasdiqlanmagan F-2 dan Forma 3', () => {
  it('PTO yaratishdan oldin qoralama ekanini va qaysi F-2 tasdiqlanmaganini ko‘radi; fayl belgilanadi, topshirish yopiq', async () => {
    m.yarat.mockResolvedValue({ ok: true, forma3_id: 9 });
    m.f3lar.mockImplementation(async () => ({ ok: true, forma3lar: m.yarat.mock.calls.length ? [f3(XOM)] : [] }));
    och();
    expect((await screen.findByTestId('f3-qoralama-ogoh')).textContent).toContain('№ 12 (Sinov obyekt)');
    const b = (await screen.findByText('Forma 3 qoralamasini yaratish')).closest('button') as HTMLButtonElement;
    await waitFor(() => expect(b.disabled).toBe(false)); fireEvent.click(b);
    expect((await screen.findByTestId('f3-qoralama-belgi')).textContent).toContain('№ 12 (Sinov obyekt)');
    expect(m.hujjat.mock.calls[0][1].qoralamaF2).toBe('№ 12 (Sinov obyekt)');
    expect(screen.queryByTestId('f3-topshirish-tugma')).toBeNull();
  });
  it('jami har o‘qishda bazadan yangidan olinadi: «Yangilash» eski raqamni qoldirmaydi', async () => {
    m.f3lar.mockResolvedValue({ ok: true, forma3lar: [f3(XOM)] });
    och();
    expect((await screen.findByTestId('f3-qoralama-jami')).textContent).toMatch(/5\D?000/);
    m.dast.mockResolvedValue(jami(7000, 0)); fireEvent.click(screen.getByText('Yangilash'));
    await waitFor(() => expect(screen.getByTestId('f3-qoralama-jami').textContent).toMatch(/7\D?000/));
  });
  it('buxgalterda ham ESF ochilmaydi; F-2 tasdiqlangach ochiladi', async () => {
    m.f3lar.mockResolvedValue({ ok: true, forma3lar: [f3(XOM)] });
    och('bugalter');
    await screen.findByTestId('f3-qoralama-belgi'); expect(screen.queryByText('ESF tayyorlash')).toBeNull();
    m.aktHolat = 'tasdiqlangan'; m.f3lar.mockResolvedValue({ ok: true, forma3lar: [f3([])] }); fireEvent.click(screen.getByText('Yangilash'));
    expect(await screen.findByText('ESF tayyorlash')).toBeTruthy(); expect(screen.queryByTestId('f3-qoralama-belgi')).toBeNull();
  });
  it('F-2 tasdiqlangach PTO faylni belgisiz qayta oladi va topshiradi', async () => {
    m.aktHolat = 'tasdiqlangan'; m.f3lar.mockResolvedValue({ ok: true, forma3lar: [f3([])] });
    och();
    expect(await screen.findByTestId('f3-topshirish-tugma')).toBeTruthy();
    fireEvent.click(await screen.findByText('Faylni olish'));
    await waitFor(() => expect(m.token).toHaveBeenCalledTimes(1));
    expect(m.hujjat.mock.calls[0][1]).toMatchObject({ qoralamaF2: '', raqam: '11' }); expect(m.yarat).not.toHaveBeenCalled();
  });
  it('migratsiyasiz baza: belgi shu oy ro‘yxatidan chiqadi', () => {
    const akt = { akt_id: 11, raqam: null, oy: '2026-11-01', obyekt_id: 5, obyekt_nom: null, hujjat_jami: null, forma3_id: 9, band: true, holat: 'qoralama' };
    expect(f2Nomlari(f3TasdiqlanmaganF2({ aktlar: [11] }, [akt]))).toBe('№ 11');
    expect(f3TasdiqlanmaganF2({ aktlar: [11] }, [{ ...akt, holat: 'tasdiqlangan' }])).toEqual([]);
  });
});
