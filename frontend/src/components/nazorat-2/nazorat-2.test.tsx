import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { grafiklarOl, kechikishOl, materialFarqOl, oyKerakOl } from '../../api/t2-nazorat-2';
import { kechikishHisobla } from '../../lib/nazorat-2/kechikish';
import { materialHisobla } from '../../lib/nazorat-2/material';
import { oyHisobla, oyUlushlari } from '../../lib/nazorat-2/oy';
import { arzonNamuna, BUGUN, grafikNamuna, kechikishNamuna, materialNamuna, oyNamuna, qarzNamuna } from '../../lib/nazorat-2/namuna.fixture';
import { KechikishTanasi } from './KimKechiktiryapti';
import { MaterialTanasi } from './MaterialFarqi';
import { OyTanasi } from './OyKerak';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const javob = (j: unknown, status = 200) => vi.stubGlobal('fetch', vi.fn(async () => Response.json(j, { status })));

describe('ekran', () => {
  it('kechikish: xulosa birinchi, har odamda kun va ish, odatdagi kunlar ko‘rinadi', () => {
    render(<MemoryRouter><KechikishTanasi n={kechikishHisobla(kechikishNamuna())} /></MemoryRouter>);
    expect(screen.getAllByRole('heading')[0].textContent).toContain('5 ta ish kechikyapti');
    expect(screen.getByTestId('kim-kishi:Karim').textContent).toContain('10 kun'); expect(screen.getByTestId('kim-kompaniya:Buyurtmachi').textContent).toContain('QQS bilan');
    expect(screen.getByText('Qachon «kechikdi» deymiz?')).toBeTruthy();
  });
  it('kechikish: uchtadan ko‘p ish tugma bilan ochiladi', () => {
    const x = kechikishNamuna(); x.kimlar[1].ishlar = Array.from({ length: 5 }, (_, i) => ({ ...x.kimlar[1].ishlar[0], nom: `Ish ${i}` }));
    render(<MemoryRouter><KechikishTanasi n={kechikishHisobla(x)} /></MemoryRouter>);
    const k = within(screen.getByTestId('kim-kishi:Karim')); expect(k.getAllByRole('listitem')).toHaveLength(3); fireEvent.click(k.getByRole('button')); expect(k.getAllByRole('listitem')).toHaveLength(5);
  });
  it('material: arzon yopilgan qator real narxi bilan; narxsiz farq «—»', () => {
    const a = { tur: 'tayyor', d: arzonNamuna() } as const;
    render(<MemoryRouter><MaterialTanasi n={materialHisobla(materialNamuna(), a)} arzon={a} obyektNomi={() => 'A'} /></MemoryRouter>);
    expect(screen.getByTestId('arzon-yopilgan').textContent).toContain('Beton'); expect(within(screen.getByTestId('farq-ortiq_olingan')).getByText('Gips').closest('a')!.textContent).toContain('—');
  });
  it('material: narx yo‘q bo‘lsa «Noma’lum» deyiladi, nol emas', () => {
    render(<MemoryRouter><MaterialTanasi n={materialHisobla(materialNamuna(), { tur: 'narx_yoq' })} arzon={{ tur: 'narx_yoq' }} obyektNomi={() => 'A'} /></MemoryRouter>);
    expect(screen.getByTestId('arzon-yopilgan').textContent).toContain('Noma’lum'); expect(screen.queryByTestId('arzon-summa')).toBeNull();
  });
  it('bu oy: jami, yetmaydigan pul, material va grafiksiz obyektlar', () => {
    const u = oyUlushlari(grafikNamuna(), BUGUN);
    render(<MemoryRouter><OyTanasi n={oyHisobla(oyNamuna(), u, qarzNamuna())} u={u} material={oyNamuna().material} bugun={BUGUN} /></MemoryRouter>);
    expect(screen.getByTestId('oy-pul').textContent).toContain('Yetmaydi'); expect(screen.getByTestId('oy-material').textContent).toContain('muddati o‘tgan ish uchun ham');
    expect(within(screen.getByTestId('oy-grafiksiz')).getAllByRole('link')).toHaveLength(2);
  });
});

describe('server javobi chegarada tekshiriladi', () => {
  const oy = (k: number) => oyKerakOl(k, { ulush: { 1: 0.5 }, kech: [] });
  it.each([[kechikishOl], [materialFarqOl], [grafiklarOl], [oy]])('faqat { ok: true } kelsa — xato, bo‘sh ro‘yxat emas %#', async (ol: (k: number) => Promise<unknown>) => {
    javob({ ok: true }); await expect(ol(601)).rejects.toMatchObject({ code: 'SHAKL' });
    javob({ ok: true, natija: { ok: true } }); await expect(ol(602)).rejects.toMatchObject({ code: 'SHAKL' });
    javob({ ok: false, code: 'FUNKSIYA_YOQ', error: 'yo‘q' }, 501); await expect(ol(603)).rejects.toMatchObject({ code: 'FUNKSIYA_YOQ' });
  });
  it('to‘g‘ri javob o‘tadi', async () => {
    javob({ ok: true, natija: { ok: true, ...kechikishNamuna() } }); expect((await kechikishOl(604)).kimlar).toHaveLength(5);
    javob({ ok: true, natija: { ok: true, ...materialNamuna() } }); expect((await materialFarqOl(604)).royxat.kam_sarf.soni).toBe(1);
    javob({ ok: true, natija: { ok: true, ...oyNamuna() } }); expect((await oy(604)).material.top).toHaveLength(2);
  });
  it('grafik qisman kelsa davom etadi, olg‘a yurmasa cheksiz so‘ramaydi', async () => {
    const qoldi = [5, 2, 0]; let i = 0;
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ ok: true, natija: { ok: true, ...grafikNamuna(), qolgan_soni: qoldi[i++] } })));
    expect((await grafiklarOl(605)).qolgan_soni).toBe(0); expect(i).toBe(3);
    javob({ ok: true, natija: { ok: true, ...grafikNamuna(), qolgan_soni: 4 } }); expect((await grafiklarOl(606)).qolgan_soni).toBe(4); expect(vi.mocked(fetch)).toHaveBeenCalledTimes(2);
  });
});
