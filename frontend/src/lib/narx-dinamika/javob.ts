/**
 * NARX DINAMIKASI F6 — Jarvis / MCP javoblari uchun SOF hisob va deterministik raqam formati.
 * Raqamlar FAQAT shu yerda hisoblanadi va formatlanadi (model arifmetika qilmaydi — u faqat matnni tilga soladi).
 * Pul: QQS SIZ; asosiy raqam USTAMASIZ; ustamali har doim «taxminiy». Noma'lum/yo'q = null (0 EMAS).
 */
import { resursSezgirlik } from './hisob';
import type { NarxDinamikaPaket, NarxNomalumResurs, NarxResursQatori } from './tiplar';

// ───────────────────────── format (deterministik: Intl/toLocaleString ishlatilmaydi) ─────────────────────────
function guruh(butun: string): string {
  let out = ''; let k = 0;
  for (let i = butun.length - 1; i >= 0; i--) { out = butun[i] + out; if (++k % 3 === 0 && i > 0) out = ' ' + out; }
  return out;
}
/** 1234567.5 -> «1 234 567,50». Sonli bo'lmasa (null/NaN) — «noma'lum» (0 emas). */
export function sonMatni(n: number | null | undefined, kasr = 2): string {
  if (typeof n !== 'number' || !Number.isFinite(n)) return 'noma’lum';
  const s = Math.abs(n).toFixed(kasr);
  const [b, f] = s.split('.');
  const minus = n < 0 && Number(s) !== 0 ? '-' : '';
  return minus + guruh(b) + (f ? ',' + f : '');
}
export const somMatni = (n: number | null | undefined) => (typeof n === 'number' && Number.isFinite(n) ? sonMatni(n, 2) + ' so‘m' : 'noma’lum');
/** 12.5 -> «12,5%»; 20 -> «20%». */
export function foizMatni(n: number | null | undefined): string {
  if (typeof n !== 'number' || !Number.isFinite(n)) return 'noma’lum';
  const s = Math.abs(n).toFixed(1).replace(/\.0$/, '').replace('.', ',');
  return (n < 0 && Number(s.replace(',', '.')) !== 0 ? '-' : '') + s + '%';
}
export const belgiliSom = (n: number | null | undefined) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? '+' : '') + somMatni(n);

// ───────────────────────── paket tekshiruvi (server javobiga ishonmaslik) ─────────────────────────
const son = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
/** Minimal shakl tekshiruvi: pul maydonlari son, ro'yxatlar massiv. Mos kelmasa null (javob «tekshirib bo'lmadi»). */
export function paketTekshir(v: unknown): NarxDinamikaPaket | null {
  if (!obj(v) || !obj(v.qoldiq) || !obj(v.qamrov) || !obj(v.kesilgan) || !Array.isArray(v.resurslar) || !Array.isArray(v.nomalum_resurslar)) return null;
  const q = v.qoldiq as Record<string, unknown>;
  if (!obj(q.malum) || !son(q.malum.farq) || !obj(q.nomalum) || !son(q.nomalum.baza)) return null;
  if (!son((v.kesilgan as Record<string, unknown>).malum_jami) || !son((v.kesilgan as Record<string, unknown>).malum_royxatda)) return null;
  const qq = v.qamrov as Record<string, unknown>;
  if (!son(qq.resurs_soni) || !son(qq.qoldiqli_nomalum_resurs_soni)) return null;
  if (!v.resurslar.every(r => obj(r) && typeof r.kalit === 'string' && son(r.qoldiq_hajm) && son(r.qoldiq_joriy) && son(r.qoldiq_baza))) return null;
  if (!v.nomalum_resurslar.every(r => obj(r) && typeof r.kalit === 'string' && son(r.qoldiq_baza))) return null;
  return v as unknown as NarxDinamikaPaket;
}

// ───────────────────────── resurs qidirish (savoldagi so'z → smeta resursi) ─────────────────────────
const LATKIR: Record<string, string> = { A: 'А', B: 'В', C: 'С', E: 'Е', H: 'Н', K: 'К', M: 'М', O: 'О', P: 'Р', T: 'Т', X: 'Х', Y: 'У', D: 'Д' };
/** Katta harf, Ё->Е, lotin o'xshash harflar -> kirill (smeta nomlari kirillda: «Цемент М400»). */
export const resursKalitSoz = (s: string) => s.toUpperCase().replace(/Ё/g, 'Е').replace(/[A-Z]/g, c => LATKIR[c] ?? c);
const ball = (nom: string | null, terms: readonly string[]) => {
  const n = resursKalitSoz(nom ?? '');
  return [...new Set(terms.map(resursKalitSoz))].filter(t => t && n.includes(t)).length;
};
/** Savol so'zlari shovqinli bo'lishi mumkin (ruscha savolda barcha so'z «resurs» bo'ladi): eng ko'p so'z mos kelganlar (kamida 1 ta). */
function engMos<T extends { nom: string | null }>(rows: readonly T[], terms: readonly string[]): T[] {
  let best = 0;
  const b = rows.map(r => { const x = ball(r.nom, terms); if (x > best) best = x; return x; });
  return best >= 1 ? rows.filter((_, i) => b[i] === best) : [];
}

export interface SezgirlikQator {
  kalit: string; nom: string | null; birlik: string | null; qoldiq_hajm: number; qoldiq_joriy: number; sezgirlik: number; taxminiy: boolean;
}
export type SezgirlikNatija =
  | { tur: 'bor'; foiz: number; qatorlar: SezgirlikQator[]; jami: number; taxminiyResurs: number; kesilgan: boolean }
  /** Resurs bor, lekin joriy narxi NOMA'LUM — sezgirlik hisoblanmaydi (0 EMAS). */
  | { tur: 'narx_nomalum'; foiz: number; resurslar: NarxNomalumResurs[] }
  /** Ro'yxatda yo'q: ro'yxat kesilgan bo'lishi mumkin (top-N) — «yo'q» deb aytilmaydi, «ma'lumot yo'q». */
  | { tur: 'royxatda_yoq'; foiz: number; kesilgan: boolean; malumJami: number; malumRoyxatda: number };

/** «X resurs foiz% oshsa»: qolgan hajm x JORIY narx x foiz/100 (ustamasiz, QQS siz). Hisob — resursSezgirlik (hisob.ts) orqali. */
export function sezgirlikHisobla(p: NarxDinamikaPaket, terms: readonly string[], foiz: number): SezgirlikNatija {
  const kesilgan = p.kesilgan.malum_jami > p.kesilgan.malum_royxatda || p.kesilgan.nomalum_jami > p.kesilgan.nomalum_royxatda;
  const topildi = engMos(p.resurslar.filter(r => r.qoldiq_hajm > 0), terms);
  if (topildi.length) {
    const qatorlar: SezgirlikQator[] = [];
    let jami = 0;
    for (const r of topildi) {
      const s = resursSezgirlik(r as NarxResursQatori, foiz);
      if (s === null) continue;
      qatorlar.push({ kalit: r.kalit, nom: r.nom, birlik: r.birlik, qoldiq_hajm: r.qoldiq_hajm, qoldiq_joriy: r.qoldiq_joriy, sezgirlik: s, taxminiy: r.taxminiy === true });
      jami += s;
    }
    if (qatorlar.length) {
      qatorlar.sort((a, b) => Math.abs(b.sezgirlik) - Math.abs(a.sezgirlik) || a.kalit.localeCompare(b.kalit));
      return { tur: 'bor', foiz, qatorlar, jami, taxminiyResurs: qatorlar.filter(q => q.taxminiy).length, kesilgan };
    }
  }
  const nomalum = engMos(p.nomalum_resurslar.filter(r => r.qoldiq_hajm > 0), terms);
  if (nomalum.length) return { tur: 'narx_nomalum', foiz, resurslar: nomalum };
  return { tur: 'royxatda_yoq', foiz, kesilgan, malumJami: p.kesilgan.malum_jami, malumRoyxatda: p.kesilgan.malum_royxatda };
}

/** Prognoz uchun bitta resursni topish: aniq bitta bo'lsa — o'sha; bir nechta — nomlar (so'rash uchun). */
export function resursTanla(p: NarxDinamikaPaket, terms: readonly string[]): { tur: 'bitta'; r: NarxResursQatori } | { tur: 'kop'; royxat: NarxResursQatori[] } | { tur: 'yoq' } {
  const m = engMos(p.resurslar, terms);
  if (m.length === 1) return { tur: 'bitta', r: m[0] };
  if (m.length > 1) return { tur: 'kop', royxat: m.slice(0, 8) };
  return { tur: 'yoq' };
}

/** «Narxi noma'lum resurslar»: qoldiq qiymati (baza narxda) bo'yicha kamayish; kesilgan bo'lsa jami son alohida. */
export function nomalumRoyxat(p: NarxDinamikaPaket, top = 10) {
  const r = p.nomalum_resurslar.filter(x => x.qoldiq_baza !== 0).sort((a, b) => Math.abs(b.qoldiq_baza) - Math.abs(a.qoldiq_baza) || a.kalit.localeCompare(b.kalit));
  return { qatorlar: r.slice(0, top), royxatda: p.nomalum_resurslar.length, jami: p.kesilgan.nomalum_jami, nomalumBaza: p.qoldiq.nomalum.baza };
}
