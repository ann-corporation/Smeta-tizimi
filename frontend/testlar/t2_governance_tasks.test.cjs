/* Task qulflari: har task ops/tasks/<ID>.json (ACTIVE_TASKS.json faqat indeks) - merge konfliktisiz. `npm run tekshir` yuritadi. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { loadTasks, writeTask, kochir } = require('../../ops/governance-tasks.cjs');

let n = 0;
const t = (nom, fn) => { fn(); n++; console.log('  ok  ' + nom); };
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'gtask-')); fs.mkdirSync(path.join(d, 'ops')); return d; };
const idx = (d, tasks) => fs.writeFileSync(path.join(d, 'ops/ACTIVE_TASKS.json'), JSON.stringify({ _schema: 'agent-governance-v2', tasks }, null, 2));
const task = (id) => ({ id, title: 'x', owner: 'claude', branch: 'b', base_sha: 'a', status: 'active', owns: ['a/' + id], depends_on: [], must_read: [], production_write_allowed: false });

t('repo: indeks bo\'sh, har task o\'z faylida, xato yo\'q', () => {
  const r = loadTasks();
  assert.deepEqual(r.errors, []);
  assert.ok(r.tasks.length > 0);
  assert.equal(JSON.parse(fs.readFileSync(path.join(__dirname, '../../ops/ACTIVE_TASKS.json'), 'utf8')).tasks.length, 0);
});
t('writeTask + loadTasks: fayl nomi = id', () => {
  const d = tmp(); idx(d, []); writeTask(task('A-1'), d); writeTask(task('B-2'), d);
  const r = loadTasks(d); assert.deepEqual(r.errors, []); assert.deepEqual(r.tasks.map((x) => x.id), ['A-1', 'B-2']);
});
t('indeksga task yozilsa - xato (ko\'chirish kerak); --kochir tuzatadi', () => {
  const d = tmp(); idx(d, [task('ESKI-1')]);
  assert.match(loadTasks(d).errors.join(), /ko'chirilishi kerak/);
  assert.equal(kochir(d), 1);
  const r = loadTasks(d); assert.deepEqual(r.errors, []); assert.deepEqual(r.tasks.map((x) => x.id), ['ESKI-1']);
});
t('fayl nomi id ga mos emas / buzuq JSON / takror id - xato', () => {
  const d = tmp(); idx(d, []); fs.mkdirSync(path.join(d, 'ops/tasks'));
  fs.writeFileSync(path.join(d, 'ops/tasks/X.json'), JSON.stringify(task('Y')));
  fs.writeFileSync(path.join(d, 'ops/tasks/Z.json'), '{buzuq');
  fs.writeFileSync(path.join(d, 'ops/tasks/a-1.json'), JSON.stringify(task('a-1')));
  fs.writeFileSync(path.join(d, 'ops/tasks/A-1.json'), JSON.stringify(task('A-1')));
  const e = loadTasks(d).errors.join('\n');
  assert.match(e, /fayl nomi id ga teng/); assert.match(e, /JSON xato/);
  if (fs.readdirSync(path.join(d, 'ops/tasks')).length === 4) assert.match(e, /takror id/); // Windows: a-1/A-1 bitta fayl
});
console.log(`t2_governance_tasks: ${n} OK`);
