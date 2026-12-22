/**
 * Birlik lug'ati va materialning YAGONA birligi (T-08). Sof funksiyalar.
 * Bir oila ichida (tn↔kg, m2/m3 ...) koeffitsient aniq; oilalar orasida (rulon → m2, diametr → kg/m) faqat lug'atga
 * kiritilgan aniq koeffitsient ishlatiladi — o'ylab topilmaydi, topilmasa nizo ro'yxatiga tushadi.
 */
import { birlikKaliti, nomKaliti } from '../ombor-moslash/moslash';
import type { BirlikLugati, BirlikNizo } from './turlar';

type Oila = 'massa' | 'uzunlik' | 'maydon' | 'hajm' | 'suyuqlik' | 'dona' | 'rulon' | 'qadoq' | 'komplekt';
/** Kanonik birlik → (oila, oila asosiga koeffitsient). Asos: kg, m, m2, m3, l, sht. */
const OILA: Record<string, { oila: Oila; k: number }> = {
  kg: { oila: 'massa', k: 1 }, tn: { oila: 'massa', k: 1000 },
  m: { oila: 'uzunlik', k: 1 }, km: { oila: 'uzunlik', k: 1000 },
  m2: { oila: 'maydon', k: 1 }, m3: { oila: 'hajm', k: 1 }, l: { oila: 'suyuqlik', k: 1 },
  sht: { oila: 'dona', k: 1 }, rulon: { oila: 'rulon', k: 1 }, komplekt: { oila: 'komplekt', k: 1 },
  upak: { oila: 'qadoq', k: 1 }, pachka: { oila: 'qadoq', k: 1 }, paket: { oila: 'qadoq', k: 1 }, meshok: { oila: 'qadoq', k: 1 },
};
/** 1C da uchraydigan yozilishlar (kirill/lotin, registr) → kanonik. birlikKaliti tanimaganlarini to'ldiradi. */
const QOSHIMCHA: Record<string, string> = { mt: 'm', mogm: 'm', pogm: 'm', metr: 'm', pochka: 'pachka', gektar: 'ga' };

/** Kanonik birlik kodi yoki null (tanilmagan). */
export function birlikNormal(b: string | null | undefined): string | null {
  const s = String(b ?? '').trim();
  if (!s) return null;
  const k0 = birlikKaliti(s);
  const k = QOSHIMCHA[k0] ?? k0;
  return OILA[k] ? k : null;
}

export const birlikOilasi = (kod: string): Oila | null => OILA[kod]?.oila ?? null;

/** Aniq koeffitsient: 1 `dan` = koef `ga`. Oila ichida o'zi; oilalar orasida lug'atdagi material koeffitsienti; aks holda null. */
export function birlikKoef(dan: string, ga: string, materialKalit?: string, lugat?: BirlikLugati): number | null {
  if (dan === ga) return 1;
  const a = OILA[dan], b = OILA[ga];
  if (a && b && a.oila === b.oila && a.oila !== 'qadoq') return a.k / b.k;
  const t = lugat?.aylantirish.find((x) => x.material_kalit === materialKalit && x.dan === dan && x.ga === ga);
  if (t) return t.koef;
  const teskari = lugat?.aylantirish.find((x) => x.material_kalit === materialKalit && x.dan === ga && x.ga === dan);
  return teskari && teskari.koef > 0 ? 1 / teskari.koef : null;
}

export type MaterialBirlik = { material: string; asosiy: string | null; nizo: BirlikNizo | null; tanilmagan: string[] };
type Kirish = { indeks: number; nomi: string | null; birligi: string | null };

/**
 * Har material (nom kaliti) uchun bitta asosiy birlik: lug'atdagi, bo'lmasa eng ko'p uchragani (teng bo'lsa kodi bo'yicha tartiblangan birinchisi).
 * Asosiyga aylantirib bo'lmaydigan birliklar `nizo` ga yoziladi.
 */
export function materialBirliklari(q: readonly Kirish[], lugat?: BirlikLugati): Map<string, MaterialBirlik> {
  const guruh = new Map<string, { soni: Map<string, number>; qat: Map<string, number[]>; tan: Set<string> }>();
  for (const x of q) {
    if (!x.nomi) continue;
    const kalit = nomKaliti(x.nomi);
    const g = guruh.get(kalit) ?? guruh.set(kalit, { soni: new Map(), qat: new Map(), tan: new Set() }).get(kalit)!;
    const kod = birlikNormal(x.birligi);
    if (!kod) { if (x.birligi?.trim()) g.tan.add(x.birligi.trim()); continue; }
    g.soni.set(kod, (g.soni.get(kod) ?? 0) + 1);
    (g.qat.get(kod) ?? g.qat.set(kod, []).get(kod)!).push(x.indeks);
  }
  const out = new Map<string, MaterialBirlik>();
  for (const [kalit, g] of guruh) {
    const lg = lugat?.asosiy[kalit];
    const lgKod = lg ? birlikNormal(lg) : null;
    const tartib = [...g.soni.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    const asosiy = lgKod ?? tartib[0]?.[0] ?? null;
    let nizo: BirlikNizo | null = null;
    if (asosiy) {
      const yomon = tartib.filter(([k]) => k !== asosiy && birlikKoef(k, asosiy, kalit, lugat) == null);
      if (yomon.length) {
        nizo = {
          material: kalit, asosiy, birliklar: [asosiy, ...yomon.map(([k]) => k)],
          sabab: yomon.some(([k]) => OILA[k].oila === OILA[asosiy].oila) ? 'KOEF_YOQ' : 'OILA_BOSHQA',
          qatorlar: yomon.flatMap(([k]) => g.qat.get(k) ?? []).sort((a, b) => a - b),
        };
      }
    }
    out.set(kalit, { material: kalit, asosiy, nizo, tanilmagan: [...g.tan].sort() });
  }
  return out;
}

/** Miqdorni asosiy birlikka aylantiradi; aylantirib bo'lmasa null (0 emas). */
export function asosiyMiqdor(miqdor: number | null, birligi: string | null, material: MaterialBirlik | undefined, lugat?: BirlikLugati): number | null {
  const kod = birlikNormal(birligi);
  if (miqdor == null || !kod || !material?.asosiy) return null;
  const k = birlikKoef(kod, material.asosiy, material.material, lugat);
  return k == null ? null : miqdor * k;
}
