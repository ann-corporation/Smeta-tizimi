/**
 * PDF shrifti generatori: Liberation Sans 2.1.5 (SIL OFL 1.1) → kichraytirilgan «QURAI Sans» → shriftlar.generated.ts.
 *
 *   node scripts/shrift-qism.mjs <Liberation 2.1.5 TTF papkasi>
 *
 * Nima qilinadi (boshqa hech narsa): 1) faqat kerakli belgilar qoladi — pdfjs-dist dagi eski LiberationSans (1.07.4) qamragan
 * hammasi + to'liq kirill U+0400–04FF + ʻ ʼ; 2) ekran hinting i olib tashlanadi (PDF ga kerak emas); 3) kerakmas jadvallar
 * (GSUB, GPOS, kern …) tashlanadi; 4) OFL «Reserved Font Name» sharti uchun nomi o'zgartiriladi. Glif shakllari va eni o'zgarmaydi.
 * Sabab: Cloudflare Pages Functions paketi 3 MiB (gzip) bilan cheklangan.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const manba = process.argv[2];
if (!manba) throw new Error('Liberation 2.1.5 TTF papkasi berilmadi');
const ildiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const chiqish = join(ildiz, 'src/lib/hujjat-pdf');
const NOM = 'QURAI Sans';

function jadvallar(b) {
  const t = {};
  for (let i = 0; i < b.readUInt16BE(4); i++) {
    const o = 12 + i * 16, off = b.readUInt32BE(o + 8);
    t[b.toString('latin1', o, o + 4)] = b.subarray(off, off + b.readUInt32BE(o + 12));
  }
  return t;
}

/** (3,1) format 4: kod nuqtasi → glif. */
function cmapOqi(c) {
  const map = new Map();
  for (let i = 0; i < c.readUInt16BE(2); i++) {
    const s = c.readUInt32BE(8 + i * 8);
    if (c.readUInt16BE(4 + i * 8) !== 3 || c.readUInt16BE(s) !== 4) continue;
    const sx = c.readUInt16BE(s + 6);
    for (let k = 0; k < sx / 2; k++) {
      const end = c.readUInt16BE(s + 14 + k * 2), start = c.readUInt16BE(s + 16 + sx + k * 2);
      const delta = c.readInt16BE(s + 16 + sx * 2 + k * 2), roA = s + 16 + sx * 3 + k * 2, ro = c.readUInt16BE(roA);
      for (let u = start; u <= end && u < 0xffff; u++) {
        let g = ro ? c.readUInt16BE(roA + ro + (u - start) * 2) : u;
        if (!ro || g) g = (g + delta) & 0xffff;
        if (g) map.set(u, g);
      }
    }
  }
  return map;
}

/** Glifdan hinting buyruqlari olinadi; murakkab glif bo'lsa tarkib gliflari ham qaytariladi. */
function glifTozala(g) {
  if (!g.length) return { g, tarkib: [] };
  const kontur = g.readInt16BE(0);
  if (kontur >= 0) {
    const i = 10 + kontur * 2, n = g.readUInt16BE(i);
    // nuqtalar oxirida to'ldirgich baytlar qolishi mumkin — zarari yo'q
    return { g: Buffer.concat([g.subarray(0, i), Buffer.alloc(2), g.subarray(i + 2 + n)]), tarkib: [] };
  }
  const out = Buffer.from(g), tarkib = [];
  let o = 10, flags;
  do {
    flags = out.readUInt16BE(o);
    out.writeUInt16BE(flags & ~0x100, o);
    tarkib.push(out.readUInt16BE(o + 2));
    o += 4 + (flags & 1 ? 4 : 2) + (flags & 8 ? 2 : flags & 64 ? 4 : flags & 128 ? 8 : 0);
  } while (flags & 32);
  return { g: out.subarray(0, o), tarkib };
}

function cmapYoz(map) {
  const seg = [];
  for (const [u, g] of [...map].sort((a, b) => a[0] - b[0])) {
    const s = seg.at(-1);
    if (s && u === s.end + 1 && g - u === s.delta) s.end = u; else seg.push({ start: u, end: u, delta: g - u });
  }
  seg.push({ start: 0xffff, end: 0xffff, delta: 1 });
  const n = seg.length, len = 16 + n * 8, c = Buffer.alloc(12 + len);
  c.writeUInt16BE(1, 2); c.writeUInt16BE(3, 4); c.writeUInt16BE(1, 6); c.writeUInt32BE(12, 8);
  const p = 2 ** Math.floor(Math.log2(n));
  [4, len, 0, n * 2, p * 2, Math.log2(p), (n - p) * 2].forEach((v, i) => c.writeUInt16BE(v, 12 + i * 2));
  seg.forEach((s, i) => {
    c.writeUInt16BE(s.end, 26 + i * 2);
    c.writeUInt16BE(s.start, 28 + n * 2 + i * 2);
    c.writeUInt16BE((s.delta + 0x10000) & 0xffff, 28 + n * 4 + i * 2);
  });
  return c;
}

/** name jadvali: asl mualliflik va litsenziya yozuvlari saqlanadi, nom almashtiriladi. */
function nameOqi(t) {
  const out = {}, asos = t.readUInt16BE(4);
  for (let i = 0; i < t.readUInt16BE(2); i++) {
    const o = 6 + i * 12;
    if (t.readUInt16BE(o) !== 3) continue;
    const s = Buffer.from(t.subarray(asos + t.readUInt16BE(o + 10), asos + t.readUInt16BE(o + 10) + t.readUInt16BE(o + 8)));
    out[t.readUInt16BE(o + 6)] = s.swap16().toString('utf16le');
  }
  return out;
}

function nameYoz(yozuv) {
  const e = Object.entries(yozuv), matn = e.map(([, v]) => Buffer.from(v, 'utf16le').swap16());
  const t = Buffer.alloc(6 + e.length * 12);
  t.writeUInt16BE(e.length, 2); t.writeUInt16BE(t.length, 4);
  let off = 0;
  e.forEach(([id], i) => {
    [3, 1, 0x409, Number(id), matn[i].length, off].forEach((v, k) => t.writeUInt16BE(v, 6 + i * 12 + k * 2));
    off += matn[i].length;
  });
  return Buffer.concat([t, ...matn]);
}

const toldir = (b) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)]);
const yigindi = (b) => { const p = toldir(b); let s = 0; for (let i = 0; i < p.length; i += 4) s = (s + p.readUInt32BE(i)) >>> 0; return s; };

function sfntYoz(t) {
  const teg = Object.keys(t).sort(), n = teg.length, p = 2 ** Math.floor(Math.log2(n));
  const bosh = Buffer.alloc(12 + n * 16);
  bosh.writeUInt32BE(0x00010000, 0);
  [n, p * 16, Math.log2(p), (n - p) * 16].forEach((v, i) => bosh.writeUInt16BE(v, 4 + i * 2));
  let off = bosh.length, headOff = 0;
  const tana = teg.map((k, i) => {
    const o = 12 + i * 16, b = toldir(t[k]);
    bosh.write(k, o, 'latin1'); bosh.writeUInt32BE(yigindi(t[k]), o + 4); bosh.writeUInt32BE(off, o + 8); bosh.writeUInt32BE(t[k].length, o + 12);
    if (k === 'head') headOff = off;
    off += b.length;
    return b;
  });
  const f = Buffer.concat([bosh, ...tana]);
  f.writeUInt32BE((0xb1b0afba - yigindi(f)) >>> 0, headOff + 8);
  return f;
}

function qismla(uslub) {
  const asl = readFileSync(join(manba, `LiberationSans-${uslub}.ttf`));
  const t = jadvallar(asl), eski = jadvallar(readFileSync(join(ildiz, `node_modules/pdfjs-dist/standard_fonts/LiberationSans-${uslub}.ttf`)));
  const nomlar = nameOqi(t.name);
  if (!/2\.1\.5/.test(nomlar[5] ?? '')) throw new Error(`2.1.5 kutilgan edi: ${nomlar[5]}`);
  const map = cmapOqi(t.cmap);
  const kerak = new Set([...cmapOqi(eski.cmap).keys(), 0x2bb, 0x2bc]);
  for (let u = 0x400; u <= 0x4ff; u++) kerak.add(u);
  const yangiMap = new Map([...map].filter(([u]) => kerak.has(u)));

  const uzun = t.head.readInt16BE(50) === 1, soni = t.maxp.readUInt16BE(4);
  const joy = (i) => (uzun ? t.loca.readUInt32BE(i * 4) : t.loca.readUInt16BE(i * 2) * 2);
  const gliflar = new Map(), navbat = [0, ...yangiMap.values()];
  while (navbat.length) {
    const i = navbat.pop();
    if (gliflar.has(i) || i >= soni) continue;
    const r = glifTozala(t.glyf.subarray(joy(i), joy(i + 1)));
    gliflar.set(i, toldir(r.g)); navbat.push(...r.tarkib);
  }
  // Glif raqamlari saqlanadi (bo'shlari nol uzunlikda): tarkibli gliflarni qayta raqamlash shart emas.
  const n = Math.max(...gliflar.keys()) + 1;
  const loca = Buffer.alloc((n + 1) * 4), hmtx = Buffer.alloc(n * 4), hm = t.hhea.readUInt16BE(34);
  const bolak = [];
  let off = 0;
  for (let i = 0; i < n; i++) {
    loca.writeUInt32BE(off, i * 4);
    const g = gliflar.get(i);
    if (!g) continue;
    bolak.push(g); off += g.length;
    hmtx.writeUInt16BE(t.hmtx.readUInt16BE(Math.min(i, hm - 1) * 4), i * 4);
    hmtx.writeInt16BE(t.hmtx.readInt16BE(i < hm ? i * 4 + 2 : hm * 4 + (i - hm) * 2), i * 4 + 2);
  }
  loca.writeUInt32BE(off, n * 4);

  const head = Buffer.from(t.head); head.writeUInt32BE(0, 8); head.writeInt16BE(1, 50);
  const hhea = Buffer.from(t.hhea); hhea.writeUInt16BE(n, 34);
  const maxp = Buffer.from(t.maxp); maxp.writeUInt16BE(n, 4); maxp.writeUInt16BE(0, 26);
  const post = Buffer.from(t.post.subarray(0, 32)); post.writeUInt32BE(0x00030000, 0);
  const ps = `QURAISans-${uslub}`, uslubNomi = nomlar[2];
  const name = nameYoz({
    0: nomlar[0], 1: NOM, 2: uslubNomi, 3: `${ps}; subset of 2.1.5`, 4: `${NOM} ${uslubNomi}`, 5: 'Version 2.1.5; subset', 6: ps,
    ...(nomlar[13] ? { 13: nomlar[13] } : {}), ...(nomlar[14] ? { 14: nomlar[14] } : {}),
  });
  const shrift = sfntYoz({ 'OS/2': t['OS/2'], cmap: cmapYoz(yangiMap), glyf: Buffer.concat(bolak), head, hhea, hmtx, loca, maxp, name, post });
  return { shrift, sha: createHash('sha256').update(asl).digest('hex'), mualliflik: nomlar[0], belgi: yangiMap.size };
}

const natija = [['NORMAL', 'Regular'], ['BOLD', 'Bold'], ['ITALIC', 'Italic'], ['BOLDITALIC', 'BoldItalic']].map(([k, u]) => [k, u, qismla(u)]);
writeFileSync(join(chiqish, 'shriftlar.generated.ts'), `/**
 * «${NOM}» — Liberation Sans 2.1.5 (SIL OFL 1.1) ning kichraytirilgan, nomi o'zgartirilgan nusxasi: 4 uslub, base64.
 * Manba, o'zgarishlar va litsenziya: LICENSE_LIBERATION_OFL.txt. Generatsiya: scripts/shrift-qism.mjs (qo'lda tahrirlanmaydi).
 * PDF dvigateli (hujjat-pdf) serverda ham, brauzerda ham BIR XIL shriftni ishlatadi.
 */
${natija.map(([k, , r]) => `export const SHRIFT_${k} = '${r.shrift.toString('base64')}';`).join('\n')}
`);

const ofl = readFileSync(join(ildiz, '../android-native/shared/src/main/resources/uz/anncorp/smeta/core/pdf/LICENSE_NOTO.txt'), 'utf8')
  .replace(/\r\n/g, '\n');
writeFileSync(join(chiqish, 'LICENSE_LIBERATION_OFL.txt'), `${NOM} (shriftlar.generated.ts)

Manba: Liberation Sans 2.1.5, LibreOffice bilan keladigan o'zgartirilmagan TTF lar. SHA-256:
${natija.map(([, u, r]) => `  LiberationSans-${u}.ttf  ${r.sha}`).join('\n')}

O'zgarishlar (scripts/shrift-qism.mjs): belgilar to'plami qisqartirildi, hinting va joylashtirish jadvallari olib tashlandi,
OFL «Reserved Font Name» sharti uchun nomi «${NOM}» ga almashtirildi. Glif shakllari va enlari o'zgarmagan.

${natija[0][2].mualliflik}
Liberation — Red Hat, Inc. savdo belgisi.

This Font Software is licensed under the SIL Open Font License, Version 1.1.

${ofl.slice(ofl.indexOf('This license is copied below'))}`);
for (const [k, , r] of natija) console.log(k, r.shrift.length, 'bayt,', r.belgi, 'belgi');
