// @vitest-environment jsdom
/** Qulf varaqlar/oynalar bo'yicha bir xil: qayta yuklashda qayta qulflanmaydi, muddat o'tsa baribir qulflanadi; PIN klaviaturasi. Faqat sinov qiymatlari. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QulfProvider } from './QulfProvider';
import { qulfHolatKeshiniTozala } from './api';

const DAQ = 60_000;
let sorovlar: { amal?: string; pin?: string }[];
let pinJavob: { status: number; body: Record<string, unknown> };
let sessiya: number;

beforeEach(() => {
  localStorage.clear(); qulfHolatKeshiniTozala(); sorovlar = []; sessiya = Date.now() - 60 * DAQ;
  pinJavob = { status: 200, body: { ok: true } };
  vi.stubGlobal('fetch', async (u: string, i?: { body?: string }) => {
    if (i?.body) { const b = JSON.parse(i.body) as { amal?: string; pin?: string }; sorovlar.push(b); if (b.amal === 'pin_tekshir') return new Response(JSON.stringify(pinJavob.body), { status: pinJavob.status }); }
    if (String(u).includes('/api/qulf')) return new Response(JSON.stringify({ ok: true, pin_bor: true, pin_uzunlik: 4, qulf_yoqilgan: true, bosh_vaqt_daq: 10, kalitlar: [], qolgan_urinish: 5, qolgan_soniya: 0, sessiya_iat: sessiya }), { status: 200 });
    return new Response(JSON.stringify({ ok: true, foydalanuvchi: { id: 1 }, kompaniyalar: [] }), { status: 200 });
  });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); localStorage.clear(); });

const ls = (o: Record<string, string>) => Object.entries(o).forEach(([k, v]) => localStorage.setItem(k, v));
const ochiqLs = (oxirgiDaq = 0) => ls({ 'qulf.yoqilgan': '1', 'qulf.daq': '10', 'qulf.sessiya': String(sessiya), 'qulf.oxirgi': String(Date.now() - oxirgiDaq * DAQ) });
const chiz = () => render(<QulfProvider><p>kontent</p></QulfProvider>);
const dialog = () => screen.queryByRole('dialog');
const saqlash = (key: string, newValue: string | null) => act(() => { window.dispatchEvent(new StorageEvent('storage', { key, newValue })); });

describe('qulf varaqlar bo‘yicha', () => {
  it('yaqinda faol bo‘lgan brauzerda sahifa qayta yuklanganda qulf chiqmaydi', async () => {
    ochiqLs(1); chiz();
    await waitFor(() => expect(localStorage.getItem('qulf.yoqilgan')).toBe('1'));
    expect(dialog()).toBeNull();
  });
  it('muddat o‘tgan bo‘lsa qayta yuklashda qulflanadi', async () => {
    ochiqLs(11); chiz();
    expect(await screen.findByRole('dialog')).toBeTruthy();
  });
  it('boshqa varaqda ish bo‘lib turgan ekan, eskirgan varaq qulflamaydi; hamma joyda jim bo‘lsa qulflaydi', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true }); ochiqLs(0); chiz();
    for (let i = 0; i < 5; i++) { await act(async () => { await vi.advanceTimersByTimeAsync(5 * DAQ); }); localStorage.setItem('qulf.oxirgi', String(Date.now())); }
    expect(dialog()).toBeNull();
    expect(localStorage.getItem('qulf.qulf')).toBeNull();
    await act(async () => { await vi.advanceTimersByTimeAsync(11 * DAQ); });
    expect(dialog()).toBeTruthy();
  });
  it('muddat o‘tgach birinchi harakat qulfni bekor qilmaydi (taymer uxlab qolgan holat)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true }); ochiqLs(0); chiz();
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    act(() => { vi.setSystemTime(Date.now() + 30 * DAQ); window.dispatchEvent(new Event('pointerdown')); });
    expect(dialog()).toBeTruthy();
  });
  it('boshqa varaqdagi qulflash va PIN bilan ochish shu varaqqa ham o‘tadi; boshqa sessiya ochmaydi', async () => {
    ochiqLs(0); chiz();
    await waitFor(() => expect(sorovlar).toBeDefined());
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    localStorage.setItem('qulf.qulf', '1'); saqlash('qulf.qulf', '1');
    expect(dialog()).toBeTruthy();
    localStorage.setItem('qulf.sessiya', '1'); saqlash('qulf.qulf', null);
    expect(dialog()).toBeTruthy();
    localStorage.setItem('qulf.sessiya', String(sessiya)); saqlash('qulf.qulf', null);
    expect(dialog()).toBeNull();
  });
});

describe('PIN oynasi', () => {
  const qulflangan = async () => { ochiqLs(0); ls({ 'qulf.qulf': '1' }); chiz(); return await screen.findByRole('dialog'); };
  it('klaviatura: raqam, Backspace, avtomatik yuborish; ochilgach bayroq o‘chadi', async () => {
    const d = await qulflangan();
    await waitFor(() => expect(d.querySelectorAll('[role="status"] span')).toHaveLength(4));
    for (const k of ['7', '8', 'Backspace', '3', '9', '5']) fireEvent.keyDown(d, { key: k });
    await waitFor(() => expect(dialog()).toBeNull());
    expect(sorovlar.find((s) => s.amal === 'pin_tekshir')?.pin).toBe('7395');
    expect(localStorage.getItem('qulf.qulf')).toBeNull();
    expect(Object.values({ ...localStorage })).not.toContain('7395');
  });
  it('qo‘yish (paste) raqamlarni oladi; xato PIN da qulf qoladi va klaviatura ishlayveradi', async () => {
    pinJavob = { status: 400, body: { ok: false, code: 'PIN_NOTOGRI' } };
    const d = await qulflangan();
    fireEvent.paste(d, { clipboardData: { getData: () => ' 73-95 ' } });
    expect(await screen.findByText('PIN noto‘g‘ri')).toBeTruthy();
    expect(d.contains(document.activeElement)).toBe(true);
    expect(localStorage.getItem('qulf.qulf')).toBe('1');
  });
  it('«Chiqish» ustida Enter PIN yubormaydi', async () => {
    const d = await qulflangan();
    fireEvent.keyDown(d, { key: '7' });
    fireEvent.keyDown(screen.getByRole('button', { name: 'Chiqish' }), { key: 'Enter' });
    expect(sorovlar.some((s) => s.amal === 'pin_tekshir')).toBe(false);
  });
});
