// Q2-a (20270208000900) - pglite: qabul_nuqson / kafolat_dalvo murojaat turlari. Asl katalog DDL + seed 20261106240000 dan.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const moduleName = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(moduleName);
const db = new PGlite();
const sql = (f) => readFile(new URL(f, import.meta.url), 'utf8');
const q = async (s) => (await db.query(s)).rows;
const NOM = '20270208000900_t2_murojaat_qabul_turlari_v1';
try {
  await db.exec('create role anon; create role authenticated;');
  const m = await sql('../migrations/20261106240000_t2_tomon_murojaat_v1.sql');
  const a = m.indexOf('create table if not exists public.t2_tomon_murojaat_turi');
  await db.exec(m.slice(a, m.indexOf('on conflict (kalit) do nothing;', a) + 31));
  await db.exec(`create table public.t2_tomon_murojaat (id bigint generated always as identity primary key, turi text not null references public.t2_tomon_murojaat_turi(kalit))`);
  const mig = await sql(`../migrations/${NOM}.sql`);
  await db.exec(mig); await db.exec(mig);
  assert.equal((await q(`select count(*)::int c from public.t2_tomon_murojaat_turi where kalit in ('qabul_nuqson','kafolat_dalvo') and faol`))[0].c, 2);
  assert.equal((await q(`select count(*)::int c from public.t2_tomon_murojaat_turi`))[0].c, 10, 'mavjud 8 tur o\'zgarmadi');
  assert.equal((await q((await sql(`../migrations/${NOM}.acceptance.sql`)).replace(/^--[^\n]*\n/, '')))[0].ok, true, 'acceptance');
  await db.exec(`insert into public.t2_tomon_murojaat (turi) values ('kafolat_dalvo')`);
  await db.exec(await sql(`../migrations/${NOM}.rollback.sql`));
  const r = await q(`select kalit, faol from public.t2_tomon_murojaat_turi where kalit in ('qabul_nuqson','kafolat_dalvo') order by 1`);
  assert.deepEqual(r, [{ kalit: 'kafolat_dalvo', faol: false }], 'rollback: ishlatilgani faol=false, ishlatilmagani o\'chdi');
  await db.exec(mig);
  assert.equal((await q(`select count(*)::int c from public.t2_tomon_murojaat_turi where kalit in ('qabul_nuqson','kafolat_dalvo') and faol`))[0].c, 2, 'qayta qo\'llash qayta yoqadi');
  console.log('murojaat-qabul-turlari pglite OK (6 tekshiruv)');
} catch (e) { console.error('FAIL', e.message); process.exitCode = 1; } finally { await db.close(); }
