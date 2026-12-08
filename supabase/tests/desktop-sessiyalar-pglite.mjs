// Isolated synthetic Postgres for 20270203000900_t2_desktop_sessiyalar_ozi_xizmat_v1. Never reads env credentials or connects to a server.
// PGLITE_DIR=<path to @electric-sql/pglite> node supabase/tests/desktop-sessiyalar-pglite.mjs
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const { PGlite } = await import(process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR,'dist/index.js')).href : '@electric-sql/pglite');
const db = new PGlite();
const m = (name, suffix) => readFile(new URL(`../migrations/${name}${suffix}.sql`,import.meta.url),'utf8');
const auth = s => m('20261202000000_t2_desktop_auth_v1', s), bosh = s => m('20261203001200_t2_desktop_boshqaruv_v1', s), file = s => m('20270203000900_t2_desktop_sessiyalar_ozi_xizmat_v1', s);
try {
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create table public.t2_foydalanuvchi(id bigint generated always as identity primary key,login text unique,ism text,holat text,sessiya_bekor_dan timestamptz);
    create table public.t2_kompaniya(id bigint generated always as identity primary key,nom text,kod text,faol boolean not null default true);
    create table public.t2_azolik(id bigint generated always as identity primary key,foydalanuvchi_id bigint references t2_foydalanuvchi(id) on delete cascade,
      kompaniya_id bigint references t2_kompaniya(id),rol text,holat text not null default 'faol');
    create function public.t2_platforma_superadmin(p_actor_id bigint) returns boolean language sql stable as $$ select false $$;
    grant select on public.t2_foydalanuvchi, public.t2_kompaniya, public.t2_azolik to service_role;`);
  await db.exec(await auth('')); await db.exec(await bosh(''));
  await db.exec(await file('')); await db.exec(await file('')); // idempotent re-apply
  await db.exec(await file('.acceptance'));
  for (const role of ['anon','authenticated']) for (const c of ['select public.t2_desktop_sessiyalar_v1(1,null)','select public.t2_desktop_sessiya_bekor_v1(1,null,gen_random_uuid(),gen_random_uuid())','select public.t2_desktop_sessiya_boshqalar_bekor_v1(1,null,gen_random_uuid())']) {
    await db.exec('begin; set local role '+role); await assert.rejects(db.query(c),/permission denied/); await db.exec('rollback');
  }
  // service role path + rollback guard on audit rows
  await db.exec(`insert into t2_foydalanuvchi(login,ism,holat) values('u1','U','faol')`);
  await db.exec(`select public.t2_desktop_qurilma_yarat_v3((select id from t2_foydalanuvchi),gen_random_uuid(),repeat('a',64),floor(extract(epoch from now())*1000)::bigint+86400000,gen_random_uuid(),'P','Android 14','0.2.0','android')`);
  await db.exec(`select public.t2_desktop_qurilma_yarat_v3((select id from t2_foydalanuvchi),gen_random_uuid(),repeat('b',64),floor(extract(epoch from now())*1000)::bigint+86400000,gen_random_uuid(),'Q','Windows 11','0.2.0','windows')`);
  await db.exec('begin; set local role service_role');
  const r = await db.query(`select public.t2_desktop_sessiya_boshqalar_bekor_v1((select id from t2_foydalanuvchi),(select device_id from t2_desktop_qurilma where token_hash=repeat('a',64)),gen_random_uuid()) r`);
  assert.equal(r.rows[0].r.soni, 1);
  await db.exec('savepoint g'); await assert.rejects(db.exec(await file('.rollback')),/DESKTOP_SESSIYALAR_ROLLBACK_NONEMPTY/); await db.exec('rollback to savepoint g'); await db.exec('rollback');
  await db.exec('delete from t2_desktop_audit; delete from t2_desktop_qurilma;'); await db.exec(await file('.rollback'));
  assert.equal((await db.query("select to_regprocedure('public.t2_desktop_sessiyalar_v1(bigint,uuid)') n")).rows[0].n, null);
  await db.exec(await auth('.acceptance'));
  await db.exec(await file('')); await db.exec(await file('.acceptance'));
  console.log('PASS desktop sessiyalar: acceptance, public deny, service path, rollback guard/reapply');
} finally { await db.close(); }
