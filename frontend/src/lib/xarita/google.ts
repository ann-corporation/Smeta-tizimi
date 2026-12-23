/**
 * Google Maps mijoz qatlami: sozlamani /api/xarita dan oladi, Maps JavaScript API ni FAQAT xarita ekranida yuklaydi,
 * manzil taklifini sessiya tokeni bilan so'raydi. Kalit yo'q, yuklanmadi yoki rad etildi — 'yoq': ekran OSM bilan ishlaydi
 * va Google ma'lumoti (yo'l, taklif) UMUMAN ko'rsatilmaydi (shart: boshqa xarita yonida Google ma'lumoti mumkin emas).
 */
import { useEffect, useSyncExternalStore } from 'react';

export type GoogleHolat = 'yuklanmoqda' | 'tayyor' | 'yoq';
/* Google JS API turlari paketsiz: yangi npm bog'lanish qo'shilmaydi. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type GMaps = any;
const BELGI = 'xarita:google';
const esda = (): boolean => { try { return sessionStorage.getItem(BELGI) === '1'; } catch { return false; } };
let holat: GoogleHolat = esda() ? 'yuklanmoqda' : 'yoq';
let boshlandi = false;
const tinglovchi = new Set<() => void>();
function qoy(h: GoogleHolat) { if (holat === h) return; holat = h; tinglovchi.forEach((f) => f()); }

export function sozlamaOqi(x: unknown): string | null {
  const o = x as { ok?: unknown; provayder?: unknown; kalit?: unknown } | null;
  return o?.ok === true && o.provayder === 'google' && typeof o.kalit === 'string' && o.kalit.trim() ? o.kalit.trim() : null;
}

export async function googleYukla(olish: typeof fetch = fetch, hujjat: Document = document, oyna: GMaps = window): Promise<void> {
  if (boshlandi) return;
  boshlandi = true;
  try {
    const kalit = sozlamaOqi(await (await olish('/api/xarita')).json());
    try { sessionStorage.setItem(BELGI, kalit ? '1' : '0'); } catch { /* xotira yopiq */ }
    if (!kalit) return qoy('yoq');
    qoy('yuklanmoqda');
    await new Promise<void>((hal, rad) => {
      const muddat = setTimeout(() => rad(new Error('MUDDAT')), 10_000);
      oyna.__quraiXarita = () => { clearTimeout(muddat); hal(); };
      /* Kalit rad etilsa (referrer, billing, kvota) Google shu funksiyani chaqiradi — skript yuklangandan keyin ham. */
      oyna.gm_authFailure = () => { clearTimeout(muddat); qoy('yoq'); rad(new Error('AUTH')); };
      const s = hujjat.createElement('script');
      s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(kalit)}&v=weekly&loading=async&callback=__quraiXarita&language=uz&region=UZ`;
      s.async = true;
      s.onerror = () => { clearTimeout(muddat); rad(new Error('YUKLANMADI')); };
      hujjat.head.appendChild(s);
    });
    await oyna.google.maps.importLibrary('maps');
    await oyna.google.maps.importLibrary('places');
    qoy('tayyor');
  } catch { qoy('yoq'); }
}

const obuna = (f: () => void) => { tinglovchi.add(f); return () => { tinglovchi.delete(f); }; };
export function useGoogleXarita(): GoogleHolat {
  useEffect(() => { if (typeof window !== 'undefined' && typeof fetch === 'function') void googleYukla(); }, []);
  return useSyncExternalStore(obuna, () => holat, () => holat);
}
export const gmaps = (): GMaps => (window as GMaps).google.maps;
export function googleTozala() { holat = 'yoq'; boshlandi = false; tinglovchi.clear(); }
export const googleHolati = (): GoogleHolat => holat;

export type Taklif = { id: string; matn: string; joy: () => Promise<{ lat: number; lng: number } | null> };
/** Bitta qidiruv seansi: bir xil token — harflar bo'yicha takliflar, nuqta olinganda seans yopiladi (arzon hisob). */
export function qidiruvSeansi(lib: () => GMaps = () => gmaps().places) {
  let token: unknown = null;
  return async (matn: string): Promise<Taklif[]> => {
    const q = matn.trim();
    if (q.length < 3) return [];
    const p = lib();
    token ??= new p.AutocompleteSessionToken();
    const { suggestions } = await p.AutocompleteSuggestion.fetchAutocompleteSuggestions({ input: q, sessionToken: token, includedRegionCodes: ['uz'], language: 'uz' });
    return ((suggestions ?? []) as GMaps[]).flatMap((s) => {
      const b = s.placePrediction;
      return b ? [{
        id: String(b.placeId), matn: String(b.text?.toString() ?? ''),
        joy: async () => {
          const place = b.toPlace();
          await place.fetchFields({ fields: ['location'] });
          token = null;
          const l = place.location;
          return l ? { lat: l.lat() as number, lng: l.lng() as number } : null;
        },
      }] : [];
    });
  };
}
