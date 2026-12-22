import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { umumiyKontekst, sahifaTakliflari } from '../../lib/jarvis/sahifa-kontekst';
import { kasbSavolOqim } from '../../api/t2-agent-ish';
import { korinadiganTakliflar, SahifaKontekstQatori } from './SahifaKontekstQatori';

afterEach(() => { vi.unstubAllGlobals(); });
const ktx = umumiyKontekst({ kompaniyaId: 17, pathname: '/admin/f2-tarix', search: '?akt=41', obyektId: 3 })!;

describe('SahifaKontekstQatori', () => {
  it('sahifa, obyekt va hujjatni ko‘rsatadi; ko‘rsatkich savoli kalit bilan yuboriladi', () => {
    const sora = vi.fn();
    render(<SahifaKontekstQatori ktx={ktx} obyektNomi="Sinov obyekt" takliflar={sahifaTakliflari(ktx)} sora={sora} band={false} />);
    expect(screen.getByTestId('jarvis-sahifa-nomi').textContent).toContain('Sinov obyekt');
    expect(screen.getByTestId('jarvis-sahifa-nomi').textContent).toContain('#41');
    fireEvent.click(screen.getAllByTestId('jarvis-taklif-tushuntir')[0]);
    expect(sora).toHaveBeenCalledWith(expect.stringContaining('F2'), 'f2_holat');
    fireEvent.click(screen.getByTestId('jarvis-taklif-keyingi'));
    expect(sora).toHaveBeenLastCalledWith(expect.any(String), undefined);
  });
  it('band paytida tugmalar o‘chiq', () => {
    render(<SahifaKontekstQatori ktx={ktx} obyektNomi={null} takliflar={sahifaTakliflari(ktx)} sora={vi.fn()} band />);
    expect((screen.getByTestId('jarvis-taklif-yetishmaydi') as HTMLButtonElement).disabled).toBe(true);
  });
  it('ruxsat bo‘lmagan vosita manbali ko‘rsatkich taklif qilinmaydi', () => {
    const tk = sahifaTakliflari(ktx);
    expect(korinadiganTakliflar(ktx, tk, ['f2.read']).filter((x) => x.tur === 'tushuntir').length).toBe(2);
    expect(korinadiganTakliflar(ktx, tk, ['smeta.read']).filter((x) => x.tur === 'tushuntir').length).toBe(0);
    expect(korinadiganTakliflar(ktx, tk, null).length).toBe(tk.length);
  });
});

describe('kasbSavolOqim — sahifa konteksti chegarasi', () => {
  it('kontekst va ko‘rsatkich kaliti yukda; `{ ok: true }` yolg‘iz javob sahifani yiqitmaydi', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    const r = await kasbSavolOqim(17, '«F2 holati» qayerdan olingan?', { sahifa: '/admin/f2-tarix', sahifaKontekst: ktx, izohKorsatkich: 'f2_holat' });
    expect(r.ok).toBe(true);
    expect(r.javob).toBeUndefined();
    const body = JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(body.sahifa_kontekst).toMatchObject({ kalit: 'f2-tarix', kompaniyaId: 17 });
    expect(body.izoh_korsatkich).toBe('f2_holat');
  });
  it('kontekst yo‘q bo‘lsa yukka qo‘shilmaydi', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    await kasbSavolOqim(17, 'salom', { sahifa: '/admin' });
    const body = JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect('sahifa_kontekst' in body || 'izoh_korsatkich' in body).toBe(false);
  });
});
