#!/usr/bin/env node
/* CI rejasi (Q1 CI tejash): PR da o'zgargan fayllarga qarab ci.yml dagi og'ir joblardan qaysilari
 * ATAYLAB o'tkazib yuborilishini hal qiladi. Workflow darajasidagi `paths` ishlatilmaydi — u holda
 * tekshiruvlar umuman hisobot bermaydi; bu yerda job lar yuradi yoki `skipped` bo'ladi, `ci-gate`
 * esa `skipped` ni FAQAT shu skript `skip` ro'yxatiga yozgan job uchun qabul qiladi.
 *
 * Rejimlar:
 *   full    — hammasi yuradi (push, noma'lum holat, har qanday kod o'zgarishi; shubhada doim full)
 *   docs    — faqat hujjat/vazifa fayllari: unit/perf/build/mcp/mcp-remote o'tkaziladi; static yengil
 *             rejimda (npm ci + `npm run tekshir` governance testlari — ular docs/*.md, ACTIVE_TASKS ni o'qiydi)
 *   android — faqat android-native/** (site-i18n lug'atidan tashqari): frontend/mcp job lari o'tkaziladi
 *             (android-native.yml / windows-desktop.yml o'zi tekshiradi)
 *
 * Ishlatish (GitHub Actions): node tools/ci/ci-rejasi.cjs  → GITHUB_OUTPUT ga mode=, skip= yozadi.
 * Kutubxona sifatida: require('./ci-rejasi.cjs').rejaTuz(fayllar)
 */
const fs = require('node:fs');
const cp = require('node:child_process');

const OGIR_JOBLAR = ['unit', 'perf', 'build', 'mcp', 'mcp-remote'];

// frontend testlari o'qiydigan hujjatlar — ular o'zgarsa unit ham yurishi shart.
const TEST_OQIYDIGAN_HUJJATLAR = new Set([
  'docs/ops/TELEGRAM_BOT_QAMROV.md', // frontend/src/lib/reestr/telegram-qamrov.test.ts
]);

// android-native ichida frontend testlari tekshiradigan qism (scripts/site-i18n.mjs --check).
const ANDROID_FRONTEND_BOGLIQ = 'android-native/shared/src/main/resources/site-i18n/';

function androidYengil(f) {
  return f.startsWith('android-native/') && !f.startsWith(ANDROID_FRONTEND_BOGLIQ);
}

function hujjatYengil(f) {
  if (TEST_OQIYDIGAN_HUJJATLAR.has(f)) return false;
  if (f.startsWith('docs/')) return true;
  if (f.startsWith('ops/tasks/')) return true;
  if (f === 'ops/ACTIVE_TASKS.json') return true;
  // *.md — frontend/ va mcp/ ichidagilar bundan mustasno (build/test ga kirishi mumkin).
  if (f.endsWith('.md') && !f.startsWith('frontend/') && !f.startsWith('mcp/')) return true;
  return false;
}

/** @param {string[] | null} fayllar  null — ro'yxat olinmadi (xavfsiz tomonga: full). */
function rejaTuz(fayllar) {
  if (!Array.isArray(fayllar) || fayllar.length === 0) return { mode: 'full', skip: [] };
  if (fayllar.every(androidYengil)) return { mode: 'android', skip: ['static', ...OGIR_JOBLAR] };
  if (fayllar.every((f) => hujjatYengil(f) || androidYengil(f))) return { mode: 'docs', skip: [...OGIR_JOBLAR] };
  return { mode: 'full', skip: [] };
}

function ozgarganFayllar() {
  if (process.env.GITHUB_EVENT_NAME !== 'pull_request') return null;
  try {
    // pull_request checkout = refs/pull/N/merge. HEAD^1 — base uchi, HEAD^2 — PR uchi.
    // HEAD^1..HEAD farqi = PR ning base ga sof ta'siri.
    cp.execFileSync('git', ['rev-parse', '--verify', '--quiet', 'HEAD^2'], { stdio: 'ignore' });
    const out = cp.execFileSync('git', ['diff', '--name-only', '--no-renames', 'HEAD^1', 'HEAD'], { encoding: 'utf8' });
    return out.split('\n').map((s) => s.trim()).filter(Boolean);
  } catch {
    return null;
  }
}

if (require.main === module) {
  const fayllar = ozgarganFayllar();
  const reja = rejaTuz(fayllar);
  console.log('Event:', process.env.GITHUB_EVENT_NAME || '(lokal)');
  console.log('O\'zgargan fayllar:', fayllar === null ? '(olinmadi — full)' : fayllar.length);
  for (const f of (fayllar || []).slice(0, 200)) console.log('  ' + f);
  console.log('Rejim:', reja.mode, '| ataylab o\'tkaziladi:', reja.skip.join(', ') || '(hech narsa)');
  const chiqish = process.env.GITHUB_OUTPUT;
  if (chiqish) fs.appendFileSync(chiqish, `mode=${reja.mode}\nskip=${JSON.stringify(reja.skip)}\n`);
}

module.exports = { rejaTuz, androidYengil, hujjatYengil, OGIR_JOBLAR };
