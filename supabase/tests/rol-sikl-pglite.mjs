// HAR ROL — BUTUN SIKL: haqiqiy shlyuz (frontend/functions) + haqiqiy SQL (prod tuzilmasi + shu PR migratsiyalari), uydirma ma'lumot.
//   (cd frontend && npm ci) ; PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/rol-sikl-pglite.mjs [rol ...]
// Bitta rolni alohida: node supabase/tests/rol-sikl-pglite.mjs omborchi      Batafsil: SINOV_BATAFSIL=1      Bugungi prod: SINOV_REJIM=prod
// Tarmoqqa chiqmaydi, prodga ulanmaydi, AI chaqirmaydi. Hujjat: docs/ROL_SIKL_SINOVI.md
import { mkdtempSync, readdirSync, rmSync, appendFileSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir, availableParallelism } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sahnaTayyorla } from './lib/rol-sahna.mjs';
import { shlyuzYig } from './lib/jonli/darvoza.mjs';
import { chop } from './lib/rol-sinovi.mjs';

const T0 = Date.now(); const DIR = fileURLToPath(new URL('./rollar/', import.meta.url));
const kesh = process.env.SINOV_KESH ?? mkdtempSync(join(tmpdir(), 'rol-sahna-')); const oz = !process.env.SINOV_KESH;
const rejim = process.env.SINOV_REJIM === 'prod' ? 'prod' : 'main';
let xato = 0; const hammasi = [];
try {
  await shlyuzYig();
  const f = await sahnaTayyorla({ kesh, rejim });
  const { muhim } = JSON.parse((await import('node:fs')).readFileSync(f + '.json', 'utf8'));
  for (const m of muhim) { console.error('BAZA: ' + m); xato++; } // migratsiya prod tuzilmasiga qo'llanmadi
  const tanla = process.argv.slice(2); const ish = readdirSync(DIR).filter((n) => n.endsWith('.mjs') && (!tanla.length || tanla.includes(n.replace('.mjs', '')))).sort();
  const bittasi = (n) => new Promise((ok) => {
    const p = spawn(process.execPath, [DIR + n], { env: { ...process.env, SINOV_KESH: kesh, SINOV_REJIM: rejim, SINOV_YIGMA: '1' } }); let out = '', err = '';
    const soat = setTimeout(() => p.kill('SIGKILL'), 240_000);
    p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { err += d; });
    p.on('close', (kod) => { clearTimeout(soat); const m = [...out.matchAll(/^@@ROL (.*)$/gm)].map((x) => JSON.parse(x[1])); if (!m.length) { xato++; console.error(`\n── ${n}: natija yo'q (kod ${kod})\n${(err || out).slice(-1500)}`); } hammasi.push(...m); ok(); });
  });
  const navbat = [...ish]; await Promise.all(Array.from({ length: Math.min(availableParallelism(), 4) }, async () => { while (navbat.length) await bittasi(navbat.shift()); }));
} finally { if (oz) rmSync(kesh, { recursive: true, force: true }); }

let tuzalgan = 0; const birik = new Map(); for (const r of hammasi) { if (!birik.has(r.rol)) birik.set(r.rol, []); birik.get(r.rol).push(...r.natija); }
const son = (l, h) => l.filter((n) => n.holat === h).length; const satr = [];
for (const [rol, natija] of [...birik].sort(([a], [b]) => a.localeCompare(b))) {
  chop({ rol, natija }, { qisqa: process.env.SINOV_BATAFSIL !== '1' });
  const y = son(natija, 'FAIL'); xato += y; tuzalgan += son(natija, 'TUZALGAN');
  satr.push([rol, son(natija, 'PASS') + son(natija, 'TUZALGAN'), y, son(natija, 'MALUM'), son(natija, 'SINALMADI')]);
}
const jami = satr.reduce((a, s) => a.map((x, i) => (i ? x + s[i] : x)), ['JAMI', 0, 0, 0, 0]);
const jadval = ['| Rol | O\'tdi | Yiqildi | Ma\'lum nuqson | Sinalmadi |', '|---|---|---|---|---|', ...[...satr, jami].map((s) => `| ${s.join(' | ')} |`)].join('\n');
console.log(`\n${jadval}\n\n${((Date.now() - T0) / 1000).toFixed(1)} s, rejim: ${rejim}`);
// Tuzatgan PR yiqilmaydi (o'n ishdan biri nuqsonni yopsa, qolganlarini qizil qilmasin), lekin belgisi olib tashlanmaguncha har yurishda aytiladi.
if (tuzalgan) console.log(`\n${tuzalgan} ta ma'lum nuqson TUZALGAN (yuqorida nomma-nom): rollar/*.mjs dagi nuqson belgisini olib tashlang.`);
if (process.env.SINOV_JSON) writeFileSync(process.env.SINOV_JSON, JSON.stringify([...birik], null, 1));
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Har rol, butun sikl (${rejim})\n\n${jadval}\n${tuzalgan ? `\nTuzalgan nuqson belgisi qolgan: ${tuzalgan}\n` : ''}`);
process.exit(xato ? 1 : 0);
