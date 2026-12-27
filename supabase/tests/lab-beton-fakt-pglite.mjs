// 20270302130000 uchun lokal sintetik test (real ma'lumot yo'q, prodga ulanmaydi). PGLITE_DIR=... node supabase/tests/lab-beton-fakt-pglite.mjs
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const runtime = process.env.PGLITE_DIR;
const { PGlite } = await import(runtime ? pathToFileURL(resolve(runtime, 'dist/index.js')).href : '@electric-sql/pglite');
const m = (n) => readFile(new URL(`../migrations/${n}`, import.meta.url), 'utf8');
const nom = '20270302130000_t2_lab_beton_fakt_v1';
const d = new PGlite();
let checks = 0;
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };
const rpc = async (a, k) => (await d.query('select t2_lab_beton_fakt_v1($1,$2) r', [a, k])).rows[0].r;

await d.exec(`
  create role anon; create role authenticated; create role service_role;
  create table t2_obyekt(id bigint primary key, kompaniya_id bigint, nom text, holat text);
  create table t2_tomon_aloqa(id bigint primary key, holat text, taklif_kompaniya_id bigint, taklif_rol text, qabul_rol text);
  create table t2_tomon_grant(aloqa_id bigint, oluvchi_kompaniya_id bigint, beruvchi_kompaniya_id bigint, resurs text, holat text);
  create table t2_akt(id bigint primary key, obyekt_id bigint, tur text, holat text, sana date);
  create table t2_akt_qator(akt_id bigint, qator_id bigint, hajm numeric);
  create table t2_qator(id bigint primary key, tur text, nom text, birlik text);
  create table t2_lab_namuna(kompaniya_id bigint, obyekt_id bigint, quyish_sana date, holat text);
  create function _t2_lab_azo(a bigint, k bigint, x text) returns text language plpgsql as $$begin if a <> 30 or k <> 3 then raise exception 'COMPANY_ACCESS_DENIED'; end if; return 'inspektor'; end$$;
  create function t2_tomon_ruxsat_bor(k bigint, b bigint, r text, a text, o bigint) returns boolean language sql as $$ select o <> 3 $$;
  insert into t2_obyekt values (1,4,'Obyekt A','faol'),(2,5,'Begona obyekt','faol'),(3,4,'Ruxsatsiz','faol');
  insert into t2_tomon_aloqa values (10,'faol',4,'pudratchi','laboratoriya');
  insert into t2_tomon_grant values (10,3,4,'lab_protokol','faol');
  insert into t2_qator values (1,'bl','Устройство фундаментов бетонных','м3'),(2,'bl','Разборка бетонных полов','м3'),(3,'bl','Монтаж сборных бетонных блоков','м3'),
    (4,'bl','Бетонная стяжка','100 м2'),(5,'mat','Бетон В25','м3'),(6,'bl','Устройство перекрытий из бетона','100 м3');
  insert into t2_akt values (1,1,'fakt','faol',current_date),(2,1,'fakt','bekor',current_date - 1),(3,2,'fakt','faol',current_date),(4,3,'fakt','faol',current_date),(5,1,'fakt','faol',current_date - 40),(6,1,'f2','faol',current_date),(7,1,'fakt','faol',current_date - 2);
  insert into t2_akt_qator values (1,1,5),(1,2,5),(1,3,5),(1,4,5),(1,5,5),(2,6,1),(3,1,5),(4,1,5),(5,1,5),(6,1,5),(7,6,0.2);
`);
await d.exec(await m(`${nom}.sql`));
await d.exec(await m(`${nom}.sql`));
const acc = await d.exec(await m(`${nom}.acceptance.sql`));
eq(acc.at(-1).rows.length, 6);
eq(acc.at(-1).rows.every((r) => r.ok), true);

const r = await rpc(30, 3);
eq(r.ok, true);
eq(r.natija.map((x) => x.ish_nomi), ['Устройство фундаментов бетонных', 'Устройство перекрытий из бетона']);
eq(Object.keys(r.natija[0]).sort(), ['aloqa_id', 'ish_nomi', 'obyekt_id', 'obyekt_nom', 'sana']);
// namuna yozilgan kun taklifdan chiqadi
await d.exec('insert into t2_lab_namuna values (3,1,current_date,\'faol\')');
eq((await rpc(30, 3)).natija.map((x) => x.ish_nomi), ['Устройство перекрытий из бетона']);
await assert.rejects(rpc(31, 3), /COMPANY_ACCESS_DENIED/); checks++;
await d.exec("update t2_tomon_grant set holat='bekor'");
eq((await rpc(30, 3)).natija, []);

await d.exec(await m(`${nom}.rollback.sql`));
eq((await d.query("select to_regprocedure('t2_lab_beton_fakt_v1(bigint,bigint)') is null y")).rows[0].y, true);
console.log(`lab-beton-fakt-pglite: ${checks} tekshiruv OK`);
