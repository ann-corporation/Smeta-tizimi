/**
 * Navigator havolalari — kalitsiz (docs/LOGISTIKA.md): Yandex Navigator → Yandex Xaritalar → geo:. Radar, belgi va tirbandlik — navigatorning o'zida.
 * Imzosiz Yandex Navigator havolasi bitta telefonda 24 soatda 5 marta ilovani ochadi, keyin brauzer sahifasi chiqadi; shuning uchun Xaritalar havolasi doim yonida.
 * Boshlanish nuqtasi berilmaydi: navigator haydovchi turgan joydan boshlaydi.
 */
import { togriNuqta, type Nuqta } from '../transport/geo';

export type NavigatorHavola = { navigator: string; android: string; xarita: string; geo: string };
const s = (n: number) => n.toFixed(6);

/** `nuqtalar` — ketma-ket bekatlar, oxirgisi manzil. Nuqta noma'lum bo'lsa null (taxminiy joyga yubormaymiz). */
export function navigatorHavola(nuqtalar: ReadonlyArray<Partial<Nuqta> | null | undefined>): NavigatorHavola | null {
  if (nuqtalar.length === 0 || !nuqtalar.every((p) => togriNuqta(p))) return null;
  const p = nuqtalar as Nuqta[];
  const oxir = p[p.length - 1];
  const via = p.slice(0, -1).map((x, i) => `&lat_via_${i}=${s(x.lat)}&lon_via_${i}=${s(x.lng)}`).join('');
  const yol = `build_route_on_map?lat_to=${s(oxir.lat)}&lon_to=${s(oxir.lng)}${via}`;
  const xarita = `https://yandex.com/maps/?rtext=${['', ...p.map((x) => `${s(x.lat)},${s(x.lng)}`)].join('~')}&rtt=auto`;
  return {
    navigator: `yandexnavi://${yol}`,
    android: `intent://${yol}#Intent;scheme=yandexnavi;package=ru.yandex.yandexnavi;S.browser_fallback_url=${encodeURIComponent(xarita)};end`,
    xarita,
    geo: `geo:${s(oxir.lat)},${s(oxir.lng)}?q=${s(oxir.lat)},${s(oxir.lng)}`,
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