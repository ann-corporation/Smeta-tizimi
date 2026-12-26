/**
 * Yuk birjasi: masofa (km) hisoblash — SERVER tomonda, mijozda kalit YO'Q. Ochiq OSRM (kalitsiz) yoki env `ROUTING_URL` (o'z OSRM / ORS-mos);
 * asosiy xizmat javob bermasa — sozlangan ikkinchisi. Natija izolyat xotirasida keshlanadi (nuqtalar ketma-ketligi, ~11 m aniqlik, 24 soat).
 * `faqatYol` (narx va e'lon uchun, `/api/yuk-marshrut` shunday chaqiradi): yo'l olinmasa xato — to'g'ri chiziqqa jim o'tilmaydi.
 * Faqat O'zbekiston ichki yo'nalishlari (egasi qarori 2026-11-04): koordinata O'zbekiston ramkasidan tashqarida bo'lsa — rad.
 */
import { osrmAdapter, taxminiyMarshrut, togriNuqta, type MarshrutManba, type Nuqta } from '../../src/lib/transport/geo';
import { saqlanadiganManba, valhallaYol, zaxiraManba } from './saqlanadigan-masofa';

export type MarshrutJavob = { km: number; daqiqa: number; manba: MarshrutManba; kesh: boolean; /** Haqiqiy yo'l chizig'i (faqat manba 'yol'). */ iz?: Array<[number, number]> };
/** Ekranga yetarli zichlik: ko'pi bilan ~300 nuqta, oxirgisi saqlanadi. */
const siyrakla = (g: Array<[number, number]>) => { const q = Math.ceil(g.length / 300); return q <= 1 ? g : g.filter((_, i) => i % q === 0 || i === g.length - 1); };
export const OSRM_SUKUT = 'https://router.project-osrm.org';
/** O'zbekiston chegaraviy ramkasi (taxminiy to'rtburchak; aniq chegara tekshiruvi emas). */
export const UZ_RAMKA = { latMin: 37.0, latMax: 45.7, lngMin: 55.9, lngMax: 73.2 } as const;
export const KESH_MUDDAT_MS = 24 * 3_600_000;
const KESH_CHEGARA = 500;

const kesh = new Map<string, { t: number; v: Omit<MarshrutJavob, 'kesh'> }>();
export function keshTozala() { kesh.clear(); }

export const uzichida = (p: Nuqta) => p.lat >= UZ_RAMKA.latMin && p.lat <= UZ_RAMKA.latMax && p.lng >= UZ_RAMKA.lngMin && p.lng <= UZ_RAMKA.lngMax;
export const keshKalit = (a: Nuqta, b: Nuqta) => [a.lat, a.lng, b.lat, b.lng].map((x) => x.toFixed(4)).join(',');

export type MarshrutXato = 'NUQTA_NOTOGRI' | 'UZ_TASHQARI' | 'YOL_TOPILMADI';
/** Oraliq bekatlar chegarasi (A va B dan tashqari). */
export const ORALIQ_CHEGARA = 23;

export async function marshrutHisobla(
  a: Partial<Nuqta> | null | undefined, b: Partial<Nuqta> | null | undefined,
  o: { baza?: string; saqlanadigan?: string; valhalla?: string; fetchFn?: typeof fetch; hozir?: number; vaqtMs?: number;
    /** A va B orasidagi bekatlar, berilgan tartibda. */ orqali?: ReadonlyArray<Partial<Nuqta> | null>; /** To'g'ri chiziqdan taxmin qaytarilmaydi. */ faqatYol?: boolean } = {},
): Promise<{ ok: true; natija: MarshrutJavob } | { ok: false; code: MarshrutXato }> {
  const xom = [a, ...(o.orqali ?? []), b];
  if (xom.length - 2 > ORALIQ_CHEGARA || !xom.every(togriNuqta)) return { ok: false, code: 'NUQTA_NOTOGRI' };
  const pts = xom as Nuqta[];
  if (!pts.every(uzichida)) return { ok: false, code: 'UZ_TASHQARI' };
  const hozir = o.hozir ?? Date.now();
  const manba = saqlanadiganManba(o);
  const kalit = `${manba.tur}|${manba.url}|${pts.slice(1).map((p, i) => keshKalit(pts[i], p)).join(';')}`;
  const bor = kesh.get(kalit);
  if (bor && hozir - bor.t < KESH_MUDDAT_MS) return { ok: true, natija: { ...bor.v, kesh: true } };
  let yol: Omit<MarshrutJavob, 'kesh'> | null = null;
  /* ROUTING_URL=yoq — tashqi marshrut serveri umuman chaqirilmaydi (ochiq OSRM demo sharti, docs/XARITA_PROVAYDER.md). */
  for (const m of [manba, zaxiraManba(o)]) {
    if (yol || !m || m.tur === 'yoq') continue;
    try {
      const ctrl = new AbortController();
      const to = setTimeout(() => ctrl.abort(), o.vaqtMs ?? 6000);
      try {
        const r = m.tur === 'valhalla' ? await valhallaYol(m.url, pts, o.fetchFn ?? fetch, ctrl.signal)
          : await osrmAdapter(m.url || OSRM_SUKUT, o.fetchFn ?? fetch)(pts, ctrl.signal);
        if (r && r.km > 0) yol = { km: r.km, daqiqa: r.daqiqa, manba: r.manba, ...(r.geometriya && r.geometriya.length >= 2 ? { iz: siyrakla(r.geometriya) } : {}) };
      } finally { clearTimeout(to); }
    } catch { /* keyingi provayder */ }
  }
  if (!yol) {
    if (o.faqatYol) return { ok: false, code: 'YOL_TOPILMADI' };
    const t = taxminiyMarshrut(pts);
    if (!t) return { ok: false, code: 'NUQTA_NOTOGRI' };
    yol = { km: t.km, daqiqa: t.daqiqa, manba: t.manba };
  }
  // Taxminiy natija keshlanmaydi: tarmoq tiklangach haqiqiy yo'l olinsin.
  if (yol.manba === 'yol') {
    if (kesh.size >= KESH_CHEGARA) kesh.delete(kesh.keys().next().value as string);
    kesh.set(kalit, { t: hozir, v: yol });
  }
  return { ok: true, natija: { ...yol, kesh: false } };
}
