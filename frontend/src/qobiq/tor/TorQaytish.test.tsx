// @vitest-environment jsdom
/** «Haydovchi rejimi» dan chiqish: ko'rinadigan tugma va Esc; faqat haydovchida ikkalasi ham yo'q. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Outlet, Route, Routes, useLocation } from 'react-router-dom';

const m = vi.hoisted(() => ({ k: {} as Record<string, unknown>, profil: vi.fn(), joylar: vi.fn() }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => m.k }));
vi.mock('../../umumiy/kontekst/RuxsatGuard', async () => { const { Outlet } = await import('react-router-dom'); return { RuxsatGuard: () => <Outlet /> }; });
vi.mock('../../api/t2-yuk-tashish', () => ({ ytProfil: m.profil }));
vi.mock('../../api/t2-ish-joyi', () => ({ ishJoylarim: m.joylar }));
import { TorDarvoza } from './TorDarvoza';
import { useTor } from './torKontekst';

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

describe('Haydovchi rejimidan qaytish', () => {
  it('kompaniya a’zosi: «Oddiy ko‘rinish» tugmasi va Esc qaytaradi', async () => {
    kim([firma, shaxsiy]); profil(PROFIL); ilova('/admin/haydovchi');
    fireEvent.click(screen.getByText('och'));
    fireEvent.click(await screen.findByRole('button', { name: 'Oddiy ko‘rinish' }));
    expect(await screen.findByTestId('oddiy')).toBeTruthy();
    cleanup(); localStorage.clear(); sessionStorage.clear();
    ilova('/admin/haydovchi'); fireEvent.click(screen.getByText('och')); await screen.findByTestId('tor-tablar');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(await screen.findByTestId('oddiy')).toBeTruthy();
  });
  it('faqat haydovchi: tugma yo‘q, Esc hech narsani o‘zgartirmaydi', async () => {
    kim([shaxsiy]); profil(PROFIL); ilova('/admin'); await screen.findByTestId('tor-tablar');
    expect(screen.queryByRole('button', { name: 'Oddiy ko‘rinish' })).toBeNull();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByTestId('tor-tablar')).toBeTruthy();
  });
});
