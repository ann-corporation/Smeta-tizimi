import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KorikChaqiruv } from '../zakazchik/KorikChaqiruv';
import { KorikChaqiruvlar } from './KorikChaqiruvlar';
import { chaqiriladimi, type MengaChaqiruv } from '../../api/t2-korik-chaqiruv';

const m = vi.hoisted(() => ({ post: [] as Record<string, unknown>[], get: {} as Record<string, unknown>, javob: { ok: true, idlar: [1], sana: '2027-05-04', almashdi: 0, id: 1, dalil_soni: 0 } as Record<string, unknown> }));
beforeEach(() => {
  m.post.length = 0;
  m.get = {
    aloqalar: [{ id: 1, holat: 'faol', qarshi_nom: 'Buyurtmachi MCHJ', qarshi_rol: 'zakazchik' }, { id: 2, holat: 'faol', qarshi_nom: 'Sub MCHJ', qarshi_rol: 'subpudratchi' }, { id: 3, holat: 'yopilgan', qarshi_nom: 'Eski', qarshi_rol: 'texnadzor' }, { id: 4, holat: 'faol', qarshi_nom: 'Inspeksiya', qarshi_rol: 'inspeksiya' }],
    aosr_chaqiruvlar: { ok: true, chaqiruvlar: [{ id: 9, aloqa_id: 1, kimga: 'Buyurtmachi MCHJ', sana: '2027-05-01', holat: 'ochiq', joy: null, javob: null, otgan: true }] },
  };
  vi.stubGlobal('fetch', vi.fn(async (u: string, init?: RequestInit) => {
    if (init?.method === 'POST') { m.post.push(JSON.parse(String(init.body))); return Response.json({ ok: true, natija: m.javob, ...m.javob }); }
    const bolim = new URL(String(u), 'https://x').searchParams.get('bolim') ?? '';
    return Response.json({ ok: true, natija: m.get[bolim] ?? [] });
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('Ko‘rikka chaqirish (pudratchi)', () => {
  it('faqat faol buyurtmachi va nazorat taklif qilinadi; sana va joy bilan yuboriladi, eski sana almashishi aytiladi', async () => {
    render(<MemoryRouter><KorikChaqiruv kompaniyaId={5} aosrId={7} /></MemoryRouter>);
    fireEvent.click(screen.getByTestId('korikka-chaqir'));
    await screen.findByText(/Buyurtmachi MCHJ \(/);
    expect(screen.queryByText(/Sub MCHJ/)).toBeNull(); expect(screen.queryByText(/Eski/)).toBeNull();
    expect(screen.getByTestId('chaqiruv-oldingi').textContent).toMatch(/javob kelmadi/);
    const yubor = screen.getByRole('button', { name: 'Chaqirish' }) as HTMLButtonElement;
    expect(yubor.disabled).toBe(true);
    for (const x of screen.getAllByRole('checkbox')) fireEvent.click(x);
    expect(screen.getByText(/Oldingi chaqiruv o‘rniga/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Ko‘rik kuni'), { target: { value: '2027-05-04' } });
    fireEvent.change(screen.getByLabelText('Soat va joy'), { target: { value: '10:00' } });
    fireEvent.click(yubor);
    await waitFor(() => expect(m.post).toHaveLength(1));
    expect(m.post[0]).toMatchObject({ amal: 'korik_chaqir', kompaniya_id: 5, aosr_id: 7, aloqa_idlar: [1, 4], sana: '2027-05-04', joy: '10:00' });
    expect(m.post[0]).not.toHaveProperty('obyekt_id');
  });
  it('rol: pudratchi va nazorat ha, subpudratchi, bank yo‘q', () => {
    expect(['zakazchik', 'texnadzor', 'inspeksiya', 'pudratchi'].map(chaqiriladimi)).toEqual([true, true, true, true]);
    expect(['subpudratchi', 'bank', 'laboratoriya', null].map(chaqiriladimi)).toEqual([false, false, false, false]);
  });
});

describe('Ko‘rikka chaqiruvlar (nazorat)', () => {
  const x: MengaChaqiruv = { id: 3, sana: '2027-05-04', qolgan_kun: 1, holat: 'ochiq', joy: '2-qavat', sarlavha: 'AOSR № 12 Armatura', javob: null, obyekt_id: 1, obyekt_nom: 'Obyekt A', kimdan: 'Pudratchi', aosr_raqam: '12', ish_nomi: 'Armatura' };
  const chiz = (r: MengaChaqiruv[] | undefined, yangila = vi.fn()) => { render(<MemoryRouter><KorikChaqiruvlar kompaniyaId={8} royxat={r} yangila={yangila} /></MemoryRouter>); return yangila; };
  it('«Boraman» bitta bosishda javob yozadi', async () => {
    const yangila = chiz([x]);
    expect(screen.getByTestId('korik-chaqiruv').textContent).toMatch(/ertaga/);
    fireEvent.click(screen.getByRole('button', { name: 'Boraman' }));
    await waitFor(() => expect(yangila).toHaveBeenCalled());
    expect(m.post[0]).toMatchObject({ amal: 'murojaat_javob', murojaat_id: 3, matn: 'Boraman' });
  });
  it('boshqa kun taklifi sana bilan ketadi', async () => {
    chiz([x]);
    fireEvent.click(screen.getByRole('button', { name: 'Boshqa kun' }));
    fireEvent.change(screen.getByLabelText('Taklif qilingan kun'), { target: { value: '2027-05-06' } });
    fireEvent.click(screen.getByRole('button', { name: 'Yuborish' }));
    await waitFor(() => expect(m.post).toHaveLength(1));
    expect(String(m.post[0].matn)).toMatch(/bora olmayman, .*(06|2027)/);
  });
  it('javob berilgan bo‘lsa tugma yo‘q; eski server (kalit yo‘q) - blok chizilmaydi', () => {
    chiz([{ ...x, holat: 'bajarildi', javob: 'Boraman' }]);
    expect(screen.queryByRole('button')).toBeNull(); cleanup();
    chiz(undefined); expect(screen.queryByText('Ko‘rikka chaqiruvlar')).toBeNull();
  });
});
