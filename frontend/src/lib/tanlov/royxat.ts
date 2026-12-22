/**
 * tanlov/royxat.ts - tanlov ro'yxatini quradigan sof mantiq: [Oxirgi/tez-tez] + [Ko'p ishlatiladigan] + guruhlar;
 * qidiruv lotin/kirill farqsiz, uz/ru/en va sinonimlar bo'yicha; nom boshidan mos kelganlar oldinda.
 */
import { qidiruvTayyorla } from '../qidiruv-normalizatsiya';
import { qidiruvKaliti, type Til3 } from '../variant/turi';
import type { TanlovBandi, TanlovManba } from './manba';

export type RoyxatGuruhi = { kod: string; nom: Til3; bandlar: TanlovBandi[] };
export type RoyxatSoz = { qidiruv: string; oxirgilar: readonly string[]; chastota: Readonly<Record<string, number>>; tepaSoni?: number };

export const OXIRGI_KOD = '_oxirgi';
export const ODATIY_KOD = '_odatiy';
const OXIRGI_NOM: Til3 = { uz: 'Oxirgi ishlatilganlar', ru: 'Недавно использованные', en: 'Recently used' };
const ODATIY_NOM: Til3 = { uz: 'Ko‘p ishlatiladigan', ru: 'Часто используемые', en: 'Frequently used' };

const matnOl = (b: TanlovBandi) => `${b.uz} ${b.ru} ${b.en} ${b.kod.replace(/_/g, ' ')} ${b.sin ?? ''}`;

/** So'rovga mos bandlar (bo'sh so'rov = hammasi), nom boshidan mosi oldinda. */
export function bandlarniQidir(royxat: readonly TanlovBandi[], q: string): TanlovBandi[] {
  const s = q.trim();
  if (!s) return [...royxat];
  const lug = qidiruvTayyorla(s);
  const so = qidiruvKaliti(s).split(' ').filter(Boolean);
  const out: Array<{ b: TanlovBandi; bosh: boolean; i: number }> = [];
  royxat.forEach((b, i) => {
    const m = matnOl(b);
    const mk = qidiruvKaliti(m);
    if (!(lug(m) || (so.length > 0 && so.every((x) => mk.includes(x))))) return;
    const bosh = so.length > 0 && (qidiruvKaliti(b.uz).startsWith(so[0]) || qidiruvKaliti(b.ru).startsWith(so[0]));
    out.push({ b, bosh, i });
  });
  out.sort((a, b) => (a.bosh === b.bosh ? a.i - b.i : a.bosh ? -1 : 1));
  return out.map((o) => o.b);
}

export function royxatQur(m: TanlovManba, p: RoyxatSoz): RoyxatGuruhi[] {
  const bandlar = bandlarniQidir(m.royxat, p.qidiruv);
  const kodlar = new Set(bandlar.map((b) => b.kod));
  const out: RoyxatGuruhi[] = [];
  const kodBand = new Map(m.royxat.map((b) => [b.kod, b]));
  if (!p.qidiruv.trim()) {
    const tepa: string[] = [];
    for (const k of p.oxirgilar) { const a = m.kodHal(k); if (a && kodlar.has(a) && !tepa.includes(a)) tepa.push(a); }
    const ch = Object.entries(p.chastota).filter(([k, v]) => v > 0 && kodlar.has(k)).sort((a, b) => b[1] - a[1]).map(([k]) => k);
    for (const k of ch) if (!tepa.includes(k)) tepa.push(k);
    const t = tepa.slice(0, p.tepaSoni ?? 6);
    if (t.length) out.push({ kod: OXIRGI_KOD, nom: OXIRGI_NOM, bandlar: t.map((k) => kodBand.get(k)!) });
    const od = (m.odatiy ?? []).filter((k) => kodlar.has(k)).map((k) => kodBand.get(k)!);
    if (od.length) out.push({ kod: ODATIY_KOD, nom: ODATIY_NOM, bandlar: od });
  }
  for (const g of m.guruhlar) {
    const b = bandlar.filter((x) => x.guruh === g.kod);
    if (b.length) out.push({ kod: g.kod, nom: g, bandlar: b });
  }
  return out;
}
