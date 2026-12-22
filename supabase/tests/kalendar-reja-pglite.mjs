// Isolated synthetic Postgres for 20270212011200_t2_kalendar_reja_v1. Never reads env credentials or connects to a server.
// PGLITE_DIR=<path to @electric-sql/pglite> node supabase/tests/kalendar-reja-pglite.mjs
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const { PGlite } = await import(process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite');
const db = new PGlite();
const file = suffix => readFile(new URL(`../migrations/20270212011200_t2_kalendar_reja_v1${suffix}.sql`, import.meta.url), 'utf8');
const one = async (sql) => (await db.query(sql)).rows[0];
try {
  // Stand-ins for EXISTING objects (shape only as far as this migration uses them).
  await db.exec(`create extension if not exists pgcrypto;`).catch(() => {});
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create table public.t2_foydalanuvchi(id bigint generated always as identity primary key, login text unique, holat text);
    create table public.t2_kompaniya(id bigint generated always as identity primary key, nom text);
    create table public.t2_azolik(id bigint generated always as identity primary key, foydalanuvchi_id bigint, kompaniya_id bigint, rol text, holat text not null default 'faol');
    create table public.t2_obyekt(id bigint generated always as identity primary key, kompaniya_id bigint references t2_kompaniya(id), nom text);
    create table public.t2_qator(id bigint generated always as identity primary key, obyekt_id bigint, ota_id bigint, tur text, nom text, summa numeric,
      versiya_holat text not null default 'faol', change_type text, qoshimcha boolean default false, zamena boolean default false);
    create table public.olchov_probe(qator_id bigint, smeta_hajm numeric, fakt_hajm numeric, f2_hajm numeric);
    create function public.t2_qator_asl_v1(a text, b boolean, c boolean) returns boolean language sql immutable as $$ select true $$;
    create function public._t2_fakt_olchov_v1(p bigint[]) returns table(qator_id bigint, obyekt_id bigint, smeta_hajm numeric, smeta_narx numeric, fakt_hajm numeric, fakt_summa numeric, f2_hajm numeric)
      language sql stable as $$ select o.qator_id, q.obyekt_id, o.smeta_hajm, null::numeric, o.fakt_hajm, null::numeric, o.f2_hajm from olchov_probe o join t2_qator q on q.id = o.qator_id where q.obyekt_id = any(p) $$;
    create function public.t2_actor_kompaniya_azo_tekshir(p_k bigint, p_a bigint) returns text language plpgsql stable as $$
      declare v text; begin select rol into v from t2_azolik where kompaniya_id = p_k and foydalanuvchi_id = p_a and holat = 'faol';
      if v is null then raise exception 'AZO_EMAS' using errcode = '42501'; end if; return v; end $$;
    create table public.audit_probe(k bigint, amal text, izoh text);
    create function public.t2_audit_yoz(a bigint, b text, c text, d bigint, e text, f text, g text) returns void language sql as $$ insert into audit_probe values(a, b, e) $$;`);
  await db.exec(await file('')); await db.exec(await file('')); // idempotent re-apply
  await db.exec(await file('.acceptance'));

  for (const role of ['anon', 'authenticated']) for (const c of [
    'select public.t2_grafik_kalendar_ol_v1(1,1,1)', `select public.t2_grafik_kalendar_saqla_v1(1,1,1,'{}'::jsonb,null,gen_random_uuid())`, 'select * from public.t2_grafik_kalendar']) {
    await db.exec('begin; set local role ' + role); await assert.rejects(db.query(c), /permission denied/); await db.exec('rollback');
  }

  const K = (await one(`insert into t2_kompaniya(nom) values('K') returning id`)).id;
  const K2 = (await one(`insert into t2_kompaniya(nom) values('Begona') returning id`)).id;
  const U = (await one(`insert into t2_foydalanuvchi(login,holat) values('pto','faol') returning id`)).id;
  const U2 = (await one(`insert into t2_foydalanuvchi(login,holat) values('kuzatuvchi','faol') returning id`)).id;
  const U3 = (await one(`insert into t2_foydalanuvchi(login,holat) values('tashqi','faol') returning id`)).id;
  await db.exec(`insert into t2_azolik(foydalanuvchi_id,kompaniya_id,rol) values(${U},${K},'pto'),(${U2},${K},'kuzatuvchi'),(${U3},${K2},'boss')`);
  const O = (await one(`insert into t2_obyekt(kompaniya_id,nom) values(${K},'O1') returning id`)).id;
  const O2 = (await one(`insert into t2_obyekt(kompaniya_id,nom) values(${K2},'O2') returning id`)).id;
  const rz = (await one(`insert into t2_qator(obyekt_id,tur,nom) values(${O},'rz','Poydevor') returning id`)).id;
  const rz2 = (await one(`insert into t2_qator(obyekt_id,tur,nom) values(${O},'rz','Devor') returning id`)).id;
  const begonaRz = (await one(`insert into t2_qator(obyekt_id,tur,nom) values(${O2},'rz','Begona') returning id`)).id;
  const a = (await one(`insert into t2_qator(obyekt_id,ota_id,tur,nom,summa) values(${O},${rz},'ish','Beton',100) returning id`)).id;
  const b = (await one(`insert into t2_qator(obyekt_id,ota_id,tur,nom,summa) values(${O},${rz},'ish','Armatura',300) returning id`)).id;
  const eski = (await one(`insert into t2_qator(obyekt_id,ota_id,tur,nom,summa,versiya_holat) values(${O},${rz},'ish','Eski',1000,'almashtirilgan') returning id`)).id;
  const narxsiz = (await one(`insert into t2_qator(obyekt_id,ota_id,tur,nom,summa) values(${O},${rz2},'ish','Narxsiz',null) returning id`)).id;
  await db.exec(`insert into olchov_probe values (${a},10,5,2),(${b},10,10,0),(${eski},10,10,10),(${narxsiz},10,10,10)`);

  // ulush: hand-computed — fakt (100*0.5 + 300*1)/400 = 0.875; akt (100*0.2 + 0)/400 = 0.05; replaced (almashtirilgan) row ignored;
  // razdel with no priced row is absent (unknown), not 0.
  const ol = (await one(`select public.t2_grafik_kalendar_ol_v1(${U},${K},${O}) r`)).r;
  assert.equal(ol.ok, true); assert.equal(ol.reja, null);
  assert.deepEqual(ol.ulush, [{ razdel_id: Number(rz), fakt: 0.875, akt: 0.05 }]);

  // role, tenant and foreign-razdel checks
  const reja = (o, k) => JSON.stringify({ v: 1, tuzildi: '2026-12-22', kalendar: { hafta: 5, bayramlar: [] }, boglanishlar: [{ oldingi: Number(o), keyingi: Number(k), tur: 'SS', lag: -2 }], baza: null });
  await assert.rejects(db.query(`select public.t2_grafik_kalendar_saqla_v1(${U2},${K},${O},'${reja(rz, rz2)}'::jsonb,null,gen_random_uuid())`), /GRAFIK_RUXSAT_YOQ/);
  await assert.rejects(db.query(`select public.t2_grafik_kalendar_ol_v1(${U3},${K},${O})`), /AZO_EMAS/);
  await assert.rejects(db.query(`select public.t2_grafik_kalendar_ol_v1(${U},${K},${O2})`), /kompaniyaniki emas/);
  assert.equal((await one(`select public.t2_grafik_kalendar_saqla_v1(${U},${K},${O},'${reja(rz, begonaRz)}'::jsonb,null,gen_random_uuid()) r`)).r.code, 'BOG_BEGONA');
  assert.equal((await one(`select public.t2_grafik_kalendar_saqla_v1(${U},${K},${O},'${reja(rz, rz2)}'::jsonb,null,null) r`)).r.code, 'OPERATION_ID_REQUIRED');

  // write → idempotent repeat → version conflict → update
  const op = (await one('select gen_random_uuid() u')).u;
  assert.equal((await one(`select public.t2_grafik_kalendar_saqla_v1(${U},${K},${O},'${reja(rz, rz2)}'::jsonb,null,'${op}') r`)).r.versiya, 1);
  assert.equal((await one(`select public.t2_grafik_kalendar_saqla_v1(${U},${K},${O},'${reja(rz2, rz)}'::jsonb,null,'${op}') r`)).r.takror, true);
  assert.equal((await one(`select public.t2_grafik_kalendar_saqla_v1(${U},${K},${O},'${reja(rz2, rz)}'::jsonb,null,gen_random_uuid()) r`)).r.code, 'VERSIYA_ESKI');
  assert.equal((await one(`select public.t2_grafik_kalendar_saqla_v1(${U},${K},${O},'${reja(rz2, rz)}'::jsonb,1,gen_random_uuid()) r`)).r.versiya, 2);
  assert.equal((await one(`select (public.t2_grafik_kalendar_ol_v1(${U},${K},${O})->'reja'->'boglanishlar'->0->>'oldingi')::bigint r`)).r, rz2);
  assert.equal((await one('select count(*)::int n from audit_probe')).n, 2);

  // rollback removes everything; re-apply works
  await db.exec(await file('.rollback'));
  assert.equal((await one(`select to_regclass('public.t2_grafik_kalendar') t, to_regprocedure('public.t2_grafik_kalendar_ol_v1(bigint,bigint,bigint)') f`)).t, null);
  await db.exec(await file('')); await db.exec(await file('.acceptance'));
  console.log('PASS kalendar reja: acceptance, public deny, ulush (faol only, hand-computed), role/tenant/foreign razdel, idempotency, version, rollback/reapply');
} finally { await db.close(); }
