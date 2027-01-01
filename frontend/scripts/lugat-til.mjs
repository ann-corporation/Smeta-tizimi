/**
 * Bir tilli lug'at (2026-12-30): ilgari ruscha ochgan odam sahifa chizilishidan oldin rus VA ingliz lug'atini birga yuklardi (3.8 MB).
 * Yig'ishda `src/i18n/lugat/til-ru.ts` va `til-en.ts` o'rniga faqat o'sha tilning tayyor jadvali qo'yiladi (JSON.parse — tez o'qiladi).
 * Qoida `src/i18n/lugat/index.ts` bilan bir xil: qism/*.json fayl nomi tartibida, asosiy `<til>.json` ustun (tekshiruv: lugat-til.test.mjs).
 * Dev, vitest va functions da plagin ishlamaydi — u yerda fayllarning o'zi to'liq lug'atdan oladi.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const oqi = (yol) => JSON.parse(readFileSync(yol, 'utf8'));

/** @param {string} dir src/i18n/lugat @param {'ru' | 'en'} til @returns {Record<string, string>} */
export function lugatYig(dir, til) {
  const natija = {};
  for (const fayl of readdirSync(join(dir, 'qism')).filter((f) => f.endsWith('.json')).sort()) {
    for (const [kalit, tarjima] of Object.entries(oqi(join(dir, 'qism', fayl)))) {
      if (tarjima?.[til] != null) natija[kalit] = tarjima[til];
    }
  }
  return { ...natija, ...oqi(join(dir, `${til}.json`)) };
}

/** Vite plagini (faqat `vite build`). @param {string} dir src/i18n/lugat */
export function lugatTilPlagini(dir) {
  return {
    name: 'lugat-til',
    apply: 'build',
    enforce: 'pre',
    load(id) {
      const m = /\/i18n\/lugat\/til-(ru|en)\.ts$/.exec(id.replaceAll('\\', '/'));
      if (!m) return null;
      return `export default JSON.parse(${JSON.stringify(JSON.stringify(lugatYig(dir, m[1])))});`;
    },
  };
}
