// Post fayllarini o'qish va tekshirish (yubor.mjs ishlatadi; `node ops/qollanma/postlar.mjs` - faqat tekshiruv).
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PAPKA, CHIQISH, sozlama } from './lib.mjs';

export const POSTLAR = join(PAPKA, 'postlar');
export const MAX_SURATLI = 1000;   // frontend/functions/_shared/telegram-kanal.ts: media bor bo'lsa matn <= 1000
export const MAX_RU = 1000;
export const MAX_MUNDARIJA = 4000;

export function oqi(fayl) {
  const x = readFileSync(join(POSTLAR, fayl), 'utf8').replace(/\r\n/g, '\n');
  const m = x.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) throw new Error(`${fayl}: front matter (---) yo'q`);
  const meta = {};
  for (const q of m[1].split('\n')) { const i = q.indexOf(':'); if (i > 0) meta[q.slice(0, i).trim()] = q.slice(i + 1).trim(); }
  const bol = (nom) => { const r = m[2].match(new RegExp(`^## ${nom}\\n([\\s\\S]*?)(?=^## |$(?![\\s\\S]))`, 'm')); return r ? r[1].trim() : ''; };
  return { fayl, ...meta, tartib: Number(meta.tartib), uz: bol('UZ'), ru: bol('RU') };
}

export const hammasi = () => readdirSync(POSTLAR).filter((f) => f.endsWith('.md')).sort().map(oqi).sort((a, b) => a.tartib - b.tartib);

export function tekshir(posts = hammasi(), cfg = sozlama()) {
  const xato = [];
  const bolimlar = new Set(cfg.stsenariylar.map((s) => s.bolim));
  const slug = new Set();
  for (const p of posts) {
    const e = (m) => xato.push(`${p.fayl}: ${m}`);
    if (!p.slug) e('slug yo\'q'); else if (slug.has(p.slug)) e('slug takror'); else slug.add(p.slug);
    if (!Number.isFinite(p.tartib)) e('tartib yo\'q');
    if (!p.uz) e('UZ bo\'lim yo\'q'); if (!p.ru) e('RU bo\'lim yo\'q');
    const mundarija = p.slug === 'mundarija';
    if (!mundarija) {
      if (p.uz.length > MAX_SURATLI) e(`UZ ${p.uz.length} belgi (> ${MAX_SURATLI})`);
      if (p.ru.length > MAX_RU) e(`RU ${p.ru.length} belgi (> ${MAX_RU})`);
      if (!/https:\/\/qurai\.uz\//.test(p.uz)) e('UZ da qurai.uz havolasi yo\'q');
      if (!/^\s*1\./m.test(p.uz)) e('UZ da raqamlangan qadamlar yo\'q');
      if (!p.sahifa?.startsWith('https://qurai.uz/')) e('sahifa https://qurai.uz/ bilan boshlanishi kerak');
      if (!bolimlar.has(p.bolim)) e(`bolim "${p.bolim}" scenariylar.json da yo'q`);
      if (!p.rasm && !p.video) e('rasm yoki video ko\'rsatilmagan');
      if (p.rasm && !cfg.stsenariylar.some((s) => `${s.bolim}/${s.nn}-${s.nom}.png` === p.rasm)) e(`rasm "${p.rasm}" hech bir stsenariydan chiqmaydi`);
      if (p.video && !cfg.videolar.some((v) => `${v.bolim}/${v.nom}.mp4` === p.video)) e(`video "${p.video}" hech bir videodan chiqmaydi`);
    } else if (p.uz.length > MAX_MUNDARIJA) e('mundarija juda uzun');
  }
  return xato;
}

export const mavjud = (rel) => existsSync(join(CHIQISH, rel));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const p = hammasi(); const x = tekshir(p);
  console.log(`${p.length} post, ${x.length} xato`); for (const q of x) console.log(' -', q);
  process.exit(x.length ? 1 : 0);
}
