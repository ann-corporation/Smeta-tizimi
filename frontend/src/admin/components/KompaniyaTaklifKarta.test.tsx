import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { KompaniyaTaklifKarta } from './KompaniyaTaklifKarta';
import KompaniyaTaklifSahifa from '../../kirish/KompaniyaTaklifSahifa';

const javoblar = (m: Record<string, unknown>) => vi.fn(async (url: string, init?: RequestInit) => {
  const kalit = init?.method === 'POST' ? JSON.parse(String(init.body)).amal : new URL(url, 'https://x').searchParams.get('bolim') ?? url;
  const j = m[kalit]; return new Response(JSON.stringify(j ?? { ok: true }), { status: 200 });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('KompaniyaTaklifKarta', () => {
  it('rahbar bo‘lmasa hech narsa chizilmaydi va so‘rov yuborilmaydi', () => {
    const f = javoblar({}); vi.stubGlobal('fetch', f);
    const { container } = render(<KompaniyaTaklifKarta kompaniyaId={3} isDirector={false} />);
    expect(container.innerHTML).toBe(''); expect(f).not.toHaveBeenCalled();
  });
  it('tomon tanlab havola yaratadi; havola bir marta ko‘rsatiladi', async () => {
    const f = javoblar({
      royxat: { ok: true, takliflar: [] }, tomonlar: { ok: true, tomonlar: [{ id: 9, rol: 'Subpudratchi', nom: 'Sub MChJ', inn: '500000005', shartnoma_raqam: 'SH-1', shartnoma_nom: null, taklif_bor: false }] },
      yarat: { ok: true, id: 5, kod_kerak: true, kod: 'ABCD-EFGH-JKMN', havola: 'https://qurai.uz/kompaniya-taklif/ABCD-EFGH-JKMN' },
    });
    vi.stubGlobal('fetch', f);
    render(<KompaniyaTaklifKarta kompaniyaId={3} isDirector />);
    await waitFor(() => expect(screen.getByText(/Sub MChJ/)).toBeTruthy());
    fireEvent.change(screen.getByLabelText('Shartnoma tomoni'), { target: { value: '9' } });
    fireEvent.click(screen.getByText('Havola yaratish'));
    await waitFor(() => expect(screen.getByText('https://qurai.uz/kompaniya-taklif/ABCD-EFGH-JKMN')).toBeTruthy());
    const post = f.mock.calls.find(([, i]) => (i as RequestInit | undefined)?.method === 'POST')!;
    expect(JSON.parse(String((post[1] as RequestInit).body))).toMatchObject({ amal: 'yarat', kompaniya_id: 3, shartnoma_tomon_id: 9, taklif_rol: 'Pudratchi' });
  });
  it('server xatosi ko‘rsatiladi', async () => {
    vi.stubGlobal('fetch', javoblar({ royxat: { ok: true, takliflar: [] }, tomonlar: { ok: true, tomonlar: [] }, yarat: { ok: false, code: 'KOP_TAKLIF', error: 'Juda ko‘p taklif' } }));
    render(<KompaniyaTaklifKarta kompaniyaId={3} isDirector />);
    fireEvent.change(screen.getByDisplayValue('Pudratchi'), { target: { value: 'Pudratchi' } });
    fireEvent.change(screen.getAllByRole('textbox')[1], { target: { value: 'Yangi tomon' } });
    fireEvent.click(screen.getByText('Havola yaratish'));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Juda ko‘p'));
  });
});

describe('KompaniyaTaklifSahifa (qabul ekrani)', () => {
  const ochish = (m: Record<string, unknown>, sessiya = true) => {
    const f = vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).startsWith('/api/sessiya')) return new Response('{}', { status: sessiya ? 200 : 401 });
      if (String(url).includes('ish-joyi')) return new Response(JSON.stringify({ ok: true, ish_joylari: [] }), { status: 200 });
      const amal = init?.method === 'POST' ? JSON.parse(String(init.body)).amal : '';
      return new Response(JSON.stringify(m[amal] ?? { ok: true }), { status: 200 });
    });
    vi.stubGlobal('fetch', f);
    render(<MemoryRouter initialEntries={['/kompaniya-taklif/ABCD-EFGH-JKMN']}><Routes><Route path="/kompaniya-taklif/:kod" element={<KompaniyaTaklifSahifa />} /></Routes></MemoryRouter>);
    return f;
  };
  it('kirmagan bo‘lsa kirish tugmasi', async () => {
    ochish({}, false);
    await waitFor(() => expect(screen.getByText('Kirish / ro‘yxatdan o‘tish')).toBeTruthy());
  });
  it('taklif ko‘rsatiladi, INN oldindan to‘ldiriladi; qabul → tekshiruvda xabari', async () => {
    const f = ochish({
      korish: { ok: true, taklif: { taklif_qiluvchi: 'A Pudrat', qabul_rol: 'Subpudratchi', taklif_rol: 'Pudratchi', qabul_nom: 'Sub MChJ', qabul_inn: '500000005', muddat: null, ozi_azo: false } },
      qabul: { ok: true, holat: 'tekshiruvda', yangi: false, royxat_id: 4 },
    });
    await waitFor(() => expect(screen.getByDisplayValue('500000005')).toBeTruthy());
    expect(screen.getByText(/A Pudrat/)).toBeTruthy();
    fireEvent.click(screen.getByText('Kompaniyani ochish'));
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('tekshiruvidan'));
    const post = f.mock.calls.filter(([, i]) => (i as RequestInit | undefined)?.method === 'POST').map(([, i]) => JSON.parse(String((i as RequestInit).body)));
    expect(post.find((b) => b.amal === 'qabul')).toMatchObject({ kod: 'ABCD-EFGH-JKMN', rejim: 'yangi', nom: 'Sub MChJ', inn: '500000005' });
  });
  it('taklif qiluvchi a‘zosi tugmani bosa olmaydi; noto‘g‘ri havola xatosi', async () => {
    ochish({ korish: { ok: true, taklif: { taklif_qiluvchi: 'A', qabul_rol: 'Sub', taklif_rol: 'P', qabul_nom: 'S', qabul_inn: '500000005', muddat: null, ozi_azo: true } } });
    await waitFor(() => expect((screen.getByText('Kompaniyani ochish') as HTMLButtonElement).disabled).toBe(true));
    cleanup();
    ochish({ korish: { ok: false, code: 'TAKLIF_RAD', error: 'x' } });
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('noto‘g‘ri'));
  });
});
