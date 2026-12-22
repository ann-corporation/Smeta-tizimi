// Isolated synthetic Postgres for 20270212010700_t2_veb_seans_v1. Never reads env credentials or connects to a server.
// PGLITE_DIR=<path to @electric-sql/pglite> node supabase/tests/veb-seans-pglite.mjs
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const { PGlite } = await import(process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite');
const db = new PGlite();
const file = suffix => readFile(new URL(`../migrations/20270212010700_t2_veb_seans_v1${suffix}.sql`, import.meta.url), 'utf8');
const NOW = "floor(extract(epoch from clock_timestamp())*1000)::bigint";
const H = c => c.repeat(64);
try {
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create table public.t2_foydalanuvchi(id bigint generated always as identity primary key,login text unique,ism text,holat text,sessiya_bekor_dan timestamptz);
    create table public.t2_kompaniya(id bigint generated always as identity primary key,nom text);
    create table public.t2_azolik(id bigint generated always as identity primary key,foydalanuvchi_id bigint references t2_foydalanuvchi(id) on delete cascade,
      kompaniya_id bigint references t2_kompaniya(id),rol text,holat text not null default 'faol');
    grant select on public.t2_foydalanuvchi, public.t2_kompaniya, public.t2_azolik to service_role;
    -- stand-in for the EXISTING producer: records what the migration asks it to queue
    create table public.outbox_probe(kompaniya_id bigint, mavzu text, entity_jadval text, entity_id bigint, payload jsonb, actor_id bigint, operation_id uuid, foydalanuvchi_idlar bigint[]);
    create function public.t2_outbox_yoz(p_kompaniya_id bigint,p_mavzu text,p_entity_jadval text,p_entity_id bigint,p_payload jsonb,p_actor_id bigint,p_operation_id uuid,
      p_obyekt_id bigint default null,p_aloqa_id bigint default null,p_qabul_kompaniya_idlar bigint[] default '{}',p_foydalanuvchi_idlar bigint[] default '{}') returns bigint
      language sql as $$ insert into public.outbox_probe values(p_kompaniya_id,p_mavzu,p_entity_jadval,p_entity_id,p_payload,p_actor_id,p_operation_id,p_foydalanuvchi_idlar) returning 1::bigint $$;`);
  await db.exec(await file('')); await db.exec(await file('')); // idempotent re-apply
  await db.exec(await file('.acceptance'));

  // public roles cannot call any of the new functions or read the table
  for (const role of ['anon', 'authenticated']) for (const c of [
    `select public.t2_veb_seans_holat_v1(1,'${H('a')}','Chrome','Windows',1,2)`, `select public.t2_veb_seans_royxat_v1(1,null)`,
    `select public.t2_veb_seans_bekor_v1(1,null,gen_random_uuid(),gen_random_uuid())`, `select public.t2_veb_seans_boshqalar_bekor_v1(1,'${H('a')}',gen_random_uuid())`, `select * from public.t2_veb_seans`]) {
    await db.exec('begin; set local role ' + role); await assert.rejects(db.query(c), /permission denied/); await db.exec('rollback');
  }

  // notice: queued once, for the actor only, via the existing producer, and only for a fresh sign-in from an unknown browser+OS
  await db.exec(`insert into t2_foydalanuvchi(login,ism,holat) values('u1','U','faol'),('u2','V','faol'); insert into t2_kompaniya(nom) values('K');
    insert into t2_azolik(foydalanuvchi_id,kompaniya_id,rol) select id,(select id from t2_kompaniya),'pto' from t2_foydalanuvchi where login='u1'`);
  const uid = (await db.query(`select id from t2_foydalanuvchi where login='u1'`)).rows[0].id;
  const exp = `${NOW}+86400000`;
  const call = async (hash, br, os, iatSql) => (await db.query(`select public.t2_veb_seans_holat_v1(${uid},'${hash}','${br}','${os}',${iatSql},${exp}) r`)).rows[0].r;
  assert.equal((await call(H('1'), 'Chrome', 'Windows', NOW)).yangi, false, 'first session is never an alert');
  assert.equal((await call(H('2'), 'Firefox', 'Linux', NOW)).yangi, true, 'unknown device alerts');
  assert.equal((await call(H('2'), 'Firefox', 'Linux', NOW)).yangi, false, 'same session again');
  assert.equal((await call(H('3'), 'Firefox', 'Linux', NOW)).yangi, false, 'known browser+OS');
  assert.equal((await call(H('4'), 'Safari', 'iOS', `${NOW}-3600000`)).yangi, false, 'pre-existing (old) cookie is silent');
  const probe = (await db.query('select * from outbox_probe')).rows;
  assert.equal(probe.length, 1);
  assert.equal(probe[0].mavzu, 'xavfsizlik.yangi_qurilma'); assert.equal(probe[0].entity_jadval, 't2_veb_seans');
  assert.equal(probe[0].actor_id, null); assert.deepEqual(probe[0].foydalanuvchi_idlar.map(Number), [Number(uid)]);
  assert.deepEqual(probe[0].payload, { brauzer: 'Firefox', os: 'Linux' });
  assert.ok(!JSON.stringify(probe[0]).includes(H('2')), 'hash is not part of the notice');
  // a user with no company still registers sessions; the notice is simply skipped
  const u2 = (await db.query(`select id from t2_foydalanuvchi where login='u2'`)).rows[0].id;
  await db.query(`select public.t2_veb_seans_holat_v1(${u2},'${H('5')}','Chrome','Windows',${NOW},${exp})`);
  assert.equal((await db.query(`select public.t2_veb_seans_holat_v1(${u2},'${H('6')}','Edge','macOS',${NOW},${exp}) r`)).rows[0].r.ok, true);
  assert.equal((await db.query('select count(*)::int n from outbox_probe')).rows[0].n, 1);
  // no producer installed (older database): registration still works
  await db.exec('drop function public.t2_outbox_yoz(bigint,text,text,bigint,jsonb,bigint,uuid,bigint,bigint,bigint[],bigint[])');
  assert.equal((await call(H('7'), 'Opera', 'Android', NOW)).ok, true);

  // service role path
  await db.exec('begin; set local role service_role');
  const list = (await db.query(`select public.t2_veb_seans_royxat_v1(${uid},'${H('1')}') r`)).rows[0].r;
  assert.equal(list.sessiyalar[0].joriy, true); assert.equal(list.sessiyalar.length, 5);
  await db.exec('rollback');

  // an ended session is reported as ended and is idempotent; ending someone else's is NOT_FOUND
  const sid = (await db.query(`select id from t2_veb_seans where seans_hash='${H('2')}'`)).rows[0].id;
  const op = (await db.query('select gen_random_uuid() u')).rows[0].u;
  const end = async (who, id, o) => (await db.query(`select public.t2_veb_seans_bekor_v1(${who},'${H('1')}','${id}','${o}') r`)).rows[0].r;
  assert.equal((await end(u2, sid, op)).code, 'SEANS_NOT_FOUND');
  assert.equal((await end(uid, sid, op)).ok, true);
  assert.equal((await end(uid, sid, op)).takror, true);
  assert.equal((await call(H('2'), 'Firefox', 'Linux', NOW)).bekor, true);
  assert.equal((await db.query(`select public.t2_veb_seans_holat_v1(${uid},'${H('2')}',null,null,${NOW},${exp}) r`)).rows[0].r.bekor, true, 'hiding the User-Agent cannot dodge a revoke');
  assert.equal((await db.query(`select count(*)::int n from t2_veb_seans where seans_hash='${H('9')}'`)).rows[0].n, 0);
  await db.query(`select public.t2_veb_seans_holat_v1(${uid},'${H('9')}',null,null,${NOW},${exp})`);
  assert.equal((await db.query(`select count(*)::int n from t2_veb_seans where seans_hash='${H('9')}'`)).rows[0].n, 0, 'non-browser call is not registered');
  assert.equal((await db.query(`select (public.t2_veb_seans_royxat_v1(${uid},'${H('1')}')->'sessiyalar') l`)).rows[0].l.some(s => s.id === sid), false);

  // rollback guard: refuses while an ended, still-unexpired session exists; allowed once none remain
  await db.exec('begin'); await assert.rejects(db.exec(await file('.rollback')), /VEB_SEANS_ROLLBACK_NONEMPTY/); await db.exec('rollback');
  await db.exec('delete from t2_veb_seans'); await db.exec(await file('.rollback'));
  assert.equal((await db.query("select to_regprocedure('public.t2_veb_seans_holat_v1(bigint,text,text,text,bigint,bigint)') n, to_regclass('public.t2_veb_seans') t")).rows[0].t, null);
  await db.exec(await file('')); await db.exec(await file('.acceptance'));
  console.log('PASS veb seans: acceptance, public deny, notice via existing producer, ended-session flag, other-user isolation, rollback guard/reapply');
} finally { await db.close(); }
