// Local synthetic-only test for 20270207000100_s0_baza_dieta_v1 (prod'ga tegilmaydi).
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/s0-baza-dieta-pglite.mjs
// Real function bodies are read from the migration files (songiTarif), only dependencies are synthetic.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { songiTarif } from './lib/migratsiya-yuklash.mjs';
const runtime = process.env.PGLITE_DIR;
const { PGlite } = await import(runtime ? pathToFileURL(resolve(runtime, 'dist/index.js')).href : '@electric-sql/pglite');
const db = new PGlite();
const nom = '20270207000100_s0_baza_dieta_v1';
const rd = (s) => readFile(new URL(`../migrations/${nom}${s}.sql`, import.meta.url), 'utf8');
const [migr, rb] = [await rd(''), await rd('.rollback')];
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; console.log('ok', m); };
const q = async (s) => (await db.query(s)).rows;
const GACHA = nom + '.sql';
const real = (n, a) => songiTarif(n, a, { gacha: GACHA }).sql;

ok(!/\b(begin|commit)\s*;/i.test(migr + rb), 'no BEGIN/COMMIT');
ok(!/t2_tarif|t2_obuna/.test(migr + rb), 'subscription part is NOT in this migration');
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema cron;
  create table cron.job(jobid bigserial primary key, jobname text unique, schedule text, command text, active boolean default true);
  create table cron.job_run_details(runid bigserial primary key, start_time timestamptz, end_time timestamptz);
  create function cron.schedule(n text, s text, c text) returns bigint language sql as $$insert into cron.job(jobname, schedule, command) values (n, s, c) returning jobid$$;
  create function cron.unschedule(n text) returns boolean language sql as $$delete from cron.job where jobname = n returning true$$;
  create table t2_foydalanuvchi(id bigint primary key, holat text);
  create table t2_yb_tashuvchi(id bigint primary key, foydalanuvchi_id bigint, joy_lat numeric, joy_lng numeric, joy_vaqt timestamptz);
  create table t2_yb_bron(id bigint primary key, tashuvchi_id bigint, holat text);
  create table t2_yb_sozlama(kalit text primary key check (kalit ~ '^[a-z0-9_]{2,60}$'), qiymat jsonb not null, izoh text, yangilandi timestamptz not null default now());
  create table t2_yb_joy(bron_id bigint primary key references t2_yb_bron(id) on delete cascade, lat numeric(9,6) not null, lng numeric(9,6) not null,
    aniqlik_m integer, vaqt timestamptz not null default now(), iz jsonb not null default '[]'::jsonb check (jsonb_typeof(iz) = 'array'), yopildi boolean not null default false,
    arxivlandi boolean not null default false, iz_r2_kalit text, iz_nuqta_soni integer, iz_km numeric(10,2), iz_daqiqa integer);
  create function _t2_yb_tashuvchi_tanla(a bigint, d jsonb) returns t2_yb_tashuvchi language sql as $$select * from t2_yb_tashuvchi where foydalanuvchi_id = a$$;
  create function _t2_yb_p2_bron_ruxsat(b t2_yb_bron, a bigint) returns boolean language sql as $$select exists(select 1 from t2_yb_tashuvchi t where t.id = b.tashuvchi_id and t.foydalanuvchi_id = a)$$;
  create function _t2_boshqaruv_tekshir(a bigint) returns bigint language sql as $$select a$$;
  create function _t2_yb_takror(a bigint, o uuid, x text) returns jsonb language sql as $$select null::jsonb$$;
  create function _t2_yb_saqla_op(a bigint, o uuid, x text, r jsonb) returns jsonb language sql as $$select r$$;
  create function jsonb_exists(j jsonb, k text) returns boolean language sql as $$select j ? k$$;
`);
for (const [n, a] of [['_t2_yb_son', 2], ['_t2_yb_matn', 3], ['_t2_yb_param', 1], ['_t2_yb_masofa_km', 4]]) await db.exec(real(n, a));
const ESKI = { p1: real('t2_yb_p1_joy_v1', 2), p2: real('t2_yb_p2_joy_v1', 2), sz: real('t2_yb_p2_sozlama_saqla_v1', 3) };
await db.exec(ESKI.p1); await db.exec(ESKI.p2); await db.exec(ESKI.sz);
await db.exec(`
  insert into t2_foydalanuvchi values (1,'faol');
  insert into t2_yb_tashuvchi values (10, 1, null, null, null);
  insert into t2_yb_bron values (100, 10, 'yolda'), (101, 10, 'bron'), (102, 10, 'yetkazildi');
`);
const defs = async () => (await q(`select p.proname, pg_get_functiondef(p.oid) d from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname in ('t2_yb_p1_joy_v1','t2_yb_p2_joy_v1','t2_yb_p2_sozlama_saqla_v1') order by 1`));
const oldDefs = await defs();
const gr = async () => (await q(`select p.proname, p.prosecdef, p.proconfig::text cfg, has_function_privilege('anon', p.oid, 'execute') a, has_function_privilege('authenticated', p.oid, 'execute') u, has_function_privilege('service_role', p.oid, 'execute') s
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('t2_yb_p1_joy_v1','t2_yb_p2_joy_v1','t2_yb_p2_sozlama_saqla_v1') order by 1`));
await db.exec(`revoke all on function t2_yb_p1_joy_v1(bigint,jsonb), t2_yb_p2_joy_v1(bigint,jsonb), t2_yb_p2_sozlama_saqla_v1(bigint,uuid,jsonb) from public, anon, authenticated;
  grant execute on function t2_yb_p1_joy_v1(bigint,jsonb), t2_yb_p2_joy_v1(bigint,jsonb), t2_yb_p2_sozlama_saqla_v1(bigint,uuid,jsonb) to service_role;`);
const oldGr = await gr();
// pg_cron absent -> cron block skipped with warning; simulate pg_cron presence for the cron tests below
const cronli = (s) => s.replaceAll("select 1 from pg_extension where extname = 'pg_cron'", 'select 1');

await db.exec(migr); ok(true, 'migration applied (no pg_cron: cron block skipped)');
await db.exec(migr); ok(true, 'migration idempotent');
ok(JSON.stringify(await gr()) === JSON.stringify(oldGr), 'signature, SECURITY DEFINER, search_path, grants preserved (service_role only)');
const sz = Object.fromEntries((await q('select kalit, qiymat from t2_yb_sozlama')).map((r) => [r.kalit, r.qiymat]));
ok(sz.joy_siyrak === true && sz.joy_min_soniya === 60 && sz.joy_min_metr === 200 && sz.joy_iz_max === 120 && sz.joy_ttl_kun === 30, 'defaults: sparse on, 60 s, 200 m, 120 pts, 30 d');

const ping = async (fn, bron, lat, lng) => (await q(`select ${fn}(1, '{"bron_id":${bron},"lat":${lat},"lng":${lng},"aniqlik_m":10}'::jsonb) r`))[0].r;
const joyN = async (b) => (await q(`select jsonb_array_length(iz) n, lat, vaqt from t2_yb_joy where bron_id = ${b}`))[0];
for (const fn of ['t2_yb_p1_joy_v1', 't2_yb_p2_joy_v1']) {
  await db.exec('delete from t2_yb_joy; update t2_yb_tashuvchi set joy_lat = null, joy_vaqt = null');
  let r = await ping(fn, 100, 41.30, 69.25);
  ok(r.ok && r.yozildi === undefined && r.iz_soni === 1, fn + ': first ping stored');
  const t0 = (await joyN(100)).vaqt;
  r = await ping(fn, 100, 41.3003, 69.2503); // ~40 m, < 60 s
  ok(r.ok && r.yozildi === false && r.iz_soni === 1, fn + ': second ping within interval/distance NOT stored');
  ok(String((await joyN(100)).vaqt) === String(t0) && Number((await joyN(100)).lat) === 41.3, fn + ': row untouched (<=1 point in min interval)');
  r = await ping(fn, 100, 41.32, 69.25); // ~2.2 km: distance rule wins even within 60 s
  ok(r.ok && r.iz_soni === 2, fn + ': moved >= 200 m stored');
  await db.exec('update t2_yb_joy set vaqt = now() - interval \'2 minutes\'');
  r = await ping(fn, 100, 41.3201, 69.2501); // tiny move, but > 60 s
  ok(r.ok && r.yozildi === undefined && Number((await joyN(100)).lat) === 41.3201, fn + ': interval elapsed -> stored');
  ok((await joyN(100)).n === 2, fn + ': iz point added only when moved >= min_metr');
  ok((await q('select count(*)::int n from t2_yb_joy'))[0].n === 1, fn + ': one row per trip');
  // no point without active trip
  ok((await ping(fn, 102, 41, 69)).code === 'REYS_FAOL_EMAS', fn + ': delivered trip -> rejected');
  ok((await q('select count(*)::int n from t2_yb_joy where bron_id = 102'))[0].n === 0, fn + ': no point stored without active trip');
  ok((await ping(fn, 999, 41, 69)).code === 'BRON_TOPILMADI', fn + ': unknown trip rejected');
  // cap
  await db.exec('delete from t2_yb_joy');
  await db.exec(`update t2_yb_sozlama set qiymat = '20' where kalit = 'joy_iz_max'`);
  for (let i = 0; i < 60; i++) await ping(fn, 100, 41 + i * 0.01, 69);
  ok((await joyN(100)).n <= 20, fn + ': iz capped by joy_iz_max (' + (await joyN(100)).n + ')');
  await db.exec(`update t2_yb_sozlama set qiymat = '120' where kalit = 'joy_iz_max'`);
  // setting off -> old behaviour
  await db.exec(`update t2_yb_sozlama set qiymat = 'false' where kalit = 'joy_siyrak'; delete from t2_yb_joy`);
  await ping(fn, 100, 41.30, 69.25);
  await db.exec(`update t2_yb_joy set vaqt = now() - interval '1 hour'`);
  const v0 = String((await joyN(100)).vaqt);
  await ping(fn, 100, 41.3003, 69.2503);
  ok(String((await joyN(100)).vaqt) !== v0 && (await joyN(100)).n === 1, fn + ': joy_siyrak=false -> every ping upserts, iz step 150 m (old mode)');
  await ping(fn, 100, 41.3020, 69.2503); // ~190 m: old mode adds (>=150 m); sparse would not (<200 m)
  ok((await joyN(100)).n === 2, fn + ': old 150 m iz step restored');
  await db.exec(`update t2_yb_sozlama set qiymat = 'true' where kalit = 'joy_siyrak'`);
}

// settings RPC accepts new keys with validation
const sv = async (k, v) => (await q(`select t2_yb_p2_sozlama_saqla_v1(1, gen_random_uuid(), '{"kalit":"${k}","qiymat":${v}}'::jsonb) r`))[0].r;
ok((await sv('joy_ttl_kun', 45)).ok === true, 'sozlama_saqla accepts joy_ttl_kun');
ok((await sv('joy_siyrak', '"x"')).code === 'QIYMAT_NOTOGRI' && (await sv('joy_min_metr', -1)).code === 'QIYMAT_NOTOGRI', 'sozlama_saqla validates joy_* types');
ok((await sv('narx_baza', 1000)).ok === true, 'old keys still accepted');
ok((await sv('nonsense', 1)).code === 'KALIT_NOTOGRI', 'unknown key still rejected');
await db.exec(`update t2_yb_sozlama set qiymat = '30' where kalit = 'joy_ttl_kun'`);

// TTL purge: only old, non-archived rows
await db.exec(`delete from t2_yb_joy; insert into t2_yb_bron values (103,10,'yolda'),(104,10,'yetkazildi'),(105,10,'yolda') on conflict do nothing;
  insert into t2_yb_joy(bron_id, lat, lng, vaqt, iz) values (100, 41, 69, now() - interval '40 days', '[[1,2,3]]'), (101, 41, 69, now() - interval '29 days', '[[1,2,3]]'),
    (103, 41, 69, now() - interval '31 days', '[]');
  insert into t2_yb_joy(bron_id, lat, lng, vaqt, iz, arxivlandi, iz_r2_kalit, iz_km) values (104, 41, 69, now() - interval '90 days', '[]', true, 'yb/iz/abcdefgh', 12.5);`);
let t = (await q('select t2_yb_joy_tozala_v1() r'))[0].r;
ok(t.ok && t.ochirildi === 2, 'TTL purge deleted exactly the 2 old non-archived rows');
ok((await q('select bron_id from t2_yb_joy order by 1')).map((r) => Number(r.bron_id)).join() === '101,104', 'recent (29 d) and archived (metadata) rows kept');
await db.exec(`update t2_yb_sozlama set qiymat = '0' where kalit = 'joy_ttl_kun'`);
ok((await q('select t2_yb_joy_tozala_v1() r'))[0].r.ochirildi === 0, 'joy_ttl_kun=0 disables purge');
ok((await q('select t2_yb_joy_tozala_v1(10) r'))[0].r.ochirildi === 1, 'explicit days arg overrides setting (deletes the 29-day row, archived row kept)');
ok(!(await q(`select has_function_privilege('authenticated','public.t2_yb_joy_tozala_v1(integer)','execute') x`))[0].x, 'purge fn not callable by authenticated');

// cron: idempotent, own jobs only, job_run_details cleanup removes only > 7 d
await db.exec(`insert into cron.job(jobname, schedule, command) values ('cron-tarix-tozala', '15 23 * * *', 'select 1')`);
await db.exec(cronli(migr)); await db.exec(cronli(migr));
const jobs = await q(`select jobname, schedule, command from cron.job order by jobname`);
ok(jobs.length === 3 && jobs.some((j) => j.jobname === 'cron-tarix-tozala' && j.command === 'select 1'), 'cron: 2 new jobs, existing cron-tarix-tozala untouched, idempotent');
ok(jobs.find((j) => j.jobname === 't2-cron-tarix-7kun').schedule === '10 23 * * *' && jobs.find((j) => j.jobname === 't2-yb-joy-tozala').schedule === '25 23 * * *', 'cron: night UTC schedules');
await db.exec(`insert into cron.job_run_details(start_time, end_time) values (now() - interval '8 days', now() - interval '8 days'), (now() - interval '6 days', now() - interval '6 days'), (now(), null), (now() - interval '9 days', null)`);
await db.exec(jobs.find((j) => j.jobname === 't2-cron-tarix-7kun').command);
ok((await q('select count(*)::int n from cron.job_run_details'))[0].n === 2, 'job_run_details: only rows older than 7 days removed');
await db.exec(jobs.find((j) => j.jobname === 't2-yb-joy-tozala').command); ok(true, 'cron command for TTL runs');

// rollback restores previous function bodies
await db.exec(cronli(rb));
const newDefs = await defs();
ok(JSON.stringify(newDefs) === JSON.stringify(oldDefs), 'rollback restores previous function bodies exactly (p1_joy, p2_joy, sozlama_saqla)');
ok(JSON.stringify(await gr()) === JSON.stringify(oldGr), 'rollback: grants/security mode preserved');
ok((await q(`select count(*)::int n from pg_proc where proname in ('t2_yb_joy_tozala_v1','_t2_yb_joy_yoz_v1','_t2_yb_joy_siyrak_v1','_t2_yb_joy_param_v1')`))[0].n === 0, 'rollback dropped new functions');
ok((await q(`select count(*)::int n from t2_yb_sozlama where kalit like 'joy_%'`))[0].n === 0 && (await q(`select count(*)::int n from cron.job`))[0].n === 1, 'rollback removed settings and own cron jobs only');
console.log(`PASS ${checks}`);
