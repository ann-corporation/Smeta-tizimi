import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Bosh ekran (/q/bosh) va Suhbatlar (/q/a/suhbatlar) qorong'i mavzuda o'qiladi.
 * Ilova mavzusi `<html data-mavzu>` + dizayn tokenlari bilan boshqariladi; Tailwind v4 `dark:`
 * varianti esa OT darajasidagi `prefers-color-scheme` ga bog'liq (sinfga emas). Shuning uchun
 * `bg-white` / `dark:*` juftliklari oq panel + och matn beradi. Token sinflaridan (bg-surface,
 * border-border, ...) foydalaning.
 */
const FAYLLAR = ['SuhbatlarSahifa.tsx', 'Havola.tsx', 'Maxfiylik.tsx'];

describe('suhbat/bosh: mavzu tokenlari', () => {
  for (const f of FAYLLAR) {
    it(`${f}: bg-white yoki dark: varianti yo'q`, () => {
      const matn = readFileSync(join(__dirname, f), 'utf8');
      expect(matn).not.toMatch(/\bbg-white\b/);
      expect(matn).not.toMatch(/\bdark:/);
    });
  }
});
