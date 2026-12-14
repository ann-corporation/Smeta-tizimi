#!/usr/bin/env node
/**
 * Yangi qobiq reestrini (`src/qobiq/qobiq-reestr.json`: bo'limlar, obyekt tablari, Asboblar panjarasi) Windows/Android (Kotlin :shared)
 * uchun `android-native/shared/src/main/resources/qobiq/qobiq-reestr.json` ga AYNAN (bayt-bayt) nusxalaydi. Ilovalar shu nusxani o'qiydi,
 * shuning uchun sayt, Windows va Android bir xil bo'lim, tab va asbob ro'yxatini ko'rsatadi. Nusxa qo'lda tahrirlanmaydi.
 *
 *   node scripts/qobiq-reestr-ilova.mjs          -> nusxani yozadi
 *   node scripts/qobiq-reestr-ilova.mjs --check  -> nusxa eskirgan bo'lsa 1 bilan chiqadi (CI: src/lib/ilova/qobiq-reestr-ilova.test.ts)
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const MANBA = resolve(root, 'src', 'qobiq', 'qobiq-reestr.json');
export const NUSXA = resolve(root, '..', 'android-native', 'shared', 'src', 'main', 'resources', 'qobiq', 'qobiq-reestr.json');

/** Nusxa manba bilan bayt-bayt bir xilmi. */
export function mos() {
  return existsSync(NUSXA) && readFileSync(NUSXA).equals(readFileSync(MANBA));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  JSON.parse(readFileSync(MANBA, 'utf8')); // buzilgan JSON nusxalanmasin
  if (process.argv.includes('--check')) {
    if (!mos()) { console.error('qobiq-reestr (ilova nusxasi) eskirgan. Ishga tushiring: node scripts/qobiq-reestr-ilova.mjs'); process.exit(1); }
    console.log('qobiq-reestr (ilova nusxasi): mos');
  } else {
    mkdirSync(dirname(NUSXA), { recursive: true });
    writeFileSync(NUSXA, readFileSync(MANBA));
    console.log('qobiq-reestr (ilova nusxasi): yozildi ->', NUSXA);
  }
}
