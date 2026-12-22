// Isolated synthetic Postgres for 20270212011100_t2_hse_v1. Never reads env credentials or connects to a server.
// PGLITE_DIR=<path to @electric-sql/pglite> node supabase/tests/hse-pglite.mjs
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const { PGlite } = await import(process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite');
const db = new PGlite();
const file = suffix => readFile(new URL(`../migrations/20270212011100_t2_hse_v1${suffix}.sql`, import.meta.url), 'utf8');
try {
  // Stand-ins for the EXISTING objects the migration depends on (same column names as the HR functions read).
  // actor 1000: member, document.read + document.write; actor 2000: member, document.read only; anyone else: not a member.
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create table public.t2_kompaniya(id bigint generated always as identity primary key, nom text, kod text not null unique);
    create table public.t2_obyekt(id bigint generated always as identity primary key, nom text, kompaniya_id bigint, holat text default 'faol');
    create table public.t2_kadr_mustaqil(id bigint generated always as identity primary key, ism_sharif text, lavozim text, kompaniya_id bigint, holat text);
    create table public.t2_kadr_bog(id bigint generated always as identity primary key, kadr_id bigint, obyekt_id bigint, holat text, dan date, gacha date);
    create function public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id bigint, p_actor_id bigint) returns text language plpgsql as $$
      begin if p_actor_id in (1000, 2000) then return 'pto'; end if; raise exception 'NOT_MEMBER' using errcode = '42501'; end $$;
    create function public.t2_permission_allowed_v2(p_kompaniya_id bigint, p_actor_id bigint, p text) returns boolean language sql as $$
      select (p_actor_id = 1000 and p in ('document.read','document.write')) or (p_actor_id = 2000 and p = 'document.read') $$;
    grant select on public.t2_kompaniya, public.t2_obyekt, public.t2_kadr_mustaqil, public.t2_kadr_bog to service_role;`);
  await db.exec(await file('')); await db.exec(await file('')); // idempotent re-apply
  await db.exec(await file('.acceptance'));

  // public roles cannot call any of the new functions or read the table
  for (const role of ['anon', 'authenticated']) for (const c of [
    `select public.t2_hr_hse_royxat_v1(1,1000,null)`,
    `select public.t2_hr_hse_instruktaj_yoz_v1(1000,1,gen_random_uuid(),1,'birlamchi',current_date,'Ab',null,array[1]::bigint[])`,
    `select public.t2_hr_hse_instruktaj_bekor_v1(1000,1,gen_random_uuid(),1,'abc')`, `select public._t2_hr_hse_ruxsat_v1(1,1000,array['document.read'])`,
    `select * from public.t2_hr_hse_instruktaj`]) {
    await db.exec('begin; set local role ' + role); await assert.rejects(db.query(c), /permission denied/); await db.exec('rollback');
  }
  // service_role can read the table but not write it directly (rows come only through the functions)
  await db.exec('begin; set local role service_role');
  assert.ok((await db.query('select count(*)::int n from public.t2_hr_hse_instruktaj')).rows[0].n >= 2);
  await db.exec('rollback');
  for (const c of [`delete from public.t2_hr_hse_instruktaj`, `update public.t2_hr_hse_instruktaj set instruktor = 'x'`, `insert into public.t2_hr_hse_instruktaj(kompaniya_id) values (1)`]) {
    await db.exec('begin; set local role service_role'); await assert.rejects(db.query(c), /permission denied/); await db.exec('rollback');
  }

  // the functions are security definer with a fixed search_path
  const defs = (await db.query(`select proname, prosecdef, proconfig::text cfg from pg_proc where proname like '%hse%' and pronamespace = 'public'::regnamespace order by 1`)).rows;
  assert.equal(defs.length, 4);
  for (const d of defs) { assert.equal(d.prosecdef, true, d.proname); assert.match(d.cfg, /search_path=public, pg_temp/, d.proname); }

  // person with repeated briefings and a storno: repeat-clock input (read model) keeps both rows, flag differs
  const k = (await db.query(`select id from t2_kompaniya where nom='HSE-K'`)).rows[0].id;
  const o1 = (await db.query(`select id from t2_obyekt where nom='Obyekt 1'`)).rows[0].id;
  const a = (await db.query(`select id from t2_kadr_mustaqil where ism_sharif='Ivanov I.'`)).rows[0].id;
  const op = (await db.query('select gen_random_uuid() u')).rows[0].u;
  assert.equal((await db.query(`select public.t2_hr_hse_instruktaj_yoz_v1(1000,${k},'${op}',${o1},'takroriy',date '2026-09-01','Sidikov S.',null,array[${a}]::bigint[]) r`)).rows[0].r.ok, true);
  const rows = (await db.query(`select public.t2_hr_hse_royxat_v1(${k},2000,${o1}) r`)).rows[0].r.yozuvlar.filter(y => y.kadr_id === Number(a));
  assert.equal(rows.length, 2); assert.deepEqual(rows.map(y => y.bekor).sort(), [false, true]);

  // rollback guard: refuses while rows exist; allowed once none remain, and re-applies cleanly
  await db.exec('begin'); await assert.rejects(db.exec(await file('.rollback')), /HSE_ROLLBACK_NONEMPTY/); await db.exec('rollback');
  await db.exec('truncate public.t2_hr_hse_instruktaj'); await db.exec(await file('.rollback'));
  assert.equal((await db.query("select to_regclass('public.t2_hr_hse_instruktaj') t, to_regprocedure('public.t2_hr_hse_royxat_v1(bigint,bigint,bigint)') f")).rows[0].t, null);
  await db.exec(await file('')); await db.exec(await file('.acceptance'));
  console.log('PASS hse: acceptance, public deny, no direct writes, security definer, storno keeps rows, rollback guard/reapply');
} finally { await db.close(); }
