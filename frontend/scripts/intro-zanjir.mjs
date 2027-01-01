#!/usr/bin/env node
/**
 * Intro («/») yuklama qo'riqchisi (INTRO-TEZLIK-20261203).
 * Ommaviy bosh sahifa yuklanganda doim keladigan chunklar: kirish skripti (index.html) + main.tsx dan dinamik import qilinadigan App
 * va ularning STATIK import zanjiri. Shu to'plamda admin kodi bo'lmasligi va chunklar soni/hajmi byudjetdan oshmasligi shart.
 *
 * Ishlatish:  npx vite build --outDir dist-intro --emptyOutDir --manifest && node scripts/intro-zanjir.mjs dist-intro
 * (npm run intro:tekshir shuni bajaradi). Faqat manifest o'qiladi — tez.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Intro yuklamasi uchun chegaralar. Oshsa — avval sababini toping (yangi statik import?), keyin byudjetni emas, importni tuzating. */
export const BYUDJET = { maxChunk: 30, maxKB: 900 };
/** Intro zanjirida bo'lmasligi kerak bo'lgan manba fayllar (manifest kaliti). */
export const TAQIQ_MANBA = [/^src\/(admin|test02|boss|erp)\//, /^src\/umumiy\/ui\/AiHelper\.tsx$/, /^src\/api\/t2-/];
/** Shared chunk nomlari: ma'lumot qatlami (supabase, hisob yadrosi) intro'ga tushmasligi kerak. */
export const TAQIQ_NOM = ['supabase', 'hisob-yadro'];
const APP_KALIT = 'src/App.tsx';
const KIRISH_KALIT = 'src/kirish/KirishSahifa.tsx';

/** @param {Record<string, any>} manifest Vite manifest.json */
export function introZanjir(manifest) {
  const kirish = Object.keys(manifest).find((k) => manifest[k].isEntry && k.endsWith('index.html'));
  if (!kirish) throw new Error('manifestda kirish (index.html) topilmadi');
  const korildi = new Set();
  const yur = (k) => { if (!k || korildi.has(k) || !manifest[k]) return; korildi.add(k); for (const i of manifest[k].imports ?? []) yur(i); };
  yur(kirish);
  yur(APP_KALIT); // main.tsx: `import('./App.tsx')` — doim yuklanadi
  yur(KIRISH_KALIT); // `/` da main.tsx uni App bilan birga yuklaydi (kirish-yuklagich)
  const chunklar = [...korildi];
  const taqiqli = chunklar.filter((k) => TAQIQ_MANBA.some((r) => r.test(k)) || TAQIQ_NOM.includes(manifest[k].name));
  return { chunklar, taqiqli };
}

/** @param {string} dist */
export function introHajmKB(manifest, chunklar, dist) {
  let b = 0;
  for (const k of chunklar) { try { b += statSync(join(dist, manifest[k].file)).size; } catch { /* fayl yo'q */ } }
  return b / 1024;
}

function main() {
  const dist = process.argv[2] ?? 'dist';
  const yol = join(dist, '.vite', 'manifest.json');
  if (!existsSync(yol)) { console.error(`manifest yo'q: ${yol}\nAvval: npx vite build --outDir ${dist} --manifest`); process.exit(2); }
  const manifest = JSON.parse(readFileSync(yol, 'utf8'));
  const { chunklar, taqiqli } = introZanjir(manifest);
  const kb = introHajmKB(manifest, chunklar, dist);
  console.log(`intro: ${chunklar.length} chunk, ${kb.toFixed(0)} KB (byudjet: ${BYUDJET.maxChunk} chunk, ${BYUDJET.maxKB} KB)`);
  const xato = [];
  if (taqiqli.length) xato.push('intro zanjirida taqiqlangan modul/chunk: ' + taqiqli.join(', '));
  if (chunklar.length > BYUDJET.maxChunk) xato.push(`chunklar ${chunklar.length} > ${BYUDJET.maxChunk}`);
  if (kb > BYUDJET.maxKB) xato.push(`hajm ${kb.toFixed(0)} KB > ${BYUDJET.maxKB} KB`);
  if (xato.length) { console.error('XATO: ' + xato.join('\n      ')); process.exit(1); }
  console.log('OK');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
