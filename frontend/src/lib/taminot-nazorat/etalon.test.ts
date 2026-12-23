import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, it } from 'vitest';

/** Bitta raqam qoidasi: ta'minot nazorati va F-2 signali serverda hisoblanadi; etalon hisob ilova kodiga qaytib kirmasin. */
it('etalon hisob faqat testlarda ishlatiladi', () => {
  const buzgan: string[] = [];
  const yur = (d: string) => { for (const x of readdirSync(d, { withFileTypes: true })) {
    const p = join(d, x.name);
    if (x.isDirectory()) { yur(p); continue; }
    if (!/\.tsx?$/.test(x.name) || /\.(test|fixture)\.tsx?$/.test(x.name)) continue;
    if (/from '[^']*(taminot-nazorat|\.)\/(etalon|server-namuna\.fixture)'|import\('[^']*taminot-nazorat\/(etalon|server-namuna\.fixture)'\)/.test(readFileSync(p, 'utf8'))) buzgan.push(p);
  } };
  yur(resolve(__dirname, '../..'));
  expect(buzgan).toEqual([]);
});
