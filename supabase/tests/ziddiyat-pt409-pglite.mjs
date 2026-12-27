// 20270301230000: 40001 -> PT409 yamasi repodagi HAQIQIY ta'riflarga qo'llanadi (nusxa yo'q). Sintetik pglite.
//   PGLITE_DIR=<.../@electric-sql/pglite> node supabase/tests/ziddiyat-pt409-pglite.mjs
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { iboralar, oqi, songiTarif } from './lib/migratsiya-yuklash.mjs';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const NOM = '20270301230000_t2_ziddiyat_pt409_v1';
const matn = (s) => oqi(`${NOM}${s}.sql`);

const MINDMAP = '20260829051320_t2_mindmap_command_contract_hardening.sql';
const tarif = (nom, soni) => songiTarif(nom, soni).sql;
const legacy = (nom) => iboralar(MINDMAP).find((s) => s.startsWith(`create or replace function public.${nom}(`))
  .replace(`public.${nom}(`, `public.${nom}_legacy_contract(`);
const taminot = songiTarif('t2_procurement_request_transition', 7).sql;

const db = new PGlite();
await db.exec(`
  set check_function_bodies = off;
  create role anon; create role authenticated; create role service_role;
  create table public.t2_erp_taminot(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, status text, version int,
    requested_qty numeric, delivered_qty numeric default 0, approved_by text);
  create table public.t2_procurement_request_operation(kompaniya_id bigint, operation_id uuid, request_id bigint, action text, result_version int);
  create sequence public.chaqiruv;
  create function public.t2_procurement_request_assert_object(k bigint, o bigint) returns void language plpgsql as $$ begin perform nextval('public.chaqiruv'); end $$;
  insert into public.t2_erp_taminot values (1, 1, 1, 'approved', 4, 10, 0, null);
`);
const tariflar = [
  taminot,
  tarif('t2_mindmap_command_ol', 2), tarif('t2_mindmap_command_boshlash', 5), tarif('t2_mindmap_command_yakunla', 3),
  legacy('t2_mindmap_bog_v2'), legacy('t2_mindmap_bog_ochir_v2'), tarif('t2_mindmap_tugun_ochir_v2', 7),
  tarif('t2_resurs_command_boshlash', 5), tarif('t2_resurs_command_yakunla', 3), tarif('t2_resurs_yangila_v2', 8), tarif('t2_resurs_bekor_v2', 7),
  tarif('t2_loyiha_qatnashchi_biriktir_v2', 10), tarif('t2_loyiha_qatnashchi_ochir_v2', 6), tarif('t2_addrepl_execute_v1', 1),
];
for (const s of tariflar) await db.exec(s);
await db.exec(`revoke all on function public.t2_procurement_request_transition(bigint,bigint,integer,text,uuid,text,numeric) from public;
  grant execute on function public.t2_procurement_request_transition(bigint,bigint,integer,text,uuid,text,numeric) to service_role;`);

const otish = () => db.query(`select public.t2_procurement_request_transition(1,1,1,'procurement',gen_random_uuid(),'t') r`)
  .then(() => null, (e) => e);
const sanoq = async (kod) => Number((await db.query(`select count(*) n from pg_proc where prosrc ~* 'errcode\\s*=\\s*''${kod}'''`)).rows[0].n);
const acceptance = async () => (await db.query(matn('.acceptance'))).rows;

assert.equal((await otish()).code, '40001', 'yamadan oldin 40001');
assert.equal(await sanoq('40001'), 14);
assert.ok((await acceptance()).some((r) => !r.ok), 'acceptance yamadan oldin yiqiladi');

await db.exec(matn(''));
assert.equal(await sanoq('40001'), 0);
assert.equal(await sanoq('PT409'), 14);
const q = await acceptance();
assert.equal(q.length, 4);
assert.ok(q.every((r) => r.ok), JSON.stringify(q));

// Ziddiyat: 409 sinfli kod, xabar o'sha, funksiya bitta chaqiruvda BIR marta bajariladi.
await db.query(`select setval('public.chaqiruv', 1, false)`);
const e = await otish();
assert.equal(e.code, 'PT409');
assert.match(e.message, /version conflict: expected 1, actual 4/);
assert.equal(Number((await db.query(`select last_value n from public.chaqiruv`)).rows[0].n), 1);

await db.exec(matn('')); // idempotent
assert.equal(await sanoq('PT409'), 14);

await db.exec(matn('.rollback'));
assert.equal(await sanoq('40001'), 14);
assert.equal((await otish()).code, '40001');

// Production drift: ro'yxatda yo'q funksiya ham yamaladi; 40001 i yo'qlariga tegilmaydi.
await db.exec(`create function public.t2_begona() returns void language plpgsql as $$ begin raise exception 'x' using errcode = '40001'; end $$;`);
await db.exec(matn(''));
assert.equal(await sanoq('40001'), 0);
assert.equal(await sanoq('PT409'), 15);
await db.exec('drop function public.t2_begona()');
await db.exec(matn('.rollback'));

// Fail-closed: langar noaniq (boshqa shakldagi 40001) - hech narsa o'zgarmaydi.
await db.exec(`create function public.t2_noaniq() returns void language plpgsql as $$ begin raise sqlstate '40001'; end $$;`);
await assert.rejects(db.exec(matn('')), /PT409_YAMA_NOANIQ.*t2_noaniq/s);
await db.exec('rollback');
assert.equal(await sanoq('PT409'), 0);
assert.equal(await sanoq('40001'), 14);

console.log('OK ziddiyat-pt409: 14 funksiya, acceptance 4/4, idempotent, rollback, drift, fail-closed');
