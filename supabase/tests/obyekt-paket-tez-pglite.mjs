// Synthetic-only pglite test of 20270224100000_t2_obyekt_paket_tez_v1 (query shape only). No real DB.
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/obyekt-paket-tez-pglite.mjs
// The view t2_qator_holat is the REAL latest definition (20270209000100); its helper functions are stubs.
// Reference = the previous packet body (20261211200000) under the name t2_obyekt_paket_eski_ref.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const runtime = process.env.PGLITE_DIR;
const { PGlite } = await import(runtime ? pathToFileURL(resolve(runtime, 'dist/index.js')).href : '@electric-sql/pglite');
const db = new PGlite();
const file = async (n) => (await readFile(new URL('../migrations/' + n, import.meta.url), 'utf8')).replace(/\r\n/g, '\n');
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const q = async (sql, p = []) => (await db.query(sql, p)).rows;
const TEZ = '20270224100000_t2_obyekt_paket_tez_v1';
const ESKI = '20261211200000_t2_obyekt_paket_f2_narx_v1';

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table t2_kompaniya(id bigint primary key); insert into t2_kompaniya values (8);
  create table t2_obyekt(id bigint primary key, kompaniya_id bigint, nom text);
  create table t2_qator(id bigint primary key, obyekt_id bigint not null, ota_id bigint, daraja int default 0, tartib int default 0,
    tur text, raqam text, kod text, nom text, birlik text, kat text, versiya int not null default 1, versiya_holat text not null default 'faol',
    hajm numeric, narx numeric, summa numeric, norma numeric, narx_usul text, qoshimcha boolean default false, zamena boolean default false,
    xom_qator jsonb, change_type text, replaces_line_id bigint, almashtirish_hajm numeric);
  create index on t2_qator(replaces_line_id) where replaces_line_id is not null;
  create index on t2_qator(ota_id);
  create index on t2_qator(obyekt_id, id);
  create table t2_akt(id bigint primary key, obyekt_id bigint, versiya int not null default 1, holat text, tur text, raqam text, oy date,
    lifecycle_status text, hujjat_jami numeric);
  create table t2_akt_qator(id bigserial primary key, akt_id bigint, qator_id bigint, versiya int not null default 1, hajm numeric, summa numeric,
    certified_quantity numeric, certified_amount numeric, narx_manba text);
  create index on t2_akt_qator(qator_id);
  create index on t2_akt_qator(akt_id, id);
  create table t2_rs_hosila_v1(qator_id bigint primary key, hajm numeric, stale boolean);
  create table t2_nakrutka_podval(id bigint, obyekt_id bigint, kompaniya_id bigint, nom text, versiya int, qatorlar jsonb, faol boolean);
  create table t2_svod_yaxlit(id bigint, obyekt_id bigint, qator_id bigint, svod_summa numeric, qqs_stavka numeric, turi text, versiya int, faol boolean);
  create table t2_smeta_versiya(id bigint, obyekt_id bigint, nom text, tur text, holat text, manba_sana date, yaratildi timestamptz);
  create function _t2_f2_manfiy_v1(p_asos numeric, p_fakt numeric, p_f2 numeric) returns boolean language sql immutable as
    $$ select case when coalesce(p_asos, 0) <> 0 then p_asos < 0 else coalesce(p_fakt < 0, false) or coalesce(p_f2 < 0, false) end $$;
  create function _t2_f2_mumkin_v1(p_farq numeric, p_manfiy boolean) returns numeric language sql immutable as
    $$ select case when coalesce(p_manfiy, false) then least(p_farq, 0::numeric) else greatest(p_farq, 0::numeric) end $$;
  create function _t2_f2_narxda_v1(p_fakt numeric, p_f2_hajm numeric, p_f2_summa numeric) returns numeric language sql immutable as
    $$ select sign(t.x)::numeric * (round((abs(t.x) * 100)::numeric) / 100)
         from (select (p_fakt::float8 * p_f2_summa::float8) / p_f2_hajm::float8 as x) t $$;
  create function t2_almashtirilgan_hajm(p bigint) returns numeric language sql stable as
    $$ select case when r.hajm is null then null when r.id % 5 = 0 then 0::numeric else r.hajm / 4 end from t2_qator r where r.id = p $$;
  create function t2_zamena_reja_hajm(p bigint) returns numeric language sql stable as
    $$ select case when r.ota_id is null then null else coalesce(r.hajm, 3) * 1.5 end from t2_qator r where r.id = p $$;
  create function t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) returns text language plpgsql as
    $$ begin if not (k = 8 and a = 7) then raise exception 'DENIED' using errcode = '42501'; end if; return 'pto'; end $$;
  create function t2_obyekt_nakrutka_v1(o bigint, a bigint, s bigint) returns jsonb language sql stable as
    $$ select '{"nk_manba":"test","cats":{"a":1.50},"shartnoma_id":null}'::jsonb $$;
`);
const podval = await file('20261121000000_t2_akt_podval_v1.sql');
await db.exec(podval.slice(podval.indexOf('create table if not exists'), podval.indexOf('create index if not exists')));
const holat = await file('20270209000100_t2_qator_holat_zr_bir_marta_v1.sql');
await db.exec(holat.slice(holat.indexOf('create or replace view'), holat.indexOf('commit;')));

// Previous body under another name (reference), then the previous body under the real name, then the new migration on top.
const eskiSql = await file(ESKI + '.sql');
await db.exec(eskiSql.replaceAll('t2_obyekt_paket_v1(', 't2_obyekt_paket_eski_ref('));
await db.exec(eskiSql);
const yangiSql = await file(TEZ + '.sql');
await db.exec(yangiSql);

// ---------- fixtures ----------
await db.exec(`
  insert into t2_obyekt values (1, 8, 'Oddiy'), (2, 8, 'Zamena'), (3, 8, 'Fakt F2 null narx'), (4, 8, 'Bosh');

  -- 1: plain object (unknown dictionary values, duplicates, Cyrillic, xom_qator, raqam, equal tartib)
  insert into t2_qator(id,obyekt_id,ota_id,daraja,tartib,tur,nom,kod,birlik,kat,hajm,narx,summa,norma,raqam,xom_qator,narx_usul,qoshimcha,zamena) values
    (101,1,null,0,1,'rz','Раздел','R',null,null,null,null,null,null,'1',null,null,false,false),
    (102,1,101,1,2,'bl','Бетон','E6-1','м3','МАШ',10.50,100.00,1050.0000,null,'1.1','{"a":[1,2]}','qol',false,false),
    (103,1,102,2,3,'rs','Цемент','C1','т','МАТ',3.150,0,0,0.3,null,null,null,true,false),
    (104,1,102,2,3,'mat','Бетон','E6-1','м3','МАТ',null,null,null,null,null,null,null,false,false),
    (105,1,101,1,0,'ob','a','a','a',null,1,2,2,null,'0',null,null,false,true),
    (106,1,101,1,4,'bl','A','A','A','',0,0,0,null,null,null,null,false,false),
    (107,1,101,1,5,'bl',null,null,null,null,null,null,null,null,null,null,null,null,null),
    (108,1,101,1,6,'bl','','', '','ЗП',2,null,null,null,'',null,null,false,false);

  -- 2: REPLACEMENT (zamena) rows with children, superseded originals
  insert into t2_qator(id,obyekt_id,ota_id,daraja,tartib,tur,nom,hajm,narx,summa,norma,change_type,replaces_line_id,almashtirish_hajm,versiya_holat,zamena) values
    (201,2,null,0,1,'rz','RZ',null,null,null,null,null,null,null,'faol',false),
    (202,2,201,1,2,'bl','Old work',20,10,200,null,null,null,null,'almashtirilgan',false),
    (203,2,202,2,3,'rs','Old res',40,2,80,2,null,null,null,'almashtirilgan',false),
    (204,2,201,1,4,'bl','New work',8,12,96,null,'REPLACEMENT',202,null,'faol',true),
    (205,2,204,2,5,'rs','New res',16,3,48,2,null,null,null,'faol',false),
    (206,2,204,2,6,'mat','New mat',null,null,null,null,null,null,null,'faol',false),
    (207,2,201,1,7,'bl','Partial old',30,5,150,null,null,null,null,'faol',false),
    (208,2,201,1,8,'bl','Partial new',6,7,42,null,'REPLACEMENT',207,4,'faol',true),
    (209,2,208,2,9,'rs','Partial child',12,1,12,2,null,null,null,'faol',false),
    (210,2,207,2,10,'rs','Old child',60,null,null,2,null,null,null,'faol',false);

  -- 3: fakt drafts, approved F-2, null / zero prices, BL_NORMA and hosila
  insert into t2_qator(id,obyekt_id,ota_id,daraja,tartib,tur,nom,hajm,narx,summa,norma) values
    (301,3,null,0,1,'rz','RZ',null,null,null,null),
    (302,3,301,1,2,'bl','BL priced',100,50,5000,null),
    (303,3,302,2,3,'rs','RS norm',200,4,800,2),
    (304,3,302,2,4,'rs','RS null price',100,null,null,1),
    (305,3,301,1,5,'bl','BL null price',10,null,null,null),
    (306,3,301,1,6,'bl','BL zero price',10,0,0,null),
    (307,3,301,1,7,'mat','MAT no evidence',5,1,5,null),
    (308,3,301,1,8,'rs','RS hosila',7,3,21,null),
    (309,3,301,1,9,'bl','Zatraty',1,1,1,null);
  update t2_qator set nom = 'ЗАТРАТЫ ТРУДА МАШИНИСТА', tur = 'rs' where id = 309;
  insert into t2_rs_hosila_v1 values (308, 2.5, false);
  insert into t2_akt(id,obyekt_id,holat,tur,raqam,oy,lifecycle_status,hujjat_jami,versiya) values
    (31,3,'qoralama','fakt','FK-1','2026-11-01',null,null,1),
    (32,3,'tasdiqlangan','f2','F2-1','2026-11-01','imzolangan',1234.50,3),
    (33,3,'qoralama','f2','F2-2','2026-12-01',null,null,1),
    (34,3,'bekor','fakt','FK-X','2026-12-01',null,null,1),
    (35,3,'tasdiqlangan','f2','F2-BOSH','2026-10-01',null,null,1),
    (36,2,'tasdiqlangan','f2','F2-Z','2026-12-01',null,null,1),
    (37,2,'qoralama','fakt','FK-Z','2026-12-01',null,null,1);
  insert into t2_akt_qator(akt_id,qator_id,hajm,summa,certified_quantity,certified_amount,narx_manba) values
    (31,302,40,2000,null,null,null), (32,302,30,1500,25,1250.00,null), (33,302,5,250,null,null,null), (34,302,999,999,null,null,null),
    (31,305,4,null,null,null,null), (32,305,2,null,null,null,null), (31,306,3,0,null,null,null), (32,306,3,0,null,null,null),
    (32,304,10,null,null,null,null), (32,309,1,null,null,null,null), (31,303,11,44,null,null,null),
    (36,204,3,36,null,null,null), (37,205,5,15,null,null,null), (36,207,4,null,null,null,null);
  insert into t2_nakrutka_podval values (1,3,8,'Podval',2,'[{"k":1.10}]',true);
  insert into t2_svod_yaxlit values (50,3,302,10.00,12,'x',1,true);
  insert into t2_smeta_versiya values (1,3,'v1','asl','faol','2026-10-01','2026-10-01T00:00:00Z');
  insert into t2_akt_podval(akt_id,kompaniya_id,obyekt_id,blok,manba,nk,itogo1) values (32,8,3,'','import','{"a":1.50}',100);
`);

// jsonb::text = canonical key order + numeric scale preserved; null vs 0 and array order differ in text.
const paket = async (fn, o) => (await q(`select ${fn}($1, 7)::jsonb::text j`, [o]))[0].j;
async function solishtir(o, label) {
  const eski = await paket('t2_obyekt_paket_eski_ref', o);
  const yangi = await paket('t2_obyekt_paket_v1', o);
  assert.equal(yangi, eski, label);
  checks++;
  return JSON.parse(yangi);
}
const p1 = await solishtir(1, 'plain object');
const p2 = await solishtir(2, 'zamena object');
const p3 = await solishtir(3, 'fakt / F-2 / null price object');
const p4 = await solishtir(4, 'empty object');

// The fixtures really cover the edge cases (equality must not pass on empty data).
ok(p1.soni === 8 && p1.lugat.nom.includes('') && p1.q.nom.includes(null) && Object.keys(p1.q.raqam).length > 0 && Object.keys(p1.q.xom_qator).length === 1, 'plain coverage');
ok(Object.keys(p2.h.smeta_hajm).length > 0, 'zamena: smeta_hajm map filled');
ok(Object.keys(p2.h.almashtirilgan_hajm).length > 0, 'zamena: almashtirilgan map filled');
ok(p2.soni === 8, 'superseded rows are not in the packet');
ok(p3.q.narx.includes(null) && p3.q.narx.includes(0), 'null and zero prices');
ok(p3.h.f2_narx.some((x) => x !== null) && p3.h.f2_narx.includes(null), 'f2_narx values and unknowns');
ok(p3.h.fakt_manbasi.includes(1) && p3.h.f2_summa_nomalum.some((x) => x > 0) && p3.h.f2_summa_yoq.some((x) => x > 0), 'BL_NORMA and unknown F-2 sums');
ok(p3.f2.length === 3 && p3.meta.podval !== null && p3.meta.svod_yaxlit.length === 1, 'F-2 list and meta');
ok(p4.soni === 0 && p4.q.id.length === 0 && p4.lugat.nom.length === 0, 'empty object shape');

// Security checks unchanged.
for (const [sql, re] of [['select t2_obyekt_paket_v1(1, 70)', /DENIED/], ['select t2_obyekt_paket_v1(999, 7)', /obyekt topilmadi/], ['select t2_obyekt_paket_v1(0, 7)', /majburiy/]]) {
  await assert.rejects(db.query(sql), re); checks++;
}
// Unknown row type is still refused.
await db.exec("insert into t2_qator(id,obyekt_id,tur) values (401,4,'zz')");
await assert.rejects(db.query('select t2_obyekt_paket_v1(4,7)'), /noma'lum tur/); checks++;
await db.exec('delete from t2_qator where id = 401');
const grants = (await q(`select has_function_privilege('anon','t2_obyekt_paket_v1(bigint,bigint)','execute') a,
  has_function_privilege('authenticated','t2_obyekt_paket_v1(bigint,bigint)','execute') b,
  has_function_privilege('service_role','t2_obyekt_paket_v1(bigint,bigint)','execute') s`))[0];
assert.deepEqual(grants, { a: false, b: false, s: true }); checks++;

// ---------- scale with STALE statistics: analyze sees only other objects, then the object's rows arrive (large import) ----------
// The old body is roughly cubic here (300 rows ~ 18 s, 1500 rows did not finish in minutes), so old vs new is compared on 300 rows
// and the new body alone is run on 1500 rows.
await db.exec(`
  insert into t2_obyekt values (9, 8, 'Solishtirish'), (10, 8, 'Boshqa'), (11, 8, 'Katta');
  insert into t2_qator(id,obyekt_id,ota_id,tartib,tur,nom,hajm,narx,summa)
    select 100000 + g, 10, null, g, 'bl', 'x' || g, 1, 1, 1 from generate_series(1, 20000) g;
  analyze;
`);
async function toldir(o, baza, n) {
  await db.exec(`
    insert into t2_qator(id,obyekt_id,ota_id,daraja,tartib,tur,nom,kod,birlik,kat,hajm,narx,summa,norma)
      select ${baza} + g, ${o}, case when (g - 1) % 5 = 0 then null else ${baza} + ((g - 1) / 5) * 5 + 1 end, (g - 1) % 2, g,
             case when (g - 1) % 5 = 0 then 'bl' when g % 3 = 0 then 'mat' else 'rs' end,
             'Qator ' || (g % 900), 'K' || (g % 700), 'm' || (g % 9), 'k' || (g % 4), g % 17 + 1, g % 9 + 1, (g % 17 + 1) * (g % 9 + 1),
             case when (g - 1) % 5 <> 0 and g % 4 = 0 then 0.5 end
        from generate_series(1, ${n}) g;
    insert into t2_akt(id,obyekt_id,holat,tur,raqam,oy) values (${o}0,${o},'qoralama','fakt','F','2026-12-01'),(${o}1,${o},'tasdiqlangan','f2','F2','2026-12-01');
    insert into t2_akt_qator(akt_id,qator_id,hajm,summa) select ${o}0 + g % 2, ${baza} + g, 1, g % 7 from generate_series(1, ${n}, 2) g;
  `);
}
const vaqt = async (fn, o) => { const t = performance.now(); const j = await paket(fn, o); return [performance.now() - t, j]; };
const stale = async (o, n) => {
  const est = (await q(`explain (format json) select * from t2_qator where obyekt_id = ${o} and versiya_holat = 'faol'`))[0]['QUERY PLAN'][0].Plan['Plan Rows'];
  ok(est < n / 20, `stale estimate expected for ${n} rows, got ${est}`);
};

await toldir(9, 10000, 300);
await stale(9, 300);
const [tYangi, jYangi] = await vaqt('t2_obyekt_paket_v1', 9);
const [tEski, jEski] = await vaqt('t2_obyekt_paket_eski_ref', 9);
console.log(`300 rows, stale stats: old ${tEski.toFixed(0)} ms, new ${tYangi.toFixed(0)} ms (x${(tEski / tYangi).toFixed(0)})`);
assert.equal(jYangi, jEski, 'scale equality'); checks++;
ok(tYangi * 5 < tEski, `new must be far below old: ${tYangi} vs ${tEski}`);

await toldir(11, 20000, 1500);
await stale(11, 1500);
const [tKatta, jKatta] = await vaqt('t2_obyekt_paket_v1', 11);
console.log(`1500 rows, stale stats: new ${tKatta.toFixed(0)} ms`);
ok(JSON.parse(jKatta).soni === 1500, '1500 rows in the packet');
ok(tKatta < tEski, `1500 rows (new) must be faster than 300 rows (old): ${tKatta} vs ${tEski}`);

// Plan of the new main query on the large object: the function body itself with the parameter substituted.
await db.exec("set work_mem = '32MB'");
const body = yangiSql.slice(yangiSql.indexOf('  with h as materialized'), yangiSql.indexOf('  from qx;') + '  from qx'.length)
  .replace('  into v_asos\n', '').replaceAll('p_obyekt_id', '11');
const plan = (await q('explain (analyze, format json) ' + body))[0]['QUERY PLAN'][0].Plan;
const nodes = [];
(function walk(n) { nodes.push(n); (n.Plans ?? []).forEach(walk); })(plan);
const badLoops = nodes.filter((n) => n['Node Type'] === 'Nested Loop' && (n['Rows Removed by Join Filter'] ?? 0) * (n['Actual Loops'] ?? 1) > 1500);
ok(badLoops.length === 0, 'no nested loop with a join filter over the full set: ' + JSON.stringify(badLoops.map((n) => n['Join Filter'])));
ok(nodes.some((n) => n['Join Type'] === 'Full' && ['Hash Join', 'Merge Join'].includes(n['Node Type'])), 'holat join is a hash/merge full join');
ok(nodes.filter((n) => n['Relation Name'] === 't2_rs_hosila_v1').length === 1, 'view read once');

// ---------- rollback restores the previous definition, forward applies again ----------
const def = async (fn) => (await q(`select prosrc from pg_proc where proname = $1`, [fn]))[0].prosrc;
await db.exec(await file(TEZ + '.rollback.sql'));
ok((await def('t2_obyekt_paket_v1')) === (await def('t2_obyekt_paket_eski_ref')), 'rollback = previous body');
await db.exec(yangiSql);
ok((await def('t2_obyekt_paket_v1')).includes('full join h'), 're-apply');
console.log(`obyekt-paket-tez-pglite OK, checks=${checks}`);
