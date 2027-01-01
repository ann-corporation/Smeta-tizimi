/**
 * pdf-oqish.ts — BRAUZERDA pdf.js bilan matn qatlamini koordinatalari bilan o'qish va manba sahifasini (qizil ramka bilan) chizish.
 * Server PDF kutubxonasi YO'Q. pdf.js faqat dinamik import (asosiy bundlega kirmaydi). Qoida o'qiy olmagan sahifalar `tahlil.ts` da «AI bilan o'qish»ga taklif qilinadi.
 */
import type { MatnBo } from './jadval';

export type Chiziq = { x0: number; y0: number; x1: number; y1: number };
export type PdfMatn = { items: MatnBo[]; sahifalar: number; balandliklar: Record<number, number>; sha256: string; /** Jadval chiziqlari: faqat `chiziqKerak` tanlagan sahifalarda. */ chiziqlar: Record<number, Chiziq[]> };

type Matritsa = readonly [number, number, number, number, number, number];
const kop = (a: Matritsa, b: readonly number[]): Matritsa => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
/** pdf.js amallaridan to'g'ri chiziqlar (jadval to'ri). `ops` — kutubxonaning OPS lug'ati, `bosh` — sahifani y pastga o'sadigan koordinataga o'tkazuvchi matritsa. */
export function chiziqlarniOl(royxat: { fnArray: readonly number[]; argsArray: readonly unknown[] }, ops: Record<string, number>, bosh: Matritsa): Chiziq[] {
  let m = bosh; const nav: Matritsa[] = [], out: Chiziq[] = [];
  royxat.fnArray.forEach((fn, i) => {
    const a = royxat.argsArray[i] as unknown[];
    if (fn === ops.save) nav.push(m);
    else if (fn === ops.restore) m = nav.pop() ?? bosh;
    else if (fn === ops.transform) m = kop(m, a as number[]);
    else if (fn === ops.paintFormXObjectBegin) { nav.push(m); if (a?.[0]) m = kop(m, a[0] as number[]); }
    else if (fn === ops.paintFormXObjectEnd) m = nav.pop() ?? bosh;
    else if (fn === ops.constructPath && a[0] !== ops.endPath) {
      const d = (a[1] as Array<ArrayLike<number> | null>)?.[0];
      if (!d) return;
      const nuqta = (x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
      let p: [number, number] | null = null, b: [number, number] | null = null;
      const chiz = (q: [number, number]) => { if (p && (Math.abs(p[0] - q[0]) < 1 || Math.abs(p[1] - q[1]) < 1)) out.push({ x0: p[0], y0: p[1], x1: q[0], y1: q[1] }); p = q; };
      for (let j = 0; j < d.length;) {
        const o = d[j++];
        if (o === 0) { p = b = nuqta(d[j], d[j + 1]); j += 2; } else if (o === 1) { chiz(nuqta(d[j], d[j + 1])); j += 2; } else if (o === 2) { p = nuqta(d[j + 4], d[j + 5]); j += 6; } else if (o === 3) { if (b) chiz(b); } else break;
      }
    }
  });
  return out;
}

export async function sha256Hex(data: ArrayBuffer): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', new Uint8Array(data) as BufferSource);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function pdfjs() {
  const lib = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  lib.GlobalWorkerOptions.workerSrc = worker.default;
  return lib;
}

/** Barcha sahifalarning matn elementlari: y yuqoridan pastga o'sadi (tahlil.ts shunga mo'ljallangan). */
export async function pdfdanMatn(fayl: ArrayBuffer, progress?: (sahifa: number, jami: number) => void, chiziqKerak?: (items: readonly MatnBo[]) => boolean): Promise<PdfMatn> {
  const lib = await pdfjs();
  const doc = await lib.getDocument({ data: new Uint8Array(fayl.slice(0)) }).promise;
  const items: MatnBo[] = []; const balandliklar: Record<number, number> = {}; const chiziqlar: Record<number, Chiziq[]> = {};
  try {
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const vp = page.getViewport({ scale: 1 }), vt = vp.transform as unknown as Matritsa, boshi = items.length;
      balandliklar[i] = vp.height;
      const tc = await page.getTextContent();
      for (const it of tc.items) {
        if (!('str' in it) || !it.str.trim()) continue;
        // Burilgan varaq (Rotate 90) ham ko'rinadigan holatida o'qiladi: matn o'qi varaq matritsasidan o'tadi.
        const f = it.transform as number[], k = kop(vt, f), h = it.height || Math.abs(f[3]) || Math.hypot(f[2], f[3]);
        items.push({ s: it.str, x: k[4], y: k[5] - (it.height || 0), w: it.width, h, sahifa: i, ...(Math.abs(k[1]) > Math.abs(k[0]) * 2 ? { tik: true as const } : {}) });
      }
      if (chiziqKerak?.(items.slice(boshi))) chiziqlar[i] = chiziqlarniOl(await page.getOperatorList(), lib.OPS as unknown as Record<string, number>, vt);
      progress?.(i, doc.numPages);
      page.cleanup();
    }
  } finally { await doc.destroy(); }
  return { items, sahifalar: Object.keys(balandliklar).length, balandliklar, chiziqlar, sha256: await sha256Hex(fayl) };
}

/** Manba ko'rinishi: sahifani chizadi va qatorning qutisini qizil ramka bilan belgilaydi. Qaytadi: data URL (JPEG). */
export async function manbaKorinishi(fayl: ArrayBuffer, sahifa: number, quti: { x0: number; y0: number; x1: number; y1: number }, kenglikPx = 900): Promise<string> {
  const lib = await pdfjs();
  const doc = await lib.getDocument({ data: new Uint8Array(fayl.slice(0)) }).promise;
  try {
    const page = await doc.getPage(sahifa);
    const v1 = page.getViewport({ scale: 1 });
    const scale = kenglikPx / v1.width;
    const vp = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(vp.width); canvas.height = Math.round(vp.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('CANVAS_YOQ');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
    ctx.strokeStyle = '#e11d48'; ctx.lineWidth = 3;
    const pad = 3;
    ctx.strokeRect(quti.x0 * scale - pad, quti.y0 * scale - pad, (quti.x1 - quti.x0) * scale + pad * 2, (quti.y1 - quti.y0) * scale + pad * 2);
    return canvas.toDataURL('image/jpeg', 0.85);
  } finally { await doc.destroy(); }
}
