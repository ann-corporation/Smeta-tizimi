/**
 * og:image generatori (1200x630 PNG): `public/brand/qurai-gorizontal-rangli.svg` dagi QURAI belgisi va so'z belgisini
 * krem fonga chizadi. Tashqi paket kerak emas (faqat node:zlib; pwa-ikonka.mjs bilan bir xil yondashuv).
 * Ishga tushirish (frontend/ ichida): `node scripts/og-rasm.mjs`  ->  public/brand/qurai-og-1200x630.png
 *            tekshirish:      `node scripts/og-rasm.mjs --check`  (fayl mavjud, PNG, 1200x630)
 *
 * Manba — SVG ning o'zi: so'z belgisi konturlari (M L Q Z) ko'pburchakka aylantiriladi; belgi (U, R, oyoq, halqa) —
 * qalinligi 9 bo'lgan chiziq/yoy masofalari bilan chiziladi (SVG dagi geometriya bilan bir xil).
 */
import { deflateSync } from 'node:zlib';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ILDIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const SVG = join(ILDIZ, 'public', 'brand', 'qurai-gorizontal-rangli.svg');
const CHIQISH = join(ILDIZ, 'public', 'brand', 'qurai-og-1200x630.png');
const W = 1200, H = 630;

if (process.argv.includes('--check')) {
  const b = existsSync(CHIQISH) ? readFileSync(CHIQISH) : null;
  if (!b || b.subarray(1, 4).toString() !== 'PNG' || b.readUInt32BE(16) !== W || b.readUInt32BE(20) !== H) {
    console.error('og-rasm: qurai-og-1200x630.png yo\'q yoki 1200x630 emas. Ishga tushiring: node scripts/og-rasm.mjs');
    process.exit(1);
  }
  console.log('og-rasm: mos');
  process.exit(0);
}

const hex = (s) => [1, 3, 5].map((k) => parseInt(s.slice(k, k + 2), 16));
const FON = hex('#f5f4f0'), NAVY = hex('#14213D'), GOLD = hex('#B08D57');

/** SVG yo'li (M L Q Z, mutlaq) -> kontur ro'yxati (har biri nuqtalar massivi). */
function konturlar(d, dx = 0, dy = 0) {
  const tok = d.match(/[MLQZ]|-?\d*\.?\d+/g); const res = []; let cur = null; let x = 0, y = 0; let i = 0; let kom = '';
  const son = () => parseFloat(tok[i++]);
  while (i < tok.length) {
    if (/[MLQZ]/.test(tok[i])) kom = tok[i++];
    if (kom === 'M') { x = son(); y = son(); cur = [[x + dx, y + dy]]; res.push(cur); kom = 'L'; }
    else if (kom === 'L') { x = son(); y = son(); cur.push([x + dx, y + dy]); }
    else if (kom === 'Q') {
      const cx = son(), cy = son(), ex = son(), ey = son();
      for (let k = 1; k <= 8; k++) { const u = k / 8, v = 1 - u; cur.push([v * v * x + 2 * v * u * cx + u * u * ex + dx, v * v * y + 2 * v * u * cy + u * u * ey + dy]); }
      x = ex; y = ey;
    } else if (kom === 'Z') { /* yopiq */ }
    else throw new Error('Noma\'lum buyruq: ' + kom);
  }
  return res.map((p) => ({ p, x0: Math.min(...p.map((q) => q[0])), x1: Math.max(...p.map((q) => q[0])), y0: Math.min(...p.map((q) => q[1])), y1: Math.max(...p.map((q) => q[1])) }));
}

const svg = readFileSync(SVG, 'utf8');
const [, tx, ty] = svg.match(/<path transform="translate\(([\d.]+) ([\d.]+)\)" fill="#14213D" d="/);
const yozuvD = svg.match(/<path transform="translate\([\d.]+ [\d.]+\)" fill="#14213D" d="([^"]+)"/)[1];
const yozuv = konturlar(yozuvD, +tx, +ty);
const oltin = [...svg.matchAll(/<path transform="translate\((\d+(?:\.\d+)?) 0\)" d="([^"]+)"\/>/g)].flatMap((m) => konturlar(m[2], +tx + +m[1], +ty));
if (yozuv.length < 5 || oltin.length < 5) throw new Error('qurai-gorizontal-rangli.svg tuzilishi o\'zgargan');

const ichida = (k, px, py) => {
  if (px < k.x0 || px > k.x1 || py < k.y0 || py > k.y1) return false;
  let ich = false; const p = k.p;
  for (let a = 0, b = p.length - 1; a < p.length; b = a++) {
    const [xa, ya] = p[a], [xb, yb] = p[b];
    if ((ya > py) !== (yb > py) && px < ((xb - xa) * (py - ya)) / (yb - ya) + xa) ich = !ich;
  }
  return ich;
};
const toq = (ks, px, py) => ks.reduce((n, k) => n + (ichida(k, px, py) ? 1 : 0), 0) % 2 === 1;

const segMasofa = (px, py, ax, ay, bx, by) => {
  const vx = bx - ax, vy = by - ay; const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy)));
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
};
const YARIM = 4.5;
const navyBelgi = (x, y) =>
  segMasofa(x, y, -26, -34, -26, 12) <= YARIM || segMasofa(x, y, 4, -34, 4, 12) <= YARIM
  || (y >= 12 && Math.abs(Math.hypot(x + 11, y - 12) - 15) <= YARIM)                       // U tubi
  || segMasofa(x, y, 4, -34, 18, -34) <= YARIM || segMasofa(x, y, 4, -6, 18, -6) <= YARIM
  || (x >= 18 && Math.abs(Math.hypot(x - 18, y + 20) - 14) <= YARIM)                       // R qorni
  || segMasofa(x, y, 13, -6, 41.94, 37.11) <= YARIM;                                       // R oyog'i
const oltinBelgi = (x, y) => Math.abs(Math.hypot(x, y) - 56) <= YARIM || segMasofa(x, y, 41.94, 37.11, 60, 64) <= YARIM;

const VB = { x: -66.89, y: -65.5, w: 577.01, h: 137.01 };
const K = 1.7; const OX = (W - VB.w * K) / 2; const OY = (H - VB.h * K) / 2 - 20;
const SS = 3;
const buf = Buffer.alloc(W * H * 4);
const lx0 = Math.floor(OX) - 2, lx1 = Math.ceil(OX + VB.w * K) + 2, ly0 = Math.floor(OY) - 2, ly1 = Math.ceil(OY + VB.h * K) + 2;
const gy0 = Math.round(H - 150), gy1 = gy0 + 6; // pastki oltin chiziq
for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
  let r = 0, g = 0, b = 0;
  const logoZona = px >= lx0 && px <= lx1 && py >= ly0 && py <= ly1;
  const chiziq = py >= gy0 && py < gy1 && px >= OX && px <= OX + VB.w * K;
  if (!logoZona) {
    [r, g, b] = chiziq ? GOLD : FON;
  } else {
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const ux = (px + (sx + 0.5) / SS - OX) / K + VB.x, uy = (py + (sy + 0.5) / SS - OY) / K + VB.y;
      const c = oltinBelgi(ux, uy) || oltin.some((k) => ichida(k, ux, uy)) ? GOLD : navyBelgi(ux, uy) || toq(yozuv, ux, uy) ? NAVY : FON;
      r += c[0]; g += c[1]; b += c[2];
    }
    r = Math.round(r / (SS * SS)); g = Math.round(g / (SS * SS)); b = Math.round(b / (SS * SS));
  }
  const o = (py * W + px) * 4; buf[o] = r; buf[o + 1] = g; buf[o + 2] = b; buf[o + 3] = 255;
}

const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc = (bb) => { let c = 0xffffffff; for (const v of bb) c = CRC[(c ^ v) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const bolak = (tur, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(tur, 'ascii'), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 6;
const raw = Buffer.alloc((W * 4 + 1) * H);
for (let y = 0; y < H; y++) { raw[y * (W * 4 + 1)] = 0; buf.copy(raw, y * (W * 4 + 1) + 1, y * W * 4, (y + 1) * W * 4); }
writeFileSync(CHIQISH, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bolak('IHDR', ihdr), bolak('IDAT', deflateSync(raw, { level: 9 })), bolak('IEND', Buffer.alloc(0))]));
console.log('og-rasm yozildi:', CHIQISH);
