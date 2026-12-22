/**
 * Begona smeta — davr va hududni FAYLDAN aniqlash (egasi 20.12: foydalanuvchi faqat faylni tashlaydi, sozlamani qayta-qayta so'ramaymiz).
 * Tartib: fayl matni (aniq) → fayl sanasi (taxminiy) → oxirgi tanlov (eslab qolingan) → standart (eng yangi davr, barcha hududlar).
 * Ishonch past bo'lsa — to'siq emas, chipda aytiladi (`manba`). Foydalanuvchi o'zgartira oladi.
 */
import { normName } from '../smeta-studio/resource-match';
import type { MarketPeriod } from '../smeta-studio/market-comparison';

export type TanlovManba = 'fayl' | 'taxminiy' | 'eslab' | 'standart';
export interface Tanlov {
  davr: MarketPeriod | null;
  davrManba: TanlovManba;
  /** Katalog hudud kaliti; null — barcha hududlar. */
  hudud: string | null;
  hududManba: TanlovManba;
  /** Fayldan topilgan davr katalogda yo'q edi — eng yaqini olindi. */
  davrKatalogdaYoq: boolean;
}
export interface Eslangan { davr: MarketPeriod | null; hudud: string | null }

const RIM: Record<string, number> = { I: 1, II: 2, III: 3, IV: 4 };
const chorakSon = (s: string): number | null => RIM[s] ?? (/^[1-4]$/.test(s) ? Number(s) : null);

/** Fayl matnidan davr: «III квартал 2026», «квартал 3 2026», «3-chorak 2026»; sana («на 01.07.2026») — taxminiy. */
export function davrniFayldanTop(matn: string): { davr: MarketPeriod; aniq: boolean } | null {
  const t = matn.toUpperCase().replace(/Ё/g, 'Е').replace(/\s+/g, ' ');
  const yil = (s: string) => { const m = [...s.matchAll(/\b(20[12]\d)\b/g)].map((x) => Number(x[1])); return m.length ? m[0] : null; };
  const soz = 'КВАРТАЛ\\p{L}*|CHORAK\\p{L}*|КВ(?![\\p{L}])(?!\\.?\\s?М(?![\\p{L}]))';
  const a = new RegExp(`(?<![\\p{L}\\d])(IV|III|II|I|[1-4])\\s*[-–]?\\s*(?:${soz})`, 'u').exec(t)
    ?? new RegExp(`(?<![\\p{L}])(?:КВАРТАЛ|CHORAK)\\s*(IV|III|II|I|[1-4])(?![\\p{L}\\d])`, 'u').exec(t);
  if (a) {
    const q = chorakSon(a[1]);
    // Yil — mos kelgan joydan keyingi 40 belgi ichida, bo'lmasa butun matndagi birinchi yil.
    const y = yil(t.slice(a.index, a.index + a[0].length + 40)) ?? yil(t);
    if (q && y) return { davr: { year: y, quarter: q }, aniq: true };
  }
  const d = /\b(\d{1,2})\.(\d{1,2})\.(20[12]\d)\b/.exec(t);
  if (d) {
    const oy = Number(d[2]);
    if (oy >= 1 && oy <= 12) return { davr: { year: Number(d[3]), quarter: Math.ceil(oy / 3) }, aniq: false };
  }
  return null;
}

const HUDUD_SOZLAR = /^(ВИЛОЯТ\w*|ОБЛАСТЬ|ОБЛ|РЕСПУБЛИК\w*|ШАХАР\w*|ГОРОД|ТУМАН\w*|РАЙОН|VILOYAT\w*|SHAHAR\w*|TUMAN\w*|RESPUBLIKA\w*|RAYON)$/;
const poya = (nom: string): string[] => normName(nom).split(' ').filter((w) => w.length >= 4 && !HUDUD_SOZLAR.test(w)).map((w) => w.slice(0, 5));

/** Fayl matnida katalog hududlaridan aynan BITTASI tilga olingan bo'lsa — o'sha; bir nechta/hech biri — null (taxmin yo'q). */
export function hududniFayldanTop(matn: string, hududlar: ReadonlyArray<[string, string]>): string | null {
  const t = ` ${normName(matn)} `;
  const topilgan = new Set<string>();
  for (const [kalit, nom] of hududlar) {
    const stems = poya(nom);
    if (stems.length && stems.some((s) => t.includes(` ${s}`))) topilgan.add(kalit);
  }
  return topilgan.size === 1 ? [...topilgan][0] : null;
}

const tengDavr = (a: MarketPeriod, b: MarketPeriod) => a.year === b.year && a.quarter === b.quarter;
const qiymat = (p: MarketPeriod) => p.year * 4 + p.quarter;

export function tanlovniAniqla(o: {
  matn: string; davrlar: readonly MarketPeriod[]; hududlar: ReadonlyArray<[string, string]>; eslangan: Eslangan | null;
}): Tanlov {
  let davr: MarketPeriod | null = null, davrManba: TanlovManba = 'standart', davrKatalogdaYoq = false;
  const f = davrniFayldanTop(o.matn);
  if (f && o.davrlar.length) {
    const bor = o.davrlar.find((p) => tengDavr(p, f.davr));
    if (bor) { davr = bor; davrManba = f.aniq ? 'fayl' : 'taxminiy'; }
    else {
      // Eng yaqin oldingi davr (narx o'sha sanada amalda bo'lgan oxirgi katalog), bo'lmasa eng yangisi.
      const oldingi = [...o.davrlar].filter((p) => qiymat(p) <= qiymat(f.davr)).sort((x, y) => qiymat(y) - qiymat(x))[0];
      davr = oldingi ?? o.davrlar[0]; davrManba = 'taxminiy'; davrKatalogdaYoq = true;
    }
  } else if (o.eslangan?.davr && o.davrlar.some((p) => tengDavr(p, o.eslangan!.davr!))) {
    davr = o.davrlar.find((p) => tengDavr(p, o.eslangan!.davr!))!; davrManba = 'eslab';
  } else if (o.davrlar.length) davr = o.davrlar[0];

  let hudud: string | null = null, hududManba: TanlovManba = 'standart';
  const h = hududniFayldanTop(o.matn, o.hududlar);
  if (h) { hudud = h; hududManba = 'fayl'; }
  else if (o.eslangan?.hudud && o.hududlar.some(([k]) => k === o.eslangan!.hudud)) { hudud = o.eslangan.hudud; hududManba = 'eslab'; }
  return { davr, davrManba, hudud, hududManba, davrKatalogdaYoq };
}

const KALIT = 'begona-smeta:oxirgi-tanlov';
export function eslanganniOqi(): Eslangan | null {
  try {
    const j = JSON.parse(localStorage.getItem(KALIT) ?? 'null') as Eslangan | null;
    return j && typeof j === 'object' ? { davr: j.davr ?? null, hudud: j.hudud ?? null } : null;
  } catch { return null; }
}
export function eslabQol(e: Eslangan): void {
  try { localStorage.setItem(KALIT, JSON.stringify(e)); } catch { /* xotira o'chiq — jim, tanlov keyingi safar qayta aniqlanadi */ }
}
