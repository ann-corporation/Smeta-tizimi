/**
 * Chizmadagi jadval chiziqlari + matn -> kataklar. PDF (vektor chiziqlar) va DXF (LINE, POLYLINE) uchun bitta: katak chegarasi chiziqdan olinadi,
 * shuning uchun bir necha satrli nom yoki bir necha qatorga cho'zilgan xona raqami taxminsiz o'z joyida qoladi.
 */
import type { MatnBo } from '../loyiha-smeta/jadval';
import type { Chiziq } from '../loyiha-smeta/pdf-oqish';
import type { JKatak } from './loyiha-jadval';

type Oq = { p: number; a: number; b: number };

/** Bir o'qdagi kesmalar: juda yaqinlari bitta chiziq (qalin chiziq ikki qirrasi bilan keladi), ustma-ustlari ulanadi. */
function yig(l: Oq[], tol: number): Oq[] {
  const out: Oq[] = [];
  let guruh: Oq[] = [];
  const yop = () => {
    if (!guruh.length) return;
    const p = guruh.reduce((s, x) => s + x.p, 0) / guruh.length;
    let j: Oq | null = null;
    for (const x of guruh.sort((a, b) => a.a - b.a)) { if (j && x.a <= j.b + tol) j.b = Math.max(j.b, x.b); else { j = { p, a: x.a, b: x.b }; out.push(j); } }
    guruh = [];
  };
  for (const x of l.sort((a, b) => a.p - b.p)) { if (guruh.length && x.p - guruh[0].p > tol) yop(); guruh.push(x); }
  yop();
  return out;
}

const orliq = (l: readonly number[], v: number): number => { let a = 0, b = l.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (l[m] <= v) a = m; else b = m - 1; } return a; };
const MAX_KATAK = 60_000;

/** Bitta sahifadagi `hudud` ichida chiziqlardan kataklar. Bir-biriga tegmagan jadvallar alohida to'r bo'ladi. */
export function chiziqKataklari(items: readonly MatnBo[], chiziqlar: readonly Chiziq[], tol = 1.5): JKatak[] {
  const h: Oq[] = [], v: Oq[] = [];
  for (const c of chiziqlar) {
    const dx = Math.abs(c.x1 - c.x0), dy = Math.abs(c.y1 - c.y0);
    if (dy <= tol / 2 && dx > tol * 2) h.push({ p: (c.y0 + c.y1) / 2, a: Math.min(c.x0, c.x1), b: Math.max(c.x0, c.x1) });
    else if (dx <= tol / 2 && dy > tol * 2) v.push({ p: (c.x0 + c.x1) / 2, a: Math.min(c.y0, c.y1), b: Math.max(c.y0, c.y1) });
  }
  const H = yig(h, tol), V = yig(v, tol);
  // Bog'langan bo'laklar: kesishgan (yoki tekkan) gorizontal va vertikal chiziqlar.
  const ota = [...H, ...V].map((_, i) => i), top = (i: number): number => { while (ota[i] !== i) { ota[i] = ota[ota[i]]; i = ota[i]; } return i; };
  const vx = V.map((x, i) => ({ x, i })).sort((a, b) => a.x.p - b.x.p), xlar = vx.map(z => z.x.p);
  H.forEach((a, i) => { if (!xlar.length) return; for (let j = Math.max(0, orliq(xlar, a.a - tol) - 1); j < vx.length && vx[j].x.p <= a.b + tol; j++) { const b = vx[j].x; if (b.p >= a.a - tol && a.p >= b.a - tol && a.p <= b.b + tol) ota[top(i)] = top(H.length + vx[j].i); } });
  const bolak = new Map<number, { H: Oq[]; V: Oq[] }>();
  H.forEach((a, i) => { const k = top(i), b = bolak.get(k) ?? { H: [], V: [] }; b.H.push(a); bolak.set(k, b); });
  V.forEach((a, i) => { const k = top(H.length + i), b = bolak.get(k); if (b) b.V.push(a); });
  const out: JKatak[] = [];
  for (const b of bolak.values()) if (b.H.length >= 2 && b.V.length >= 3) out.push(...tor(items, b.H, b.V, tol));
  return out;
}

function tor(items: readonly MatnBo[], H: readonly Oq[], V: readonly Oq[], tol: number): JKatak[] {
  const ys = [...new Set(H.map(x => x.p))].sort((a, b) => a - b), xs = [...new Set(V.map(x => x.p))].sort((a, b) => a - b), nx = xs.length - 1, ny = ys.length - 1;
  if (nx < 2 || ny < 1 || nx * ny > MAX_KATAK) return [];
  const chapda = new Set<number>(), tepada = new Set<number>(), k = (r: number, c: number) => r * (nx + 1) + c;
  for (const v of V) { const c = xs.indexOf(v.p); for (let r = 0; r < ny; r++) { const m = (ys[r] + ys[r + 1]) / 2; if (m > v.a && m < v.b) chapda.add(k(r, c)); } }
  for (const x of H) { const r = ys.indexOf(x.p); for (let c = 0; c < nx; c++) { const m = (xs[c] + xs[c + 1]) / 2; if (m > x.a && m < x.b) tepada.add(k(r, c)); } }
  // Chizig'i yo'q qo'shnilar bitta katak.
  const egasi = new Int32Array(ny * nx).fill(-1), qutilar: Array<{ r0: number; r1: number; c0: number; c1: number; n: number; tashqi: boolean }> = [];
  for (let i = 0; i < ny * nx; i++) {
    if (egasi[i] >= 0) continue;
    const q = { r0: ny, r1: 0, c0: nx, c1: 0, n: 0, tashqi: false }, id = qutilar.push(q) - 1, nav = [i]; egasi[i] = id;
    while (nav.length) {
      const x = nav.pop()!, r = Math.floor(x / nx), c = x % nx;
      q.r0 = Math.min(q.r0, r); q.r1 = Math.max(q.r1, r); q.c0 = Math.min(q.c0, c); q.c1 = Math.max(q.c1, c); q.n++;
      const yur = (nr: number, nc: number, devor: boolean) => { if (devor) return; if (nr < 0 || nc < 0 || nr >= ny || nc >= nx) { q.tashqi = true; return; } const z = nr * nx + nc; if (egasi[z] < 0) { egasi[z] = id; nav.push(z); } };
      yur(r, c - 1, chapda.has(k(r, c))); yur(r, c + 1, chapda.has(k(r, c + 1))); yur(r - 1, c, tepada.has(k(r, c))); yur(r + 1, c, tepada.has(k(r + 1, c)));
    }
  }
  const matn = new Map<number, MatnBo[]>();
  for (const it of items) {
    // Uzun yozuv katakdan chiqib ketgan bo'lsa ham boshi o'z katagida.
    const x = it.tik ? it.x - it.h / 2 : it.x + Math.min(it.w / 2, it.h * 1.5), y = it.tik ? it.y + it.h - it.w / 2 : it.y + it.h / 2;
    if (!it.s.trim() || x < xs[0] || x > xs[nx] || y < ys[0] || y > ys[ny]) continue;
    const id = egasi[Math.min(orliq(ys, y), ny - 1) * nx + Math.min(orliq(xs, x), nx - 1)];
    matn.set(id, [...(matn.get(id) ?? []), it]);
  }
  // To'g'ri to'rtburchak bo'lmagan yoki tashqariga ochiq soha — katak emas.
  return qutilar.flatMap((q, id): JKatak[] => (q.tashqi || q.n !== (q.r1 - q.r0 + 1) * (q.c1 - q.c0 + 1) ? [] : [{ x0: xs[q.c0], x1: xs[q.c1 + 1], y0: ys[q.r0], y1: ys[q.r1 + 1], matn: satrlar(matn.get(id) ?? [], tol), qator: q.r0 + 1 }]));
}

/** Katak ichidagi bo'laklar satr-satr; bir satrdagilar bo'shlig'i bilan ulanadi, ko'tarilgan daraja («м» + «2») o'z so'ziga qo'shiladi. */
function satrlar(bo: readonly MatnBo[], tol: number): string {
  const s: MatnBo[][] = [];
  for (const it of [...bo].sort((a, b) => (a.y + a.h) - (b.y + b.h) || a.x - b.x)) {
    const g = s.at(-1), asos = it.y + it.h;
    if (g && Math.abs(asos - (g[0].y + g[0].h)) <= Math.max(tol, Math.min(it.h, g[0].h) * 0.5)) g.push(it); else s.push([it]);
  }
  return s.map(g => { let m = '', x1 = 0; for (const b of g.sort((a, c) => a.x - c.x)) { m += (m && b.x - x1 > b.h * 0.12 ? ' ' : '') + b.s.trim(); x1 = b.x + b.w; } return m; }).join('\n').replace(/([мm])\n([23])(?=\n|$)/gu, '$1$2');
}
