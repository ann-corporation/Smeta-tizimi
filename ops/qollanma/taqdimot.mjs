#!/usr/bin/env node
// "QURAI qo'llanma - taqdimot" PDF: FAQAT haqiqiy skrinshotlardan (frontend/public/qollanma/**.png), har qadam = 1 slayd, qisqa uz sarlavha.
//   node ops/qollanma/taqdimot.mjs            -> ops/qollanma/chiqish/QURAI-qollanma-taqdimot.pdf   (HTML ham shu yerda)
// Mobil (-mobil.png) suratlar ham o'z slaydiga tushadi (kichik, markazda). chiqish/ gitignore da (katta bo'lishi mumkin).
import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { playwright, sozlama, CHIQISH, PAPKA } from './lib.mjs';
import { hammasi } from './postlar.mjs';

const cfg = sozlama();
const posts = hammasi().filter((p) => p.slug !== 'mundarija');
const bolimTartib = [...new Set(posts.map((p) => p.bolim))];
for (const s of cfg.stsenariylar) if (!bolimTartib.includes(s.bolim)) bolimTartib.push(s.bolim);
const sarlavha = Object.fromEntries(posts.map((p) => [p.bolim, p.sarlavha]));
const izoh = {};
for (const s of cfg.stsenariylar) { izoh[`${s.bolim}/${s.nn}-${s.nom}.png`] = s.izoh || s.nom.replace(/-/g, ' '); izoh[`${s.bolim}/${s.nn}-${s.nom}-mobil.png`] = (s.izoh || s.nom.replace(/-/g, ' ')) + ' (telefon)'; }
const bosh = (x) => x.charAt(0).toUpperCase() + x.slice(1);
const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const slaydlar = [];
for (const b of bolimTartib) {
  const d = join(CHIQISH, b);
  if (!existsSync(d)) continue;
  for (const f of readdirSync(d).filter((x) => x.endsWith('.png')).sort()) {
    const rel = `${b}/${f}`;
    const sarl = sarlavha[b] || bosh(b.replace(/-/g, ' '));
    const sh = izoh[rel] || (f.includes('import-') ? 'Import: ' + f.replace(/^\d+-import-/, '').replace('.png', '').replace(/-/g, ' ') : f.replace('.png', '').replace(/-/g, ' '));
    slaydlar.push({ sarl, sh: bosh(sh), mobil: f.includes('-mobil'), src: 'data:image/png;base64,' + readFileSync(join(d, f)).toString('base64') });
  }
}
if (!slaydlar.length) { console.error("Suratlar yo'q (frontend/public/qollanma/). Avval suratlar.mjs / import.mjs."); process.exit(2); }

const html = `<!doctype html><html lang="uz"><meta charset="utf-8"><style>
@page{size:1280px 720px;margin:0}*{box-sizing:border-box}body{margin:0;font-family:Segoe UI,Arial,sans-serif;background:#0f172a;color:#fff}
.s{width:1280px;height:720px;page-break-after:always;position:relative;display:flex;flex-direction:column;overflow:hidden}
.t{padding:18px 32px 8px}.t small{color:#94a3b8;font-size:15px;letter-spacing:.04em;text-transform:uppercase}.t h2{margin:2px 0 0;font-size:26px;font-weight:600}
.i{flex:1;display:flex;align-items:center;justify-content:center;padding:6px 32px 20px;min-height:0}.i img{max-width:100%;max-height:100%;border-radius:8px;box-shadow:0 8px 30px rgba(0,0,0,.5)}
.m img{max-height:100%}.c{position:absolute;right:20px;bottom:14px;color:#64748b;font-size:13px}
.k{justify-content:center;align-items:center;text-align:center}.k h1{font-size:54px;margin:0}.k p{color:#94a3b8;font-size:22px}
</style><body>
<div class="s k"><h1>QURAI qo'llanma</h1><p>Tizimning haqiqiy ekranlari bilan qadamma-qadam · qurai.uz · @qurai_uz</p></div>
${slaydlar.map((x, i) => `<div class="s"><div class="t"><small>${esc(x.sarl)}</small><h2>${esc(x.sh)}</h2></div><div class="i${x.mobil ? ' m' : ''}"><img src="${x.src}"></div><div class="c">${i + 1} / ${slaydlar.length}</div></div>`).join('\n')}
</body></html>`;

const out = join(PAPKA, 'chiqish'); mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'QURAI-qollanma-taqdimot.html'), html);
const { chromium } = playwright();
const br = await chromium.launch();
const pg = await br.newPage();
await pg.setContent(html, { waitUntil: 'load' });
await pg.pdf({ path: join(out, 'QURAI-qollanma-taqdimot.pdf'), width: '1280px', height: '720px', printBackground: true });
await br.close();
console.log(`PDF tayyor: ops/qollanma/chiqish/QURAI-qollanma-taqdimot.pdf (${slaydlar.length + 1} slayd)`);
