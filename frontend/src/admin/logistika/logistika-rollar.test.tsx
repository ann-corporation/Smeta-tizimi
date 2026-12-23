// @vitest-environment jsdom
/** Rol bo'yicha Logistika: relsda bo'lim, /admin/yuk-birjasi va /q/logistika tablari, yordamchiga «logistika» deyilganda ochiladigan sahifa. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const m = vi.hoisted(() => ({ savol: vi.fn(), llm: vi.fn(), k: { v: {} as Record<string, unknown> } }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ KompaniyaProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>, useKompaniya: () => m.k.v }));
vi.mock('../../api/hooks', () => ({ useSessiya: () => ({ isLoading: false, isError: false, data: { email: 'a@b.c' }, refetch: vi.fn(), isFetching: false }) }));
vi.mock('../../api/t2-modul', () => ({ useModullar: () => ({ data: undefined }) }));
vi.mock('../../api/t2-token', async (o) => ({ ...(await o<typeof import('../../api/t2-token')>()), tokenHolatOl: vi.fn(async () => ({ ok: true, natija: { balans: 1 } })) }));
vi.mock('../../api/t2-authz', () => ({ useAuthorize: () => ({ isLoading: false, isError: false, isSuccess: true, data: { allowed: true } }) }));
vi.mock('../../api/t2-obyektlar-kesh', () => ({ useT2ObyektlarRoyxati: () => ({ obyektlar: [], yuklanmoqda: false, xato: '' }), obyektlarKeshdan: vi.fn(async () => ({ ok: true, qatorlar: [] })) }));
vi.mock('../../api/t2-agent-ish', () => ({
  kasbOl: vi.fn(async () => ({ ok: true, natija: { rol: 'haydovchi', profil: 'usta', nom: 'Yordamchi', vazifa: 'Reys.', kategoriyalar: [], namuna_savollar: ['Bugun nima qilaman?'], taqiq_izoh: null } })),
  suhbatRoyxatOl: vi.fn(async () => null), suhbatServerga: vi.fn(async () => null), suhbatServerdanOl: vi.fn(async () => null), kasbSavolOqim: m.savol, niyatLlmOl: m.llm, jurnalOl: vi.fn(async () => ({ ok: true, natija: { hamma: false, natija: [] } })),
  shaxsiyOl: vi.fn(async () => ({ ok: true, natija: { til: 'auto', uslub: 'qisqa', ishonch: 'jiddiy' } })), shaxsiySaqla: vi.fn(), harakatQarori: vi.fn(), harakatNatijasi: vi.fn(),
  modellarOl: vi.fn(async () => ({ ok: false, error: 'yoq' })), modelShaxsiyOl: vi.fn(async () => ({ ok: false, error: 'yoq' })), modelShaxsiyTanla: vi.fn(), modelSiyosatOl: vi.fn(async () => ({ ok: false, error: 'yoq' })),
  uslubOl: vi.fn(async () => ({ ok: false, error: 'yoq' })), uslubSaqla: vi.fn(), uslubTozala: vi.fn(), tizimYordamSavol: vi.fn(),
}));
vi.mock('../../umumiy/ui/useAiKuzatuv', () => ({ useAiKuzatuv: () => ({ taklif: null, yoqilgan: false, almashtir: vi.fn() }) }));
vi.mock('../../umumiy/ui/CommandPalette', () => ({ CommandPalette: () => null }));
/* Muhitlar o'z testlariga ega (logistika-ui.test.tsx) — bu yerda faqat QAYSI muhit ochilgani tekshiriladi. */
vi.mock('./LogistDoska', () => ({ default: () => <div>DOSKA</div> }));
vi.mock('./JoylarDaftari', () => ({ default: () => <div>JOYLAR</div> }));
vi.mock('../yuk-tashish/YukChaqirish', () => ({ default: () => <div>BUYURTMA</div> }));
vi.mock('../yuk-tashish/HaydovchiSahifa', () => ({ default: () => <div>REYSLARIM</div> }));
vi.mock('../yuk-tashish/Dispetcher', () => ({ default: () => <div>TASHUVCHI</div> }));

import QobiqShell from '../../qobiq/QobiqShell';
import { RuxsatGuard } from '../../umumiy/kontekst/RuxsatGuard';
import { menyuQur, type NavKontekst } from '../../lib/nav/navFiltr';
import { niyatAniqla } from '../../lib/yordamchi/niyat';
import { yordamchiRoyxati } from '../../lib/yordamchi/sahifa-royxati';
import { yordamchiSahifalarniOrnat } from '../../lib/yordamchi/sahifa-store';
import LogistikaMarkazi from './LogistikaMarkazi';

/** Huquqlar — server katalogi (navFiltr.test.ts dagi ko'zgu): haydovchi roli; faqat ombor huquqi; omborchi roli (ta'minotni ham o'qiydi). */
const HAYDOVCHI = ['company.read', 'self.work.read', 'self.work.write', 'logistics.trip', 'machinery.log'];
const FAQAT_OMBOR = ['company.read', 'object.read', 'document.read', 'warehouse.read', 'warehouse.write', 'warehouse.receive'];
const OMBORCHI_ROLI = [...FAQAT_OMBOR, 'fakt.read', 'procurement.read', 'logistics.read'];

const kir = (rol: string, permissions: string[]) => {
  const joriy = { id: 5, nom: 'Sinov', kod: 's', rol, is_director: false, mavqe: null, turi: 'tashkilot', permissions };
  m.k.v = { kompaniyalar: [joriy], joriy, joriyId: 5, tanla: vi.fn(), globalRejim: false, globalGa: vi.fn(), superadmin: false, kopKompaniya: false, yuklanmoqda: false, xato: '', authXato: false, qayta: vi.fn(), foydalanuvchi: { id: 9, login: 'a', ism: 'Sinov', email: null, holat: 'faol' } };
};
const nk = (rol: string, permissions: string[]): NavKontekst => ({ superadmin: false, rol, permissions });
const deydi = (matn: string, k: NavKontekst) => {
  const bandlar = menyuQur(k).flatMap((g) => g.bandlar.flatMap((b) => (b.tablar ?? [b]).map((x) => ({ yol: x.yol, nom: x.nom, guruh: g.nom }))));
  const n = niyatAniqla(matn, { sahifalar: yordamchiRoyxati(bandlar, k), obyektlar: [], bugun: new Date(2026, 11, 23) });
  return n.tur === 'navigatsiya' ? n.sahifa.url : n.tur;
};
function Joy() { const l = useLocation(); return <span data-testid="joy">{l.pathname}</span>; }
const ilova = (yol: string) => render(
  <QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={[yol]}><Joy />
    <Routes>
      <Route path="/q" element={<QobiqShell />}><Route path="logistika" element={<LogistikaMarkazi />} /><Route path="a/yuk-birjasi" element={<LogistikaMarkazi />} /><Route path="*" element={<div>BOSH</div>} /></Route>
      <Route path="/admin" element={<RuxsatGuard />}><Route path="yuk-birjasi" element={<LogistikaMarkazi />} /></Route>
    </Routes></MemoryRouter></QueryClientProvider>,
);
const tablar = async () => { await screen.findByTestId('logistika-markazi'); return screen.getAllByRole('tab').map((x) => x.textContent); };

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); m.savol.mockReset(); m.llm.mockReset(); m.llm.mockResolvedValue(null); Element.prototype.scrollIntoView = vi.fn(); Object.defineProperty(window, 'innerWidth', { value: 1440, configurable: true }); });
afterEach(() => { cleanup(); yordamchiSahifalarniOrnat([]); });

describe.each([['haydovchi', HAYDOVCHI], ['omborchi', FAQAT_OMBOR]] as const)('%s (ta’minot huquqisiz)', (rol, huquq) => {
  it('relsda Logistika bor; bosilsa «Reyslarim» ochiladi, faqat Reyslarim va Tashuvchi tablari', async () => {
    kir(rol, [...huquq]); ilova('/q/bosh');
    fireEvent.click(screen.getByTestId('rels-logistika'));
    expect(await screen.findByText('REYSLARIM')).toBeTruthy(); expect(await tablar()).toEqual(['Reyslarim', 'Tashuvchi']);
  });
  it('/admin/yuk-birjasi ruxsat qo‘riqchisidan o‘tadi: o‘sha ikki tab; ?m=doska ham doskani ochmaydi', async () => {
    kir(rol, [...huquq]); ilova('/admin/yuk-birjasi?m=doska');
    expect(await screen.findByText('REYSLARIM')).toBeTruthy(); expect(await tablar()).toEqual(['Reyslarim', 'Tashuvchi']); expect(screen.queryByText('DOSKA')).toBeNull();
  });
});

describe('yordamchiga «logistika»', () => {
  it.each(['logistika', 'logistikani och', 'открой логистику', 'open logistics'])('haydovchi: «%s» — Logistika bo‘limi', (s) => expect(deydi(s, nk('haydovchi', HAYDOVCHI))).toBe('/admin/yuk-birjasi'));
  it.each(['logistika', 'logistikani och', 'открой логистику', 'open logistics'])('faqat ombor huquqi: «%s» — avvalgidek sklad', (s) => expect(deydi(s, nk('omborchi', FAQAT_OMBOR))).toBe('/admin/logistika'));
  it('omborchi roli ta’minotni ham o‘qiydi: «logistika» — Logistika, «sklad» — sklad', () => {
    const k = nk('omborchi', OMBORCHI_ROLI);
    expect(deydi('logistikani och', k)).toBe('/admin/yuk-birjasi'); expect(deydi('skladni och', k)).toBe('/admin/logistika');
  });
  it('haydovchi skladni ham o‘z nomi bilan ochadi; ro‘yxat ruxsat qo‘shmaydi (moliya yopiq)', () => {
    const k = nk('haydovchi', HAYDOVCHI);
    expect(deydi('skladni och', k)).toBe('/admin/logistika'); expect(deydi('moliyani och', k)).toBe('ruxsatYoq');
  });
  it('modul o‘chirilgan bo‘lsa Logistika qo‘shilmaydi', () => {
    const k: NavKontekst = { ...nk('haydovchi', HAYDOVCHI), modullar: [{ kod: 'module.erp', nom: 'ERP', izoh: null, holat: 'off', manba: 'test', versiya: 1 }] };
    expect(yordamchiRoyxati([{ yol: '/admin/bugun', nom: 'Bugun' }], k).map((x) => x.yol)).toEqual(['/admin/bugun']);
  });
  it('haydovchi yangi qobiqda (/q) yozadi — modelga bormay «Reyslarim» qobiq ichida ochiladi', async () => {
    kir('haydovchi', HAYDOVCHI); ilova('/q/bosh');
    await waitFor(() => { window.dispatchEvent(new CustomEvent('ai:ochish', { detail: {} })); expect(screen.queryByTestId('jarvis-oyna')).toBeTruthy(); }, { timeout: 20000 });
    await waitFor(() => expect((screen.getByRole('textbox') as HTMLTextAreaElement).readOnly).toBe(false), { timeout: 5000 });
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'logistikani och' } }); fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter', code: 'Enter' });
    expect(await screen.findByText('REYSLARIM', undefined, { timeout: 5000 })).toBeTruthy();
    expect(screen.getByTestId('joy').textContent).toBe('/q/a/yuk-birjasi'); expect(m.savol).not.toHaveBeenCalled(); expect(m.llm).not.toHaveBeenCalled();
  }, 40000);
});
