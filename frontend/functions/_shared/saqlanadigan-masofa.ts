/**
 * SAQLANADIGAN masofa (narxga kiradi, taklifda ko'rsatiladi, bazaga yoziladi) qayerdan olinadi — ekrandagi yo'ldan ALOHIDA kalit.
 *   MARSHRUT_SAQLANADIGAN = osrm (sukut: ROUTING_URL yoki ochiq OSRM) | valhalla (o'z serveringiz, VALHALLA_URL) | yoq (to'g'ri chiziqdan taxmin)
 * Google bu ro'yxatda YO'Q va bo'lolmaydi: shartlari natijani saqlashni taqiqlaydi (docs/XARITA_PROVAYDER.md).
 * Noma'lum qiymat yoki Google manzili — tashqi so'rov yuborilmaydi (taxminiy).
 */
import type { MarshrutNatija, Nuqta } from '../../src/lib/transport/geo';
import { polylineOch } from '../../src/lib/xarita/polyline';

export type SaqlanadiganManba = { tur: 'osrm' | 'valhalla' | 'yoq'; url: string };
const googleMi = (u: string) => /(^|[./])(googleapis|google)\.[a-z.]+([/:?]|$)/i.test(u);

export function saqlanadiganManba(o: { saqlanadigan?: string; baza?: string; valhalla?: string }): SaqlanadiganManba {
  const yoq: SaqlanadiganManba = { tur: 'yoq', url: '' };
  const tur = o.saqlanadigan?.trim().toLowerCase() || 'osrm';
  const osrm = o.baza?.trim() ?? '';
  if (tur === 'osrm') return osrm.toLowerCase() === 'yoq' || googleMi(osrm) ? yoq : { tur: 'osrm', url: osrm };
  const v = o.valhalla?.trim().replace(/\/+$/, '') ?? '';
  return tur === 'valhalla' && v && !googleMi(v) ? { tur: 'valhalla', url: v } : yoq;
}

/**
 * Ikkinchi provayder — faqat OCHIQ sozlangan bo'lsa (asosiy javob bermaganda bir marta): asosiy OSRM → VALHALLA_URL; asosiy Valhalla → ROUTING_URL.
 * «yoq» (tashqi so'rov yo'q) holatida va Google manzili uchun zaxira ham yo'q.
 */
export function zaxiraManba(o: { saqlanadigan?: string; baza?: string; valhalla?: string }): SaqlanadiganManba | null {
  const asosiy = saqlanadiganManba(o);
  if (asosiy.tur === 'yoq') return null;
  if (asosiy.tur === 'osrm') { const v = o.valhalla?.trim().replace(/\/+$/, '') ?? ''; return v && !googleMi(v) ? { tur: 'valhalla', url: v } : null; }
  const b = o.baza?.trim() ?? '';
  return b && b.toLowerCase() !== 'yoq' && !googleMi(b) ? { tur: 'osrm', url: b } : null;
}

/** O'z Valhalla serveri, yuk mashinasi profili. Javob chegarada tekshiriladi: 0 yoki yo'q masofa — null. */
export async function valhallaYol(baza: string, pts: Nuqta[], fetchFn: typeof fetch, signal?: AbortSignal): Promise<MarshrutNatija | null> {
  const r = await fetchFn(`${baza}/route`, {
    method: 'POST', signal, headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ locations: pts.map((p) => ({ lat: p.lat, lon: p.lng })), costing: 'truck', units: 'kilometers' }),
  });
  if (!r.ok) return null;
  const trip = ((await r.json()) as { trip?: { summary?: { length?: unknown; time?: unknown }; legs?: Array<{ shape?: unknown }> } } | null)?.trip;
  const s = trip?.summary;
  /* Valhalla shakli — 6 xonali encoded polyline. */
  const chiziq = (trip?.legs ?? []).flatMap((l) => (typeof l.shape === 'string' ? polylineOch(l.shape, 1e6) : []));
  const km = Number(s?.length), soniya = Number(s?.time);
  return Number.isFinite(km) && km > 0 && Number.isFinite(soniya) && soniya > 0
    ? { km: Math.round(km * 10) / 10, daqiqa: Math.round(soniya / 60), manba: 'yol', geometriya: chiziq.length >= 2 ? chiziq : null } : null;
}
