// Migratsiya fayllaridan HAQIQIY ta'riflarni o'qish (nusxa EMAS). pglite testlari uchun umumiy yordamchi.
// - bo'lish: top-level `;` bo'yicha, $tag$..$tag$, '..', E'..', "..", -- va /* */ ni hisobga olib;
// - songiTarif: funksiyaning ENG OXIRGI `create [or replace] function public.<nom>(<imzo>)` ta'rifi (fayl nomi tartibida);
// - jadvalDDL: `create table public.<nom>` + undan keyingi `alter table public.<nom> add column` lar (haqiqiy DDL);
// - bolak: DO-blokning faqat kerakli bo'limi (bir DO blok bir nechta nishonni yamasa — boshqa nishonlar qirqib tashlanadi,
//   qolgan matn HAQIQIY fayldan olinadi).
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const MIG_DIR = fileURLToPath(new URL('../../migrations/', import.meta.url));
export const fayllar = readdirSync(MIG_DIR).filter(f => f.endsWith('.sql') && !/\.(rollback|acceptance|reconciliation)\.sql$/.test(f)).sort();
const kesh = new Map();
export const oqi = f => { if (!kesh.has(f)) kesh.set(f, readFileSync(MIG_DIR + f, 'utf8')); return kesh.get(f); };

/** SQL matnini top-level iboralarga bo'ladi (izohlar saqlanadi, bo'sh iboralar tashlanadi). */
export function boL(sql) {
  const out = []; let i = 0, start = 0; const n = sql.length;
  while (i < n) {
    const c = sql[i], d = sql[i + 1];
    if (c === '-' && d === '-') { while (i < n && sql[i] !== '\n') i++; continue; }
    if (c === '/' && d === '*') { const j = sql.indexOf('*/', i + 2); i = j < 0 ? n : j + 2; continue; }
    if (c === '$') {
      const m = /^\$([A-Za-z_][A-Za-z_0-9]*)?\$/.exec(sql.slice(i, i + 64));
      if (m) { const j = sql.indexOf(m[0], i + m[0].length); i = j < 0 ? n : j + m[0].length; continue; }
    }
    if (c === "'" ) {
      const esc = i > 0 && /[eE]/.test(sql[i - 1]) && (i < 2 || !/[A-Za-z0-9_]/.test(sql[i - 2]));
      i++;
      while (i < n) {
        if (esc && sql[i] === '\\') { i += 2; continue; }
        if (sql[i] === "'") { if (sql[i + 1] === "'") { i += 2; continue; } break; }
        i++;
      }
      i++; continue;
    }
    if (c === '"') { i++; while (i < n && sql[i] !== '"') i++; i++; continue; }
    if (c === ';') { const s = sql.slice(start, i + 1).trim(); if (/[^\s;]/.test(s.replace(/--[^\n]*/g, ''))) out.push(s); start = i + 1; }
    i++;
  }
  const tail = sql.slice(start).trim();
  if (/[^\s;]/.test(tail.replace(/--[^\n]*/g, ''))) out.push(tail);
  return out;
}
const tozala = s => s.replace(/^(\s*--[^\n]*\n)+/g, '').trim();
export const iboralar = f => boL(oqi(f)).map(tozala);
const kichik = s => s.toLowerCase();

/** Funksiya ta'rifi iborasi shu nom + (ixtiyoriy) argumentlar soni bilanmi. */
function funksiyaMi(s, nom, argSoni) {
  const m = new RegExp(`^create\\s+(or\\s+replace\\s+)?function\\s+(public\\.)?${nom}\\s*\\(`, 'i').exec(s);
  if (!m) return false;
  if (argSoni == null) return true;
  const ochil = s.indexOf('(', m.index + m[0].length - 1); let d = 0, k = ochil, a = 0, bor = false;
  for (; k < s.length; k++) {
    const ch = s[k];
    if (ch === '(') d++; else if (ch === ')') { d--; if (d === 0) break; }
    else if (d === 1 && ch === ',') a++; else if (d === 1 && !/\s/.test(ch)) bor = true;
  }
  return (bor ? a + 1 : 0) === argSoni;
}

/** Funksiyaning ENG OXIRGI ta'rifi: {fayl, sql}. argSoni — qayta yuklangan (overload) imzoni ajratish uchun. */
export function songiTarif(nom, argSoni, { gacha } = {}) {
  let topildi = null;
  for (const f of fayllar) {
    if (gacha && f >= gacha) break;
    if (!kichik(oqi(f)).includes(nom.toLowerCase())) continue;
    for (const s of iboralar(f)) if (funksiyaMi(s, nom, argSoni)) topildi = { fayl: f, sql: s.replace(/;\s*$/, '') };
  }
  if (!topildi) throw new Error(`migratsiyalarda funksiya topilmadi: ${nom}/${argSoni ?? '*'}`);
  return topildi;
}

/** Berilgan faylning to'liq (begin/commit siz) iboralari; filtr(s) false qaytarsa — o'tkaziladi. */
export function faylIboralari(f, filtr = () => true) {
  return iboralar(f).filter(s => !/^(begin|commit|rollback)\s*;?$/i.test(s)).filter(filtr);
}

/** `create table public.<nom>` + keyingi `alter table public.<nom> add column ...` lar. */
export function jadvalDDL(nom, { gacha } = {}) {
  const out = []; const re = new RegExp(`^create\\s+table\\s+(if\\s+not\\s+exists\\s+)?public\\.${nom}\\s*\\(`, 'i');
  const alt = new RegExp(`^alter\\s+table\\s+(if\\s+exists\\s+)?(only\\s+)?public\\.${nom}\\s+add\\s+column`, 'i');
  for (const f of fayllar) {
    if (gacha && f >= gacha) break;
    if (!kichik(oqi(f)).includes(nom.toLowerCase())) continue;
    for (const s of iboralar(f)) if (re.test(s) || alt.test(s)) out.push({ fayl: f, sql: s });
  }
  if (!out.length) throw new Error('jadval DDL topilmadi: ' + nom);
  return out;
}

/** DO blokni (tag bo'yicha, n-chisi) topadi va FAQAT `dan`..`gacha` oralig'ini qoldiradi (prolog/epilog haqiqiy matndan). */
export function bolak(f, { tarkib, dan, gacha, n = 0 }) {
  const bloklar = iboralar(f).filter(s => /^do\s+(\$[A-Za-z_0-9]*\$)/i.test(s) && (tarkib ? s.includes(tarkib) : true));
  const s = bloklar[n]; if (!s) throw new Error(`DO blok topilmadi: ${f} / ${tarkib}`);
  const tag = /^do\s+(\$[A-Za-z_0-9]*\$)/i.exec(s)[1];
  const bosh = s.indexOf(tag) + tag.length; const oxir = s.lastIndexOf(tag);
  const tana = s.slice(bosh, oxir);
  const bi = tana.search(/\bbegin\b/i); if (bi < 0) throw new Error('begin yo\'q: ' + f);
  const prolog = tana.slice(0, bi + 5); const ish = tana.slice(bi + 5);
  const i0 = dan ? ish.indexOf(dan) : 0; if (i0 < 0) throw new Error(`anchor yo'q (dan): ${dan}`);
  let i1 = gacha ? ish.indexOf(gacha, i0 + (dan ? dan.length : 0)) : ish.lastIndexOf('end');
  if (i1 < 0) throw new Error(`anchor yo'q (gacha): ${gacha}`);
  if (!gacha) i1 = ish.lastIndexOf('end');
  return `do ${tag}${prolog}\n${ish.slice(i0, i1)}\nend ${tag};`;
}
