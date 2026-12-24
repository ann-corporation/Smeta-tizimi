/**
 * Xarita ko'rinishi qoidalari — ikkala provayder (OSM va Google) uchun bitta: qachon xarita o'zi suriladi, bosish va ikki marta bosish farqi, +/− qadami.
 * Asosiy qoida Google Maps dagidek: odam xaritani surgan yoki yaqinlashtirgan bo'lsa, jonli yangilanish uni joyidan qo'zg'atmaydi; qaytish — tugma bilan.
 */
import { useEffect, useRef, useState } from 'react';
import type { Nuqta } from '../yuk-tashish/geo';

export type XaritaIz = Array<[number, number]>;
export const MIN_ZOOM = 4;

/** +/− tugmasi: kasr zoom (barmoq yoki g'ildirak to'xtagan joy) yaxlitlanib, bir daraja qo'shiladi — bosish sezilarli (kamida yarim daraja) va plitka tiniq; chegaradan chiqmaydi. */
export function tugmaZoom(z: number, yon: 1 | -1, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(z) + yon));
}

/** «Hammasi ko'rinsin» uchun nuqtalar: belgilar va yo'l chizig'i. */
export function qamrovNuqtalari(belgilar: readonly Nuqta[], iz?: XaritaIz): Array<[number, number]> {
  return [...belgilar.map((b): [number, number] => [b.lat, b.lng]), ...(iz ?? [])].filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b));
}

/** Yo'l chizig'i kaliti: uchlari va uzunligi o'zgarmasa qayta chizilmaydi (ota sahifa har chizishda yangi massiv beradi). */
export const izKaliti = (iz: XaritaIz | undefined, taxminiy: boolean): string => (iz && iz.length > 1 ? `${+taxminiy}:${iz.length}:${iz[0]}:${iz[iz.length - 1]}` : '');

/** Chekkadan joy: belgi va tugmalar ostida qolmasin; past xaritada kichrayadi. `past` — pastdagi varaq ham xaritani yopadi. */
export function qamrovChegara(w: number, h: number): { tepa: number; past: number; chap: number; ong: number } {
  return { tepa: Math.round(Math.min(56, h * 0.18)), past: Math.round(Math.min(64, h * 0.24)), chap: Math.round(Math.min(56, w * 0.14)), ong: Math.round(Math.min(116, w * 0.28)) };
}

/** Nuqta tanlash bir marta bosishda; ikki marta bosish — yaqinlashtirish, nuqta qo'yilmaydi. */
export function bosishAjrat(ms = 300) {
  let vaqt: ReturnType<typeof setTimeout> | null = null;
  const bekor = () => { if (vaqt != null) clearTimeout(vaqt); vaqt = null; };
  return { bos: (f: () => void) => { bekor(); vaqt = setTimeout(() => { vaqt = null; f(); }, ms); }, bekor };
}

type Kirish = { markaz: Nuqta; zoom: number; jonli?: string; izKalit: string; tayyor: boolean };
/**
 * Xaritani qachon o'zi ko'rsatadi (`qoy`; `silliq` — animatsiya bilan): ochilganda; markaz yoki zoom o'zgarganda; `jonli` berilgan bo'lsa — odam tegmagan bo'lsagina
 * (`jonli` qiymati o'zgarsa — yangi mavzu, yana o'zi ko'rsatadi). Odam nuqta bosgan paytdagi o'zgarish xaritani surmaydi.
 */
export function useKorinish({ markaz, zoom, jonli, izKalit, tayyor }: Kirish, qoy: (silliq: boolean) => void) {
  const f = useRef(qoy); f.current = qoy;
  const tegdi = useRef(false), bosildi = useRef(0), boshlandi = useRef(false), kalit = useRef(jonli);
  const [surilgan, setSurilgan] = useState(false);
  const teg = () => { if (tegdi.current) return; tegdi.current = true; setSurilgan(true); };
  const qaytar = () => { tegdi.current = false; setSurilgan(false); f.current(boshlandi.current); };
  useEffect(() => {
    if (!tayyor) { boshlandi.current = false; return; }
    const yangi = kalit.current !== jonli; kalit.current = jonli;
    if (boshlandi.current) {
      if (Date.now() - bosildi.current < 800) return;
      if (jonli != null && !yangi && tegdi.current) return;
    }
    qaytar(); boshlandi.current = true;
  }, [markaz.lat, markaz.lng, zoom, jonli, tayyor]); // eslint-disable-line react-hooks/exhaustive-deps
  /* Yo'l chizig'i keyinroq keladi: odam tegmagan bo'lsa, butun yo'l ko'rinadi. */
  useEffect(() => { if (tayyor && izKalit && !tegdi.current) f.current(true); }, [izKalit]); // eslint-disable-line react-hooks/exhaustive-deps
  return {
    surilgan, teg, qaytar,
    /** O'lcham o'zgardi (oyna burildi, to'liq ekran): odam tegmagan bo'lsa qayta sig'diriladi. */
    olcham: () => { if (!tegdi.current) f.current(false); },
    bosildi: () => { bosildi.current = Date.now(); teg(); },
    /** Xarita qutisiga beriladi: g'ildirak, ikki barmoq va klaviatura — odam tegdi. */
    tinglash: {
      onWheelCapture: teg,
      onTouchMoveCapture: (e: React.TouchEvent) => { if (e.touches.length > 1) teg(); },
      onKeyDownCapture: (e: React.KeyboardEvent) => { if (/^(Arrow|[+=_-]$|Page|Home|End)/.test(e.key)) teg(); },
    },
  };
}
