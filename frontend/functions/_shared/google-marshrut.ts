/**
 * Google Routes API (computeRoutes) — SERVER tomonda, server kaliti mijozga chiqmaydi. docs/XARITA_PROVAYDER.md.
 * Shartlar (Service Specific Terms 20.2, 20.3; ToS 3.2.3): natija FAQAT ekranda (Google xaritasida yoki xaritasiz) ko'rsatiladi,
 * KESHLANMAYDI va bazaga YOZILMAYDI (masofa, vaqt, chiziq). Shuning uchun bu yerda kesh ataylab yo'q.
 * Xarajat chegarasi: kunlik so'rov soni (XARITA_KUNLIK_CHEGARA) va hisoblagich (R2; parallel so'rovda kam sanashi mumkin —
 * qat'iy chegara Google Console kvotasida).
 */
import { togriNuqta, type Nuqta } from '../../src/lib/transport/geo';
import { uzichida } from './yuk-marshrut';

export const ROUTES_URL = 'https://routes.googleapis.com/directions/v2:computeRoutes';
export const FIELD_MASK = 'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline';
export const CHEGARA_SUKUT = 150;

export type YolSorov = { nuqtalar: Nuqta[]; pullikYolsiz: boolean; katta_yolsiz: boolean; paromsiz: boolean; yonalish: number | null };
export type YolMarshrut = { metr: number; soniya: number; polyline: string };
export type YolJavob = { ok: true; marshrutlar: YolMarshrut[] } | { ok: false; code: 'YOL_TOPILMADI' | 'CHEGARA' | 'PROVAYDER' };

export function sorovOqi(x: unknown): YolSorov | null {
  const o = x as Record<string, unknown> | null;
  const n = o && Array.isArray(o.nuqtalar) ? o.nuqtalar : null;
  if (!o || !n || n.length < 2 || n.length > 25) return null;
  const p = n as Array<Partial<Nuqta> | null>;
  if (!p.every((q) => togriNuqta(q) && uzichida(q as Nuqta))) return null;
  const y = o.yonalish;
  return {
    nuqtalar: (p as Nuqta[]).map((q) => ({ lat: q.lat, lng: q.lng })),
    pullikYolsiz: o.pullikYolsiz === true, katta_yolsiz: o.katta_yolsiz === true, paromsiz: o.paromsiz === true,
    yonalish: typeof y === 'number' && Number.isFinite(y) && y >= 0 && y < 360 ? Math.round(y) % 360 : null,
  };
}

/** Bekatlar BERILGAN tartibda (tartibni Google o'zgartirmaydi). Variantlar faqat oraliq bekat yo'q bo'lganda so'raladi (API cheklovi). */
export function routesTanasi(s: YolSorov): Record<string, unknown> {
  const nuqta = (p: Nuqta, heading?: number | null) => ({ location: { latLng: { latitude: p.lat, longitude: p.lng }, ...(heading != null ? { heading } : {}) } });
  const oraliq = s.nuqtalar.slice(1, -1);
  return {
    origin: nuqta(s.nuqtalar[0], s.yonalish), destination: nuqta(s.nuqtalar[s.nuqtalar.length - 1]),
    ...(oraliq.length ? { intermediates: oraliq.map((p) => nuqta(p)) } : {}),
    travelMode: 'DRIVE', routingPreference: 'TRAFFIC_AWARE', computeAlternativeRoutes: oraliq.length === 0,
    routeModifiers: { avoidTolls: s.pullikYolsiz, avoidHighways: s.katta_yolsiz, avoidFerries: s.paromsiz },
    languageCode: 'uz', units: 'METRIC',
  };
}

const soniya = (v: unknown): number | null => { const m = typeof v === 'string' ? /^(\d+(?:\.\d+)?)s$/.exec(v) : null; return m ? Math.round(Number(m[1])) : null; };

/** Javob chegarada tekshiriladi: masofasi yoki vaqti yo'q / 0 bo'lgan variant tashlanadi («0 km» hech qachon chiqmaydi). */
export function routesJavobi(j: unknown): YolJavob {
  if (j == null || typeof j !== 'object') return { ok: false, code: 'PROVAYDER' };
  const r = (j as { routes?: unknown }).routes;
  if (r !== undefined && !Array.isArray(r)) return { ok: false, code: 'PROVAYDER' };
  const marshrutlar = ((r ?? []) as Array<Record<string, unknown>>).flatMap((x) => {
    const metr = Number(x.distanceMeters), s = soniya(x.duration), line = (x.polyline as { encodedPolyline?: unknown } | undefined)?.encodedPolyline;
    return Number.isFinite(metr) && metr > 0 && s != null && s > 0 && typeof line === 'string' && line ? [{ metr, soniya: s, polyline: line }] : [];
  });
  return marshrutlar.length ? { ok: true, marshrutlar } : { ok: false, code: 'YOL_TOPILMADI' };
}

export async function googleYol(s: YolSorov, kalit: string, fetchFn: typeof fetch = fetch, vaqtMs = 8000): Promise<YolJavob> {
  const ctrl = new AbortController();
  const to = setTimeout(() => ctrl.abort(), vaqtMs);
  try {
    const r = await fetchFn(ROUTES_URL, {
      method: 'POST', signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': kalit, 'X-Goog-FieldMask': FIELD_MASK }, body: JSON.stringify(routesTanasi(s)),
    });
    if (r.status === 429) return { ok: false, code: 'CHEGARA' };
    if (!r.ok) return { ok: false, code: 'PROVAYDER' };
    return routesJavobi(await r.json());
  } catch { return { ok: false, code: 'PROVAYDER' }; } finally { clearTimeout(to); }
}

/* ── Kunlik hisoblagich ── */
export type HisobOmbor = { get(k: string): Promise<{ text(): Promise<string> } | null>; put(k: string, v: string): Promise<unknown> };
const xotira = new Map<string, number>();
export const hisobKaliti = (hozir: number) => `kesh/xarita-hisob/${new Date(hozir + 5 * 3_600_000).toISOString().slice(0, 10)}`;
export function chegaraOl(v: string | undefined): number { const n = Number(v); return v?.trim() && Number.isInteger(n) && n >= 0 ? n : CHEGARA_SUKUT; }
export async function hisobOqi(ombor: HisobOmbor | undefined, hozir = Date.now()): Promise<number> {
  const k = hisobKaliti(hozir), bor = xotira.get(k) ?? 0;
  if (!ombor) return bor;
  try { const o = await ombor.get(k); return Math.max(Number(o ? await o.text() : 0) || 0, bor); } catch { return bor; }
}
/** Chegaradan o'tmagan bo'lsa bitta so'rovni band qiladi. */
export async function hisobBand(ombor: HisobOmbor | undefined, chegara: number, hozir = Date.now()): Promise<boolean> {
  const n = await hisobOqi(ombor, hozir);
  if (n >= chegara) return false;
  const k = hisobKaliti(hozir);
  xotira.set(k, n + 1);
  try { await ombor?.put(k, String(n + 1)); } catch { /* yozilmadi — xotiradagi son qoladi */ }
  return true;
}
export function hisobTozala() { xotira.clear(); }
