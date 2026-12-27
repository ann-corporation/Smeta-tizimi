// 20270301110000 ning t2_obyekt_yarat_v1 yamasi: repodagi IKKALA ta'rifga qo'llanadi va ruxsat tekshiruvini saqlaydi.
// Sintetik pglite (bazaga ulanmaydi). Ta'riflar va yama migratsiya fayllarining o'zidan o'qiladi (nusxa yo'q).
//   PGLITE_DIR=<.../@electric-sql/pglite> node supabase/tests/sub-qamrov-yama-pglite.mjs
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { iboralar, oqi } from './lib/migratsiya-yuklash.mjs';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const FN = 'public.t2_obyekt_yarat_v1(bigint,bigint,bigint,text,uuid)';
const NOM = '20270301110000_t2_sub_qamrov_v1';

const eski = iboralar('20261021090000_t2_obyekt_nom_qayta_ishlatish_v1.sql').find((s) => /^create or replace function public\.t2_obyekt_yarat_v1/i.test(s));
// Productiondagi ta'rif: ruxsat konstruktori yozgan matn ($body$ ichida).
const konstruktor = oqi('20261017100629_t2_individual_permission_constructor_v2.sql').replace(/\r/g, '');
const ruxsatli = konstruktor.split('$body$').find((s) => s.startsWith('CREATE OR REPLACE FUNCTION public.t2_obyekt_yarat_v1(')).replace(/;\s*$/, '');

const qism = (fayl, boshi) => iboralar(fayl).filter((s) => s.startsWith(boshi) && s.includes('t2_obyekt_yarat_v1'));
const yordamchi = (fayl, nom) => iboralar(fayl).find((s) => s.includes(`function pg_temp.${nom}`));

for (const [tur, tarif] of [['ruxsatsiz (20261021090000)', eski], ['object.write tekshiruvli (20261017100629)', ruxsatli]]) {
  const db = new PGlite();
  await db.exec(`
    set check_function_bodies = off;
    create table public.t2_azo(actor bigint primary key, rol text, ruxsat boolean);
    create table public.t2_onboarding_command_log(operation_id uuid primary key, actor_id bigint, command text, natija jsonb);
    create table public.t2_loyiha(id bigint, kompaniya_id bigint);
    create table public.t2_obyekt(id bigint generated always as identity primary key, nom text, tur text, kompaniya_id bigint, loyiha_id bigint, storage_status text, operation_id uuid, holat text default 'faol', versiya int default 1);
    create function public.t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) returns text language sql as $$ select rol from public.t2_azo where actor = a $$;
    create function public.t2_permission_allowed_v2(k bigint, a bigint, p text) returns boolean language sql as $$ select coalesce((select ruxsat from public.t2_azo where actor = a), false) $$;
    create function public.t2_require_permission_v2(k bigint, a bigint, p text) returns void language plpgsql as $$
      begin if not public.t2_permission_allowed_v2(k, a, p) then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if; end $$;
    create function public.t2_audit_yoz(a bigint, b text, c text, d bigint, e text, f text, g text) returns void language sql as $$ select $$;
    insert into public.t2_azo values (1,'pto',true), (2,'rahbar',false), (3,'prorab',false), (4,'pto',false);
  `);
  await db.exec(tarif);
  const def = async () => (await db.query(`select pg_get_functiondef('${FN}'::regprocedure) d`)).rows[0].d.replace(/\r/g, '');
  const asl = await def();

  await db.exec(yordamchi(`${NOM}.sql`, 'sub_yama'));
  for (const s of qism(`${NOM}.sql`, 'select pg_temp.sub_yama(')) await db.exec(s);
  await db.exec(`
    create function public._t2_sub_oyna_yarat_v1(a bigint, n text) returns jsonb language plpgsql as $$
      begin return public.t2_obyekt_yarat_v1(1, a, null, n, md5(n)::uuid); end $$;
    create function public._t2_boshqa(a bigint, n text) returns jsonb language plpgsql as $$
      begin return public.t2_obyekt_yarat_v1(1, a, null, n, md5(n)::uuid); end $$;
  `);
  const togri = (a, n) => db.query('select public.t2_obyekt_yarat_v1(1, $1, null, $2, $3) r', [a, n, randomUUID()]).then((x) => x.rows[0].r);
  const orqali = (f, a, n) => db.query(`select public.${f}($1, $2) r`, [a, n]).then((x) => x.rows[0].r);
  const rad = /PERMISSION_DENIED|WRITE_ROLE_REQUIRED/;

  assert.equal((await togri(1, 'A')).ok, true);
  assert.equal((await orqali('_t2_sub_oyna_yarat_v1', 2, 'B')).ok, true, 'rahbar oyna yaratadi');
  await assert.rejects(togri(2, 'C'), rad);
  await assert.rejects(orqali('_t2_boshqa', 2, 'D'), rad);
  await assert.rejects(orqali('_t2_sub_oyna_yarat_v1', 3, 'E'), rad, 'istisno faqat rahbar uchun');
  if (tarif === ruxsatli) {
    await assert.rejects(togri(4, 'F'), /PERMISSION_DENIED/, 'ruxsati olingan pto avvalgidek rad');
    await assert.rejects(orqali('_t2_sub_oyna_yarat_v1', 4, 'G'), /PERMISSION_DENIED/);
    assert.match(await def(), /t2_require_permission_v2[\s\S]*and not public\.t2_permission_allowed_v2/);
  }

  await db.exec(yordamchi(`${NOM}.rollback.sql`, 'sub_qaytar'));
  for (const s of qism(`${NOM}.rollback.sql`, 'select pg_temp.sub_qaytar(')) await db.exec(s);
  assert.equal(await def(), asl, 'rollback ta\'rifni aynan qaytaradi');
  console.log('  ok ' + tur);
  await db.close();
}
console.log('PASS 2 ta\'rif');
