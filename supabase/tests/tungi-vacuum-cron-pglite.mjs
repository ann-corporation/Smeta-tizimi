// Local synthetic-only test for 20270202000400_tungi_vacuum_cron_v1 (prod'ga tegilmaydi).
// pg_cron o'rniga stub `cron` sxemasi (job/schedule/alter_job/unschedule). Ishga tushirish:
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/tungi-vacuum-cron-pglite.mjs
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const runtime = process.env.PGLITE_DIR;
const { PGlite } = await import(runtime ? pathToFileURL(resolve(runtime, 'dist/index.js')).href : '@electric-sql/pglite');
const db = new PGlite();
const nom = '20270202000400_tungi_vacuum_cron_v1';
const rd = (s) => readFile(new URL(`../migrations/${nom}${s}.sql`, import.meta.url), 'utf8');
const [migr, rb, acc] = [await rd(''), await rd('.rollback'), await rd('.acceptance')];

await db.exec(`
  create extension if not exists plpgsql;
  create schema cron; create schema snapshot;
  create table pg_extension_stub(x int);
  create table cron.job(jobid bigserial primary key, jobname text unique, schedule text, command text, active boolean default true);
  create function cron.schedule(n text, s text, c text) returns bigint language sql as
    $$insert into cron.job(jobname, schedule, command) values (n, s, c) returning jobid$$;
  create function cron.unschedule(n text) returns boolean language sql as $$delete from cron.job where jobname = n returning true$$;
  create function cron.unschedule(n bigint) returns boolean language sql as $$delete from cron.job where jobid = n returning true$$;
  create function cron.alter_job(j bigint, active boolean default null) returns void language sql as
    $$update cron.job set active = coalesce(alter_job.active, job.active) where jobid = j$$;
  create table t2_qator(id int); create table t2_akt_qator(id int); create table t2_qator_muhr(id int);
  create table snapshot.bolak_mazmun(id int); create table snapshot.obyekt_snapshot_bolak(id int);
  create table t2_audit_log(id int); create table t2_smeta_ozgarish(id int); create table t2_aosr(id int);
  create table t2_ozgarish(id int);   -- t2_signal ATAYLAB yo'q: o'tkazib yuborilishi kerak
  -- boshqa tungi job (to'qnashuvni tekshirish uchun emas, tegilmasligini tekshirish uchun)
  insert into cron.job(jobname, schedule, command) values ('t2-obyekt-snapshot-kunlik', '0 21 * * *', 'select 1');
`);
// pg_cron mavjud deb ko'rsatish: pg_extension ga qator qo'shib bo'lmaydi — migratsiya sharti uchun haqiqiy extension nomi kerak;
// pglite'da pg_cron yo'q, shuning uchun shartni sinov uchun almashtiramiz (faqat testda).
const sinov = (s) => s.replaceAll("select 1 from pg_extension where extname = 'pg_cron'", 'select 1');
let checks = 0;
const ok = (m) => { checks++; console.log('ok', m); };

await db.exec(sinov(migr)); ok('migratsiya ishladi');
const { rows } = await db.query(`select jobname, schedule, command, active from cron.job where jobname like 't2-tungi-vacuum-%' order by jobid`);
assert.equal(rows.length, 9); ok('9 job (t2_signal yo\'q jadval — o\'tkazib yuborildi)');
assert.ok(rows.every((r) => r.active === false)); ok('hammasi nofaol');
assert.ok(rows.every((r) => /^vacuum \(analyze, skip_locked, parallel 0\) [a-z0-9_.]+$/.test(r.command) && !r.command.includes(';'))); ok('buyruq — bitta VACUUM');
assert.equal(new Set(rows.map((r) => r.schedule)).size, rows.length); ok('jadvallar noyob');
assert.ok(rows.every((r) => /^\d+ (22|23) \* \* \*$/.test(r.schedule))); ok('UTC 22-23');
assert.equal((await db.query(`select 1 from cron.job where jobname = 't2-obyekt-snapshot-kunlik'`)).rows.length, 1); ok('boshqa job tegilmadi');
await db.exec(sinov(migr)); // idempotent
assert.equal((await db.query(`select count(*)::int n from cron.job where jobname like 't2-tungi-vacuum-%'`)).rows[0].n, 9); ok('takroriy ishga tushirish idempotent');
await db.exec(sinov(acc)); ok('acceptance o\'tdi');
await db.exec(sinov(rb));
assert.equal((await db.query(`select count(*)::int n from cron.job`)).rows[0].n, 1); ok('rollback faqat vacuum joblarini olib tashladi');
console.log(`PASS ${checks}`);
