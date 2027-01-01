import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import KompaniyaTaklifSahifa from './KompaniyaTaklifSahifa';

const SHAXSIY = { kompaniya_id: 31, nom: 'Sinov Nazoratchi', turi: 'shaxsiy', rol: 'boss' };
const TASHKILOT = { kompaniya_id: 32, nom: 'Sinov MChJ', turi: 'tashkilot', rol: 'boss' };
const taklif = (o = {}) => ({ taklif_qiluvchi: 'Sinov Buyurtmachi', qabul_rol: 'texnadzor', taklif_rol: 'zakazchik', qabul_nom: null, qabul_inn: null, muddat: null, ozi_azo: false, ...o });

function och(t: Record<string, unknown>, joylar: unknown[], qabul: unknown = { ok: true, holat: 'faol', yangi: false, kompaniya_id: 31 }) {
  const yuborildi: Array<Record<string, unknown>> = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const j = (x: unknown) => new Response(JSON.stringify(x), { status: 200 });
    if (String(url).startsWith('/api/sessiya')) return j({ foydalanuvchi_id: 7 });
    if (String(url).includes('ish-joyi')) return j({ ok: true, ish_joylari: joylar });
    const b = JSON.parse(String(init?.body)); yuborildi.push(b);
    return j(b.amal === 'korish' ? { ok: true, taklif: t } : qabul);
  }));
  render(<MemoryRouter initialEntries={['/kompaniya-taklif/ABCD-EFGH-JKMN']}><Routes><Route path="/kompaniya-taklif/:kod" element={<KompaniyaTaklifSahifa />} /></Routes></MemoryRouter>);
  return () => yuborildi.filter((b) => b.amal === 'qabul');
}
const ulash = () => screen.findByRole('button', { name: 'Ulash' }) as Promise<HTMLButtonElement>;
afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); });

describe('Yakka texnik nazoratchi taklifni STIRsiz qabul qiladi', () => {
  it('faqat shaxsiy ish joyi bor: darrov «Ulash», STIR maydoni yo‘q va yuborilmaydi', async () => {
    const qabul = och(taklif(), [SHAXSIY]);
    const b = await ulash();
    expect(screen.queryByLabelText('STIR (INN)')).toBeNull(); expect(b.disabled).toBe(false);
    fireEvent.click(b);
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Kompaniya ulandi'));
    expect(qabul()).toHaveLength(1);
    expect(qabul()[0]).toMatchObject({ rejim: 'mavjud', mavjud_kompaniya_id: 31 }); expect(qabul()[0]).not.toHaveProperty('inn');
  });

  it('tashkiloti ham bor: tanlov o‘zida qoladi; tashkilotga STIR kerak, shaxsiyga kerak emas', async () => {
    och(taklif(), [TASHKILOT, SHAXSIY]);
    await screen.findByRole('button', { name: 'Kompaniyani ochish' });
    fireEvent.click(screen.getByLabelText('Mavjud kompaniyamga ulash'));
    expect(screen.getByLabelText('STIR (INN)')).toBeTruthy(); expect((await ulash()).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Qaysi kompaniya'), { target: { value: '31' } });
    expect(screen.queryByLabelText('STIR (INN)')).toBeNull(); expect((await ulash()).disabled).toBe(false);
  });

  it('boshqa rol: shaxsiy ish joyi bilan ham STIR majburiy', async () => {
    for (const rol of ['pudratchi', 'zakazchik', 'inspeksiya']) {
      och(taklif({ qabul_rol: rol }), [SHAXSIY]);
      await screen.findByRole('button', { name: 'Kompaniyani ochish' });
      fireEvent.click(screen.getByLabelText('Mavjud kompaniyamga ulash'));
      expect(screen.getByLabelText('STIR (INN)')).toBeTruthy(); expect((await ulash()).disabled).toBe(true);
      cleanup();
    }
  });

  it('taklifda STIR ko‘rsatilgan bo‘lsa — avvalgidek STIR bilan', async () => {
    och(taklif({ qabul_inn: '500000005' }), [SHAXSIY]);
    await screen.findByRole('button', { name: 'Kompaniyani ochish' });
    expect(screen.getByDisplayValue('500000005')).toBeTruthy();
  });

  it('baza hali yangilanmagan (INN_KERAK): sababi aytiladi va STIR maydoni qaytadi', async () => {
    och(taklif(), [SHAXSIY], { ok: false, code: 'INN_KERAK', error: 'x' });
    fireEvent.click(await ulash());
    expect((await screen.findByRole('alert')).textContent).toContain('INN (9 raqam) kiriting');
    expect(screen.getByLabelText('STIR (INN)')).toBeTruthy(); expect((await ulash()).disabled).toBe(true);
  });
});
