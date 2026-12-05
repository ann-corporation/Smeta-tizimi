/* Task qulflari reestri: har task alohida fayl ops/tasks/<ID>.json (merge konflikti yo'q - har PR faqat o'z faylini qo'shadi).
 * ops/ACTIVE_TASKS.json - faqat sxema va indeks izohi; unga task yozilmaydi (governance-check FAIL qiladi).
 * Hamma o'quvchilar (governance-check, testlar, sessiya boshidagi buyruq) shu yuklovchini ishlatadi. */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const TASK_DIR = 'ops/tasks';
const ID_RE = /^[A-Za-z0-9._-]{1,120}$/;

/** { tasks, errors }: ops/tasks/*.json (fayl nomi = id) + ACTIVE_TASKS.json dagi eski qatorlar (bo'lsa - xato). */
function loadTasks(root = ROOT) {
  const errors = [];
  const tasks = [];
  const dir = path.join(root, TASK_DIR);
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : [];
  for (const f of files) {
    let t;
    try { t = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { errors.push(`${TASK_DIR}/${f}: JSON xato: ${e.message}`); continue; }
    if (!t || typeof t !== 'object' || Array.isArray(t)) { errors.push(`${TASK_DIR}/${f}: bitta task obyekti bo'lishi kerak`); continue; }
    if (!ID_RE.test(String(t.id || ''))) errors.push(`${TASK_DIR}/${f}: id noto'g'ri`);
    else if (`${t.id}.json` !== f) errors.push(`${TASK_DIR}/${f}: fayl nomi id ga teng bo'lishi kerak (${t.id}.json)`);
    tasks.push(t);
  }
  const seen = new Set();
  for (const t of tasks) { const k = String(t.id).toLowerCase(); if (seen.has(k)) errors.push(`${t.id}: takror id`); seen.add(k); }
  try {
    const idx = JSON.parse(fs.readFileSync(path.join(root, 'ops/ACTIVE_TASKS.json'), 'utf8'));
    if (Array.isArray(idx.tasks) && idx.tasks.length) {
      errors.push(`ops/ACTIVE_TASKS.json da ${idx.tasks.length} ta task bor: ular ${TASK_DIR}/<ID>.json ga ko'chirilishi kerak (node ops/governance-tasks.cjs --kochir)`);
      tasks.push(...idx.tasks);
    }
  } catch (e) { errors.push(`ops/ACTIVE_TASKS.json o'qilmadi: ${e.message}`); }
  return { tasks, errors };
}

/** Bitta task faylini yozadi (2 bo'sh joy, oxirida yangi qator). */
function writeTask(task, root = ROOT) {
  if (!ID_RE.test(String(task.id || ''))) throw new Error(`id noto'g'ri: ${task.id}`);
  fs.mkdirSync(path.join(root, TASK_DIR), { recursive: true });
  fs.writeFileSync(path.join(root, TASK_DIR, `${task.id}.json`), JSON.stringify(task, null, 2) + '\n');
}

/** ACTIVE_TASKS.json dagi qatorlarni (masalan eski branchdan merge qilingan) task fayllariga ko'chiradi va indeksni bo'shatadi. */
function kochir(root = ROOT) {
  const p = path.join(root, 'ops/ACTIVE_TASKS.json');
  const idx = JSON.parse(fs.readFileSync(p, 'utf8'));
  const list = Array.isArray(idx.tasks) ? idx.tasks : [];
  for (const t of list) writeTask(t, root);
  idx.tasks = [];
  fs.writeFileSync(p, JSON.stringify(idx, null, 2) + '\n');
  return list.length;
}

module.exports = { loadTasks, writeTask, kochir, TASK_DIR };

if (require.main === module) {
  const arg = process.argv[2];
  if (arg === '--kochir') console.log(`ko'chirildi: ${kochir()} ta task -> ${TASK_DIR}/`);
  else if (arg === '--faol') {
    for (const t of loadTasks().tasks.filter((x) => ['active', 'in_progress', 'ready_for_review'].includes(x.status))) console.log(t.id, t.owner, t.machine || '-', t.status);
  } else console.log('foydalanish: node ops/governance-tasks.cjs --faol | --kochir');
}
