// Sintetik test (real ma'lumot yo'q, prodga ulanmaydi): 20270209000100_t2_qator_holat_zr_bir_marta_v1.
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/t2-qator-holat-zr-pglite.mjs
// ESKI view (rollback fayli = prod ta'rifi) t2_qator_holat_old, YANGI view (migratsiya) t2_qator_holat; butun obyekt, oyna va
// qator_id in (...) o'qishlari EXCEPT ALL (satr matni ::text, ya'ni scale ham) bilan ikki tomonlama solishtiriladi.
// zr (zamena reja hajmi) endi qatorga BIR marta hisoblanadi: t2_zamena_reja_hajm chaqiruvlari soni sanaladi.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const runtime = process.env.PGLITE_DIR;
const { PGlite } = await import(runtime ? pathToFileURL(resolve(runtime, 'dist/index.js')).href : '@electric-sql/pglite');
const db = new PGlite();
const nom = '20270209000100_t2_qator_holat_zr_bir_marta_v1';
const file = (n) => readFile(new URL(`../migrations/${n}`, import.meta.url), 'utf8');
const migratsiya = await file(`${nom}.sql`);
const rollback = await file(`${nom}.rollback.sql`);
const PROD_MD5 = '1d975613d60541c8a9adcf04578349c2';
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const q = async (sql, p = []) => (await db.query(sql, p)).rows;

// 1) Sxema (view o'qiydigan ustunlar) + stublar.
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table t2_qator(id bigint primary key, obyekt_id bigint not null, ota_id bigint, tur text, raqam text, kod text,
    nom text, birlik text, kat text, versiya_holat text not null default 'faol', hajm numeric, narx numeric, summa numeric,
    norma numeric, change_type text, replaces_line_id bigint, almashtirish_hajm numeric);
  create index t2_qator_replaces_line_ix on t2_qator(replaces_line_id) where replaces_line_id is not null;
  create index t2_qator_ota_idx on t2_qator(ota_id);
  create index t2_qator_obyekt_id_kursor_idx on t2_qator(obyekt_id, id);
  create table t2_akt(id bigint primary key, tur text, holat text);
  create table t2_akt_qator(id bigserial primary key, akt_id bigint, qator_id bigint, hajm numeric, summa numeric,
    certified_quantity numeric, certified_amount numeric, narx_manba text);
  create index on t2_akt_qator(qator_id);
  create table t2_rs_hosila_v1(qator_id bigint, hajm numeric, stale boolean);
  create function _t2_f2_manfiy_v1(p_asos numeric, p_fakt numeric, p_f2 numeric) returns boolean language sql immutable as
    $$ select case when coalesce(p_asos, 0) <> 0 then p_asos < 0 else coalesce(p_fakt < 0, false) or coalesce(p_f2 < 0, false) end $$;
  create function _t2_f2_mumkin_v1(p_farq numeric, p_manfiy boolean) returns numeric language sql immutable as
    $$ select case when coalesce(p_manfiy, false) then least(p_farq, 0::numeric) else greatest(p_farq, 0::numeric) end $$;
  create function _t2_f2_narxda_v1(p_fakt numeric, p_f2_hajm numeric, p_f2_summa numeric) returns numeric language sql immutable as
    $$ select sign(t.x)::numeric * (round((abs(t.x) * 100)::numeric) / 100)
         from (select (p_fakt::float8 * p_f2_summa::float8) / p_f2_hajm::float8 as x) t $$;
  -- stub: qatorga bog'liq, ba'zilarida NULL / 0 (haqiqiy funksiya ichi bu testning predmeti emas)
  create function t2_almashtirilgan_hajm(p bigint) returns numeric language sql stable as
    $$ select case when r.hajm is null then null when r.id % 5 = 0 then 0::numeric else r.hajm / 4 end from t2_qator r where r.id = p $$;
  create function t2_zamena_reja_hajm(p bigint) returns numeric language sql stable as
    $$ select case when r.ota_id is null then null else coalesce(r.hajm, 3) * 1.5 end from t2_qator r where r.id = p $$;
`);

// 2) Sintetik ma'lumot: 3 obyekt x 100 qator + qo'lda chekka holatlar.
await db.exec(`
  insert into t2_qator(id, obyekt_id, ota_id, tur, raqam, kod, nom, birlik, kat, hajm, narx, summa, norma)
  select i, 1 + (i - 1) / 100,
         case when (i - 1) % 5 = 0 then null else ((i - 1) / 5) * 5 + 1 end,
         case when (i - 1) % 5 = 0 then 'bl' when i % 3 = 0 then 'mat' else 'rs' end,
         i::text, 'K' || i, case when i % 11 = 0 then 'ЗАТРАТЫ ТРУДА МАШИНИСТА' else 'Qator ' || i end, 'm2', 'k',
         case when i % 13 = 0 then null else (i % 17 + 1)::numeric end,
         case when i % 19 = 0 then null when i % 23 = 0 then 0 else (i % 9 + 1)::numeric end,
         case when i % 29 = 0 then null else (i % 17 + 1) * (i % 9 + 1)::numeric end,
         case when i % 5 <> 1 and i % 4 = 0 then 0.5 end
    from generate_series(1, 300) i;
  -- zamena: bir nechta (50 va 52 -> 6), zanjir (51 -> 50), bola (ota_id=6 -> 7..10 zm ga ota_id orqali kiradi),
  -- boshqa obyekt zamenasi (151 -> 106 boshqa obyektda), mavjud bo'lmagan id (9999), NULL hajm (13 ni zamena qilish)
  update t2_qator set replaces_line_id = 6, change_type = 'REPLACEMENT' where id in (50, 52);
  update t2_qator set replaces_line_id = 50, change_type = 'REPLACEMENT' where id = 51;
  update t2_qator set replaces_line_id = 106, change_type = 'REPLACEMENT', almashtirish_hajm = 2 where id = 151;
  update t2_qator set replaces_line_id = 9999, change_type = 'REPLACEMENT' where id = 53;
  update t2_qator set replaces_line_id = 13 where id = 54;                 -- hajm NULL
  update t2_qator set replaces_line_id = 201 where id = 250;               -- 3-obyekt ostida boshqasidan
  update t2_qator set versiya_holat = 'almashtirilgan' where id in (6, 13, 106);
  -- 3-obyektda zamena umuman yo'q (201..300 dan 201 va 250 dan tashqari), 2-obyektda faqat obyektlararo
  insert into t2_akt(id, tur, holat) values (1, 'f2', 'tasdiqlangan'), (2, 'fakt', 'tasdiqlangan'), (3, 'f2', 'qoralama'), (4, 'fakt', 'bekor');
  insert into t2_akt_qator(akt_id, qator_id, hajm, summa, certified_quantity, certified_amount, narx_manba)
  select 1 + i % 4, i, (i % 7)::numeric, case when i % 6 = 0 then null else (i % 7) * 3::numeric end,
         case when i % 5 = 0 then (i % 7)::numeric end, case when i % 10 = 0 then 5::numeric end,
         case when i % 8 = 0 then 'f2_sertifikat' end
    from generate_series(1, 300) i;
  insert into t2_rs_hosila_v1 select i, (i % 4)::numeric, i % 2 = 0 from generate_series(1, 300) i where i % 5 = 2;
`);

// 3) ESKI view (rollback fayli = prod ta'rifi) -> _old; grant; keyin asosiy nom bilan eski, so'ng migratsiya.
const eskiSql = rollback.slice(rollback.indexOf('create or replace view'), rollback.indexOf('commit;'));
await db.exec(eskiSql.replace('view public.t2_qator_holat as', 'view public.t2_qator_holat_old as'));
await db.exec(eskiSql);
await db.exec('grant select on t2_qator_holat to service_role;');
const md5 = (await q("select md5(pg_get_viewdef('public.t2_qator_holat'::regclass)) m"))[0].m;
console.log(`pglite viewdef md5 = ${md5} (prod ${PROD_MD5}) -> ${md5 === PROD_MD5 ? 'MOS' : 'pglite deparse boshqacha (kutilgan)'}`);
const aclOldin = (await q("select relacl::text a, reloptions::text o from pg_class where oid = 'public.t2_qator_holat'::regclass"))[0];
await db.exec(migratsiya.replace(PROD_MD5, md5));   // precondition bloki ham ishlaydi (md5 pglite'niki bilan)
const aclKeyin = (await q("select relacl::text a, reloptions::text o from pg_class where oid = 'public.t2_qator_holat'::regclass"))[0];
assert.deepEqual(aclKeyin, aclOldin); checks++;
ok(aclKeyin.a.includes('service_role=r/'), 'grant saqlangan');

// 4) Precondition: noto'g'ri md5 bilan migratsiya yiqilishi kerak.
await assert.rejects(db.exec(migratsiya.replace(PROD_MD5, 'deadbeef')), /HOLAT_ZR/); checks++;
await db.exec('rollback');

// 5) Ustunlar nomi, tartibi, turi bir xil.
const cols = (n) => q(`select a.attname, format_type(a.atttypid, a.atttypmod) t from pg_attribute a
  where a.attrelid = 'public.${n}'::regclass and a.attnum > 0 and not a.attisdropped order by a.attnum`);
assert.deepEqual(await cols('t2_qator_holat'), await cols('t2_qator_holat_old')); checks++;
ok((await cols('t2_qator_holat')).length === 36, 'ustunlar soni');

// 6) Ekvivalentlik.
const farq = async (shart, p = []) => {
  const [a] = await q(`select count(*)::int n from (
      (select * from t2_qator_holat_old where ${shart} except all select * from t2_qator_holat where ${shart})
      union all
      (select * from t2_qator_holat where ${shart} except all select * from t2_qator_holat_old where ${shart})) x`, p);
  const [c] = await q(`select count(*)::int n from t2_qator_holat where ${shart}`, p);
  const [c0] = await q(`select count(*)::int n from t2_qator_holat_old where ${shart}`, p);
  assert.equal(a.n, 0, `farq: ${shart}`); assert.equal(c.n, c0.n, `soni: ${shart}`); checks++;
  return c.n;
};
// butun obyekt
for (const ob of [1, 2, 3, 99]) { const n = await farq(`obyekt_id = ${ob}`); if (ob < 4) ok(n === (ob === 99 ? 0 : 100) || ob === 99, `obyekt ${ob} soni`); }
await farq('true');
// oynalar
for (const [ob, a, b] of [[1, 0, 25], [1, 5, 60], [1, 45, 55], [1, 99, 100], [2, 100, 150], [2, 150, 151], [2, 105, 106], [3, 200, 250], [3, 249, 251], [3, 250, 300], [1, 0, 1000]])
  await farq(`obyekt_id = ${ob} and qator_id > ${a} and qator_id <= ${b}`);
// in(...)
for (const ids of [[6], [6, 7, 8, 9, 10], [50, 51, 52, 53, 54], [13, 106, 151], [201, 250, 300], [1, 2, 3, 150, 151, 299], [9999]])
  await farq(`qator_id in (${ids.join(',')})`);
await farq(`obyekt_id = 1 and qator_id in (6, 7, 13, 50, 106, 151)`);

// 7) Test haqiqatan chekka holatlarni qamraydi (bo'sh o'tmasin).
const [s] = await q(`select count(*) filter (where almashtirilgan_hajm is null)::int nul,
    count(*) filter (where almashtirilgan_hajm = 0 and almashtirilgan_summa = 0)::int nol,
    count(*) filter (where almashtirilgan_hajm > 0)::int pos,
    count(*) filter (where qator_id between 7 and 10 and almashtirilgan_hajm is not null)::int bola,
    count(*) filter (where qator_id = 106 and almashtirilgan_hajm is not null)::int boshqa_obyekt,
    count(*) filter (where qator_id = 201 and almashtirilgan_hajm is not null)::int ob3
  from t2_qator_holat`);
ok(s.nul > 0, 'NULL hajm zamena'); ok(s.pos > 0, 'musbat zamena'); ok(s.nol > 0, 'nol zamena');
ok(s.bola === 4, 'ota_id orqali bola qatorlar'); ok(s.boshqa_obyekt === 1, 'obyektlararo replaces'); ok(s.ob3 === 1, '3-obyekt obyektlararo');
const [nz] = await q(`select count(*)::int n from t2_qator_holat where almashtirilgan_hajm is not null`);
const [nz0] = await q(`select count(*)::int n from t2_qator_holat_old where almashtirilgan_hajm is not null`);
assert.equal(nz.n, nz0.n); checks++;
console.log(`OK: ${checks} tekshiruv; zamena bilan qatorlar: ${nz.n} / 300`);

// 8) zr qatorga BIR marta (prod EXPLAIN dalili); bu yerda: funksiya chaqiruvlari soni eski/yangi bir xil.
await db.exec(`create sequence zr_s;
  create or replace function t2_zamena_reja_hajm(p bigint) returns numeric language plpgsql volatile as
  $$ begin perform nextval('zr_s'); return (select case when r.ota_id is null then null else coalesce(r.hajm, 3) * 1.5 end from t2_qator r where r.id = p); end $$;`);
const sanoq = async (view, ob) => { await db.exec(`select setval('zr_s', 1, false)`); await q(`select * from ${view} where obyekt_id = ${ob}`);
  const [c] = await q(`select (select last_value from zr_s) - 1 + (select case when is_called then 1 else 0 end from zr_s) as n`); return Number(c.n); };
for (const ob of [1, 2, 3]) {
  const [e] = await q(`select count(*)::int n from t2_qator q where q.obyekt_id = ${ob} and (
      (q.change_type = 'REPLACEMENT' and q.replaces_line_id is not null and q.almashtirish_hajm is null)
      or (q.tur = any(array['rs','mat','ob']) and q.ota_id is not null and exists (select 1 from t2_qator zp where zp.id = q.ota_id
          and zp.change_type = 'REPLACEMENT' and zp.replaces_line_id is not null and zp.almashtirish_hajm is null)))`);
  const yangi = await sanoq('t2_qator_holat', ob); const eski = await sanoq('t2_qator_holat_old', ob); console.log('obyekt', ob, 'zr chaqiruv eski/yangi:', eski, yangi);
  assert.equal(yangi, e.n, `obyekt ${ob}: zr funksiyasi qatorga bir martadan (${yangi} != ${e.n})`); checks++;
}
// funksiya o'zgargach ham natija bir xil (qiymat stubi o'zgardi — ikki view yana solishtiriladi)
for (const ob of [1, 2, 3]) await farq(`obyekt_id = ${ob}`);
console.log(`OK (final): ${checks} tekshiruv`);
