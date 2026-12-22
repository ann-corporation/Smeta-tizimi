/**
 * F2 tayyorlash tezligi (2026-12-22) — qatlam o'zgarishlari: ustuvor o'qish, yozishdan keyin og'ir kesh tozalanishi,
 * liniya javobi chegarasi ({ ok: true } holati), tanlagich nomlari keshi, tayyorlangan F2 lar uchun bitta to'plam so'rovi.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { qatlamYarat, SB_PARALLEL, USTUVOR_SARLAVHA, yozishniKuzat } from './tarmoq-qatlam';
import { ogirNavbatTozala, ogirRpc, ogirYozildi } from '../lib/og-ir-rpc-navbat';
import { obyektNomlariOqi, obyektNomlariYoz } from './t2-obyektlar-kesh';

function soxta(kech = 20) {
  const log: { body?: string; sarlavha: Record<string, string> }[] = [];
  const f = ((_input: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((hal) => {
    const h = new Headers(init?.headers);
    log.push({ body: typeof init?.body === 'string' ? init.body : undefined, sarlavha: Object.fromEntries(h.entries()) });
    setTimeout(() => hal(new Response(JSON.stringify({ ok: true }), { status: 200 })), kech);
  })) as typeof fetch;
  return { f, log };
}
const sb = (soro: string, ustuvor = false) => ({ method: 'POST', headers: { 'Content-Type': 'application/json', ...(ustuvor ? { [USTUVOR_SARLAVHA]: '1' } : {}) }, body: JSON.stringify({ soro }) });

afterEach(() => { cleanup(); ogirNavbatTozala(); sessionStorage.clear(); vi.restoreAllMocks(); });

describe('tarmoq-qatlam: ustuvor o‘qish', () => {
  it('navbat to‘la bo‘lsa ham ustuvor so‘rov kutmaydi (qo‘shimcha joy) va sarlavha serverga ketmaydi', async () => {
    const s = soxta(); const q = qatlamYarat(s.f, () => 'http://x');
    const oddiy = Array.from({ length: SB_PARALLEL + 4 }, (_, i) => q.fetch('/api/sb', sb('yon' + i)));
    const asosiy = q.fetch('/api/sb', sb('daraxt', true));
    // Sinxron: 6 oddiy ishga tushdi, ustuvor darhol 7-chi bo'lib ketdi (4 oddiy navbatda qoldi).
    expect(s.log.length).toBe(SB_PARALLEL + 1);
    expect(s.log[SB_PARALLEL].body).toContain('daraxt');
    expect(Object.keys(s.log[SB_PARALLEL].sarlavha).map((k) => k.toLowerCase())).not.toContain(USTUVOR_SARLAVHA.toLowerCase());
    await Promise.all([...oddiy, asosiy]);
    expect(s.log.length).toBe(SB_PARALLEL + 5);
  });
});

describe('yozishdan keyin akt reestri keshi tozalanadi', () => {
  it('POST yozish tinglovchini chaqiradi (yuborishda va javobda); /api/kesh o‘qishi va /api/sb chaqirmaydi', async () => {
    const s = soxta(5); const q = qatlamYarat(s.f, () => 'http://x');
    let n = 0; const bekor = yozishniKuzat(() => { n++; });
    await q.fetch('/api/kesh', { method: 'POST', body: '{}' });
    await q.fetch('/api/sb', sb('oqish'));
    expect(n).toBe(0);
    await q.fetch('/api/sb-yoz', { method: 'POST', body: '{}' });
    expect(n).toBe(2);
    bekor();
  });

  it('ogirRpc natijasi TTL ichida keshdan; ogirYozildi dan keyin qayta o‘qiladi; yozishdan oldin boshlangan o‘qish keshga yozilmaydi', async () => {
    let chaqiruv = 0;
    const fn = async () => { chaqiruv++; return { ok: true, v: chaqiruv }; };
    expect(await ogirRpc('akt-reestr:1:', fn, { ttlMs: 10_000 })).toEqual({ ok: true, v: 1 });
    expect(await ogirRpc('akt-reestr:1:', fn, { ttlMs: 10_000 })).toEqual({ ok: true, v: 1 });
    expect(chaqiruv).toBe(1);
    await ogirRpc('boshqa:1', async () => ({ ok: true }));
    ogirYozildi();
    const boshqa = vi.fn(async () => ({ ok: true }));
    await ogirRpc('boshqa:1', boshqa);
    expect(boshqa).not.toHaveBeenCalled(); // boshqa og'ir o'qishlar tegilmaydi
    expect(await ogirRpc('akt-reestr:1:', fn, { ttlMs: 10_000 })).toEqual({ ok: true, v: 2 });
    // Uchishdagi o'qish paytida yozish bo'ldi -> natija keshlanmaydi.
    let hal!: (v: { ok: true; v: number }) => void;
    const p = ogirRpc('akt-reestr:2:', () => new Promise<{ ok: true; v: number }>((r) => { hal = r; }), { ttlMs: 10_000 });
    await Promise.resolve(); await Promise.resolve();
    ogirYozildi();
    hal({ ok: true, v: 99 });
    await p;
    let keyin = 0;
    await ogirRpc('akt-reestr:2:', async () => { keyin++; return { ok: true, v: 100 }; }, { ttlMs: 10_000 });
    expect(keyin).toBe(1);
  });
});

describe('shartnoma liniyasi javob chegarasi (qoida 16)', () => {
  it('{ ok: true } (natijasiz) va natija:{ ok:true } — oddiy xato, yiqilish yo‘q', async () => {
    const { shartnomaLiniyaOl } = await import('./t2-shartnoma-liniya');
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    expect(await shartnomaLiniyaOl(901)).toMatchObject({ ok: false });
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(JSON.stringify({ ok: true, natija: { ok: true } }), { status: 200 }));
    expect(await shartnomaLiniyaOl(902)).toEqual({ ok: false, error: 'Liniya javobi kutilgan shaklda emas.' });
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(JSON.stringify({ ok: true, natija: { obyektlar: [{ id: 1, nom: 'A', loyiha_id: null, asosiy_shartnoma_id: null }], shartnomalar: [] } }), { status: 200 }));
    expect(await shartnomaLiniyaOl(903)).toEqual({ ok: true, natija: { obyektlar: [{ id: 1, nom: 'A', loyiha_id: null, asosiy_shartnoma_id: null }], shartnomalar: [], loyihalar: [], rollar: [], turlar: [] } });
  });
});

describe('obyekt tanlagichi nomlari (stale-while-revalidate)', () => {
  it('faqat id+nom saqlanadi; foydalanuvchi/kompaniya bo‘yicha alohida; buzuq qiymat — null', () => {
    obyektNomlariYoz(1, 9, [{ id: 5, nom: 'A', summa: 100 } as { id: number; nom: string }]);
    expect(obyektNomlariOqi(1, 9)).toEqual([{ id: 5, nom: 'A' }]);
    expect(obyektNomlariOqi(1, 10)).toBeNull();
    expect(obyektNomlariOqi(2, 9)).toBeNull();
    sessionStorage.setItem('fz-obyekt-nomlari:9:3', JSON.stringify([{ id: '5', nom: 'A' }]));
    expect(obyektNomlariOqi(3, 9)).toBeNull();
    sessionStorage.setItem('fz-obyekt-nomlari:9:4', '{"ok":true}');
    expect(obyektNomlariOqi(4, 9)).toBeNull();
  });
});

const AKTLAR = Array.from({ length: 25 }, (_, i) => ({ id: 500 + i, tur: 'f2', raqam: String(i + 1), oy: '2026-10-01', holat: 'tasdiqlangan', lifecycle_status: 'approved', hujjat_jami: 10 }));
const ff = vi.hoisted(() => ({ toplam: vi.fn(), yakka: vi.fn() }));
vi.mock('../lib/f2-manba', () => ({ f2ImportAktlari: ff.toplam, f2ImportQilinganmi: ff.yakka }));
vi.mock('./supabase', async (asl) => ({ ...(await asl<typeof import('./supabase')>()), sbT2AktReestrOl: vi.fn(async () => ({ ok: true, qatorlar: AKTLAR })) }));
vi.mock('../admin/zakazchik/ZakazchigaYuborish', () => ({ ZakazchigaYuborish: () => null }));

describe('Tayyorlangan F2 lar: N+1 yo‘q', () => {
  it('25 akt — bitta to‘plam so‘rovi; import qilingan akt ro‘yxatda yo‘q', async () => {
    ff.toplam.mockResolvedValue(new Set([500]));
    const { TayyorlanganF2lar } = await import('../admin/sahifalar/TayyorlanganF2lar');
    render(<MemoryRouter><TayyorlanganF2lar kompaniyaId={1} obyektId={8} /></MemoryRouter>);
    await waitFor(() => expect(screen.getAllByText(/25|24|2026/).length).toBeGreaterThan(0));
    expect(ff.toplam).toHaveBeenCalledTimes(1);
    expect(ff.toplam.mock.calls[0][0]).toHaveLength(25);
    expect(ff.yakka).not.toHaveBeenCalled();
  });

  it('to‘plam o‘qilmasa — akt-akt yo‘l (xatoda false, tugma yashirilmaydi)', async () => {
    ff.toplam.mockRejectedValue(new Error('F2_MANBA_OQILMADI'));
    ff.yakka.mockRejectedValue(new Error('F2_MANBA_OQILMADI'));
    const { TayyorlanganF2lar } = await import('../admin/sahifalar/TayyorlanganF2lar');
    render(<MemoryRouter><TayyorlanganF2lar kompaniyaId={1} obyektId={8} /></MemoryRouter>);
    await waitFor(() => expect(ff.yakka).toHaveBeenCalledTimes(25));
  });
});
