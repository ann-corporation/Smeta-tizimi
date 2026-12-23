/** Google marshruti: yozib olingan shakldagi javoblar bilan (jonli chaqiruv YO'Q). */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { chegaraOl, FIELD_MASK, googleYol, hisobBand, hisobOqi, hisobTozala, routesJavobi, routesTanasi, sorovOqi, type HisobOmbor } from './google-marshrut';
import { onRequestGet, sozlangan } from '../api/xarita';

const A = { lat: 41.3, lng: 69.24 }, B = { lat: 39.65, lng: 66.96 }, C = { lat: 40.1, lng: 65.37 };
const JAVOB = { routes: [{ distanceMeters: 308000, duration: '15300s', polyline: { encodedPolyline: '_p~iF~ps|U_ulLnnqC' } }, { distanceMeters: 0, duration: '0s', polyline: { encodedPolyline: 'x' } }] };
const fake = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

beforeEach(() => hisobTozala());

describe('so‘rov', () => {
  it('bekatlar berilgan tartibda; oraliq bor bo‘lsa variant so‘ralmaydi', () => {
    const s = sorovOqi({ nuqtalar: [A, C, B], pullikYolsiz: true })!;
    const t = routesTanasi(s) as { intermediates: unknown[]; computeAlternativeRoutes: boolean; routeModifiers: { avoidTolls: boolean } };
    expect(t.intermediates).toHaveLength(1); expect(t.computeAlternativeRoutes).toBe(false); expect(t.routeModifiers.avoidTolls).toBe(true);
    expect((routesTanasi(sorovOqi({ nuqtalar: [A, B] })!) as { computeAlternativeRoutes: boolean }).computeAlternativeRoutes).toBe(true);
  });
  it('noma’lum yoki O‘zbekistondan tashqaridagi nuqta — rad', () => {
    expect(sorovOqi({ nuqtalar: [A] })).toBeNull(); expect(sorovOqi({ nuqtalar: [A, null] })).toBeNull();
    expect(sorovOqi({ nuqtalar: [A, { lat: 55.75, lng: 37.62 }] })).toBeNull(); expect(sorovOqi({ ok: true })).toBeNull();
  });
});

describe('javob', () => {
  it('0 masofali variant tashlanadi; yo‘l yo‘q — YOL_TOPILMADI, buzuq shakl — PROVAYDER', () => {
    expect(routesJavobi(JAVOB)).toEqual({ ok: true, marshrutlar: [{ metr: 308000, soniya: 15300, polyline: '_p~iF~ps|U_ulLnnqC' }] });
    expect(routesJavobi({})).toEqual({ ok: false, code: 'YOL_TOPILMADI' });
    expect(routesJavobi({ routes: 'x' })).toEqual({ ok: false, code: 'PROVAYDER' });
    expect(routesJavobi({ ok: true })).toEqual({ ok: false, code: 'YOL_TOPILMADI' });
  });
  it('kalit va FieldMask sarlavhada; 429 — CHEGARA; tarmoq xatosi — PROVAYDER; har chaqiruv yangi (kesh yo‘q)', async () => {
    const f = fake(JAVOB), s = sorovOqi({ nuqtalar: [A, B] })!;
    await googleYol(s, 'SINOV', f); await googleYol(s, 'SINOV', f);
    expect(f).toHaveBeenCalledTimes(2);
    expect((vi.mocked(f).mock.calls[0][1] as RequestInit).headers).toMatchObject({ 'X-Goog-Api-Key': 'SINOV', 'X-Goog-FieldMask': FIELD_MASK });
    expect(await googleYol(s, 'k', fake({}, 429))).toEqual({ ok: false, code: 'CHEGARA' });
    expect(await googleYol(s, 'k', fake({}, 403))).toEqual({ ok: false, code: 'PROVAYDER' });
    expect(await googleYol(s, 'k', vi.fn(async () => { throw new Error('net'); }) as unknown as typeof fetch)).toEqual({ ok: false, code: 'PROVAYDER' });
  });
});

describe('kunlik chegara', () => {
  it('chegaraga yetganda to‘xtaydi; hisob omborda; ertasi kuni yangidan', async () => {
    const m = new Map<string, string>();
    const o: HisobOmbor = { get: async (k) => (m.has(k) ? { text: async () => m.get(k)! } : null), put: async (k, v) => { m.set(k, v); } };
    const t = Date.parse('2026-12-23T10:00:00+05:00');
    expect(await hisobBand(o, 2, t)).toBe(true); expect(await hisobBand(o, 2, t)).toBe(true); expect(await hisobBand(o, 2, t)).toBe(false);
    expect(await hisobOqi(o, t)).toBe(2); expect([...m.keys()]).toEqual(['kesh/xarita-hisob/2026-12-23']);
    expect(await hisobBand(o, 2, t + 86_400_000)).toBe(true);
    expect(chegaraOl(undefined)).toBe(150); expect(chegaraOl('0')).toBe(0); expect(chegaraOl('abc')).toBe(150);
  });
});

describe('/api/xarita sozlamasi', () => {
  it('Google faqat bayroq VA ikkala kalit bilan; aks holda OSM', () => {
    expect(sozlangan({})).toBeNull();
    expect(sozlangan({ XARITA_PROVAYDER: 'google', GOOGLE_MAPS_BRAUZER_KALIT: 'b' })).toBeNull();
    expect(sozlangan({ GOOGLE_MAPS_BRAUZER_KALIT: 'b', GOOGLE_MAPS_SERVER_KALIT: 's' })).toBeNull();
    expect(sozlangan({ XARITA_PROVAYDER: 'google', GOOGLE_MAPS_BRAUZER_KALIT: 'b', GOOGLE_MAPS_SERVER_KALIT: 's' })).toEqual({ brauzer: 'b', server: 's' });
  });
  it('sessiyasiz — 401, kalit chiqmaydi', async () => {
    const r = await onRequestGet({ request: new Request('https://x/api/xarita'), env: { SESSIYA_KALIT: 'x', GOOGLE_MAPS_BRAUZER_KALIT: 'b' } } as never);
    expect(r.status).toBe(401); expect(await r.text()).not.toContain('"kalit"');
  });
});
