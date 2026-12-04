/* Q1 CI tejash qo'riqchisi (2026-12-05). `npm run tekshir` (CI static) avtomatik yuritadi.
 *  (a) har pull_request workflow da yuqori darajadagi concurrency bor, group da pull_request.number;
 *      push/schedule ham bo'lsa — main/jadval yurishlari bekor qilinmaydi;
 *  (b) ci-gate node bir-qatorligi: faqat success (va changes ATAYLAB o'tkazgan skipped) OK,
 *      failure/cancelled/ruxsatsiz skipped — yiqiladi (ci.yml dan olinib, namunaviy NEEDS bilan yuritiladi);
 *  (c) majburiy tekshiruv nomlari (workflow name + job id) o'zgarmagan — snapshot;
 *  (d) ci.yml da workflow darajasidagi `paths` yo'q (aks holda tekshiruvlar hisobot bermaydi);
 *  (e) tools/ci/ci-rejasi.cjs rejimlari.
 * Repo da YAML kutubxonasi yo'q: workflow lar indent-ga asoslangan kichik o'quvchi bilan o'qiladi
 * (faqat yuqori darajadagi kalitlar, on/concurrency/jobs bloklari). */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');

const ROOT = path.join(__dirname, '..', '..');
const WF = path.join(ROOT, '.github', 'workflows');
const { rejaTuz, OGIR_JOBLAR } = require(path.join(ROOT, 'tools', 'ci', 'ci-rejasi.cjs'));

let n = 0;
const t = (nom, fn) => { fn(); n++; console.log('  ok  ' + nom); };

const unq = (v) => v.trim().replace(/^(['"])(.*)\1$/, '$2');

/** Yuqori darajadagi bloklar: { key: { inline, lines: [ichki qatorlar] } } */
function bloklar(src) {
  const out = {};
  let cur = null;
  for (const raw of src.split(/\r?\n/)) {
    const m = /^([A-Za-z_"'][^:#]*):(.*)$/.exec(raw);
    if (m) { cur = unq(m[1]); out[cur] = { inline: m[2].replace(/\s+#.*$/, '').trim(), lines: [] }; continue; }
    if (cur) out[cur].lines.push(raw);
  }
  return out;
}
/** Blok ichidagi 2-bo'shliqli kalitlar: { key: inline } */
function ikkinchi(blok) {
  const out = {};
  for (const l of blok.lines) {
    const m = /^  ([A-Za-z0-9_-]+):(.*)$/.exec(l);
    if (m) out[m[1]] = m[2].replace(/\s+#.*$/, '').trim();
  }
  return out;
}
function hodisalar(b) {
  const on = b.on || b['"on"'] || b["'on'"];
  assert.ok(on, 'on: bloki yo\'q');
  if (on.inline.startsWith('[')) return on.inline.slice(1, -1).split(',').map(unq);
  if (on.inline) return [unq(on.inline)];
  return Object.keys(ikkinchi(on));
}
/** jobs ichidagi bitta job ning qatorlari */
function jobQatorlari(b, job) {
  const lines = b.jobs.lines;
  const i = lines.findIndex((l) => l === '  ' + job + ':');
  assert.ok(i >= 0, 'job yo\'q: ' + job);
  const out = [];
  for (let k = i + 1; k < lines.length && !/^  [A-Za-z0-9_-]+:/.test(lines[k]); k++) out.push(lines[k]);
  return out;
}

const fayllar = fs.readdirSync(WF).filter((f) => /\.ya?ml$/.test(f)).sort();
const wf = Object.fromEntries(fayllar.map((f) => [f, bloklar(fs.readFileSync(path.join(WF, f), 'utf8'))]));
const prWf = fayllar.filter((f) => hodisalar(wf[f]).includes('pull_request'));

t('har workflow o\'qiladi (on + jobs bloki)', () => {
  for (const f of fayllar) {
    assert.ok(wf[f].jobs, f + ': jobs yo\'q');
    assert.ok(Object.keys(ikkinchi(wf[f].jobs)).length > 0, f + ': job yo\'q');
    hodisalar(wf[f]);
  }
  assert.ok(prWf.includes('ci.yml'));
});

t('(a) har pull_request workflow: concurrency, group da pull_request.number', () => {
  for (const f of prWf) {
    const c = wf[f].concurrency;
    assert.ok(c, f + ': yuqori darajadagi concurrency yo\'q');
    const k = ikkinchi(c);
    assert.ok(k.group && k.group.includes('github.event.pull_request.number'), f + ': group da pull_request.number yo\'q');
    assert.ok(k.group.includes('github.workflow') || k.group.includes(path.basename(f, '.yml')), f + ': group workflow ga xos emas');
    assert.ok(k['cancel-in-progress'], f + ': cancel-in-progress yo\'q');
    const ev = hodisalar(wf[f]);
    if (ev.includes('push') || ev.includes('schedule')) {
      assert.notEqual(k['cancel-in-progress'], 'true', f + ': push/schedule yurishlari ham bekor qilinardi');
    }
  }
});

// (c) Majburiy tekshiruv nomlari = workflow name + job id (job larda `name:` yo'q). O'zgartirish — egasi qarori bilan.
const SNAPSHOT = {
  'agent-evolution.yml': ['Agent evolution', ['agent-evolution']],
  'android-native.yml': ['Android native', ['build', 'instrumented']],
  'baza-tozalash-sql.yml': ['Baza tozalash SQL acceptance', ['baza-tozalash-sql']],
  'ci.yml': ['CI', ['changes', 'static', 'unit', 'perf', 'build', 'mcp', 'mcp-remote', 'ci-gate']],
  'e2e.yml': ['E2E', ['smoke']],
  'jarvis-sql.yml': ['Jarvis SQL acceptance', ['jarvis-weekly-sql']],
  'migratsiya-tekshir.yml': ['Migratsiya tekshiruvi', ['migratsiya-tekshir']],
  'pto-invariant-sql.yml': ['PTO invariant SQL', ['pto-invariant']],
  'windows-desktop.yml': ['Windows desktop', ['msi']],
};

t('(c) PR tekshiruv nomlari snapshot bilan bir xil', () => {
  assert.deepEqual(prWf, Object.keys(SNAPSHOT).sort());
  for (const [f, [nom, jobs]] of Object.entries(SNAPSHOT)) {
    assert.equal(unq(wf[f].name.inline), nom, f + ': workflow nomi o\'zgargan');
    assert.deepEqual(Object.keys(ikkinchi(wf[f].jobs)), jobs, f + ': job id lar o\'zgargan');
    for (const j of jobs) {
      assert.ok(!jobQatorlari(wf[f], j).some((l) => /^    name:/.test(l)), f + '/' + j + ': job name qo\'shilgan (tekshiruv nomi o\'zgaradi)');
    }
  }
});

const ci = wf['ci.yml'];
const ciSrc = fs.readFileSync(path.join(WF, 'ci.yml'), 'utf8');

t('(d) ci.yml: workflow darajasidagi paths yo\'q; og\'ir job lar changes.skip bilan boshqariladi', () => {
  assert.ok(!ci.on.lines.some((l) => /paths(-ignore)?:/.test(l)), 'ci.yml on: da paths — majburiy tekshiruvlar hisobot bermay qoladi');
  for (const j of ['static', ...OGIR_JOBLAR]) {
    const q = jobQatorlari(ci, j);
    assert.ok(q.includes('    needs: [changes]'), j + ': needs: [changes] yo\'q');
    assert.ok(q.includes(`    if: \${{ !contains(fromJSON(needs.changes.outputs.skip || '[]'), '${j}') }}`), j + ': skip ro\'yxati bilan if yo\'q');
  }
  const gate = jobQatorlari(ci, 'ci-gate');
  assert.ok(gate.includes('    if: always()'));
  assert.ok(gate.includes('    needs: [changes, static, unit, build, mcp, mcp-remote]'), 'ci-gate needs o\'zgargan');
  const ch = jobQatorlari(ci, 'changes');
  assert.ok(ch.some((l) => l.includes('node tools/ci/ci-rejasi.cjs')));
  assert.ok(!ch.some((l) => /^    if:/.test(l)), 'changes job shartsiz yurishi kerak');
});

function gateYurit(needs) {
  const m = /echo "\$NEEDS" \| node -e "(.*)"\s*$/m.exec(ciSrc);
  assert.ok(m, 'ci-gate node bir-qatorligi topilmadi');
  // YAML literal blok → bash ikki qo'shtirnoq: \\ → \ , \' o'zgarmaydi, \" → "
  const kod = m[1].replace(/\\(["\\$`])/g, '$1');
  const r = cp.spawnSync(process.execPath, ['-e', kod], { input: JSON.stringify(needs), encoding: 'utf8' });
  return r.status;
}
const ok = (outputs) => ({ result: 'success', outputs: outputs || {} });
const res = (r) => ({ result: r, outputs: {} });
const ch = (skip, result = 'success') => ({ result, outputs: { mode: skip.length ? 'docs' : 'full', skip: JSON.stringify(skip) } });

t('(b) ci-gate: success/ruxsat etilgan skipped OK; failure/cancelled/boshqa skipped YIQILADI', () => {
  const hammasi = (o) => ({ changes: ch([]), static: ok(), unit: ok(), build: ok(), mcp: ok(), 'mcp-remote': ok(), ...o });
  assert.equal(gateYurit(hammasi({})), 0, 'hammasi success');
  for (const r of ['failure', 'cancelled', 'skipped']) {
    for (const j of ['static', 'unit', 'build', 'mcp', 'mcp-remote']) {
      assert.equal(gateYurit(hammasi({ [j]: res(r) })), 1, j + '=' + r + ' (skip ro\'yxatisiz) yiqilishi kerak');
    }
  }
  const skip = ['unit', 'perf', 'build', 'mcp', 'mcp-remote'];
  const docs = (o) => hammasi({ changes: ch(skip), unit: res('skipped'), build: res('skipped'), mcp: res('skipped'), 'mcp-remote': res('skipped'), ...o });
  assert.equal(gateYurit(docs({})), 0, 'docs rejimi: ataylab skipped OK');
  assert.equal(gateYurit(docs({ static: res('skipped') })), 1, 'static ro\'yxatda yo\'q — skipped yiqilishi kerak');
  assert.equal(gateYurit(docs({ unit: res('failure') })), 1, 'ro\'yxatdagi job failure baribir yiqiladi');
  assert.equal(gateYurit(docs({ build: res('cancelled') })), 1, 'ro\'yxatdagi job cancelled baribir yiqiladi');
  assert.equal(gateYurit(docs({ static: res('failure') })), 1);
  const android = hammasi({ changes: ch(['static', ...skip]), static: res('skipped'), unit: res('skipped'), build: res('skipped'), mcp: res('skipped'), 'mcp-remote': res('skipped') });
  assert.equal(gateYurit(android), 0, 'android rejimi OK');
  // changes o'zi yiqilsa / bekor bo'lsa / skip qilinsa — hamma skipped ham yiqiladi
  for (const r of ['failure', 'cancelled', 'skipped']) {
    assert.equal(gateYurit({ ...android, changes: ch(['static', ...skip], r) }), 1, 'changes=' + r + ' yiqilishi kerak');
  }
  assert.equal(gateYurit({ ...android, changes: { result: 'success', outputs: { skip: 'buzuq' } } }), 1, 'buzuq skip JSON — yiqiladi');
  const changesSiz = hammasi({}); delete changesSiz.changes;
  assert.equal(gateYurit(changesSiz), 1, 'changes needs da bo\'lmasa yiqiladi');
});

t('(e) ci-rejasi: shubhada full; faqat android/hujjat bo\'lsa o\'tkazadi', () => {
  assert.deepEqual(rejaTuz(null), { mode: 'full', skip: [] });
  assert.deepEqual(rejaTuz([]), { mode: 'full', skip: [] });
  assert.equal(rejaTuz(['android-native/app/build.gradle.kts', 'android-native/x/Y.kt']).mode, 'android');
  assert.deepEqual(rejaTuz(['android-native/a.kt']).skip, ['static', ...OGIR_JOBLAR]);
  assert.equal(rejaTuz(['android-native/shared/src/main/resources/site-i18n/ru.json']).mode, 'full', 'site-i18n frontend testi tekshiradi');
  assert.equal(rejaTuz(['docs/a.md', 'ops/tasks/Q1.json', 'ops/ACTIVE_TASKS.json', 'README.md', 'tizim02/X.md']).mode, 'docs');
  assert.ok(!rejaTuz(['docs/a.md']).skip.includes('static'), 'docs rejimida governance (static yengil) yuradi');
  assert.equal(rejaTuz(['docs/a.md', 'android-native/a.kt']).mode, 'docs');
  assert.equal(rejaTuz(['docs/ops/TELEGRAM_BOT_QAMROV.md']).mode, 'full', 'unit test o\'qiydigan hujjat');
  for (const f of ['frontend/README.md', 'mcp/smeta-mcp/README.md', 'frontend/src/a.ts', '.github/workflows/ci.yml', 'tools/ci/ci-rejasi.cjs', 'ops/governance-check.cjs', 'supabase/migrations/x.sql']) {
    assert.equal(rejaTuz(['docs/a.md', f]).mode, 'full', f);
  }
});

console.log(`\n  ${n} ta tekshiruv o'tdi`);
