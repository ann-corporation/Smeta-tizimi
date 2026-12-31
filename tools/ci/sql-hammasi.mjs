#!/usr/bin/env node
// Barcha sintetik SQL testlari (supabase/tests/*-pglite.mjs) - bitta ishga tushirish. Bazaga ulanmaydi (PGlite, xotirada).
// Audit 2026-12-30: 230 testdan 107 tasi hech bir workflow'ga ulanmagan edi va 3 tasi main'da qizil turardi - hech kim bilmasdi.
//   PGLITE_DIR=<.../@electric-sql/pglite> node tools/ci/sql-hammasi.mjs [--parallel 4] [--filter <qism>]
// Chiqish kodi: bitta test yiqilsa ham 1. Har yiqilgan testning oxirgi qatorlari chiqariladi (to'liq jurnal emas).
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { cpus } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ildiz = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const dir = join(ildiz, 'supabase', 'tests');
const arg = (nom, sukut) => { const i = process.argv.indexOf(nom); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : sukut; };
const parallel = Math.max(1, Number(arg('--parallel', Math.min(4, cpus().length))) || 1);
const filtr = arg('--filter', '');
const VAQT_MS = 10 * 60_000;

export const testlar = (d = dir, f = filtr) => readdirSync(d).filter((n) => n.endsWith('-pglite.mjs') && (!f || n.includes(f))).sort();

/** Jurnalning oxiri: PGlite xato paytida butun paketni chiqarib yuboradi - faqat qisqa, o'qiladigan qatorlar. */
export const quyruq = (matn, n = 12) => matn.split('\n').filter((q) => q.trim() && q.length < 400).slice(-n).join('\n');

function bitta(nom) {
  return new Promise((hal) => {
    const t0 = Date.now(); let chiqish = '';
    const p = spawn(process.execPath, [join(dir, nom)], { cwd: ildiz, env: process.env });
    const soat = setTimeout(() => { chiqish += '\nVAQT_TUGADI'; p.kill('SIGKILL'); }, VAQT_MS);
    const yigish = (b) => { chiqish += b; if (chiqish.length > 200_000) chiqish = chiqish.slice(-100_000); };
    p.stdout.on('data', yigish); p.stderr.on('data', yigish);
    p.on('close', (kod) => { clearTimeout(soat); hal({ nom, ok: kod === 0, kod, ms: Date.now() - t0, chiqish }); });
  });
}

async function asosiy() {
  const royxat = testlar();
  if (!royxat.length) { console.error('SQL test topilmadi'); process.exit(1); }
  console.log(`SQL testlar: ${royxat.length} ta, parallel ${parallel}`);
  const navbat = [...royxat]; const natija = [];
  await Promise.all(Array.from({ length: parallel }, async () => {
    for (let nom = navbat.shift(); nom; nom = navbat.shift()) {
      const r = await bitta(nom); natija.push(r);
      console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.nom} (${(r.ms / 1000).toFixed(1)} s)`);
    }
  }));
  const yiqilgan = natija.filter((r) => !r.ok).sort((a, b) => a.nom.localeCompare(b.nom));
  for (const r of yiqilgan) console.log(`\n::error::${r.nom} yiqildi (kod ${r.kod})\n${quyruq(r.chiqish)}`);
  console.log(`\nJami ${natija.length}: ${natija.length - yiqilgan.length} o'tdi, ${yiqilgan.length} yiqildi`);
  process.exit(yiqilgan.length ? 1 : 0);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await asosiy();
