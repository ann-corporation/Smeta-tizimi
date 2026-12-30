// @vitest-environment node
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import { DALA_ROLLARI } from './dala-rol';

it('bazadagi obyekt doirasi ro\'yxatidagi har rol biriktirish oynasida dala roli', () => {
  const papka = resolve(__dirname, '../../../../supabase/migrations');
  const fayl = readdirSync(papka).filter((f) => /^\d{14}_.*\.sql$/.test(f) && !/\.(rollback|acceptance)\.sql$/.test(f)).sort()
    .filter((f) => /create or replace function public\._t2_obyekt_doira_ok\(/.test(readFileSync(resolve(papka, f), 'utf8'))).at(-1)!;
  const sql = readFileSync(resolve(papka, fayl), 'utf8').split('function public._t2_obyekt_doira_ok(')[1];
  const rollar = [.../v_rol in \(([^)]+)\)/.exec(sql)![1].matchAll(/'([a-z_]+)'/g)].map((x) => x[1]);
  expect(rollar.length).toBeGreaterThan(3);
  expect(rollar.filter((r) => !DALA_ROLLARI.includes(r))).toEqual([]);
});
