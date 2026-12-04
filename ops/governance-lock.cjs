/* Owned-path lock-conflict logikasi (governance-check.cjs va testi ishlatadi).
 * Ozod ro'yxat: ops/governance-generated-exempt.json (aniq yo'llar, glob yo'q). */
const fs = require('node:fs');
const path = require('node:path');

const normalize = (p) => String(p).replaceAll('\\', '/').replace(/^\.\//, '').replace(/\/$/, '').toLowerCase();

function loadExempt(file = path.join(__dirname, 'governance-generated-exempt.json')) {
  const cfg = JSON.parse(fs.readFileSync(file, 'utf8'));
  return new Set((cfg.exempt || []).map((e) => normalize(e.path)));
}

const ACTIVE = ['active', 'in_progress', 'ready_for_review'];

/* Faqat lock-conflict xabarlarini qaytaradi. Ozod fayl aniq moslikda o'tkazib yuboriladi. */
function findLockConflicts(taskList, exempt = loadExempt()) {
  const errors = [];
  const seen = new Map();
  for (const task of taskList.filter((t) => ACTIVE.includes(t.status))) {
    for (const owned of task.owns || []) {
      const key = normalize(owned);
      if (!key || exempt.has(key)) continue;
      for (const [otherKey, otherTask] of seen) {
        const overlap = key === otherKey || key.startsWith(otherKey + '/') || otherKey.startsWith(key + '/');
        if (overlap && otherTask.id !== task.id) {
          errors.push(`owned-path lock conflict: ${task.id} (${owned}) vs ${otherTask.id} (${otherTask.owned})`);
        }
      }
      seen.set(key, { id: task.id, owned });
    }
  }
  return errors;
}

module.exports = { findLockConflicts, loadExempt, normalize };
