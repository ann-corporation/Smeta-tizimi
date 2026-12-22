/**
 * sorov/yadro.ts - toza mantiq: paket yaratish, versiya zanjiri (bitta amaldagi), band holati (bor/yo'q),
 * «faylsiz» hisobot, mas'ul bo'yicha guruhlash, faylni bandga qo'yish (takror/yangi versiya).
 * Hech narsa o'chirilmaydi: eski versiya arxivda qoladi.
 */
import { TOMONLAR, type BandHolati, type SorovBand, type SorovFayl, type SorovPaket, type SorovVersiya, type Tomon } from './tur';

const tomonMi = (x: unknown): x is Tomon => typeof x === 'string' && (TOMONLAR as readonly string[]).includes(x);

export function yangiBand(p: { id: string; tartib: number; nom: string; tur?: string; masul?: Tomon | null; masulNom?: string; muddat?: string | null }): SorovBand {
  return { id: p.id, tartib: p.tartib, nom: p.nom, tur: p.tur ?? '', masul: p.masul ?? null, masulNom: p.masulNom ?? '', muddat: p.muddat ?? null, fayllar: [], bogliq: [], ichkiIzoh: '', tashqiIzoh: '' };
}

export function yangiPaket(p: { id: string; nom: string; soragan: string; sana: string; muddat?: string | null; obyektId?: number | null; bandlar?: SorovBand[] }): SorovPaket {
  return {
    sxema: 'sorov-v1', id: p.id, nom: p.nom, soragan: p.soragan, sana: p.sana, muddat: p.muddat ?? null, obyektId: p.obyektId ?? null, ichkiIzoh: '',
    versiyalar: [{ raqam: 1, sana: p.sana, amaldagi: true, sabab: '', bandlar: p.bandlar ?? [] }], yangilandi: p.sana,
  };
}

/** Amaldagi versiya. Buzuq holat (0 yoki >1 amaldagi) bo'lsa eng yuqori raqamli versiya amaldagi hisoblanadi - ya'ni HAR DOIM bitta. */
export function amaldagiVersiya(p: SorovPaket): SorovVersiya {
  const a = p.versiyalar.filter((v) => v.amaldagi);
  if (a.length === 1) return a[0];
  return [...(a.length ? a : p.versiyalar)].sort((x, y) => y.raqam - x.raqam)[0];
}
export const bandlar = (p: SorovPaket): SorovBand[] => amaldagiVersiya(p).bandlar;

/** Buzuq paketni tuzatadi: aynan bitta amaldagi qoladi (qolganlari arxiv). Hech qaysi versiya o'chmaydi. */
export function bittaAmaldagi(p: SorovPaket): SorovPaket {
  const joriy = amaldagiVersiya(p);
  return { ...p, versiyalar: p.versiyalar.map((v) => ({ ...v, amaldagi: v === joriy })) };
}
export const amaldagiSoni = (p: SorovPaket): number => p.versiyalar.filter((v) => v.amaldagi).length;

/** Joriy versiya bandlarini almashtiradi (tahrir): versiya raqami o'zgarmaydi. */
export function bandlarniYoz(p: SorovPaket, yangi: SorovBand[], sana: string): SorovPaket {
  const joriy = amaldagiVersiya(p);
  return { ...p, yangilandi: sana, versiyalar: p.versiyalar.map((v) => (v === joriy ? { ...v, bandlar: yangi } : v)) };
}

/** Yangi versiya chiqarish: joriy nusxalanadi, eskisi arxivga o'tadi (o'chmaydi). Sabab majburiy - jim almashtirish yo'q. */
export function yangiVersiyaChiqar(p: SorovPaket, sana: string, sabab: string): SorovPaket {
  const s = sabab.trim();
  if (!s) throw new Error('SABAB_KERAK');
  const joriy = amaldagiVersiya(p);
  const raqam = Math.max(...p.versiyalar.map((v) => v.raqam)) + 1;
  const nusxa: SorovVersiya = { raqam, sana, amaldagi: true, sabab: s, bandlar: structuredClone(joriy.bandlar) };
  return { ...p, yangilandi: sana, versiyalar: [...p.versiyalar.map((v) => ({ ...v, amaldagi: false })), nusxa] };
}

/* ───────────── Band holati ───────────── */

export const amaldagiFayl = (b: SorovBand): SorovFayl | null => b.fayllar.filter((f) => f.amaldagi).sort((x, y) => y.versiya - x.versiya)[0] ?? null;
/** Bor = amaldagi fayl yoki mavjud hujjat reestriga havola. Aks holda yo'q (noma'lum emas: «fayl yo'q» hisobotiga tushadi). */
export const bandHolati = (b: SorovBand): BandHolati => (amaldagiFayl(b) || b.bogliq.length ? 'bor' : 'yoq');
/** Har zanjirdan faqat amaldagisi (ko'rsatish uchun); eskilar `arxivFayllar`da. */
export const amaldagiFayllar = (b: SorovBand): SorovFayl[] => b.fayllar.filter((f) => f.amaldagi);
export const arxivFayllar = (b: SorovBand): SorovFayl[] => b.fayllar.filter((f) => !f.amaldagi);

export type FaylsizQator = { bandId: string; tartib: number; nom: string; masul: Tomon | null; masulNom: string; muddat: string | null; kechikkan: boolean };

/** «Faylsiz hujjat» hisoboti (H-03): holati `yoq` bandlar, tartib bo'yicha. `bugun` - Toshkent sanasi (YYYY-MM-DD). */
export function faylsizHisobot(p: SorovPaket, bugun: string): FaylsizQator[] {
  return bandlar(p).filter((b) => bandHolati(b) === 'yoq').sort((a, b) => a.tartib - b.tartib)
    .map((b) => ({ bandId: b.id, tartib: b.tartib, nom: b.nom, masul: b.masul, masulNom: b.masulNom, muddat: b.muddat, kechikkan: !!b.muddat && b.muddat < bugun }));
}

export type Jami = { jami: number; bor: number; yoq: number; masulsiz: number; kechikkan: number };
export function jamiHisob(p: SorovPaket, bugun: string): Jami {
  const b = bandlar(p);
  const yoq = b.filter((x) => bandHolati(x) === 'yoq');
  return { jami: b.length, bor: b.length - yoq.length, yoq: yoq.length, masulsiz: b.filter((x) => !x.masul).length, kechikkan: yoq.filter((x) => !!x.muddat && x.muddat < bugun).length };
}

/** Kim nima qarz: mas'ul bo'yicha guruhlar (faqat yo'q bandlar). Mas'ulsiz bandlar alohida `null` guruhda. */
export function masulBoyicha(p: SorovPaket): Array<{ masul: Tomon | null; bandlar: SorovBand[] }> {
  const m = new Map<Tomon | null, SorovBand[]>();
  for (const b of bandlar(p)) {
    if (bandHolati(b) !== 'yoq') continue;
    const k = tomonMi(b.masul) ? b.masul : null;
    m.set(k, [...(m.get(k) ?? []), b]);
  }
  const tartib = (k: Tomon | null) => (k === null ? 99 : TOMONLAR.indexOf(k));
  return [...m.entries()].sort((a, b) => tartib(a[0]) - tartib(b[0])).map(([masul, bs]) => ({ masul, bandlar: bs.sort((x, y) => x.tartib - y.tartib) }));
}

/* ───────────── Fayl qo'yish (H-06, H-08) ───────────── */

/** Fayl nomidan zanjir kaliti: kengaytma, versiya belgilari (v2, _2, (3), final, nusxa), sana qoldig'i olib tashlanadi. */
export function zanjirKaliti(nom: string): string {
  return nom.toLowerCase().replace(/\.[a-z0-9]{1,5}$/, '')
    .replace(/([\s_-]*(\(\d+\)|v\d+|ver\d+|final|yakuniy|nusxa|copy|kopiya))+\s*$/g, '')
    .replace(/[\s_-]+/g, ' ').trim();
}

export type FaylQoshNatija = { band: SorovBand; holat: 'yangi' | 'yangi-versiya' | 'takror' };

/**
 * Faylni bandga qo'yadi. Bir xil xesh (butun paket bo'yicha emas, shu band) = takror (qo'shilmaydi).
 * Bir zanjirda boshqa xesh = YANGI VERSIYA: eskisi arxivga o'tadi (amaldagi=false), o'chmaydi.
 */
export function faylQosh(band: SorovBand, f: { id: string; nom: string; xesh: string; hajm?: number | null; sana: string; hujjatId?: number | null }): FaylQoshNatija {
  if (band.fayllar.some((x) => x.xesh === f.xesh)) return { band, holat: 'takror' };
  const zanjir = zanjirKaliti(f.nom);
  const oldingi = band.fayllar.filter((x) => x.zanjir === zanjir);
  const versiya = oldingi.length ? Math.max(...oldingi.map((x) => x.versiya)) + 1 : 1;
  const yangi: SorovFayl = { id: f.id, nom: f.nom, xesh: f.xesh, hajm: f.hajm ?? null, qoshildi: f.sana, zanjir, versiya, amaldagi: true, hujjatId: f.hujjatId ?? null };
  const fayllar = [...band.fayllar.map((x) => (x.zanjir === zanjir ? { ...x, amaldagi: false } : x)), yangi];
  return { band: { ...band, fayllar }, holat: versiya > 1 ? 'yangi-versiya' : 'yangi' };
}

/** Eski versiyani amaldagi qilish (qaytarish): zanjirdagi qolganlari arxivga o'tadi. */
export function versiyaniAmaldagiQil(band: SorovBand, faylId: string): SorovBand {
  const t = band.fayllar.find((x) => x.id === faylId);
  if (!t) return band;
  return { ...band, fayllar: band.fayllar.map((x) => (x.zanjir === t.zanjir ? { ...x, amaldagi: x.id === faylId } : x)) };
}

/** Paketni yaroqlilikka tekshirish (brauzer qoralamasi / server javobi uchun). */
export function paketMi(x: unknown): x is SorovPaket {
  if (!x || typeof x !== 'object') return false;
  const p = x as Partial<SorovPaket>;
  return p.sxema === 'sorov-v1' && typeof p.id === 'string' && typeof p.nom === 'string' && Array.isArray(p.versiyalar) && p.versiyalar.length > 0
    && p.versiyalar.every((v) => !!v && Array.isArray(v.bandlar) && Number.isInteger(v.raqam));
}
