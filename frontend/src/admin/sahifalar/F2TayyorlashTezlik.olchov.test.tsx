/**
 * F2 tayyorlash — birinchi ochilish tezligi o'lchovi (docs/F2_TAYYORLASH_TEZLIK.md).
 * Butun qobiq (/q/a/f2-tayyorlash) haqiqiy sahifa kodi bilan chiziladi; faqat `fetch` soxta (va kompaniya konteksti).
 * Brauzerdagi kabi `tarmoq-qatlam` (birlashtirish, GET kesh, 6 parallel /api/sb) soxta fetch ustiga o'rnatiladi.
 * Har tarmoq chaqiruvi yoziladi: kalit (jadval/soro/rpc yoki yo'l), boshlanish/tugash vaqti, chaqiruvchi.
 * Asosiy ma'lumot (daraxt + holat) 40 ms; ikkinchi darajali o'qishlar kontent ko'ringuncha ushlab turiladi (eng ko'pi 15 s).
 * `OLCHOV_OUT=fayl` berilsa — to'liq xarita faylga yoziladi (hujjat uchun).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Suspense } from 'react';
import { writeFileSync } from 'node:fs';
import { qatlamYarat } from '../../api/tarmoq-qatlam';

const KOMP = vi.hoisted(() => ({
  v: {
    kompaniyalar: [{ id: 1, nom: 'Sinov MChJ', kod: 'sm', rol: 'boss', is_director: true, mavqe: null, turi: 'tashkilot' }],
    joriy: { id: 1, nom: 'Sinov MChJ', kod: 'sm', rol: 'boss', is_director: true, mavqe: null, turi: 'tashkilot' },
    joriyId: 1, tanla: () => undefined, globalRejim: false, globalGa: () => undefined, superadmin: false, kopKompaniya: false, yuklanmoqda: false,
    xato: '', authXato: false, qayta: () => undefined, foydalanuvchi: { id: 9, login: 'a', ism: 'Sinov Foydalanuvchi', email: null, holat: 'faol' },
  },
}));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ KompaniyaProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>, useKompaniya: () => KOMP.v }));
vi.mock('../../api/hooks', async (asl) => ({ ...(await asl<typeof import('../../api/hooks')>()), useSessiya: () => ({ isLoading: false, isError: false, data: { email: 'a@b.c', rol: 'boss' }, refetch: () => undefined, isFetching: false }) }));

type Yozuv = { kalit: string; url: string; bosh: number; tugadi: number | null; stek: string };
const jurnal: Yozuv[] = [];
const OBYEKT = 100;
const OBYEKTLAR = Array.from({ length: 44 }, (_, i) => ({ id: OBYEKT + i, nom: `Obyekt ${i + 1}`, kompaniya_id: 1 }));
/** Obyektda 25 ta tasdiqlangan F2 (har oy bitta) — sintetik. */
const AKTLAR = Array.from({ length: 25 }, (_, i) => ({ id: 500 + i, obyekt_id: OBYEKT, tur: 'f2', raqam: String(i + 1), oy: `2025-${String((i % 12) + 1).padStart(2, '0')}-01`, holat: 'tasdiqlangan', lifecycle_status: 'approved', hujjat_jami: 1000 + i, manba: 'f2' }));
const q = (o: Record<string, unknown> & { id: number; tur: string }) => ({
  obyekt_id: OBYEKT, obyekt: null, kompaniya_id: 1, ota_id: null, daraja: 0, tartib: o.id, kod: null, nom: `q${o.id}`, birlik: 'м3',
  hajm: null, narx: null, summa: null, kat: null, narx_usul: null, qoshimcha: false, zamena: false,
  d1: null, d2: null, d3: null, xom_qator: null, yangilandi: null, manba_id: null, versiya: 1, ...o,
});
const ROWS = [q({ id: 1, tur: 'rz', nom: 'Poydevor' }), q({ id: 2, tur: 'bl', ota_id: 1, nom: 'Beton quyish', hajm: 10 }), q({ id: 3, tur: 'rs', ota_id: 2, kat: 'ЧЕЛ', nom: 'Ishchi', norma: 2, narx: 25000 })];
const HOLAT = [{ qator_id: 2, smeta_hajm: 10, fakt_hajm: 6, f2_hajm: 0, f2_mumkin_hajm: 6 }, { qator_id: 3, smeta_hajm: 20, fakt_hajm: 12, f2_hajm: 0, f2_mumkin_hajm: 12 }];

/** Ikkinchi darajali (jadvalni chizishga kerak emas) o'qishlar — sekin javob beradi. */
const IKKINCHI = /t2_akt_qator|\/api\/tomon|\/api\/bitim|shartnoma_liniya_v1|t2_aosr|forma3|taqdim|f2_import_job|t2_shartnoma|t2_loyiha_royxat|hujjat-royxat|kompaniya-sozlama|t2_nakrutka_podval/;
/** Ikkinchi darajali javoblar asosiy kontent ko'ringuncha USHLAB turiladi (eng ko'pi SEKIN_MS): sahifa ularni kutsa, kontent SEKIN_MS dan keyin chiqadi. Yuklamaga bog'liq emas. */
const SEKIN_MS = 15000;
let kontentKorindi: () => void = () => undefined;
let kontentVaadasi: Promise<void> = Promise.resolve();

function kalitOl(url: string, body: unknown): string {
  const b = (body ?? {}) as Record<string, unknown>;
  const [yol, qs] = url.replace(/^https?:\/\/[^/]+/, '').split('?');
  const n = b.jadval ?? b.soro ?? b.rpc ?? b.amal;
  if (n) return `${yol} ${String(n)}`;
  return qs ? `${yol}?${qs.split('&')[0]}` : yol;
}
function javob(kalit: string, url: string): { status: number; body: unknown } {
  const ok = (body: unknown) => ({ status: 200, body });
  if (/authorize=1/.test(url)) return ok({ ok: true, allowed: true });
  if (/obyekt-paket/.test(url)) return { status: 404, body: { ok: false, code: 'NOT_FOUND', error: 'yo‘q' } }; // eski yo'l: daraxt + holat
  if (/modul_holat_v1/.test(kalit)) return ok({ ok: true, natija: { ok: true, modullar: [] } });
  if (/t2_kesh_akt_reestr_v1/.test(kalit)) return ok({ ok: true, natija: { ok: true, qatorlar: AKTLAR } });
  if (kalit === '/api/sb t2_akt') return ok({ ok: true, qatorlar: AKTLAR, toliq: true, jamiServerda: AKTLAR.length });
  if (kalit === '/api/sb t2_obyekt_jami') return ok({ ok: true, qatorlar: OBYEKTLAR, toliq: true });
  if (kalit === '/api/sb t2_daraxt') return ok({ ok: true, qatorlar: ROWS, toliq: true, jamiServerda: ROWS.length });
  if (kalit === '/api/sb t2_qator_holat') return ok({ ok: true, qatorlar: HOLAT, toliq: true, jamiServerda: HOLAT.length });
  return ok({ ok: true, qatorlar: [], toliq: true, natija: { ok: true, qatorlar: [] } });
}

const aslFetch = globalThis.fetch;
function fetchOrnat() {
  const soxta = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    let body: unknown = null;
    try { body = init?.body ? JSON.parse(String(init.body)) : null; } catch { body = null; }
    const stek = (new Error().stack ?? '').split('\n').filter((s) => s.includes('/src/') && !s.includes('olchov.test') && !s.includes('tarmoq-qatlam'))
      .slice(0, 3).map((s) => s.trim().replace(/.*\/src\//, '').replace(/\)$/, '')).join(' < ');
    const y: Yozuv = { kalit: kalitOl(url, body), url, bosh: performance.now(), tugadi: null, stek };
    jurnal.push(y);
    if (IKKINCHI.test(y.kalit)) await Promise.race([kontentVaadasi.then(() => new Promise((r) => setTimeout(r, 40))), new Promise((r) => setTimeout(r, SEKIN_MS))]);
    else await new Promise((r) => setTimeout(r, 40));
    y.tugadi = performance.now();
    const j = javob(y.kalit, url);
    return new Response(JSON.stringify(j.body), { status: j.status, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;
  globalThis.fetch = qatlamYarat(soxta, () => globalThis.location.origin).fetch;
}

import { AsbobYoli } from '../../qobiq/bolimlar';
import QobiqShell from '../../qobiq/QobiqShell';

const ochish = (yol: string) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[yol]}>
      <Routes><Route path="/q" element={<QobiqShell />}><Route path="a/*" element={<Suspense fallback={null}><AsbobYoli /></Suspense>} /></Route></Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);

afterEach(() => { cleanup(); globalThis.fetch = aslFetch; jurnal.length = 0; localStorage.clear(); sessionStorage.clear(); });

describe('F2 tayyorlash: birinchi ochilish (qobiq + sahifa) so‘rovlari', () => {
  it('jadval ikkinchi darajali o‘qishlarni kutmaydi; /api/sb soni byudjetda; har F2 uchun alohida so‘rov yo‘q', async () => {
    await import('./F2TayyorlashNative'); // lazy bo'lak testda tayyor (brauzerda — oldindan yuklash, NativOyna)
    kontentVaadasi = new Promise((r) => { kontentKorindi = r; });
    fetchOrnat();
    const t0 = performance.now();
    ochish(`/q/a/f2-tayyorlash?obyekt=${OBYEKT}`);
    await screen.findByLabelText('F2 hajmi: Beton quyish', undefined, { timeout: 25000 });
    const birinchiKontent = performance.now();
    const ikkinchiTugaganKontentda = jurnal.filter((y) => IKKINCHI.test(y.kalit) && y.tugadi != null).length;
    kontentKorindi();
    // Tarmoq tinchigacha (oxirgi javobdan 600 ms) yoki 10 s.
    for (let i = 0; i < 100; i++) {
      await new Promise((r) => setTimeout(r, 100));
      if (jurnal.every((y) => y.tugadi != null) && performance.now() - Math.max(...jurnal.map((y) => y.tugadi ?? 0)) > 600) break;
    }
    const sb = jurnal.filter((y) => y.kalit.startsWith('/api/sb ') || y.kalit.startsWith('/api/kesh '));
    const soni = new Map<string, number>();
    for (const y of jurnal) soni.set(y.kalit, (soni.get(y.kalit) ?? 0) + 1);
    const ikkinchi = jurnal.filter((y) => IKKINCHI.test(y.kalit));
    if (process.env.OLCHOV_OUT) {
      writeFileSync(process.env.OLCHOV_OUT, [
        `JAMI tarmoq: ${jurnal.length}; /api/sb+/api/kesh: ${sb.length}; birinchi kontent: ${Math.round(birinchiKontent - t0)} ms; kontentda tugagan ikkinchi darajali: ${ikkinchiTugaganKontentda}`,
        [...soni.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n}\t${k}`).join('\n'),
        jurnal.map((y) => `${Math.round(y.bosh - t0)}\t${Math.round((y.tugadi ?? t0) - t0)}\t${y.kalit}\t${y.stek}`).join('\n'),
      ].join('\n\n'));
    }
    // 1) Birinchi kontent (obyekt tanlagichi + jadval) ikkinchi darajali o'qishlar javobidan OLDIN.
    expect(screen.getByTestId('asbob-obyekt')).toBeTruthy();
    expect(ikkinchi.length).toBeGreaterThan(0);
    expect(ikkinchiTugaganKontentda).toBe(0);
    expect(birinchiKontent - t0).toBeLessThan(SEKIN_MS);
    // 2) Har F2 akti uchun alohida «importmi?» o'qishi yo'q (25 akt → bitta to'plam so'rovi).
    expect(soni.get('/api/sb t2_akt_qator') ?? 0).toBeLessThanOrEqual(2);
    // 3) Akt reestri bir ochilishda bir marta.
    expect(soni.get('/api/kesh t2_kesh_akt_reestr_v1') ?? 0).toBe(1);
    // 4) Umumiy byudjet (oldin: 52 ta /api/sb+/api/kesh va 65 tarmoq chaqiruvi; keyin: 27 va 40 — docs/F2_TAYYORLASH_TEZLIK.md).
    expect(sb.length).toBeLessThanOrEqual(28);
    expect(jurnal.length).toBeLessThanOrEqual(42);
  }, 90000);
});
