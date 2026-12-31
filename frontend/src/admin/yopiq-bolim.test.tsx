// @vitest-environment jsdom
/** Brauzer yurishi (2026-12-31): ruxsati yo'q odamga rad etiladigan tab, havola va sahifa ko'rsatilmaydi; ruxsati bor odamda hammasi avvalgidek. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, renderHook, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ROLE_PERMISSIONS } from '../lib/company-authorization/effective-authorization';

type Rol = keyof typeof ROLE_PERMISSIONS;
const k = vi.hoisted(() => ({ v: { permissions: [] as readonly string[], superadmin: false } }));
const holat = () => ({ superadmin: k.v.superadmin, yuklanmoqda: false, joriyId: 17, foydalanuvchi: { id: 1 }, joriy: { id: 17, nom: 'Sinov', permissions: k.v.permissions } });
vi.mock('../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => holat() }));
vi.mock('../test02/KompaniyaTanlov', () => ({ useKompaniya: () => holat() }));
vi.mock('../umumiy/kontekst/KompaniyaKerak', () => ({ KompaniyaKerak: () => <div>kutilmoqda</div> }));
vi.mock('../api/t2-authz', () => ({ useAuthorize: () => ({ isLoading: false, isError: false, isSuccess: true, data: { allowed: true } }) }));
vi.mock('../test02/TestSklad', () => ({ default: () => <i /> })); vi.mock('../test02/TestBirja', () => ({ default: () => <i /> }));
vi.mock('../test02/TestMaterialAlias', () => ({ default: () => <i /> })); vi.mock('../test02/TestZayavka', () => ({ default: () => <i /> }));
const panel = vi.hoisted(() => vi.fn(async () => ({ ok: false })));
vi.mock('../api/t2-rahbar-panel', () => ({ rahbarPanelOl: panel }));

import { RuxsatGuard } from '../umumiy/kontekst/RuxsatGuard';
import WrapperLogistika from '../test02/WrapperLogistika';
import { useRaqamPanel } from '../lib/raqam-manba/useRaqamPanel';
import { IkkiTomon } from '../components/shartnoma-liniya/IkkiTomon';

const rol = (r: string) => { k.v = { permissions: ROLE_PERMISSIONS[r as Rol] as readonly string[], superadmin: false }; };
afterEach(() => { cleanup(); panel.mockClear(); });
const och = (yol: string) => render(<MemoryRouter initialEntries={[yol]}><Routes><Route path="/admin" element={<RuxsatGuard />}><Route path="*" element={<div>MAZMUN</div>} /></Route></Routes></MemoryRouter>);

describe('pul hisoboti sahifalari manzil orqali ochilganda', () => {
  const YOLLAR = ['/admin/moliya', '/admin/qarzdorlik', '/admin/buxgalteriya', '/admin/solishtiruv'];
  it.each(['pto', 'prorab', 'smetachi', 'bosh_muhandis', 'kadr', 'taminotchi', 'mexanik', 'kassir'])('%s: bitta tushunarli xabar, sahifa ochilmaydi', (r) => {
    rol(r);
    for (const y of YOLLAR) { och(y); expect(screen.getByRole('alert').textContent, y).toContain('Bu ma’lumot faqat rahbar, buxgalter'); expect(screen.queryByText('MAZMUN')).toBeNull(); cleanup(); }
  });
  it.each(['boss', 'admin', 'rahbar', 'bugalter', 'buyurtmachi'])('%s: avvalgidek ochiladi', (r) => { rol(r); for (const y of YOLLAR) { och(y); expect(screen.getByText('MAZMUN'), y).toBeTruthy(); cleanup(); } });
  it('platforma superadmini va ruxsat ro‘yxati kelmagan eski server: to‘silmaydi', () => {
    k.v = { permissions: [], superadmin: true }; och('/admin/moliya'); expect(screen.getByText('MAZMUN')).toBeTruthy(); cleanup();
    k.v = { permissions: undefined as never, superadmin: false }; och('/admin/moliya'); expect(screen.getByText('MAZMUN')).toBeTruthy();
  });
  it('boshqa sahifaga tegilmaydi', () => { rol('pto'); och('/admin/fakt'); expect(screen.getByText('MAZMUN')).toBeTruthy(); });
});

describe('Logistika tablari', () => {
  const tablar = (r: string) => { rol(r); const x = render(<MemoryRouter><WrapperLogistika /></MemoryRouter>).container.textContent ?? ''; cleanup(); return [/Ta’minot va birja/.test(x), /Material nomlari/.test(x)]; };
  it('rad etiladigan tab yo‘q, ruxsati borda hammasi joyida', () => {
    expect(tablar('boss')).toEqual([true, true]); expect(tablar('pto')[1]).toBe(true);
    expect(tablar('taminotchi')).toEqual([true, false]); expect(tablar('mexanik')).toEqual([false, false]);
  });
});

describe('Shartnomalar: qarz havolasi va panel so‘rovi', () => {
  const ekran = () => render(<MemoryRouter><IkkiTomon svodlar={[]} kompaniyaId={17} /></MemoryRouter>).container.textContent ?? '';
  it('moliya ruxsatisiz: havola yo‘q, serverga rad etiladigan so‘rov ketmaydi', () => {
    rol('pto'); expect(ekran()).not.toContain('Qarzdorlikni ochish'); expect(panel).not.toHaveBeenCalled();
    expect(renderHook(() => useRaqamPanel(17)).result.current).toEqual({ holat: 'xato', p: null });
  });
  it('buxgalterda avvalgidek', () => { rol('bugalter'); expect(ekran()).toContain('Qarzdorlikni ochish'); expect(panel).toHaveBeenCalledTimes(1); });
});
