// 20270301210000: t2_obyekt_yarat_v1 ning object.write tekshiruvi. Ikki boshlang'ich holat: fayl tartibi (tekshiruvsiz) va
// production (tekshiruvli), ikkalasi 20270301110000 yamasidan keyin. Sintetik pglite; ta'riflar migratsiya fayllaridan o'qiladi.
//   PGLITE_DIR=<.../@electric-sql/pglite> node supabase/tests/obyekt-yarat-ruxsat-pglite.mjs
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { iboralar, oqi } from './lib/migratsiya-yuklash.mjs';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const FN = 'public.t2_obyekt_yarat_v1(bigint,bigint,bigint,text,uuid)';
const SUB = '20270301110000_t2_sub_qamrov_v1';
const NOM = '20270301210000_t2_obyekt_yarat_ruxsat_v1';

const eski = iboralar('20261021090000_t2_obyekt_nom_qayta_ishlatish_v1.sql').find((s) => /^create or replace function public\.t2_obyekt_yarat_v1/i.test(s));
const ruxsatli = oqi('20261017100629_t2_individual_permission_constructor_v2.sql').replace(/\r/g, '').split('$body$')
  .find((s) => s.startsWith('CREATE OR REPLACE FUNCTION public.t2_obyekt_yarat_v1(')).replace(/;\s*$/, '');

async function baza(tarif) {
  const db = new PGlite();
  await db.exec(`
    set check_function_bodies = off;
    create role anon; create role authenticated; create role service_role;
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
  await db.exec(`revoke all on function ${FN} from public, anon, authenticated`);
  return db;
}
const yama = async (db) => {
  await db.exec(iboralar(`${SUB}.sql`).find((s) => s.includes('function pg_temp.sub_yama')));
  for (const s of iboralar(`${SUB}.sql`).filter((x) => x.startsWith('select pg_temp.sub_yama(') && x.includes('t2_obyekt_yarat_v1'))) await db.exec(s);
  await db.exec(`
    create function public._t2_sub_oyna_yarat_v1(a bigint, n text) returns jsonb language plpgsql as $$
      begin return public.t2_obyekt_yarat_v1(1, a, null, n, md5(n)::uuid); end $$;`);
};
const def = async (db) => (await db.query(`select pg_get_functiondef('${FN}'::regprocedure) d`)).rows[0].d.replace(/\r/g, '');
const tana = (d) => d.split('\n').map((x) => x.trim()).filter(Boolean).join('\n');
const qolla = async (db, f) => db.exec(oqi(f));
const qabul = async (db) => (await db.query(oqi(`${NOM}.acceptance.sql`))).rows;
const xulq = async (db, p) => {
  const togri = (a) => db.query('select public.t2_obyekt_yarat_v1(1, $1, null, $2, $3) r', [a, `${p}${a}`, randomUUID()]).then((x) => x.rows[0].r);
  const oyna = (a) => db.query('select public._t2_sub_oyna_yarat_v1($1, $2) r', [a, `${p}o${a}`]).then((x) => x.rows[0].r);
  assert.equal((await togri(1)).ok, true);
  assert.equal((await oyna(2)).ok, true, 'rahbar oyna yaratadi');
  await assert.rejects(togri(2), /PERMISSION_DENIED|WRITE_ROLE_REQUIRED/);
  await assert.rejects(togri(4), /PERMISSION_DENIED/, 'ruxsati yo\'q pto rad');
  await assert.rejects(oyna(4), /PERMISSION_DENIED/);
  await assert.rejects(oyna(3), /PERMISSION_DENIED|WRITE_ROLE_REQUIRED/);
};

// 1) production holati: tekshiruv bor - hech narsa o'zgarmaydi.
const prod = await baza(ruxsatli); await yama(prod);
const prodOldin = await def(prod);
await qolla(prod, `${NOM}.sql`);
assert.equal(await def(prod), prodOldin, 'production: ta\'rif aynan o\'zgarmaydi');
assert.equal((await qabul(prod)).filter((r) => r.ok === true).length, 4);
await xulq(prod, 'p');
console.log('  ok production: o\'zgarish yo\'q');

// 2) fayl tartibi: tekshiruv yo'q - qo'shiladi va production niyatiga teng bo'ladi.
const yangi = await baza(eski); await yama(yangi);
assert.equal((await qabul(yangi))[0].ok, false, 'migratsiyadan oldin tekshiruv yo\'q');
await qolla(yangi, `${NOM}.sql`);
assert.equal(tana(await def(yangi)), tana(prodOldin), 'yakuniy tana production bilan bir xil');
assert.equal((await qabul(yangi)).filter((r) => r.ok === true).length, 4);
const keyin = await def(yangi);
await qolla(yangi, `${NOM}.sql`);
await qolla(yangi, `${NOM}.rollback.sql`);
assert.equal(await def(yangi), keyin, 'qayta qo\'llash va rollback tekshiruvni o\'zgartirmaydi');
await xulq(yangi, 'y');
console.log('  ok fayl tartibi: tekshiruv qo\'shildi');

// 3) kutilmagan shakl (istisno yo'q) - fail-closed.
const boshqa = await baza(eski);
await assert.rejects(qolla(boshqa, `${NOM}.sql`), /OBYEKT_YARAT_RUXSAT_DRIFT/);
console.log('  ok kutilmagan ta\'rif rad etiladi');
console.log('PASS 3 holat');
