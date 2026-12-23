/**
 * Xarita QATLAMI (plitka) — bitta interfeys, bitta almashtirish joyi (docs/LOGISTIKA.md 2-bo'lim).
 * Sozlama: VITE_XARITA = osm (sukut) | yandex | yoq; Yandex faqat VITE_YANDEX_XARITA_KALIT berilganda ishlaydi (kalit repoda YO'Q).
 * Provayder null bo'lsa yoki plitka serveri bloklasa — ekran joy nomlari va «Navigatorda ochish» bilan ishlaydi, buzilgan xarita ko'rsatilmaydi.
 * Yandex Maps API bepul sharti yopiq tizimga to'g'ri kelmaydi (4.1.1, 5.1.3) — «yandex» faqat pullik shartnoma bilan yoqiladi.
 */
import { dunyoPiksel, UZ_MARKAZ, UZ_ZOOM, type Nuqta } from '../yuk-tashish/geo';

export interface XaritaProvayder {
  readonly id: 'osm' | 'yandex';
  /** Xaritada doim ko'rinadigan mualliflik yozuvi va havolasi (litsenziya talabi). */
  readonly atribut: string;
  readonly atributHavola: string;
  readonly maxZoom: number;
  /** Leaflet uchun {z}/{x}/{y} shabloni. */
  readonly shablon: string;
  plitkaUrl(z: number, x: number, y: number): string;
}
const toldir = (s: string, z: number, x: number, y: number) => s.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y));
const OSM_SHABLON = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export type XaritaSozlama = { VITE_XARITA?: string; VITE_YANDEX_XARITA_KALIT?: string };

const OSM: XaritaProvayder = {
  id: 'osm', atribut: '© OpenStreetMap', atributHavola: 'https://www.openstreetmap.org/copyright', maxZoom: 18,
  shablon: OSM_SHABLON, plitkaUrl: (z, x, y) => toldir(OSM_SHABLON, z, x, y),
};
const yandex = (kalit: string): XaritaProvayder => ({
  id: 'yandex', atribut: '© Яндекс', atributHavola: 'https://yandex.ru/legal/maps_termsofuse/', maxZoom: 19,
  shablon: `https://tiles.api-maps.yandex.ru/v1/tiles/?projection=web_mercator&x={x}&y={y}&z={z}&lang=ru_RU&l=map&apikey=${encodeURIComponent(kalit)}`,
  plitkaUrl(z, x, y) { return toldir(this.shablon, z, x, y); },
});

export function xaritaTanla(s: XaritaSozlama): XaritaProvayder | null {
  const v = (s.VITE_XARITA ?? 'osm').trim().toLowerCase();
  if (v === 'osm' || v === '') return OSM;
  if (v === 'yandex') { const k = s.VITE_YANDEX_XARITA_KALIT?.trim(); return k ? yandex(k) : null; }
  return null;
}
export const XARITA: XaritaProvayder | null = xaritaTanla((import.meta.env ?? {}) as XaritaSozlama);

/**
 * Plitka serveri bizni bloklaganmi. OSM bloklaganda ham 200 va rasm beradi («403 Access blocked» surati), shuning uchun <img> xatosi chiqmaydi;
 * bloklash javobi `cache-control: no-cache` bilan keladi, haqiqiy plitka esa max-age bilan. Bitta kichik plitka, sahifa davomida bir marta.
 * Tekshirib bo'lmasa (tarmoq, CORS) — bloklangan deb hisoblanmaydi.
 */
export async function plitkaBloklanganmi(p: XaritaProvayder, olish: typeof fetch): Promise<boolean> {
  try {
    const r = await olish(p.plitkaUrl(6, 43, 23));
    if (r.status === 401 || r.status === 403 || r.status === 429) return true;
    return p.id === 'osm' && /no-cache/i.test(r.headers.get('cache-control') ?? '');
  } catch { return false; }
}
let sinov: Promise<boolean> | null = null;
export function xaritaBloklangan(): Promise<boolean> {
  if (!XARITA || typeof fetch !== 'function') return Promise.resolve(false);
  sinov ??= plitkaBloklanganmi(XARITA, fetch);
  return sinov;
}

/** Hamma nuqta ko'rinadigan markaz va zoom. Nuqta yo'q — O'zbekiston; bitta — shahar darajasi. */
export function xaritaQamrov(p: readonly Nuqta[], en = 320, boy = 240): { markaz: Nuqta; zoom: number } {
  if (!p.length) return { markaz: UZ_MARKAZ, zoom: UZ_ZOOM };
  const lat = p.map((x) => x.lat), lng = p.map((x) => x.lng);
  const a = { lat: Math.max(...lat), lng: Math.min(...lng) }, b = { lat: Math.min(...lat), lng: Math.max(...lng) };
  const markaz = { lat: (a.lat + b.lat) / 2, lng: (a.lng + b.lng) / 2 };
  for (let z = 13; z > 4; z--) {
    const c = dunyoPiksel(a, z), d = dunyoPiksel(b, z);
    if (Math.abs(d.x - c.x) <= en - 60 && Math.abs(d.y - c.y) <= boy - 60) return { markaz, zoom: z };
  }
  return { markaz, zoom: 4 };
}
