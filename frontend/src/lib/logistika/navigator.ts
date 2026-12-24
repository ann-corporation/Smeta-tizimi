/**
 * Navigator havolalari — kalitsiz (docs/LOGISTIKA.md): Yandex Navigator → Yandex Xaritalar → Google Maps → 2GIS → geo:. Radar, belgi va tirbandlik — navigatorning o'zida.
 * Imzosiz Yandex Navigator havolasi bitta telefonda 24 soatda 5 marta ilovani ochadi, keyin brauzer sahifasi chiqadi; shuning uchun Xaritalar havolasi doim yonida.
 * Boshlanish nuqtasi berilmaydi: navigator haydovchi turgan joydan boshlaydi.
 */
import { togriNuqta, type Nuqta } from '../transport/geo';

/** `google` va `gis` — bekat soni hujjatlashtirilgan chegaradan oshsa null (bekatni tashlab yuboradigan yo'l berilmaydi). */
export type NavigatorHavola = { navigator: string; android: string; xarita: string; google: string | null; gis: string | null; geo: string };
const s = (n: number) => n.toFixed(6);

/** `nuqtalar` — ketma-ket bekatlar, oxirgisi manzil. Nuqta noma'lum bo'lsa null (taxminiy joyga yubormaymiz). */
export function navigatorHavola(nuqtalar: ReadonlyArray<Partial<Nuqta> | null | undefined>, nom?: string | null): NavigatorHavola | null {
  if (nuqtalar.length === 0 || !nuqtalar.every((p) => togriNuqta(p))) return null;
  const p = nuqtalar as Nuqta[];
  const oxir = p[p.length - 1];
  const via = p.slice(0, -1).map((x, i) => `&lat_via_${i}=${s(x.lat)}&lon_via_${i}=${s(x.lng)}`).join('');
  const yol = `build_route_on_map?lat_to=${s(oxir.lat)}&lon_to=${s(oxir.lng)}${via}`;
  const xarita = `https://yandex.com/maps/?rtext=${['', ...p.map((x) => `${s(x.lat)},${s(x.lng)}`)].join('~')}&rtt=auto`;
  const belgi = nom?.replace(/[()]/g, ' ').trim();
  /* Google Maps URL: oraliq nuqta mobil brauzerda ko'pi bilan 3 ta. */
  const oraliq = p.slice(0, -1).map((x) => `${s(x.lat)},${s(x.lng)}`).join('|');
  const google = p.length > 4 ? null : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${s(oxir.lat)},${s(oxir.lng)}`)}`
    + `${oraliq ? `&waypoints=${encodeURIComponent(oraliq)}` : ''}&travelmode=driving`;
  return {
    google,
    /* 2GIS: tartib lon,lat; hujjatda bitta manzil. */
    gis: p.length > 1 ? null : `dgis://2gis.ru/routeSearch/rsType/car/to/${s(oxir.lng)},${s(oxir.lat)}`,
    navigator: `yandexnavi://${yol}`,
    android: `intent://${yol}#Intent;scheme=yandexnavi;package=ru.yandex.yandexnavi;S.browser_fallback_url=${encodeURIComponent(xarita)};end`,
    xarita,
    geo: belgi ? `geo:0,0?q=${s(oxir.lat)},${s(oxir.lng)}(${encodeURIComponent(belgi)})` : `geo:${s(oxir.lat)},${s(oxir.lng)}?q=${s(oxir.lat)},${s(oxir.lng)}`,
  };
}

export type Qurilma = 'android' | 'ios' | 'boshqa';
export function qurilma(ua: string): Qurilma {
  if (/android/i.test(ua)) return 'android';
  return /iphone|ipad|ipod/i.test(ua) ? 'ios' : 'boshqa';
}
/** Asosiy tugma manzili: Android — ilova yo'q bo'lsa o'zi Xaritalarga o'tadi; kompyuter — Xaritalar. */
export function asosiyHavola(h: NavigatorHavola, q: Qurilma): string {
  return q === 'android' ? h.android : q === 'ios' ? h.navigator : h.xarita;
}