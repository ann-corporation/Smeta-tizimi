// supabase/migrations tekshiruvi (CI, bazaga ulanmaydi):
//  1) har YANGI migratsiyaga .rollback.sql bor;
//  2) butun papkada versiya prefiksi (14 xonali) yagona.
// Ishlatish: node tools/ci/migratsiya-tekshir.mjs [--base origin/main] [--dir supabase/migrations]
import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const QO_SHIMCHA = /\.(rollback|acceptance)\.sql$/;
const ASOSIY = /^(\d{14})_[A-Za-z0-9_.-]+\.sql$/;

export function asosiyMigratsiyalar(fayllar) {
  return fayllar.filter((f) => f.endsWith('.sql') && !QO_SHIMCHA.test(f));
}

/** Versiya prefiksi takrorlanishi: [{ versiya, fayllar }] */
export function takrorVersiyalar(fayllar) {
  const xarita = new Map();
  for (const f of asosiyMigratsiyalar(fayllar)) {
    const m = ASOSIY.exec(f);
    if (!m) continue;
    xarita.set(m[1], [...(xarita.get(m[1]) ?? []), f]);
  }
  return [...xarita].filter(([, a]) => a.length > 1).map(([versiya, a]) => ({ versiya, fayllar: a.sort() }));
}

export function notogriNomlar(fayllar) {
  return asosiyMigratsiyalar(fayllar).filter((f) => !ASOSIY.test(f));
}

/** Yangi (PRda qo‘shilgan) migratsiyalardan rollback'i yo‘qlari. */
export function rollbackYoq(yangiFayllar, hammaFayllar) {
  const bor = new Set(hammaFayllar);
  return asosiyMigratsiyalar(yangiFayllar).filter((f) => !bor.has(f.replace(/\.sql$/, '.rollback.sql')));
}

export function tekshir({ hamma, yangi }) {
  const xatolar = [];
  for (const t of takrorVersiyalar(hamma)) xatolar.push(`versiya ${t.versiya} takrorlangan: ${t.fayllar.join(', ')}`);
  for (const f of notogriNomlar(hamma.filter((x) => yangi.includes(x)))) xatolar.push(`nom formati noto‘g‘ri (YYYYMMDDHHMMSS_nom.sql): ${f}`);
  for (const f of rollbackYoq(yangi, hamma)) xatolar.push(`rollback yo‘q: ${f.replace(/\.sql$/, '.rollback.sql')}`);
  return xatolar;
}

function yangiFayllar(base, dir) {
  const r = spawnSync('git', ['diff', '--name-only', '--diff-filter=A', `${base}...HEAD`, '--', dir], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git diff ishlamadi: ${r.stderr}`);
  return r.stdout.split('\n').filter(Boolean).map((p) => p.split('/').pop());
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
  const dir = arg('--dir', 'supabase/migrations');
  const base = arg('--base', 'origin/main');
  const hamma = readdirSync(dir);
  const yangi = yangiFayllar(base, dir);
  const xatolar = tekshir({ hamma, yangi });
  console.log(`migratsiyalar: ${asosiyMigratsiyalar(hamma).length}, yangi: ${asosiyMigratsiyalar(yangi).length}`);
  if (xatolar.length) { for (const x of xatolar) console.error('XATO: ' + x); process.exit(1); }
  console.log('OK');
}
