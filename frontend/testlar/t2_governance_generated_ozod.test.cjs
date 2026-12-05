/* governance-check: generator chiqishlari (site-i18n ru/en) lock-conflict'dan ozod.
 * Faqat lock-conflict; boshqa tekshiruvlar o'zgarmaydi. `npm run tekshir` (CI) avtomatik yuritadi. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { findLockConflicts, loadExempt } = require('../../ops/governance-lock.cjs');

const cfgPath = path.join(__dirname, '..', '..', 'ops', 'governance-generated-exempt.json');
const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
const RU = 'android-native/shared/src/main/resources/site-i18n/ru.json';
const EN = 'android-native/shared/src/main/resources/site-i18n/en.json';
const task = (id, owns, status = 'active') => ({ id, status, owns });

let n = 0;
const t = (nom, fn) => { fn(); n++; console.log('  ok  ' + nom); };

t('(a) ikki faol vazifa bir xil ozod faylni owns qilsa konflikt YO\'Q', () => {
  for (const f of [RU, EN]) {
    assert.deepEqual(findLockConflicts([task('A', [f]), task('B', [f], 'in_progress')]), []);
  }
  assert.deepEqual(findLockConflicts([task('A', [RU, EN]), task('B', [RU, EN], 'ready_for_review')]), []);
});

t('(b) ro\'yxatda yo\'q fayl bo\'yicha konflikt BOR', () => {
  const other = 'android-native/shared/src/main/resources/site-i18n/uz.json';
  assert.equal(findLockConflicts([task('A', [other]), task('B', [other])]).length, 1);
  assert.equal(findLockConflicts([task('A', ['frontend/src/x.ts']), task('B', ['frontend/src/x.ts'])]).length, 1);
  // ozod ro'yxat kengaymaydi: yaqin yo'l/prefiks ozod emas
  assert.equal(findLockConflicts([task('A', [RU + '.bak']), task('B', [RU + '.bak'])]).length, 1);
  // tugagan vazifa lock qilmaydi (mavjud xatti-harakat o'zgarmagan)
  assert.equal(findLockConflicts([task('A', ['x/y']), task('B', ['x/y'], 'completed')]).length, 0);
});

t('(c) ozod ro\'yxat aynan 2 ta, glob yo\'q, generator yozilgan', () => {
  assert.equal(cfg.exempt.length, 2);
  assert.deepEqual(cfg.exempt.map((e) => e.path).sort(), [EN, RU].sort());
  for (const e of cfg.exempt) {
    assert.ok(!/[*?]/.test(e.path), 'glob belgisi: ' + e.path);
    assert.equal(e.generator, 'node frontend/scripts/site-i18n.mjs');
  }
  assert.equal(loadExempt().size, 2);
});

console.log(`PASS governance generated-ozod (${n} guruh)`);
