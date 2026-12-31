import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { HrXodim, HrXodimlarJavob } from '../../api/t2-hr';

vi.mock('../../api/hujjat-imzo-manba', () => ({ imzoProfilOl: async () => ({ id: 1, nom: 'Тест-Строй', toliq_nom: 'ООО «Тест-Строй»', inn: '123456789', manzil: 'г. Город', rahbar: 'Иванов И.И.', rahbar_lavozimi: 'Директор' }) }));
vi.mock('../../api/t2-hr', async (orig) => ({ ...(await orig<typeof import('../../api/t2-hr')>()), hrOyOl: async () => ({ ok: true }) }));

import { HrHujjatPanel } from './HrHujjatPanel';

const X: HrXodim = {
  kadr_id: 7, ism: 'Каримов Тест', lavozim: 'Монтажник', holat: 'faol', foydalanuvchi_id: null, hr_bor: true, rol: 'ishchi', grafik: 5,
  baza_turi: 'oylik', baza_summa: 3_500_000, sxema_id: null, qabul_sana: '2026-12-01', bosh_sana: null, versiya: 1, obyektlar: [], pii: null,
};
const D = (o: Partial<HrXodimlarJavob> = {}): HrXodimlarJavob => ({ ok: true, maosh_yopiq: false, pii_yopiq: false, xodimlar: [X], sxemalar: [], sozlama: { ndfl_foiz: null, inps_foiz: null, kun_soat: 8, versiya: 1 }, obyektlar: [], ...o });

beforeEach(() => { globalThis.localStorage?.clear(); });

describe('HrHujjatPanel', () => {
  it('yopiq turadi; ochilganda HR ma’lumoti, manba va «to‘ldirilmagan» ko‘rinadi', async () => {
    render(<HrHujjatPanel kid={1} xodim={X} d={D()} />);
    expect(screen.queryByTestId('hujjat-yetishmaydi')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Kadr hujjatlari/ }));
    await waitFor(() => expect(screen.getByTestId('manba-rahbar')).toBeTruthy());
    expect((screen.getByDisplayValue('Монтажник') as HTMLInputElement).value).toBe('Монтажник');
    expect(screen.getByTestId('hujjat-yetishmaydi').textContent).toContain('Номер приказа');
    expect(screen.getAllByTestId('toldirilmagan').length).toBeGreaterThan(0);
  });

  it('o‘zgartirish: yozilgan raqam «to‘ldirilmagan»ni olib tashlaydi va eslab qolinadi', async () => {
    render(<HrHujjatPanel kid={1} xodim={X} d={D()} />);
    fireEvent.click(screen.getByRole('button', { name: /Kadr hujjatlari/ }));
    const raqam = (await screen.findByText('Hujjat raqami')).closest('label')!.querySelector('input')!;
    fireEvent.change(raqam, { target: { value: '21' } });
    await waitFor(() => expect(screen.getByTestId('hujjat-yetishmaydi').textContent).not.toContain('Номер приказа'));
    expect(globalThis.localStorage.getItem('kadr-hujjat:1:7:qabul_buyruq')).toContain('"raqam":"21"');
  });

  it('token kaliti yo‘q hujjat — yuklash tugmasi yopiq; maosh yopiq — ogohlantirish', async () => {
    render(<HrHujjatPanel kid={1} xodim={X} d={D({ maosh_yopiq: true })} />);
    fireEvent.click(screen.getByRole('button', { name: /Kadr hujjatlari/ }));
    const tugma = await screen.findByRole('button', { name: /Excel hujjatni yuklash/ });
    expect((tugma as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId('hr-narx-yoq').textContent).toContain('Bepul ko‘rish');
    expect(screen.getByText(/Maosh bazasi sizga yopiq/)).toBeTruthy();
  });

  it('tatil rejasi { ok: true } javobi — sahifa yiqilmaydi, oddiy xato ko‘rsatiladi', async () => {
    render(<HrHujjatPanel kid={1} xodim={X} d={D()} />);
    fireEvent.click(screen.getByRole('button', { name: /Kadr hujjatlari/ }));
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'tatil_buyruq' } });
    expect(await screen.findByTestId('tatil-tanlov')).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('tatil-tanlov').textContent).toContain('HR javobi to‘liq emas'));
  });
});
