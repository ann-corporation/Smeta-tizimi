// PTO imzolangan akt rekvizitini yozadi: raqam, sana, skan — ha; qog'oz jami — yo'q. Sintetik ma'lumot.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ROLE_PERMISSIONS, type CompanyMembershipRole } from '../../lib/company-authorization/effective-authorization';


const m = vi.hoisted(() => ({ joriy: null as { rol: string; permissions: string[] } | null, rekvizit: null as Record<string, unknown> | null, yozuv: [] as Array<Record<string, unknown>>, kod: '' }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: m.joriy, joriyId: 7, superadmin: false }) }));
import { AktRekvizit } from './AktRekvizit';

const rol = (r: CompanyMembershipRole) => { m.joriy = { rol: r, permissions: [...ROLE_PERMISSIONS[r]] }; };
beforeEach(() => {
  rol('pto'); m.rekvizit = null; m.yozuv = []; m.kod = '';
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (String(url).includes('/api/sb-yoz')) {
      m.yozuv.push(JSON.parse(String(init?.body)));
      const body = m.kod ? { ok: false, code: m.kod } : { ok: true, natija: { ok: true, versiya: 1 } };
      return new Response(JSON.stringify(body), { status: m.kod ? 403 : 200 });
    }
    return new Response(JSON.stringify({ ok: true, akt_id: 5, akt_raqam: null, versiya: 0, rekvizit: m.rekvizit, tizim: {}, qogoz: [] }), { status: 200 });
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const forma = async () => {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><AktRekvizit kompaniyaId={7} aktId={5} /></QueryClientProvider>);
  fireEvent.click(screen.getByTestId('akt-rekvizit-tugma'));
  fireEvent.click(await screen.findByTestId('akt-rekvizit-ozgartirish'));
};
const yoz = (id: string, v: string) => fireEvent.change(screen.getByTestId(id), { target: { value: v } });

it('PTO: qog‘oz jami maydonlari yo‘q; faqat raqam va sana manbasi bilan ketadi', async () => {
  await forma();
  expect(screen.queryByTestId('rk-it')).toBeNull(); expect(screen.queryByTestId('rk-vs')).toBeNull();
  expect(screen.getByTestId('rk-jami-kim')).toBeTruthy();
  yoz('rk-raqam', '11'); yoz('rk-raqam-manba', 'imzolangan akt'); yoz('rk-sana', '2026-11-30');
  expect((screen.getByTestId('rk-saqla') as HTMLButtonElement).disabled).toBe(true); // sana manbasiz
  yoz('rk-sana-manba', 'imzolangan akt'); fireEvent.click(screen.getByTestId('rk-saqla'));
  await waitFor(() => expect(m.yozuv).toHaveLength(1));
  expect(Object.keys(m.yozuv[0].maydonlar as object).sort()).toEqual(['imzo_sana', 'raqam', 'raqam_manba', 'sana_manba']);
});
it('buxgalter yozgan qog‘oz jami PTO saqlaganda yuborilmaydi va manbasizligi PTO ni to‘xtatmaydi', async () => {
  m.rekvizit = { qogoz_itogo: '100.00', qogoz_itogo_daraja: 'ustamali', qogoz_itogo_manba: null };
  await forma(); yoz('rk-raqam', '11'); yoz('rk-raqam-manba', 'imzolangan akt'); fireEvent.click(screen.getByTestId('rk-saqla'));
  await waitFor(() => expect(m.yozuv).toHaveLength(1));
  expect(Object.keys(m.yozuv[0].maydonlar as object).some((k) => k.startsWith('qogoz'))).toBe(false);
});
it('baza hali eski (rad etdi): sabab ko‘rinadi, yozilgani o‘chmaydi', async () => {
  m.kod = 'PERMISSION_DENIED'; await forma(); yoz('rk-raqam', '11'); yoz('rk-raqam-manba', 'imzolangan akt'); fireEvent.click(screen.getByTestId('rk-saqla'));
  expect((await screen.findByTestId('rk-xato')).textContent).toContain('ruxsatingiz yo‘q');
  expect((screen.getByTestId('rk-raqam') as HTMLInputElement).value).toBe('11');
});
it('buxgalterda forma avvalgidek to‘liq', async () => {
  rol('bugalter'); await forma();
  expect(screen.getByTestId('rk-it')).toBeTruthy(); expect(screen.getByTestId('rk-vs')).toBeTruthy(); expect(screen.queryByTestId('rk-jami-kim')).toBeNull();
});
it('prorabga ekranda yopiq (bazada ham)', async () => {
  rol('prorab');
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><AktRekvizit kompaniyaId={7} aktId={5} /></QueryClientProvider>);
  fireEvent.click(screen.getByTestId('akt-rekvizit-tugma'));
  expect(await screen.findByTestId('akt-rekvizit-kim')).toBeTruthy();
});

