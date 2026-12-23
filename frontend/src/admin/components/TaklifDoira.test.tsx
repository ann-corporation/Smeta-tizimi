// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { KompaniyaTaklifKarta } from './KompaniyaTaklifKarta';
import KompaniyaTaklifSahifa from '../../kirish/KompaniyaTaklifSahifa';

const RES = [{ kalit: 'f2', nom: 'Forma-2', nom_ru: 'Форма-2' }];
const variant = (o: Record<string, unknown> = {}) => ({ ok: true, rol: 'zakazchik', resurslar: RES, obyektlar: [{ id: 101, nom: 'Obyekt A', loyiha: 'Loyiha', shartnoma: 'SH-1' }, { id: 102, nom: 'Obyekt B', loyiha: null, shartnoma: null }], ochilgan: [], shartnomalar: [{ id: 201, raqam: 'SH-1', nom: null, obyekt_soni: 2 }], hamkorlar: [], ...o });
const server = (doira: (rol: string | null) => unknown, m: Record<string, unknown> = {}) => { const f = vi.fn(async (url: string, init?: RequestInit) => {
  const u = new URL(String(url), 'https://x'); const kalit = init?.method === 'POST' ? JSON.parse(String(init.body)).amal : u.searchParams.get('bolim') ?? u.pathname;
  return new Response(JSON.stringify(kalit === 'doira' ? doira(u.searchParams.get('rol')) : m[kalit] ?? { ok: true }), { status: 200 }); }); vi.stubGlobal('fetch', f); return f; };
const post = (f: ReturnType<typeof server>) => f.mock.calls.filter(([, i]) => i?.method === 'POST').map(([, i]) => JSON.parse(String(i!.body)));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); });

describe('Tomonni aniq obyektga taklif qilish', () => {
  it('obyekt tanlanmaguncha havola yaratilmaydi; so‘rovda faqat tanlangan obyekt, resurs ro‘yxati yo‘q', async () => {
    const f = server(() => variant(), { yarat: { ok: true, id: 5, kod_kerak: true, havola: 'https://qurai.uz/kompaniya-taklif/ABCD-EFGH-JKMN' } });
    render(<KompaniyaTaklifKarta kompaniyaId={3} isDirector />);
    await screen.findByTestId('taklif-doira-forma');
    fireEvent.change(screen.getByLabelText('Tomon nomi'), { target: { value: 'Buyurtmachi Z' } });
    const tugma = screen.getByRole('button', { name: 'Havola yaratish' }) as HTMLButtonElement;
    expect(tugma.disabled).toBe(true); expect(screen.getByText('Forma-2')).toBeTruthy();
    fireEvent.click(screen.getByLabelText(/Obyekt A/)); fireEvent.click(tugma);
    await waitFor(() => expect(screen.getByText('https://qurai.uz/kompaniya-taklif/ABCD-EFGH-JKMN')).toBeTruthy());
    const b = post(f)[0]; expect(b).toMatchObject({ amal: 'yarat', kompaniya_id: 3, nom: 'Buyurtmachi Z', taklif_rol: 'pudratchi', qabul_rol: 'zakazchik', obyekt_idlar: [101] });
    expect(b).not.toHaveProperty('resurslar'); expect(b).not.toHaveProperty('shartnoma_id');
  });
  it('buyurtmachi texnadzorni o‘ziga ochilgan obyektga taklif qiladi — o‘z roli buyurtmachi', async () => {
    const f = server(() => variant({ obyektlar: [], shartnomalar: [], ochilgan: [{ id: 101, nom: 'Obyekt A', ega: 'Quruvchi P' }] }), { yarat: { ok: true, id: 6, kod_kerak: true, havola: 'https://qurai.uz/x' } });
    render(<KompaniyaTaklifKarta kompaniyaId={3} isDirector />);
    fireEvent.click(await screen.findByRole('button', { name: 'Texnik nazorat' }));
    fireEvent.change(screen.getByLabelText('Tomon nomi'), { target: { value: 'Nazorat' } }); fireEvent.click(await screen.findByLabelText(/Obyekt A/));
    expect(screen.getByText(/yakuniy qabul sizda qoladi/)).toBeTruthy(); fireEvent.click(screen.getByRole('button', { name: 'Havola yaratish' }));
    await waitFor(() => expect(post(f)[0]).toMatchObject({ taklif_rol: 'zakazchik', qabul_rol: 'texnadzor', obyekt_idlar: [101] }));
  });
  it('ulangan hamkor: yangi havola emas, o‘sha aloqaga shartnoma ochiladi', async () => {
    const f = server(() => variant({ hamkorlar: [{ aloqa_id: 44, nom: 'Eski hamkor', rol: 'zakazchik' }] }), { yarat: { ok: true, id: 44, qollandi: 4, tashlandi: 0 } });
    render(<KompaniyaTaklifKarta kompaniyaId={3} isDirector />);
    fireEvent.change(await screen.findByDisplayValue('Yangi kompaniya'), { target: { value: 'h:44' } }); fireEvent.click(screen.getByRole('button', { name: 'Butun shartnoma' }));
    fireEvent.change(screen.getByLabelText('Shartnoma'), { target: { value: '201' } }); fireEvent.click(screen.getByRole('button', { name: 'Hamkorga ochish' }));
    await waitFor(() => expect(post(f)[0]).toMatchObject({ amal: 'yarat', aloqa_id: 44, shartnoma_id: 201 }));
  });
  it('server yangilanmagan (FUNKSIYA_YOQ): avvalgi forma ishlaydi', async () => {
    server(() => ({ ok: false, code: 'FUNKSIYA_YOQ' }));
    render(<KompaniyaTaklifKarta kompaniyaId={3} isDirector />);
    await waitFor(() => expect(screen.getByDisplayValue('Pudratchi')).toBeTruthy()); expect(screen.queryByTestId('taklif-doira-forma')).toBeNull();
  });
});

describe('Qabul ekrani', () => {
  const Joy = () => <div data-testid="joy">{useLocation().pathname}</div>;
  it('nima ochilishi ko‘rinadi; qabuldan keyin yangi kompaniya joriy va «kutilmoqda» sahifasi', async () => {
    server(() => null, { '/api/sessiya': { foydalanuvchi_id: 21 }, korish: { ok: true, taklif: { taklif_qiluvchi: 'Quruvchi P', qabul_rol: 'zakazchik', taklif_rol: 'pudratchi', qabul_nom: 'Buyurtmachi Z', qabul_inn: '200000002', muddat: null, ozi_azo: false, doira: { obyektlar: ['Obyekt A'], shartnoma: null, resurslar: RES, vakolat: false } } }, qabul: { ok: true, holat: 'faol', yangi: true, kompaniya_id: 55 } });
    render(<MemoryRouter initialEntries={['/kompaniya-taklif/ABCD-EFGH-JKMN']}><Routes><Route path="/kompaniya-taklif/:kod" element={<KompaniyaTaklifSahifa />} /><Route path="*" element={<Joy />} /></Routes></MemoryRouter>);
    expect((await screen.findByTestId('taklif-doirasi')).textContent).toContain('Obyekt A');
    fireEvent.click(screen.getByText('Kompaniyani ochish'));
    await waitFor(() => expect(screen.getByTestId('joy').textContent).toBe('/admin/kutilmoqda'), { timeout: 3000 });
    expect(JSON.parse(localStorage.getItem('t2_kompaniya_kontekst')!)).toEqual({ uid: 21, id: 55, global: false });
  });
});
