/** Yo‘l xizmatining barqarorligi: tanituvchi sarlavha, yengil chiziq, bir marta qayta so‘rash, doimiy kesh. Raqamlar o‘ylab topilgan. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DOIMIY_MUDDAT_S, keshTozala, marshrutHisobla, MIJOZ_NOMI, type DoimiyKesh } from './yuk-marshrut';

const A = { lat: 41.31, lng: 69.24 }, B = { lat: 39.65, lng: 66.96 };
const osrm = (km = 310) => new Response(JSON.stringify({ code: 'Ok', routes: [{ distance: km * 1000, duration: km * 60, geometry: { coordinates: [[69.24, 41.31], [66.96, 39.65]] } }] }));
const ketma = (...x: Array<() => Response | Promise<Response>>) => vi.fn(async () => x.shift()!()) as unknown as typeof fetch;
const soni = (f: typeof fetch) => vi.mocked(f).mock.calls.length;
function xotiraKesh() {
  const m = new Map<string, { matn: string; cc: string | null }>();
  const k: DoimiyKesh = { match: async (u) => { const x = m.get(u); return x ? new Response(x.matn) : undefined; }, put: async (u, r) => { m.set(u, { matn: await r.text(), cc: r.headers.get('Cache-Control') }); } };
  return { k, m };
}
beforeEach(() => keshTozala());

describe('so‘rov', () => {
  it('o‘zini tanitadi va yengil chiziq so‘raydi; aloqa ma’lumoti yo‘q', async () => {
    const f = ketma(() => osrm());
    await marshrutHisobla(A, B, { faqatYol: true, fetchFn: f });
    const [url, init] = vi.mocked(f).mock.calls[0];
    expect(String(url)).toContain('overview=simplified'); expect(String(url)).not.toContain('overview=full');
    expect((init?.headers as Record<string, string>)['User-Agent']).toBe(MIJOZ_NOMI); expect(MIJOZ_NOMI).not.toMatch(/@|http|\+/);
  });
});

describe('bir marta qayta so‘rash', () => {
  it.each([[500], [503], [429]])('%s dan keyin ikkinchi javob olinadi', async (kod) => {
    vi.useFakeTimers();
    try {
      const f = ketma(() => new Response('', { status: kod }), () => osrm());
      const p = marshrutHisobla(A, B, { faqatYol: true, fetchFn: f });
      await vi.runAllTimersAsync();
      expect(await p).toMatchObject({ ok: true, natija: { km: 310, manba: 'yol' } }); expect(soni(f)).toBe(2);
    } finally { vi.useRealTimers(); }
  });
  it('vaqt tugasa ham; ikkinchisi ham tugasa — raqam emas, xato', async () => {
    const osilgan = vi.fn((_u: string, i?: RequestInit) => new Promise<Response>((_, rad) => i?.signal?.addEventListener('abort', () => rad(new Error('abort'))))) as unknown as typeof fetch;
    expect(await marshrutHisobla(A, B, { faqatYol: true, fetchFn: osilgan, vaqtMs: 5 })).toEqual({ ok: false, code: 'YOL_TOPILMADI' });
    expect(soni(osilgan)).toBe(2);
  });
  it('osilgan xizmat: umumiy vaqt chegarasi; zaxira bo‘lsa vaqti tugagan asosiy qayta so‘ralmaydi', async () => {
    vi.useFakeTimers();
    try {
      const osilgan = vi.fn((_u: string, i?: RequestInit) => new Promise<Response>((_, rad) => i?.signal?.addEventListener('abort', () => rad(new Error('abort'))))) as unknown as typeof fetch;
      const olch = async (o: object) => { const t0 = Date.now(); const p = marshrutHisobla(A, B, { faqatYol: true, fetchFn: osilgan, ...o }); await vi.runAllTimersAsync(); expect(await p).toEqual({ ok: false, code: 'YOL_TOPILMADI' }); return Date.now() - t0; };
      expect(await olch({})).toBeLessThanOrEqual(9000); expect(soni(osilgan)).toBe(2);
      expect(await olch({ baza: 'https://o.example.test', valhalla: 'https://v.example.test' })).toBeLessThanOrEqual(9000);
      expect(vi.mocked(osilgan).mock.calls.slice(2).map(([u]) => String(u).slice(8, 9))).toEqual(['o', 'v']);
    } finally { vi.useRealTimers(); }
  });
  it('4xx va «yo‘l topilmadi» qayta so‘ralmaydi', async () => {
    const f = ketma(() => new Response('', { status: 400 }));
    expect(await marshrutHisobla(A, B, { faqatYol: true, fetchFn: f })).toEqual({ ok: false, code: 'YOL_TOPILMADI' }); expect(soni(f)).toBe(1);
  });
  it('asosiy ikki marta, keyin zaxira bir marta', async () => {
    const f = vi.fn(async (u: string) => (u.startsWith('https://o.example.test') ? new Response('', { status: 502 }) : new Response('', { status: 502 }))) as unknown as typeof fetch;
    await marshrutHisobla(A, B, { faqatYol: true, baza: 'https://o.example.test', valhalla: 'https://v.example.test', fetchFn: f });
    expect(vi.mocked(f).mock.calls.map(([u]) => String(u).slice(8, 9))).toEqual(['o', 'o', 'v']);
  });
});

describe('doimiy kesh', () => {
  it('haqiqiy yo‘l 30 kunga yoziladi; boshqa izolyat (xotirasi bo‘sh) tarmoqqa chiqmaydi', async () => {
    const { k, m } = xotiraKesh(), f = ketma(() => osrm());
    await marshrutHisobla(A, B, { faqatYol: true, fetchFn: f, doimiy: k });
    expect(m.size).toBe(1); expect([...m.values()][0].cc).toContain(`max-age=${DOIMIY_MUDDAT_S}`); expect(DOIMIY_MUDDAT_S).toBe(2_592_000);
    keshTozala();
    expect(await marshrutHisobla(A, B, { faqatYol: true, fetchFn: f, doimiy: k })).toMatchObject({ ok: true, natija: { km: 310, kesh: true } });
    expect(soni(f)).toBe(1);
  });
  it('xato va taxmin yozilmaydi', async () => {
    const { k, m } = xotiraKesh();
    const yiqilgan = vi.fn(async () => { throw new Error('tarmoq'); }) as unknown as typeof fetch;
    await marshrutHisobla(A, B, { faqatYol: true, fetchFn: yiqilgan, doimiy: k });
    await marshrutHisobla(A, B, { fetchFn: yiqilgan, doimiy: k });
    expect(m.size).toBe(0);
  });
  it('keshdagi buzuq yoki taxminiy yozuv ishlatilmaydi; kesh yiqilsa ham masofa olinadi', async () => {
    const yomon = (x: unknown): DoimiyKesh => ({ match: async () => Response.json(x), put: async () => { throw new Error('put'); } });
    for (const x of [{ km: 100, daqiqa: 5, manba: 'taxminiy' }, { km: 0, daqiqa: 5, manba: 'yol' }, 'x']) {
      keshTozala(); expect(await marshrutHisobla(A, B, { faqatYol: true, fetchFn: ketma(() => osrm()), doimiy: yomon(x) })).toMatchObject({ natija: { km: 310, kesh: false } });
    }
    keshTozala();
    const yiq: DoimiyKesh = { match: async () => { throw new Error('match'); }, put: async () => undefined };
    expect(await marshrutHisobla(A, B, { faqatYol: true, fetchFn: ketma(() => osrm()), doimiy: yiq })).toMatchObject({ natija: { km: 310 } });
  });
  it('`caches` yo‘q muhitda oddiy ishlaydi; bor bo‘lsa caches.default olinadi', async () => {
    expect(await marshrutHisobla(A, B, { faqatYol: true, fetchFn: ketma(() => osrm()) })).toMatchObject({ ok: true });
    keshTozala(); const { k, m } = xotiraKesh(); vi.stubGlobal('caches', { default: k });
    try { await marshrutHisobla(A, B, { faqatYol: true, fetchFn: ketma(() => osrm()) }); expect(m.size).toBe(1); } finally { vi.unstubAllGlobals(); }
  });
  it('ROUTING_URL=yoq — keshdan ham olinmaydi, so‘rov ham yo‘q', async () => {
    const f = vi.fn() as unknown as typeof fetch; const k = { match: vi.fn(), put: vi.fn() };
    expect(await marshrutHisobla(A, B, { faqatYol: true, baza: 'yoq', fetchFn: f, doimiy: k as unknown as DoimiyKesh })).toEqual({ ok: false, code: 'YOL_TOPILMADI' });
    expect(f).not.toHaveBeenCalled(); expect(k.match).not.toHaveBeenCalled();
  });
});
