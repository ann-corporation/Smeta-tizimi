/**
 * Yuk birjasi: masofa (km) hisoblash — SERVER tomonda, mijozda kalit YO'Q. Ochiq OSRM (kalitsiz) yoki env `ROUTING_URL` (o'z OSRM / ORS-mos);
 * asosiy xizmat vaqtida javob bermasa, 5xx yoki 429 qaytarsa — bir marta qayta so'raladi, keyin sozlangan ikkinchisi.
 * So'rovda o'zini tanitadi (User-Agent: ochiq OSRM serveri sharti; Workers fetch uni o'zi qo'ymaydi) va yengil chiziq so'raydi.
 * Natija ikki qavat keshlanadi: izolyat xotirasi (24 soat) va Cloudflare Cache API (30 kun; bo'lmasa — jim, faqat xotira). Kesh kaliti — nuqtalar ketma-ketligi, ~11 m aniqlik.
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
const eslab = (kalit: string, t: number, v: Omit<MarshrutJavob, 'kesh'>) => { if (kesh.size >= KESH_CHEGARA) kesh.delete(kesh.keys().next().value as string); kesh.set(kalit, { t, v }); };

/** Tashqi xizmatga o'zimizni tanitish; aloqa ma'lumoti yozilmaydi. */
export const MIJOZ_NOMI = 'QURAI/1.0';
/** Yo'l uzunligi kundan-kunga o'zgarmaydi: doimiy keshda 30 kun. */
export const DOIMIY_MUDDAT_S = 30 * 24 * 3600;
/** Bitta masofa so'rovining umumiy kutish chegarasi. */
export const JAMI_VAQT_MS = 9000;
export type DoimiyKesh = { match(k: string): Promise<Response | undefined>; put(k: string, r: Response): Promise<void> };
const doimiyKesh = (): DoimiyKesh | null => (globalThis as unknown as { caches?: { default?: DoimiyKesh } }).caches?.default ?? null;
/** Sun'iy manzil — tarmoqqa chiqmaydi, faqat kesh kaliti. */
const doimiyKalit = (kalit: string) => `https://yuk-marshrut.kesh.invalid/v1/${encodeURIComponent(kalit)}`;
async function doimiyOl(k: DoimiyKesh | null, kalit: string): Promise<Omit<MarshrutJavob, 'kesh'> | null> {
  try {
    const x = await (await k?.match(doimiyKalit(kalit)))?.json() as Partial<MarshrutJavob> | undefined;
    if (!x || x.manba !== 'yol' || typeof x.km !== 'number' || !(x.km > 0) || typeof x.daqiqa !== 'number') return null;
    return { km: x.km, daqiqa: x.daqiqa, manba: 'yol', ...(Array.isArray(x.iz) && x.iz.length >= 2 ? { iz: x.iz } : {}) };
  } catch { return null; }
}
async function doimiyYoz(k: DoimiyKesh | null, kalit: string, v: Omit<MarshrutJavob, 'kesh'>): Promise<void> {
  try { await k?.put(doimiyKalit(kalit), Response.json(v, { headers: { 'Cache-Control': `public, max-age=${DOIMIY_MUDDAT_S}` } })); } catch { /* kesh ixtiyoriy */ }
}

type Olish = Omit<MarshrutJavob, 'kesh'> | null;
/** Bitta urinish. `qayta` — vaqt tugadi, 5xx yoki 429: xizmat tirik, bir marta qayta so'rashga arziydi (boshqa xatoda emas). */
async function birUrinish(m: { tur: string; url: string }, pts: Nuqta[], fetchFn: typeof fetch, vaqtMs: number): Promise<{ yol: Olish; qayta: boolean; tugadi: boolean; kutish: number }> {
  const ctrl = new AbortController();
  const to = setTimeout(() => ctrl.abort(), vaqtMs);
  let holat = 0;
  const f = (async (u: RequestInfo | URL, i?: RequestInit) => {
    const r = await fetchFn(u as string, { ...i, headers: { ...(i?.headers as Record<string, string> | undefined), 'User-Agent': MIJOZ_NOMI } });
    holat = r.status; return r;
  }) as typeof fetch;
  const natija = (yol: Olish) => ({ yol, qayta: !yol && (ctrl.signal.aborted || holat >= 500 || holat === 429), tugadi: !yol && ctrl.signal.aborted, kutish: holat === 429 ? 1000 : holat >= 500 ? 250 : 0 });
  try {
    const r = m.tur === 'valhalla' ? await valhallaYol(m.url, pts, f, ctrl.signal) : await osrmAdapter(m.url || OSRM_SUKUT, f)(pts, ctrl.signal);
    return natija(r && r.km > 0 ? { km: r.km, daqiqa: r.daqiqa, manba: r.manba, ...(r.geometriya && r.geometriya.length >= 2 ? { iz: siyrakla(r.geometriya) } : {}) } : null);
  } catch { return natija(null); } finally { clearTimeout(to); }
}

export const uzichida = (p: Nuqta) => p.lat >= UZ_RAMKA.latMin && p.lat <= UZ_RAMKA.latMax && p.lng >= UZ_RAMKA.lngMin && p.lng <= UZ_RAMKA.lngMax;
export const keshKalit = (a: Nuqta, b: Nuqta) => [a.lat, a.lng, b.lat, b.lng].map((x) => x.toFixed(4)).join(',');

export type MarshrutXato = 'NUQTA_NOTOGRI' | 'UZ_TASHQARI' | 'YOL_TOPILMADI';
/** Oraliq bekatlar chegarasi (A va B dan tashqari). */
export const ORALIQ_CHEGARA = 23;

export async function marshrutHisobla(
  a: Partial<Nuqta> | null | undefined, b: Partial<Nuqta> | null | undefined,
  o: { baza?: string; saqlanadigan?: string; valhalla?: string; fetchFn?: typeof fetch; hozir?: number; /** Bitta urinish vaqti. */ vaqtMs?: number; /** Hamma urinishlarga birga. */ jamiMs?: number; /** Sinov uchun; berilmasa Cloudflare `caches.default`. */ doimiy?: DoimiyKesh | null;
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
  const doimiy = o.doimiy === undefined ? doimiyKesh() : o.doimiy;
  /* ROUTING_URL=yoq — tashqi marshrut serveri umuman chaqirilmaydi (ochiq OSRM demo sharti, docs/XARITA_PROVAYDER.md). */
  const provayderlar = [manba, zaxiraManba(o)].filter((m) => m && m.tur !== 'yoq');
  if (provayderlar.length) {
    const eski = await doimiyOl(doimiy, kalit);
    if (eski) { eslab(kalit, hozir, eski); return { ok: true, natija: { ...eski, kesh: true } }; }
  }
  /* Osilib qolgan xizmat ekranni ushlab turmasin: hamma urinishlarga birga JAMI_VAQT_MS. */
  const boshi = Date.now(), birinchi = o.vaqtMs ?? 6000, jami = o.jamiMs ?? (o.vaqtMs != null ? Infinity : JAMI_VAQT_MS);
  const vaqt = () => Math.min(birinchi, jami - (Date.now() - boshi));
  let yol: Olish = null;
  for (const [i, m] of provayderlar.entries()) {
    if (yol || !m) continue;
    if (vaqt() <= 0) break;
    /* Zaxira bo'lsa unga ham vaqt qolsin: vaqti tugagan asosiy xizmat qayta so'ralmaydi. */
    let u = await birUrinish(m, pts, o.fetchFn ?? fetch, vaqt());
    if (i === 0 && u.qayta && !(u.tugadi && provayderlar.length > 1) && vaqt() > u.kutish) {
      await new Promise((r) => setTimeout(r, u.kutish));
      u = await birUrinish(m, pts, o.fetchFn ?? fetch, vaqt());
    }
    yol = u.yol;
  }
  if (!yol) {
    if (o.faqatYol) return { ok: false, code: 'YOL_TOPILMADI' };
    const t = taxminiyMarshrut(pts);
    if (!t) return { ok: false, code: 'NUQTA_NOTOGRI' };
    yol = { km: t.km, daqiqa: t.daqiqa, manba: t.manba };
  }
  // Taxminiy natija keshlanmaydi: tarmoq tiklangach haqiqiy yo'l olinsin.
  if (yol.manba === 'yol') { eslab(kalit, hozir, yol); await doimiyYoz(doimiy, kalit, yol); }
  return { ok: true, natija: { ...yol, kesh: false } };
}
