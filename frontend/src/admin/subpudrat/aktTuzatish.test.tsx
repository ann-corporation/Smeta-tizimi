/** Akt foizini tuzatish: kim ko'radi, avval hisob keyin yuborish, bo'sh = tuzatilmaydi (0 emas), ikkinchi firma tasdiqlaydi, rad sababsiz ketmaydi, takror bosish bitta yozuv. */
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const m = vi.hoisted(() => ({ ruxsat: ['financial.write'] as string[], n: 0 }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: { id: 2, nom: 'Sinov', rol: 'x', permissions: m.ruxsat }, superadmin: false }) }));
vi.mock('../../api/supabase', () => ({ yangiOperationId: () => `op-${++m.n}` }));
import AktTuzatish, { foizOqi } from './AktTuzatish';
import { hisobKitobOl, type HkAkt, type Tuzatish } from './api';
import { AMALLAR } from '../../lib/reestr/amal';
import { ruxsatBormi } from '../../lib/reestr/amal-motor';
import { ROLE_PERMISSIONS } from '../../lib/company-authorization/effective-authorization';

const h = (u: number, us: number, v: number, vs: number, tq: number) => ({ ushlanma_foiz: u, ushlanma_qqs_siz: us, avans_foiz: v, avans_qqs_bilan: vs, tolanadi_qqs_bilan: tq });
const ESKI = h(5, 500, 10, 1120, 9580), YANGI = h(10, 1000, 50, 5600, 4600);
const akt = (p: object = {}) => ({ id: 7, holat: 'qabul', ushlanma: { foiz: 5 }, avans_zachet: { foiz: 10 }, tolanadi_qqs_bilan: 9580, tuzatishlar: [], ...p }) as unknown as HkAkt;
const tz = (p: object = {}): Tuzatish => ({ id: 3, raqam: 1, kim_tomon: 'bp', holat: 'yuborilgan', sabab: 'Xato ko‘chirilgan', eski: ESKI, yangi: YANGI, yaratildi: '2026-12-31T10:00:00Z', qaror_izoh: null, ...p });
const yuklar: Record<string, unknown>[] = [];
let javob: unknown;
beforeEach(() => { m.ruxsat = ['financial.write']; m.n = 0; yuklar.length = 0; javob = { ok: true, quruq: true, eski: ESKI, yangi: YANGI, zachet_toliq: 5600, ortiqcha_tolangan: 0 };
  vi.stubGlobal('fetch', vi.fn(async (_u: string, i?: RequestInit) => { if (i?.body) yuklar.push(JSON.parse(String(i.body))); return { json: async () => javob }; })); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const och = (a = akt(), tomon: 'bp' | 'sp' = 'bp') => { const yangila = vi.fn(); render(<AktTuzatish kid={2} a={a} tomon={tomon} yangila={yangila} />); return yangila; };
const matn = () => (document.body.textContent ?? '').replace(/\s/g, ' ');

describe('akt foizini tuzatish', () => {
  it('yordamchi va qidiruv uni faqat pul yoza oladigan rolga taklif qiladi: PTO va prorabga emas', () => {
    const amal = AMALLAR.find((a) => a.kalit === 'shartnoma.sub_foiz_tuzatish')!;
    const bor = (rol: 'boss' | 'bugalter' | 'pto' | 'prorab') => ruxsatBormi(amal, { permissions: ROLE_PERMISSIONS[rol], superadmin: false, rol });
    expect([bor('boss'), bor('bugalter'), bor('pto'), bor('prorab')]).toEqual([true, true, false, false]);
  });
  it('faqat qabul qilingan, hisobi ma‘lum aktda va pul yoza oladigan odamda; tarix hammaga', () => {
    och(akt({ holat: 'yuborilgan' })); expect(matn()).toBe(''); cleanup();
    och(akt({ tolanadi_qqs_bilan: null })); expect(matn()).toBe(''); cleanup();
    m.ruxsat = ['f2.prepare']; och(); expect(matn()).toBe(''); cleanup();
    och(akt({ tuzatishlar: [tz()] }), 'sp'); expect(screen.queryByRole('button')).toBeNull(); expect(matn()).toContain('Xato ko‘chirilgan');
  });
  it('bo‘sh = tuzatilmaydi, 0 = nol foiz, chegaradan tashqari rad', () => {
    expect([foizOqi(''), foizOqi('0'), foizOqi('12,5'), foizOqi('101'), foizOqi('-1'), foizOqi('a')]).toEqual([null, 0, 12.5, undefined, undefined, undefined]);
  });
  it('avval hisob ko‘rsatiladi, sabab yozilgach yuboriladi; javobsiz qayta bosish shu operatsiya bilan', async () => {
    const y = och(); fireEvent.click(screen.getByText('Aktdagi foizni tuzatish')); expect((screen.getByText('Hisoblab ko‘rish') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/avans foizi/), { target: { value: '50' } }); fireEvent.click(screen.getByText('Hisoblab ko‘rish'));
    await screen.findByTestId('tuzatish-farq'); expect(yuklar[0]).toEqual({ amal: 'sub_tuzatish_yubor', kompaniya_id: 2, sub_akt_id: 7, ushlanma_foiz: null, avans_foiz: 50, quruq: true });
    expect(matn()).toMatch(/9 580.* → 4 600/); expect(screen.queryByTestId('avans-yetmadi')).toBeNull(); expect(screen.queryByTestId('ortiqcha-tolangan')).toBeNull();
    const t0 = screen.getByText('Tasdiqqa yuborish') as HTMLButtonElement; expect(t0.disabled).toBe(true); fireEvent.change(screen.getByLabelText('Tuzatish sababi'), { target: { value: 'Shartnomada 50%' } });
    javob = { ok: false, code: 'TARMOQ', error: 'x' }; fireEvent.click(t0); await waitFor(() => expect(yuklar).toHaveLength(2)); await waitFor(() => expect(t0.disabled).toBe(false));
    javob = { ok: true, id: 3 }; fireEvent.click(t0); await waitFor(() => expect(y).toHaveBeenCalledTimes(1));
    expect(yuklar[2]).toEqual(yuklar[1]); expect(yuklar[1]).toEqual({ amal: 'sub_tuzatish_yubor', kompaniya_id: 2, sub_akt_id: 7, ushlanma_foiz: null, avans_foiz: 50, quruq: false, sabab: 'Shartnomada 50%', operation_id: 'op-1' });
  });
  it('foiz o‘zgartirilsa eski hisob yo‘qoladi: ko‘rilmagan raqam yuborilmaydi', async () => {
    och(); fireEvent.click(screen.getByText('Aktdagi foizni tuzatish')); fireEvent.change(screen.getByLabelText(/ushlanma foizi/), { target: { value: '10' } }); fireEvent.click(screen.getByText('Hisoblab ko‘rish'));
    await screen.findByText('Tasdiqqa yuborish'); fireEvent.change(screen.getByLabelText(/ushlanma foizi/), { target: { value: '20' } }); expect(screen.queryByText('Tasdiqqa yuborish')).toBeNull(); expect(screen.queryByTestId('tuzatish-farq')).toBeNull();
  });
  it('avans yetmagani va ortiqcha to‘lov aytiladi', async () => {
    javob = { ok: true, eski: ESKI, yangi: h(5, 500, 50, 1440, 9260), zachet_toliq: 5600, ortiqcha_tolangan: 740 };
    och(); fireEvent.click(screen.getByText('Aktdagi foizni tuzatish')); fireEvent.change(screen.getByLabelText(/avans foizi/), { target: { value: '50' } }); fireEvent.click(screen.getByText('Hisoblab ko‘rish'));
    expect((await screen.findByTestId('avans-yetmadi')).textContent?.replace(/\s/g, ' ')).toContain('5 600'); expect(screen.getByTestId('ortiqcha-tolangan').textContent).toContain('740');
  });
  it('yuborgan tomonda faqat qaytarib olish, ikkinchi tomonda tasdiq va rad; rad sababsiz ketmaydi', async () => {
    och(akt({ tuzatishlar: [tz()] }), 'bp'); expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Qaytarib olish']); expect(matn()).toContain('Ikkinchi tomon tasdig‘i kutilmoqda'); cleanup();
    javob = { ok: true, id: 3 }; let y = och(akt({ tuzatishlar: [tz()] }), 'sp'); expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Tasdiqlash', 'Rad etish']);
    fireEvent.click(screen.getByText('Tasdiqlash')); await waitFor(() => expect(y).toHaveBeenCalled()); expect(yuklar[0]).toEqual({ amal: 'sub_tuzatish_javob', kompaniya_id: 2, tuzatish_id: 3, javob: 'qabul', izoh: null }); cleanup();
    y = och(akt({ tuzatishlar: [tz()] }), 'sp'); fireEvent.click(screen.getByText('Rad etish')); expect((screen.getByText('Rad etish') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Rad etish sababi'), { target: { value: 'Shartnomada 10%' } }); fireEvent.click(screen.getByText('Rad etish')); await waitFor(() => expect(y).toHaveBeenCalled()); expect(yuklar[1]).toMatchObject({ javob: 'rad', izoh: 'Shartnomada 10%' });
  });
  it('eskirgan tuzatishda sahifa qayta o‘qiladi; kim tasdiqlay olishi server javobidan', async () => {
    javob = { ok: false, code: 'TUZATISH_ESKIRGAN', error: 'x' }; const y = och(akt({ tuzatishlar: [tz()] }), 'sp'); fireEvent.click(screen.getByText('Tasdiqlash')); await waitFor(() => expect(y).toHaveBeenCalled());
  });
  it('hisob-kitob javobi chegarada tozalanadi', async () => {
    javob = { ok: true, tomon: 'sp', aktlar: [{ id: 7, holat: 'qabul', tuzatishlar: [{ ...tz(), maxfiy: 1, eski: { ...ESKI, narx: 9 } }] }, { id: 8, holat: 'qabul' }], tolangan: null, tolov_sabab: null, shartlar: null };
    const r = await hisobKitobOl(3, 1); expect(r.ok && r.natija.aktlar[0].tuzatishlar).toEqual([tz()]); expect(r.ok && r.natija.aktlar[1].tuzatishlar).toEqual([]);
  });
});
