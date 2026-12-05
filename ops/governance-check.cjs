#!/usr/bin/env node
/* Governance-only guard. It validates coordination artifacts; it does not
 * inspect or mutate business data, migrations, deployments or frontend code. */
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const { findLockConflicts } = require('./governance-lock.cjs');
const { loadTasks } = require('./governance-tasks.cjs');

const root = path.resolve(__dirname, '..');
const required = [
  'AGENTS.md',
  'docs/governance/CONSTITUTION.md',
  'docs/governance/CURRENT_STATE.md',
  'ops/ACTIVE_TASKS.json',
];
const errors = [];
const warnings = [];

for (const rel of required) {
  if (!fs.existsSync(path.join(root, rel))) errors.push(`missing ${rel}`);
}

let stateText = '';
let tasks;
try {
  stateText = fs.readFileSync(path.join(root, 'docs/governance/CURRENT_STATE.md'), 'utf8');
  const loaded = loadTasks(root);
  tasks = { tasks: loaded.tasks };
  errors.push(...loaded.errors);
} catch (err) {
  errors.push(`cannot read governance state: ${err.message}`);
}

if (!tasks || !Array.isArray(tasks.tasks)) {
  errors.push('ops/tasks/*.json could not be loaded');
} else {
  for (const task of tasks.tasks) {
    for (const field of ['id', 'title', 'owner', 'branch', 'base_sha', 'status', 'owns', 'depends_on', 'must_read', 'production_write_allowed']) {
      if (!(field in task)) errors.push(`${task.id || '<unknown>'}: missing ${field}`);
    }
    if (task.production_write_allowed !== false) errors.push(`${task.id || '<unknown>'}: production_write_allowed must be false`);
    if (!Array.isArray(task.owns)) errors.push(`${task.id || '<unknown>'}: owns must be an array`);
  }
  errors.push(...findLockConflicts(tasks.tasks));
}

// CURRENT_STATE is append-only. Use the newest main_sha entry instead of the
// first historical release row; otherwise every later checkpoint produces a
// misleading stale warning forever.
const shaMatches = [...stateText.matchAll(/^\| `main_sha` \| `([0-9a-f]{40})`[^|]*\|/gm)];
const shaMatch = shaMatches.at(-1);
try {
  let actual;
  let actualRef;
  try {
    actual = cp.execFileSync('git', ['rev-parse', 'refs/remotes/origin/main'], { cwd: root, encoding: 'utf8' }).trim();
    actualRef = 'origin/main';
  } catch {
    actual = cp.execFileSync('git', ['rev-parse', 'main'], { cwd: root, encoding: 'utf8' }).trim();
    actualRef = 'local main';
  }
  if (shaMatch && actual !== shaMatch[1]) warnings.push(`CURRENT_STATE main_sha is stale: recorded ${shaMatch[1]}, ${actualRef} is ${actual}`);
} catch (err) {
  warnings.push(`could not resolve git main SHA: ${err.message}`);
}

for (const rel of ['AGENTS.md', 'docs/governance/CONSTITUTION.md', 'docs/governance/CURRENT_STATE.md']) {
  const text = fs.existsSync(path.join(root, rel)) ? fs.readFileSync(path.join(root, rel), 'utf8') : '';
  if (/MULOQOT/i.test(text) && !/(MULOQOT[\s\S]{0,160}(historical|append-only|not current|journal)|(historical|append-only|not current|journal)[\s\S]{0,160}MULOQOT)/i.test(text)) {
    warnings.push(`${rel} references MULOQOT without an explicit historical/current-state boundary`);
  }
}

for (const warning of warnings) console.warn(`WARN ${warning}`);
if (errors.length) {
  for (const error of errors) console.error(`FAIL ${error}`);
  process.exitCode = 1;
} else {
  console.log(`PASS governance artifacts (${required.length} required files, ${tasks?.tasks?.length || 0} tasks)`);
}
