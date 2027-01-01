/** Taklif qilingan odam: kim va qaysi lavozimga chaqirganini oldin ko'radi, o'lik havolada chiqish yo'li bor, qo'shilgach aynan shu kompaniya ochiladi. SINTETIK. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

const m = vi.hoisted(() => ({ ot: vi.fn() }));
vi.mock('../lib/taklif/yangi-azo', () => ({ qoshilganJoygaOt: m.ot }));
vi.mock('../components/public-entry/PublicEntry', () => ({ PublicEntry: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock('./RozilikKatakchalar', () => ({ RozilikKatakchalar: ({ onTayyor }: { onTayyor: (v: boolean) => void }) => <button type="button" onClick={() => onTayyor(true)}>rozilik</button> }));
import QoshilSahifa from './QoshilSahifa';
import TaklifSahifa from './TaklifSahifa';
import KompaniyaTaklifSahifa from './KompaniyaTaklifSahifa';
import UlashSahifa from './UlashSahifa';
import { kutilayotganYol } from './kutilayotgan-kod';

const TOKEN = 'T'.repeat(32);
type J = { s?: number; b: unknown };
let javob: (yol: string, tana: Record<string, unknown>) => J;
const chaqiruv: Array<[string, Record<string, unknown>]> = [];
function Joy() { const l = useLocation(); return <output data-testid="joy">{l.pathname + '|' + JSON.stringify(l.state ?? null)}</output>; }
const och = (yol: string) => render(<MemoryRouter initialEntries={[yol]}><Joy /><Routes>
  <Route path="/qoshil/:kod" element={<QoshilSahifa />} /><Route path="/taklif" element={<TaklifSahifa />} /><Route path="/taklif/:token" element={<TaklifSahifa />} />
  <Route path="/kompaniya-taklif/:kod" element={<KompaniyaTaklifSahifa />} /><Route path="/ulash/:kod" element={<UlashSahifa />} /><Route path="*" element={null} /></Routes></MemoryRouter>);
const kirmagan: J = { s: 401, b: { ok: false } };
const kirgan: J = { b: { ok: true, foydalanuvchi_id: 7 } };
const kor = (kompaniya: string, rol: string): J => ({ b: { ok: true, kompaniya, rol } });
beforeEach(() => {
  sessionStorage.clear(); m.ot.mockReset(); chaqiruv.length = 0;
  vi.stubGlobal('fetch', vi.fn(async (yol: string, init?: RequestInit) => { const t = init?.body ? JSON.parse(String(init.body)) : {}; chaqiruv.push([yol, t]); const j = javob(yol, t); return Response.json(j.b, { status: j.s ?? 200 }); }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('/qoshil/:kod', () => {
  it('kirmagan odam ham kim, qaysi lavozimga chaqirganini va nima qilishini ko‘radi; kirishga nom bilan boradi, havola esda', async () => {
    javob = (y) => (y === '/api/sessiya' ? kirmagan : kor('Sinov qurilish', 'omborchi')); och('/qoshil/ABCD-EFGH');
    const k = await screen.findByTestId('taklif-kimdan');
    expect(k.textContent).toContain('Sinov qurilish'); expect(k.textContent).toContain('Omborchi'); expect(k.textContent).toContain('Kelgan materialni qabul qilasiz');
    fireEvent.click(await screen.findByRole('button', { name: 'Kirish / ro‘yxatdan o‘tish' }));
    expect(screen.getByTestId('joy').textContent).toBe('/|{"taklif":"Sinov qurilish"}'); expect(kutilayotganYol()).toBe('/qoshil/ABCD-EFGH');
  });
  it('o‘lik havola: sabab, kimdan yangisini so‘rash va chiqish yo‘li; kod unutiladi (har kirishda qaytarib yubormaydi)', async () => {
    javob = (y) => (y === '/api/sessiya' ? kirmagan : { s: 404, b: { ok: false, code: 'TAKLIF_MUDDATI_OTGAN' } }); och('/qoshil/ABCD-EFGH');
    expect((await screen.findByRole('alert')).textContent).toBe('Bu taklif havolasining muddati tugagan.');
    expect(await screen.findByRole('button', { name: 'Bosh sahifaga o‘tish' })).toBeTruthy(); expect(screen.queryByRole('button', { name: 'Qo‘shilish' })).toBeNull();
    await waitFor(() => expect(kutilayotganYol()).toBeNull());
  });
  it('qo‘shilgach — o‘sha odam va o‘sha kompaniya bilan bosh sahifa (Obyektlar emas)', async () => {
    javob = (y) => (y === '/api/sessiya' ? kirgan : y.startsWith('/api/ish-joyi') ? { b: { ok: true, kompaniya_id: 55, nom: 'Sinov qurilish' } } : kor('Sinov qurilish', 'bugalter')); och('/qoshil/ABCD-EFGH');
    fireEvent.click(await screen.findByRole('button', { name: 'Qo‘shilish' }));
    await waitFor(() => expect(m.ot).toHaveBeenCalledWith(7, 55), { timeout: 2000 });
  });
  it('server hali oldindan ko‘rsatmasa — avvalgi umumiy matn bilan ishlayveradi', async () => {
    javob = (y) => (y === '/api/sessiya' ? kirgan : { s: 503, b: { ok: false, code: 'FUNKSIYA_YOQ' } }); och('/qoshil/ABCD-EFGH');
    expect(((await screen.findByRole('button', { name: 'Qo‘shilish' })) as HTMLButtonElement).disabled).toBe(false); expect(screen.queryByTestId('taklif-kimdan')).toBeNull();
  });
});

describe('/taklif/:token', () => {
  const holat = { b: { ok: true, taklif: true } };
  it('hisobi bor odam kirishga ketadi va taklif esda qoladi', async () => {
    javob = (y) => (y === '/api/sessiya' ? kirmagan : y.includes('korish') ? kor('Sinov qurilish', 'prorab') : holat); och(`/taklif/${TOKEN}`);
    await screen.findByTestId('taklif-kimdan'); fireEvent.click(screen.getByRole('button', { name: 'Hisobim bor: avval kiraman' }));
    expect(kutilayotganYol()).toBe(`/taklif/${TOKEN}`); expect(screen.getByTestId('joy').textContent).toContain('/|');
  });
  it('kirgan odamga parol shakli emas, darhol ulash; keyin YANGI kompaniya ochiladi', async () => {
    javob = (y, t) => (y === '/api/sessiya' ? kirgan : y.includes('korish') ? kor('Sinov qurilish', 'prorab') : t.amal === 'ulash' ? { b: { ok: true, rol: 'prorab', kompaniya_id: 55, foydalanuvchi_id: 7 } } : holat); och(`/taklif/${TOKEN}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Mavjud hisobga ulash' }));
    expect(screen.queryByLabelText('Yangi parol')).toBeNull(); await waitFor(() => expect(m.ot).toHaveBeenCalledWith(7, 55));
  });
  it('o‘chiq bo‘lsa shakl to‘ldirtirilmaydi', async () => {
    javob = (y) => (y === '/api/sessiya' ? kirmagan : y.includes('korish') ? { s: 503, b: { ok: false, code: 'FUNKSIYA_YOQ' } } : { b: { ok: true, taklif: false } }); och('/taklif');
    expect((await screen.findByRole('alert')).textContent).toContain('hozircha yoqilmagan'); expect(screen.queryByLabelText('Yangi parol')).toBeNull();
  });
});

it('/kompaniya-taklif: kirmagan odam kim sifatida chaqirilganini ko‘radi, kirgach o‘zi qaytadi', async () => {
  javob = (y) => (y === '/api/sessiya' ? kirmagan : kor('Sinov qurilish', 'texnadzor')); och('/kompaniya-taklif/ABCD-EFGH');
  expect((await screen.findByTestId('taklif-kimdan')).textContent).toContain('Texnik nazorat'); expect(await screen.findByRole('button', { name: 'Kirish / ro‘yxatdan o‘tish' })).toBeTruthy();
  expect(kutilayotganYol()).toBe('/kompaniya-taklif/ABCD-EFGH'); expect(screen.queryByText(/qayta oching/)).toBeNull();
});

it('/ulash: boshqaradigan ish joyi yo‘q odam shu yerda shaxsiy ish joyida ochadi (faqat matn emas)', async () => {
  let ochildi = false;
  javob = (y, t) => {
    if (y === '/api/sessiya') return kirgan;
    if (t.amal === 'taminla') { ochildi = true; return { b: { ok: true, kompaniya_id: 90, yangi: true } }; }
    if (y.includes('joylarim')) return { b: { ok: true, ish_joylari: [{ kompaniya_id: 5, nom: 'K', turi: 'tashkilot', rol: 'usta' }, ...(ochildi ? [{ kompaniya_id: 90, nom: 'Shaxsiy', turi: 'shaxsiy', rol: 'boss' }] : [])] } };
    return { b: { ok: true, natija: { nom: 'Obyekt' } } };
  };
  och('/ulash/ABCD-EFGH'); fireEvent.click(await screen.findByRole('button', { name: 'Shaxsiy ish joyimda ochish' }));
  await screen.findByText(/Ulashildi/); expect(chaqiruv.some(([, t]) => JSON.stringify(t).includes('90'))).toBe(true);
});
