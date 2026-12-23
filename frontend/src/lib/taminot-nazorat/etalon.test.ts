import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, it } from 'vitest';

/**
 * Bitta raqam qoidasi: ta'minot nazorati va F-2 signali serverda hisoblanadi; etalon hisob ilova kodiga qaytib kirmasin.
 * Uch modul etalonni eski nomi bilan qayta eksport qiladi (mavjud testlar uchun), shuning uchun funksiya nomlari ham tekshiriladi.
 */
const FASAD = /[\\/]taminot-nazorat[\\/](etalon|hisob|solishtirma|narxsiz-sabab)\.ts$/;
const NOMLAR = /import \{[^}]*\b(nazoratHisobla|xulosaChiqar|oyBilanSolishtir|tortNarx|tortXulosa|realNarxTopuvchi|yopishTahlili|narxsizSabablari)\b[^}]*\} from/;
it('etalon hisob faqat testlarda ishlatiladi', () => {
  const buzgan: string[] = []; let fasad = 0;
  const yur = (d: string) => { for (const x of readdirSync(d, { withFileTypes: true })) {
    const p = join(d, x.name);
    if (x.isDirectory()) { yur(p); continue; }
    if (!/\.tsx?$/.test(x.name) || /\.(test|fixture)\.tsx?$/.test(x.name)) continue;
    if (FASAD.test(p)) { fasad += 1; continue; }
    const s = readFileSync(p, 'utf8');
    if (NOMLAR.test(s) || /from '[^']*(taminot-nazorat|\.)\/(etalon|server-namuna\.fixture)'|import\('[^']*taminot-nazorat\/(etalon|server-namuna\.fixture)'\)/.test(s)) buzgan.push(p);
  } };
  yur(resolve(__dirname, '../..'));
  expect(fasad).toBe(4);
  expect(buzgan).toEqual([]);
});
