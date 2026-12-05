// Q2-c 1-qism (20270208001100) - pglite: kafolat_dalvo yopilgan aloqa/obyektda yoziladi. Asl funksiya 20261106240000 dan; bog'liq jadvallar/yordamchilar stub.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const moduleName = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(moduleName);
const db = new PGlite();
const sql = (f) => readFile(new URL(f, import.meta.url), 'utf8');
const q = async (s) => (await db.query(s)).rows;
const NOM = '20270208001100_t2_murojaat_kafolat_istisno_v1';
const yoz = async (aloqa, turi, obyekt = 'null') =>
  (await q(`select public.t2_tomon_murojaat_yarat_v1(1, 10, ${aloqa}, '${turi}', 'Sarlavha', 'matn', 'oddiy', null, ${obyekt}, null, null) r`))[0].r;
try {
  await db.exec('create role anon; create role authenticated; create role service_role;');
  await db.exec(`
    create table public.t2_tomon_aloqa (id bigint primary key, taklif_kompaniya_id bigint, qabul_kompaniya_id bigint, holat text);
    create table public.t2_obyekt (id bigint primary key, kompaniya_id bigint, holat text);
    create table public.t2_tomon_murojaat_turi (kalit text primary key, faol boolean);
    insert into public.t2_tomon_murojaat_turi values ('kafolat_dalvo', true), ('nuqson', true);
    create table public.t2_tomon_murojaat (id bigint generated always as identity primary key, aloqa_id bigint, turi text, beruvchi_kompaniya_id bigint, ijrochi_kompaniya_id bigint, obyekt_id bigint, joy text, sarlavha text, matn text, muhimlik text, muddat date, beruvchi_actor_id bigint, operation_id uuid, holat text default 'ochiq');
    create table public.t2_tomon_hodisa (aloqa_id bigint, murojaat_id bigint, kompaniya_id bigint, actor_id bigint, tur text, matn text, meta jsonb);
    create function public._t2_tomon_azo(a bigint, k bigint, r text) returns void language sql as $$ select $$;
    create function public._t2_tomon_qarshi(a public.t2_tomon_aloqa, k bigint) returns bigint language sql as $$ select 20::bigint $$;
    create function public.t2_tomon_ruxsat_bor(a bigint, b bigint, c text, d text, e bigint) returns boolean language sql as $$ select true $$;
    insert into public.t2_tomon_aloqa values (1,10,20,'faol'), (2,10,20,'yopilgan'), (3,10,20,'toxtatilgan'), (4,10,null,'yopilgan'), (5,10,20,'rad'), (6,10,20,'taklif'), (7,10,20,'bekor');
    insert into public.t2_obyekt values (100,10,'faol'), (101,10,'yakunlangan'), (102,10,'bekor');
  `);
  const m = await sql('../migrations/20261106240000_t2_tomon_murojaat_v1.sql');
  const a = m.indexOf('create or replace function public.t2_tomon_murojaat_yarat_v1');
  await db.exec(m.slice(a, m.indexOf('end $$;', a) + 7));
  // eski xulq
  assert.equal((await yoz(2, 'kafolat_dalvo')).code, 'HOLAT', 'eski: yopilgan aloqada rad');
  const mig = await sql(`../migrations/${NOM}.sql`);
  await db.exec(mig); await db.exec(mig);
  // yangi xulq
  assert.equal((await yoz(2, 'kafolat_dalvo')).ok, true, 'kafolat yopilgan aloqada OK');
  assert.equal((await yoz(3, 'kafolat_dalvo')).ok, true, 'kafolat toxtatilgan aloqada OK');
  assert.equal((await yoz(1, 'kafolat_dalvo')).ok, true, 'faol aloqa o\'zgarmadi');
  assert.equal((await yoz(2, 'nuqson')).code, 'HOLAT', 'boshqa tur yopilgan aloqada HOLAT');
  assert.equal((await yoz(3, 'nuqson')).code, 'HOLAT', 'boshqa tur toxtatilgan aloqada HOLAT');
  for (const id of [4, 5, 6, 7]) assert.equal((await yoz(id, 'kafolat_dalvo')).code, 'HOLAT', `hech qachon qabul qilinmagan/rad aloqa ${id} rad`);
  assert.equal((await yoz(2, 'kafolat_dalvo', 101)).ok, true, 'kafolat yakunlangan obyektda OK');
  assert.equal((await yoz(2, 'kafolat_dalvo', 102)).ok, true, 'kafolat bekor obyektda OK');
  assert.equal((await yoz(1, 'nuqson', 101)).code, 'OBYEKT_BEGONA', 'boshqa tur yakunlangan obyektda rad');
  assert.equal((await yoz(1, 'nuqson', 100)).ok, true, 'boshqa tur faol obyektda OK');
  assert.equal((await q((await sql(`../migrations/${NOM}.acceptance.sql`)).replace(/^--[^\n]*\n/, '').split(';')[0]))[0].ok, true, 'acceptance ACC1');
  // grant: faqat service_role
  assert.equal((await q(`select has_function_privilege('authenticated','public.t2_tomon_murojaat_yarat_v1(bigint,bigint,bigint,text,text,text,text,date,bigint,text,uuid)','execute') e, has_function_privilege('service_role','public.t2_tomon_murojaat_yarat_v1(bigint,bigint,bigint,text,text,text,text,date,bigint,text,uuid)','execute') s`))[0].e, false);
  // rollback
  await db.exec(await sql(`../migrations/${NOM}.rollback.sql`));
  assert.equal((await yoz(2, 'kafolat_dalvo')).code, 'HOLAT', 'rollback: yopilgan aloqada yana rad');
  assert.equal((await yoz(2, 'kafolat_dalvo', 101)).code, 'HOLAT');
  assert.equal((await yoz(1, 'kafolat_dalvo', 101)).code, 'OBYEKT_BEGONA', 'rollback: yakunlangan obyekt yana rad');
  assert.equal((await yoz(1, 'kafolat_dalvo', 100)).ok, true, 'rollback: faol holat ishlaydi');
  console.log('murojaat-kafolat-istisno pglite OK (rollback bilan)');
} catch (e) { console.error('FAIL', e.message, e.position ?? ''); process.exitCode = 1; } finally { await db.close(); }
