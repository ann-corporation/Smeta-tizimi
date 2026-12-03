// t2_onboarding_command_log ga yozadigan/uni o'qiydigan RPC lar inventari (migratsiyalardagi SO'NGGI ta'riflar) + mijoz o'qiydigan maydonlar.
// Ishlatish: node supabase/tests/onboarding-rpc-inventar.mjs  -> inventar skeleti (JSON) stdout ga. Avtomatik test: onboarding-rpc-replay-pglite.mjs
import fs from 'node:fs';
import path from 'node:path';

export const REPO = path.resolve(new URL('../..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const MIG = path.join(REPO, 'supabase/migrations');
const normType = (t) => t.toLowerCase().replace(/\s+/g, '').replace(/^int$/, 'integer').replace(/^int4$/, 'integer').replace(/^int8$/, 'bigint').replace(/^bool$/, 'boolean');

function splitTop(s) {
  const out = []; let d = 0; let cur = '';
  for (const ch of s) { if (ch === '(' || ch === '[') d++; if (ch === ')' || ch === ']') d--; if (ch === ',' && d === 0) { out.push(cur); cur = ''; } else cur += ch; }
  if (cur.trim()) out.push(cur);
  return out.map((x) => x.trim());
}

/** Migratsiyalardagi har funksiyaning SO'NGGI ta'rifi (nom + argument turlari bo'yicha). */
export function funksiyalar() {
  const files = fs.readdirSync(MIG).filter((f) => f.endsWith('.sql') && !/rollback|acceptance/.test(f)).sort();
  const defs = new Map();
  const re = /create\s+(?:or\s+replace\s+)?function\s+(?:public\.)?([a-z0-9_]+)\s*\(/gi;
  for (const f of files) {
    const s = fs.readFileSync(path.join(MIG, f), 'utf8');
    for (const m of s.matchAll(re)) {
      const open = m.index + m[0].length; let d = 1; let j = open;
      while (d > 0 && j < s.length) { if (s[j] === '(') d++; else if (s[j] === ')') d--; j++; }
      const argSrc = s.slice(open, j - 1);
      const tail = s.slice(j);
      const dm = tail.match(/\$([a-z_]*)\$/i);
      if (!dm) continue;
      const tag = dm[0]; const b0 = j + dm.index + tag.length; const b1 = s.indexOf(tag, b0);
      if (b1 < 0) continue;
      const end = b1 + tag.length;
      const text = s.slice(m.index, end) + ';';
      const args = splitTop(argSrc).filter(Boolean).map((a) => {
        const x = a.replace(/\s+default\s+[\s\S]*$/i, '').replace(/^(in|out|inout)\s+/i, '').trim();
        const mm = x.match(/^([a-z_][a-z0-9_]*)\s+([\s\S]+)$/i);
        return { nom: mm ? mm[1] : '', tur: normType(mm ? mm[2] : x) };
      });
      const key = `${m[1]}(${args.map((a) => a.tur).join(',')})`;
      defs.set(key, { nom: m[1], key, args, file: f, text, body: s.slice(j, end), logda: /t2_onboarding_command_log/.test(s.slice(j, end)) });
    }
  }
  return [...defs.values()];
}

/** Funksiya jurnalga qaysi `command` bilan yozadi (literal); topilmasa null. */
export function commandAniqla(body) {
  let m = body.match(/t2_onboarding_command_log\s*\(([^)]*)\)\s*values\s*\(([\s\S]*?)\)\s*(?:on\s+conflict|returning|;)/i);
  if (m) {
    const cols = m[1].split(',').map((x) => x.trim()); const vals = splitTop(m[2]);
    const v = vals[cols.indexOf('command')];
    if (v) {
      const lit = v.match(/^'([^']+)'$/); if (lit) return lit[1];
      const id = v.match(/^([a-z_][a-z0-9_]*)$/i);
      if (id) { const a = body.match(new RegExp(id[1] + "\\s*(?:constant\\s+text\\s*)?:=\\s*'([^']+)'", 'i')); if (a) return a[1]; }
    }
  }
  m = body.match(/_t2_hr_log_v1\s*\(([\s\S]*?)\)\s*;/i);
  if (m) { const a = splitTop(m[1])[2]; const lit = a && a.match(/^'([^']+)'$/); if (lit) return lit[1]; }
  return null;
}

let _kesh = null;
function fayllar() {
  if (_kesh) return _kesh;
  const roots = ['frontend/src', 'frontend/functions', 'mcp/smeta-mcp/src', 'mcp/smeta-mcp-remote/src', 'android-native', 'tools'];
  const files = [];
  const walk = (d) => { if (!fs.existsSync(d)) return; for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (['node_modules', 'build', '.gradle', 'dist'].includes(e.name)) continue; const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p); else if (/.(ts|tsx|mjs|js|kt)$/.test(e.name) && !/.test.|.d.ts/.test(e.name) && fs.statSync(p).size < 2e6) files.push(p); } };
  roots.forEach((r) => walk(path.join(REPO, r)));
  _kesh = { files, matn: new Map(files.map((f) => [f, fs.readFileSync(f, 'utf8')])) };
  return _kesh;
}

/** Mijoz o'qiydigan maydonlar (evristika, TARTIB: sb-yoz amal kaliti -> o'ramchi funksiya -> chaqiruvlar). Natija QO'LDA ko'rib chiqiladi (inventar JSON). */
export function mijozMaydonlari(rpc) {
  const { files, matn } = fayllar();
  const skip = /sayt-xaritasi|reestr[\\/]domen|sb-yoz\.ts|domen-katalog|tool-registry/;
  const kalitlar = [rpc, rpc.replace(/^t2_/, '')];
  const rx = (n) => new RegExp(`['"\`]${n}['"\`]`);
  const maydon = new Set(); const iste = new Set();
  const oqi = (t, i) => { for (const m of t.slice(i, i + 1500).matchAll(/\b(?:r|res|result|data|j|json|out|resp|rez|body|payload|d|x|row)\??\.([a-z_][a-z0-9_]*)/g)) maydon.add(m[1]);
    for (const m of t.slice(i, i + 1500).matchAll(/\[\s*['"]([a-z_][a-z0-9_]*)['"]\s*\]/g)) maydon.add(m[1]); };
  const ofunk = new Set();
  for (const f of files) {
    if (skip.test(f.split(path.sep).join('/'))) continue;
    const t = matn.get(f); let topildi = false;
    for (const k of kalitlar) { const re = new RegExp(`['"\`]${k}['"\`]`, 'g'); for (const m of t.matchAll(re)) { topildi = true; oqi(t, m.index);
      const fm = [...t.slice(0, m.index).matchAll(/export\s+(?:async\s+)?(?:const|function)\s+([A-Za-z0-9_]+)/g)].pop(); if (fm) ofunk.add(fm[1]); } }
    if (topildi) iste.add(path.relative(REPO, f).split(path.sep).join('/'));
  }
  for (const n of ofunk) { const re = new RegExp(`\\b${n}\\(`, 'g');
    for (const f of files) { if (skip.test(f.split(path.sep).join('/'))) continue; const t = matn.get(f);
      for (const m of t.matchAll(re)) { if (/export\s+(?:async\s+)?(?:const|function)\s*$/.test(t.slice(Math.max(0, m.index - 30), m.index))) continue; oqi(t, m.index); iste.add(path.relative(REPO, f).split(path.sep).join('/')); } } }
  const shovqin = /^(length|map|then|error|json|text|push|catch|slice|filter|forEach|reduce|message|includes|join|sort|find|some|every|has|get|set|trim|toString|keys|values|entries|indexOf|replace|split|startsWith|endsWith|toFixed|status)$/;
  return { maydonlar: [...maydon].filter((x) => !shovqin.test(x)).sort(), mijozlar: [...iste].sort() };
}

/** Jurnalga tegadigan (yozadigan/o'qiydigan) RPC lar: SO'NGGI ta'riflar (infratuzilma funksiyalari chiqarib tashlangan). */
export function jurnalFunksiyalari() {
  return funksiyalar().filter((f) => f.logda && !/^_?t2_arxiv|^_t2_arxiv|^_t2_onboarding|dieta_log_kompakt|^_t2_hr_log/.test(f.nom));
}

export function inventarSkelet() {
  const out = [];
  for (const f of jurnalFunksiyalari()) {
    const { maydonlar, mijozlar } = mijozMaydonlari(f.nom);
    out.push({ rpc: f.nom, imzo: f.key, fayl: f.file, command: commandAniqla(f.body), mijoz_maydonlari: maydonlar, mijozlar });
  }
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))) {
  process.stdout.write(JSON.stringify(inventarSkelet(), null, 1));
}
