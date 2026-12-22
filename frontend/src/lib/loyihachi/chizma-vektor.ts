/**
 * Chizma vektor nuqtalari (snap uchun): pdf.js operator ro'yxatidan chiziq/to'rtburchak/egri uchlarini ajratadi.
 * Sof mantiq: pdf.js ga bog'lanmaydi (OPS va DrawOPS tashqaridan beriladi) — shuning uchun testlanadi.
 * Skaner (rasm) sahifada vektor yo'q → bo'sh ro'yxat; UI «snap o'chiq» deb aytadi.
 */
import type { Nuqta } from './chizma-olchov';

export type Matritsa = readonly [number, number, number, number, number, number];
export type OpsNomlari = { save: number; restore: number; transform: number; constructPath: number; paintFormXObjectBegin: number; paintFormXObjectEnd: number };
export type DrawNomlari = { moveTo: number; lineTo: number; curveTo: number; closePath: number };

/** a ∘ b: avval b, keyin a (PDF CTM tartibi: CTM' = M × CTM). */
export function matritsaKop(a: Matritsa, b: Matritsa): Matritsa {
  return [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
}
const qol = (m: Matritsa, x: number, y: number): Nuqta => ({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] });

export const MAKS_NUQTA = 150_000;

/**
 * @param fnArray/argsArray `page.getOperatorList()` natijasi
 * @param viewport `viewport.transform` (scale 1, sahifa burilishi bilan) — nuqtalar sahifa koordinatasiga o'tadi
 */
export function vektorNuqtalar(fnArray: ArrayLike<number>, argsArray: ArrayLike<unknown>, ops: OpsNomlari, draw: DrawNomlari, viewport: Matritsa): Nuqta[] {
  const out: Nuqta[] = [];
  const korilgan = new Set<string>();
  let ctm: Matritsa = viewport;
  const stek: Matritsa[] = [];
  const qosh = (x: number, y: number) => {
    const p = qol(ctm, x, y);
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
    const k = `${Math.round(p.x * 100)}:${Math.round(p.y * 100)}`;
    if (korilgan.has(k)) return;
    korilgan.add(k); out.push(p);
  };
  for (let i = 0; i < fnArray.length && out.length < MAKS_NUQTA; i++) {
    const fn = fnArray[i], args = argsArray[i] as unknown[] | null | undefined;
    if (fn === ops.save) stek.push(ctm);
    else if (fn === ops.restore) { const m = stek.pop(); if (m) ctm = m; }
    else if (fn === ops.transform && args && args.length >= 6) ctm = matritsaKop(ctm, args.slice(0, 6) as unknown as Matritsa);
    else if (fn === ops.paintFormXObjectBegin) {
      stek.push(ctm);
      const m = args?.[0];
      if (Array.isArray(m) && m.length >= 6) ctm = matritsaKop(ctm, m.slice(0, 6) as unknown as Matritsa);
    } else if (fn === ops.paintFormXObjectEnd) { const m = stek.pop(); if (m) ctm = m; }
    else if (fn === ops.constructPath && args) {
      const data = args[1] as ArrayLike<unknown> | undefined;
      const yol = data?.[0] as ArrayLike<number> | undefined;
      if (!yol || typeof yol.length !== 'number') continue;
      for (let j = 0; j < yol.length;) {
        const c = yol[j++];
        if (c === draw.moveTo || c === draw.lineTo) { qosh(yol[j], yol[j + 1]); j += 2; }
        else if (c === draw.curveTo) { qosh(yol[j + 4], yol[j + 5]); j += 6; }   // egri: faqat oxirgi uch
        else if (c === draw.closePath) { /* yangi nuqta yo'q */ }
        else break; // noma'lum format — to'xtaymiz, noto'g'ri nuqta bermaymiz
      }
    }
  }
  return out;
}

/** Tez qidiruv: kataklarga bo'lingan indeks. */
export class NuqtaIndeksi {
  private readonly katak: number;
  private readonly m = new Map<string, Nuqta[]>();
  readonly soni: number;
  constructor(nuqtalar: readonly Nuqta[], katak = 24) {
    this.katak = katak; this.soni = nuqtalar.length;
    for (const p of nuqtalar) {
      const k = `${Math.floor(p.x / katak)}:${Math.floor(p.y / katak)}`;
      const l = this.m.get(k); if (l) l.push(p); else this.m.set(k, [p]);
    }
  }
  /** `radius` ichidagi eng yaqin nuqta (sahifa birligida) yoki null. */
  eng(p: Nuqta, radius: number): Nuqta | null {
    const cx = Math.floor(p.x / this.katak), cy = Math.floor(p.y / this.katak), n = Math.ceil(radius / this.katak);
    let eng: Nuqta | null = null, d2 = radius * radius;
    for (let x = cx - n; x <= cx + n; x++) for (let y = cy - n; y <= cy + n; y++) {
      for (const q of this.m.get(`${x}:${y}`) ?? []) {
        const d = (q.x - p.x) ** 2 + (q.y - p.y) ** 2;
        if (d <= d2) { d2 = d; eng = q; }
      }
    }
    return eng;
  }
}
