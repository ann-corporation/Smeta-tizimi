// @vitest-environment jsdom
/** Kim nimani ko'radi: yagona ishi haydovchilik — tor qobiq; kompaniya a'zosi — oddiy qobiq (so'rovsiz) va «Haydovchi rejimi» tugmasi. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Outlet, Route, Routes, useLocation } from 'react-router-dom';

const m = vi.hoisted(() => ({ k: {} as Record<string, unknown>, profil: vi.fn(), joylar: vi.fn() }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => m.k }));
vi.mock('../../umumiy/kontekst/RuxsatGuard', async () => { const { Outlet } = await import('react-router-dom'); return { RuxsatGuard: () => <Outlet /> }; });
vi.mock('../../api/t2-yuk-tashish', () => ({ ytProfil: m.profil }));
vi.mock('../../api/t2-ish-joyi', () => ({ ishJoylarim: m.joylar }));
import { TorDarvoza } from './TorDarvoza';
import { torProfilXabar, useTor } from './torKontekst';

const PROFIL = { id: 5, ism: 'Vali Aliyev', telefon: null, tur: 'yakka', kompaniya_id: null, onlayn: false, daraja: 1, reyting_ortacha: 4.8, reyting_soni: 20, joy_lat: null, joy_lng: null, joy_vaqt: null };
const shaxsiy = { id: 3, nom: 'Shaxsiy', rol: 'boss', turi: 'shaxsiy' }, firma = { id: 1, nom: 'Sinov MChJ', rol: 'prorab', turi: 'tashkilot' };
const kim = (kompaniyalar: unknown[], x = {}) => { m.k = { kompaniyalar, superadmin: false, yuklanmoqda: false, foydalanuvchi: { id: 9, ism: 'Hisob ismi' }, ...x }; };
const profil = (t: unknown) => m.profil.mockResolvedValue({ ok: true, natija: { ok: true, tashuvchi: t, mashinalar: [] } });
function Sahifa() { const tor = useTor(); return <div>HAYDOVCHI-{tor?.rejim}-{tor?.tab ?? 'yoq'}<button type="button" onClick={tor?.och}>och</button><button type="button" onClick={tor?.yop}>yop</button></div>; }
function Oddiy() { const l = useLocation(); return <div><span data-testid="oddiy">{l.pathname}</span><Outlet /></div>; }
const ilova = (yol: string) => render(<MemoryRouter initialEntries={[yol]}><Routes>
  <Route path="/admin" element={<TorDarvoza><Oddiy /></TorDarvoza>}><Route path="haydovchi" element={<Sahifa />} /><Route path="*" element={<div>QURILISH</div>} /></Route>
</Routes></MemoryRouter>);

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); m.profil.mockReset(); m.joylar.mockReset(); m.joylar.mockResolvedValue({ ishJoylari: [{ turi: 'shaxsiy', obyektlar: 0, azolar: 1 }], ishlarim: [] }); });
afterEach(cleanup);

describe('Tor rol darvozasi', () => {
  it('faqat haydovchi: 4 tab, ism va yulduz; oddiy qobiq chizilmaydi; tab bosilsa almashadi', async () => {
    kim([shaxsiy]); profil(PROFIL); ilova('/admin');
    const nav = await screen.findByTestId('tor-tablar');
    expect([...nav.querySelectorAll('a')].map((a) => a.textContent)).toEqual(['Yuklar', 'Reys', 'Daromad', 'Men']);
    expect(screen.getByTestId('tor-sarlavha').textContent).toContain('Vali Aliyev'); expect(screen.getByTestId('tor-sarlavha').textContent).toContain('4,8');
    expect(screen.queryByTestId('oddiy')).toBeNull(); expect(await screen.findByText(/HAYDOVCHI-tor-yuklar/)).toBeTruthy();
    fireEvent.click(screen.getByTestId('tor-tab-daromad')); expect(await screen.findByText(/HAYDOVCHI-tor-daromad/)).toBeTruthy();
  });
  it('qurilish sahifasiga havola: tushunarli izoh va qaytish yo‘li', async () => {
    kim([]); profil(PROFIL); ilova('/admin/obyektlar');
    expect(await screen.findByText('Bu sahifa sizga tegishli emas')).toBeTruthy(); expect(screen.queryByText('QURILISH')).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: 'Yuklarga qaytish' })); expect(await screen.findByText(/HAYDOVCHI-tor-yuklar/)).toBeTruthy();
  });
  it('kompaniya a’zosi: server so‘ralmaydi, oddiy qobiq; «Haydovchi rejimi» yoqiladi va qaytadi', async () => {
    kim([firma, shaxsiy]); profil(PROFIL); ilova('/admin/haydovchi');
    expect(screen.getByTestId('oddiy')).toBeTruthy(); expect(m.profil).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('och')); expect(await screen.findByTestId('tor-tablar')).toBeTruthy();
    fireEvent.click(await screen.findByText('yop')); expect((await screen.findByTestId('oddiy')).textContent).toBe('/admin/yuk-birjasi');
  });
  it('superadmin — oddiy qobiq, so‘rovsiz', () => { kim([], { superadmin: true }); ilova('/admin/moliya'); expect(screen.getByTestId('oddiy')).toBeTruthy(); expect(m.profil).not.toHaveBeenCalled(); });
  it('haydovchi emas: oddiy qobiq; sessiyada bir marta so‘raladi', async () => {
    kim([shaxsiy]); profil(null); const r = ilova('/admin/kompaniya'); expect(await screen.findByTestId('oddiy')).toBeTruthy(); r.unmount();
    ilova('/admin/kompaniya'); expect(await screen.findByTestId('oddiy')).toBeTruthy(); expect(m.profil).toHaveBeenCalledTimes(1);
  });
  it('shaxsiy joyida obyekti bor yoki ish joylari o‘qilmadi — hech narsa yashirilmaydi', async () => {
    kim([shaxsiy]); profil(PROFIL); m.joylar.mockResolvedValue({ ishJoylari: [{ turi: 'shaxsiy', obyektlar: 2, azolar: 1 }], ishlarim: [] });
    const r = ilova('/admin/obyektlar'); expect(await screen.findByTestId('oddiy')).toBeTruthy(); r.unmount(); localStorage.clear();
    m.joylar.mockRejectedValue(new Error('x')); ilova('/admin/obyektlar'); expect(await screen.findByTestId('oddiy')).toBeTruthy();
  });
  it('server xatosi: yangi qurilmada oddiy qobiq, oldin haydovchi deb aniqlangan qurilmada tor qobiq', async () => {
    kim([shaxsiy]); m.profil.mockResolvedValue({ ok: false, code: 'NETWORK' }); const r = ilova('/admin/haydovchi'); await waitFor(() => expect(m.profil).toHaveBeenCalled()); r.unmount();
    localStorage.setItem('qurai-tor-holat:9', 'FAQAT'); ilova('/admin/haydovchi'); expect(await screen.findByTestId('tor-tablar')).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('tor-sarlavha').textContent).toContain('Hisob ismi'));
  });
  it('ro‘yxatdan o‘tish: tabsiz toza ekran; profil ochilgach tablar o‘zi chiqadi', async () => {
    kim([shaxsiy]); profil(null); ilova('/admin/haydovchi');
    expect(await screen.findByTestId('tor-qobiq')).toBeTruthy(); expect(screen.queryByTestId('tor-tablar')).toBeNull(); expect(screen.getByText('Haydovchi emasman')).toBeTruthy();
    profil(PROFIL); torProfilXabar(PROFIL as never); expect(await screen.findByTestId('tor-tablar')).toBeTruthy();
  });
  it('yagona ishi haydovchilik, lekin qurilish bilan ham ishlamoqchi: to‘liq QURAI ochiladi', async () => {
    kim([shaxsiy]); profil(PROFIL); ilova('/admin/haydovchi?tab=men'); await screen.findByTestId('tor-tablar');
    fireEvent.click(await screen.findByText('yop')); expect((await screen.findByTestId('oddiy')).textContent).toBe('/admin/kompaniya');
  });
});
