// Local synthetic-only test (prodga ulanmaydi) — OSTATKA-DARAJA-YANGILANISH-20261205:
//   20270211000100_t2_ostatka_paket_v1 (.sql / .rollback.sql / .acceptance.sql).
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/ostatka-paket-pglite.mjs
// Yadro (_t2_summa_paket_hisob_v1, _t2_obyekt_nk_v1) STUB — tekshiriladigani: barg ostatkalari kategoriya kesimiga to'g'ri yig'ilishi,
// Σ kesim = ustamasiz ostatka, noma'lum (null) 0 ga aylanmasligi, svod bo'limi alohida, ruxsat va obyekt chegarasi.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const runtime = process.env.PGLITE_DIR;
const { PGlite } = await import(runtime ? pathToFileURL(resolve(runtime, 'dist/index.js')).href : '@electric-sql/pglite');
const db = new PGlite();
const V = '20270211000100_t2_ostatka_paket_v1';
const m = (s) => readFile(new URL(`../migrations/${V}${s}`, import.meta.url), 'utf8');
let checks = 0;
const ok = (c, msg) => { assert.ok(c, msg); checks++; };
const q1 = async (sql) => (await db.query(sql)).rows;

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table t2_obyekt(id bigint primary key, kompaniya_id bigint);
  create table t2_qator(id bigint primary key, obyekt_id bigint, kompaniya_id bigint, ota_id bigint, tur text, kat text, nom text,
    hajm numeric, narx numeric, summa numeric, norma numeric, versiya_holat text default 'faol');
  create table t2_akt(id bigint primary key, obyekt_id bigint, kompaniya_id bigint, tur text, holat text);
  create table t2_akt_qator(akt_id bigint, obyekt_id bigint, kompaniya_id bigint, qator_id bigint, hajm numeric);
  create table t2_svod_yaxlit(id bigint primary key, obyekt_id bigint, qator_id bigint, faol boolean, turi text);
  create function t2_actor_kompaniya_azo_tekshir(bigint, bigint) returns void language plpgsql as $$ begin if $2 <> 7 then raise exception 'AZO_EMAS' using errcode='42501'; end if; end $$;
  create function t2_require_permission_v2(bigint, bigint, text) returns void language plpgsql as $$ begin null; end $$;
  create function _t2_obyekt_nk_v1(bigint) returns jsonb language sql as $$ select case when $1 = 3 then null else jsonb_build_object('nk', jsonb_build_object('НДС', 12), 'nk_manba', 'sukut') end $$;
  -- yadro stubi: ustamali = ustamasiz * 1.5 (haqiqiy kaskad emas), qqs_bilan = ustamali * 1.12
  create function _t2_summa_paket_hisob_v1(a jsonb, nk jsonb) returns jsonb language sql as $$
    select jsonb_build_object('ustamasiz', (a->>'chel')::numeric + (a->>'mash')::numeric + (a->>'mat')::numeric + (a->>'ob')::numeric + (a->>'svod')::numeric + (a->>'subpudrat')::numeric + (a->>'ustamasiz')::numeric + (a->>'nomalum')::numeric,
      'ustamali', ((a->>'chel')::numeric + (a->>'mash')::numeric + (a->>'mat')::numeric + (a->>'ob')::numeric) * 1.5,
      'qqs_bilan', ((a->>'chel')::numeric + (a->>'mash')::numeric + (a->>'mat')::numeric + (a->>'ob')::numeric) * 1.5 * 1.12,
      'kesim', jsonb_build_object('chel', (a->>'chel')::numeric, 'mat', (a->>'mat')::numeric, 'svod', (a->>'svod')::numeric)) $$;
  insert into t2_obyekt values (1, 1), (2, 1), (3, 1), (4, 2);
  insert into t2_qator(id,obyekt_id,kompaniya_id,ota_id,tur,kat,hajm,narx) values
    (1,1,1,null,'rz',null,null,null),
    (2,1,1,1,'rs','ЧЕЛ',10,100),     -- fakt 4  -> ostatka 600
    (3,1,1,1,'mat','МАТ',5,200),     -- fakt yo'q -> 1000
    (4,1,1,1,'ob','ОБ',2,50),        -- fakt 3 (oshgan) -> 0, manfiy EMAS
    (5,1,1,1,'rs','МАШ',null,10),    -- hajm noma'lum -> null (0 emas)
    (6,1,1,null,'rz',null,null,null),-- svod bo'limi
    (7,1,1,6,'mat','МАТ',1,300),     -- svod ichida -> 300
    (8,2,1,null,'rs','ЧЕЛ',3,10);
  insert into t2_svod_yaxlit values (1, 1, 6, true, 'svod');
  insert into t2_akt values (1, 1, 1, 'fakt', 'tasdiqlangan'), (2, 1, 1, 'f2', 'tasdiqlangan');
  insert into t2_akt_qator values (1,1,1,2,4), (1,1,1,4,3), (2,1,1,3,5);  -- F2 akti ostatkaga ta'sir QILMAYDI (faqat fakt)
`);
await db.exec(await m('.sql'));
await db.exec(await m('.sql')); checks++; // idempotent

const r = (await q1(`select t2_object_ostatka_paket_v1(1, 7, array[1,2]::bigint[]) as r`))[0].r;
ok(r.ok === true && r.objects.length === 2, 'ikki obyekt');
const o1 = r.objects[0];
ok(o1.paket.kesim.chel === 600 && o1.paket.kesim.mat === 1000 && o1.paket.kesim.svod === 300, 'kesim: ЧЕЛ 600, МАТ 1000, svod 300');
ok(o1.paket.ustamasiz === 1900, 'Σ kesim = ustamasiz ostatka 1900 (oshgan ОБ manfiy emas, noma\'lum qo\'shilmagan)');
ok(o1.paket.ustamali === 2400, 'ustamali yadrodan (stub) keladi');
ok(o1.nomalum_soni === 1, 'hajmi noma\'lum barg sanaladi, 0 deb olinmaydi');
ok(o1.paket.olchov === 'ostatka', 'olchov belgisi');
ok(r.objects[1].paket.ustamasiz === 30, '2-obyekt: 3 × 10');
const r3 = (await q1(`select t2_object_ostatka_paket_v1(1, 7, array[3]::bigint[]) as r`))[0].r;
ok(r3.objects[0].paket === null, 'koeffitsient yo\'q obyekt: paket null (0 emas)');
await assert.rejects(() => db.query(`select t2_object_ostatka_paket_v1(1, 99, array[1]::bigint[])`), /AZO_EMAS/); checks++;
await assert.rejects(() => db.query(`select t2_object_ostatka_paket_v1(1, 7, array[4]::bigint[])`), /OBJECT_SCOPE_INVALID/); checks++;
await assert.rejects(() => db.query(`select t2_object_ostatka_paket_v1(1, 7, array[0]::bigint[])`), /OBJECT_IDS_INVALID/); checks++;

await db.exec(await m('.rollback.sql'));
ok((await q1(`select count(*)::int n from pg_proc where proname in ('t2_object_ostatka_paket_v1','_t2_ostatka_agg_v1')`))[0].n === 0, 'rollback funksiyalarni olib tashladi');
console.log(`ostatka-paket-pglite: OK (${checks} tekshiruv)`);
