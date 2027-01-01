/** Foiz kiritish: kim ko'radi, faqat o'zgargan maydon ketadi, bo'sh = null (0 emas), takror bosish bitta yozuv, eskirgan versiya qayta o'qiladi. */
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const m = vi.hoisted(() => ({ ruxsat: ['financial.write'] as string[], superadmin: false, n: 0 }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: { id: 2, nom: 'Sinov', rol: 'x', permissions: m.ruxsat }, superadmin: m.superadmin }) }));
vi.mock('../../api/supabase', () => ({ yangiOperationId: () => `op-${++m.n}` }));
import FoizTahrir, { foizFarqi } from './FoizTahrir';
import type { HisobKitob, Shartlar } from './api';

const s = { retention_foiz: 5, avans_zachet_foiz: null, kafolat_oy: 12 } as Shartlar;
const hk = (p: object = {}) => ({ tomon: 'bp', shartlar: s, shartnoma: { id: 9, versiya: 4 }, aktlar: [], ...p }) as unknown as HisobKitob;
const yuklar: Record<string, unknown>[] = [];
let javob: unknown;
beforeEach(() => { m.ruxsat = ['financial.write']; m.superadmin = false; m.n = 0; yuklar.length = 0; javob = { ok: true, id: 9 };
  vi.stubGlobal('fetch', vi.fn(async (_u: string, i: RequestInit) => { yuklar.push(JSON.parse(String(i.body))); return { json: async () => javob }; })); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const och = (x = hk()) => { const yangila = vi.fn(); render(<FoizTahrir kid={2} hk={x} yangila={yangila} />); return yangila; };
const maydon = (n: RegExp) => screen.getByLabelText(n) as HTMLInputElement;

describe('subpudrat shartnomasi foizlari', () => {
  it('faqat bosh pudratchida va shartnoma pulini o‘zgartira oladigan odamda', () => {
    och(hk({ tomon: 'sp' })); expect(document.body.textContent).toBe(''); cleanup();
    och(hk({ shartnoma: null })); expect(document.body.textContent).toBe(''); cleanup();
    m.ruxsat = ['f2.prepare']; och(); expect(screen.queryByRole('button')).toBeNull(); expect(document.body.textContent).toContain('buxgalter yoki direktor yozadi'); cleanup();
    m.superadmin = true; och(); expect(screen.getByRole('button').textContent).toBe('Foizlarni o‘zgartirish');
  });
  it('faqat o‘zgargan maydon yuboriladi, javobsiz qayta bosish shu operatsiya bilan', async () => {
    javob = { ok: false, code: 'TARMOQ', error: 'x' }; const y = och(); fireEvent.click(screen.getByRole('button'));
    expect(maydon(/avans/).value).toBe(''); expect((screen.getByText('Saqlash') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(maydon(/avans/), { target: { value: '12,5' } });
    fireEvent.click(screen.getByText('Saqlash')); await waitFor(() => expect(yuklar).toHaveLength(1)); await waitFor(() => expect((screen.getByText('Saqlash') as HTMLButtonElement).disabled).toBe(false));
    javob = { ok: true, id: 9 }; fireEvent.click(screen.getByText('Saqlash')); await waitFor(() => expect(y).toHaveBeenCalledTimes(1));
    expect(yuklar[1]).toEqual(yuklar[0]); expect(yuklar[0]).toEqual({ amal: 'sub_qamrov_foiz', kompaniya_id: 2, shartnoma_id: 9, versiya: 4, param: { avans_zachet_foiz: 12.5 }, operation_id: 'op-1' });
  });
  it('eskirgan versiya: xabar va qayta o‘qish', async () => {
    javob = { ok: false, code: 'STALE_VERSION', versiya: 5 }; const y = och(); fireEvent.click(screen.getByRole('button'));
    fireEvent.change(maydon(/oy/), { target: { value: '24' } }); fireEvent.click(screen.getByText('Saqlash')); await waitFor(() => expect(y).toHaveBeenCalled()); expect(screen.queryByTestId('foiz-tahrir')).toBeNull();
  });
  it('birinchi foiz qabul qilingan aktlarga ham yozilishi oldindan aytiladi', () => {
    och(hk({ aktlar: [{ holat: 'qabul' }, { holat: 'yuborilgan' }] })); fireEvent.click(screen.getByRole('button'));
    fireEvent.change(maydon(/ushlanmasi/), { target: { value: '7' } }); expect(screen.queryByTestId('foiz-birinchi')).toBeNull();
    fireEvent.change(maydon(/avans/), { target: { value: '10' } }); expect(screen.getByTestId('foiz-birinchi').textContent).toContain('1 ta aktga');
  });
  it('bo‘sh = null, 0 = yo‘q; chegaradan tashqari rad', () => {
    const f = { retention_foiz: '', avans_zachet_foiz: '0', kafolat_oy: '12' };
    expect(foizFarqi(s, f)).toEqual({ retention_foiz: null, avans_zachet_foiz: 0 });
    expect(foizFarqi(s, { ...f, retention_foiz: '101' })).toBe('retention_foiz'); expect(foizFarqi(s, { ...f, avans_zachet_foiz: '-1' })).toBe('avans_zachet_foiz'); expect(foizFarqi(s, { ...f, kafolat_oy: '1.5' })).toBe('kafolat_oy');
  });
});
