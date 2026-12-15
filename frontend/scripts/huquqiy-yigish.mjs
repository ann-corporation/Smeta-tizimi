#!/usr/bin/env node
/**
 * Huquqiy hujjat versiyalari: matn xeshi (qaysi aniq matn qabul qilingani isbotlanadi).
 *   node scripts/huquqiy-yigish.mjs          -> src/lib/huquqiy/versiyalar.generated.json ni yozadi
 *   node scripts/huquqiy-yigish.mjs --check  -> eskirgan bo'lsa 1 bilan chiqadi (CI: src/lib/huquqiy/huquqiy.test.ts)
 * Manba: `sayt-matn/<slug>.{uz,ru}.html` (rejim bloklari va {{...}} o'rinbosarlari bilan, qiymat qo'yilmagan SHABLON matn),
 * versiya yorlig'i: `sayt-matn/huquqiy-versiya.json`. Xesh = sha256(uz + "\n\0\n" + ru), qator oxiri LF ga keltirilgan.
 * Matn o'zgarsa: yorliqni oshiring, bu skriptni ishga tushiring va YANGI migratsiyada t2_royxat_hujjat_versiya ga yangi qator qo'shing
 * (eskisi joriy=false) - shunda hamma foydalanuvchi qayta rozilik beradi. Tahrir qilingan matn eski versiya nomi bilan QOLMASIN.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ILDIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CHIQISH = join(ILDIZ, 'src/lib/huquqiy/versiyalar.generated.json');
/** hujjat kodi (bazadagi) -> ochiq sahifa slugi */
export const HUJJATLAR = { shartlar: 'sinov-shartlar', maxfiylik: 'maxfiylik-siyosati', shaxsiy_malumot: 'rozilik' };

const oqi = (nom) => readFileSync(join(ILDIZ, 'sayt-matn', nom), 'utf8').replace(/\r\n/g, '\n');
export function yigish() {
  const yorliq = JSON.parse(oqi('huquqiy-versiya.json'));
  const out = {};
  for (const [kod, slug] of Object.entries(HUJJATLAR)) {
    const versiya = String(yorliq[kod] ?? '');
    if (!/^\d{4}-\d{2}-\d{2}(-[a-z0-9]+)?$/.test(versiya)) throw new Error(`huquqiy-versiya.json: ${kod} yorlig'i noto'g'ri`);
    const hash = createHash('sha256').update(`${oqi(`${slug}.uz.html`)}\n\0\n${oqi(`${slug}.ru.html`)}`).digest('hex');
    out[kod] = { versiya, hash, sahifa: `/${slug}` };
  }
  return JSON.stringify(out, null, 2) + '\n';
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const kutilgan = yigish();
  let hozir = ''; try { hozir = readFileSync(CHIQISH, 'utf8').replace(/\r\n/g, '\n'); } catch { /* yo'q */ }
  if (process.argv.includes('--check')) {
    if (hozir !== kutilgan) { console.error('huquqiy-yigish: eskirgan. Ishga tushiring: node scripts/huquqiy-yigish.mjs'); process.exit(1); }
    console.log('huquqiy-yigish: mos');
  } else { writeFileSync(CHIQISH, kutilgan, 'utf8'); console.log('huquqiy-yigish: yozildi'); }
}
