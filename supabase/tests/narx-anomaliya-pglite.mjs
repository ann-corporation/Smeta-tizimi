// WP-11 narx yaxlitligi: 20270212012200_t2_narx_anomaliya_v1. FAQAT sintetik pglite; prod DB ga tegilmaydi.
// PGLITE_DIR=D:\Dev\pgl\node_modules\@electric-sql\pglite node supabase/tests/narx-anomaliya-pglite.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const { PGlite } = await import(process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite');
const file = (s) => readFile(new URL(`../migrations/20270212012200_t2_narx_anomaliya_v1${s}.sql`, import.meta.url), 'utf8');
const KG = '\u041a\u0413', T = '\u0422', M3 = '\u043c3', MASH = '\u041c\u0410\u0428', CHEL = '\u0427\u0415\u041b';
const db = new PGlite();
try {
  await db.exec(`do $r$ begin create role anon; exception when duplicate_object then null; end $r$;
    do $r$ begin create role authenticated; exception when duplicate_object then null; end $r$;
    do $r$ begin create role service_role; exception when duplicate_object then null; end $r$;
    create table public.t2_obyekt(id bigint generated always as identity primary key, nom text, kompaniya_id bigint not null);
    create table public.t2_qator(id bigint generated always as identity primary key, obyekt_id bigint, kompaniya_id bigint, ota_id bigint,
      tur text, kod text, nom text, birlik text, hajm numeric, narx numeric, kat text, norma numeric, versiya_holat text default 'faol');
    create table public.azo_stub(kompaniya_id bigint, actor_id bigint);
    create function public.t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) returns void language plpgsql as $f$
      begin if not exists (select 1 from public.azo_stub where kompaniya_id = k and actor_id = a) then raise exception 'NOT_MEMBER'; end if; end $f$;
    create function public.t2_require_permission_v2(k bigint, a bigint, p text) returns void language sql as 'select';
    insert into public.azo_stub values (1, 10);
    insert into public.t2_obyekt(nom, kompaniya_id) values ('O1', 1), ('O2', 1), ('OX', 2);`);
  await db.exec(await file('')); await db.exec(await file('')); // idempotent re-apply

  const ins = (o, k, ota, tur, kod, nom, bir, narx, kat = null, norma = null, holat = 'faol') =>
    db.query(`insert into public.t2_qator(obyekt_id,kompaniya_id,ota_id,tur,kod,nom,birlik,narx,kat,norma,versiya_holat) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
      [o, k, ota, tur, kod, nom, bir, narx, kat, norma, holat]).then((r) => Number(r.rows[0].id));

  // N-08 key rule
  const key = async (x) => (await db.query('select public._t2_kod_kalit_v1($1) k', [x])).rows[0].k;
  assert.equal(await key('003456'), '3456'); assert.equal(await key('3456'), '3456'); assert.equal(await key('000'), '0');
  assert.equal(await key(' e3-1 '), 'E3-1'); assert.equal(await key(null), null); assert.equal(await key('  '), null);

  // N-01: same code (written with and without leading zeros) + unit, two prices; zero price ignored; inactive version ignored
  for (let i = 0; i < 3; i++) await ins(1, 1, null, 'mat', '050781', 'Mat A', M3, 100.5);
  await ins(1, 1, null, 'mat', '50781', 'Mat A', M3, 120.25);
  await ins(1, 1, null, 'mat', '50781', 'Mat A', M3, 0);
  await ins(1, 1, null, 'mat', '50781', 'Mat A', M3, 999, null, null, 'eski');
  // N-02: kg unit with a tonne-sized price among normal kg prices
  for (const p of [10, 10.5, 9.5]) await ins(1, 1, null, 'mat', '032721', 'Metall', KG, p);
  await ins(1, 1, null, 'mat', '032721', 'Metall', KG, 10000);
  // N-03(a): plain outlier (non-mass)
  for (const p of [50, 51, 49]) await ins(1, 1, null, 'mat', 'K-9', 'Kabel', 'M', p);
  await ins(1, 1, null, 'mat', 'K-9', 'Kabel', 'M', 900);
  // N-03(b): same fractional price on two different codes with different names
  await ins(1, 1, null, 'mat', 'S1', 'Name one', 'DONA', 13817.18); await ins(1, 1, null, 'mat', 'S2', 'Name two', 'DONA', 13817.18);
  // N-07: same material name, two prices inside one object, different codes
  await ins(2, 1, null, 'mat', 'P1', 'Sendvich panel', 'M2', 200); await ins(2, 1, null, 'mat', 'P2', 'Sendvich panel', 'M2', 260);
  // N-05: work with a priceless resource; work without resources and without price
  const w1 = await ins(1, 1, null, 'bl', 'W1', 'Work 1', 'M3', null);
  await ins(1, 1, w1, 'rs', 'R1', 'Res priced', 'KG', 5, CHEL, 2); await ins(1, 1, w1, 'rs', 'R2', 'Res empty', 'KG', null, CHEL, 1);
  await ins(1, 1, null, 'bl', 'W2', 'Work 2 empty', 'M3', null);
  // N-06: duplicate crane, machine hours 30, labour differing between two works with one code
  const w3 = await ins(1, 1, null, 'bl', 'W3', 'Work 3', 'M3', null);
  await ins(1, 1, w3, 'rs', '4-100', 'Crane', 'MASH', 10, MASH, 30); await ins(1, 1, w3, 'rs', '4-100', 'Crane', 'MASH', 10, MASH, 1);
  await ins(1, 1, w3, 'rs', 'L1', 'Labour', 'CHEL', 8, CHEL, 91.4);
  const w4 = await ins(1, 1, null, 'bl', 'W3', 'Work 3 again', 'M3', null);
  await ins(1, 1, w4, 'rs', 'L1', 'Labour', 'CHEL', 8, CHEL, 12.64);
  // other company data must never leak
  await ins(3, 2, null, 'mat', '050781', 'Mat A', M3, 1); await ins(3, 2, null, 'mat', '050781', 'Mat A', M3, 2);

  const before = (await db.query('select count(*)::int n, coalesce(sum(narx),0)::text s from public.t2_qator')).rows[0];
  const call = async (...a) => (await db.query('select public.t2_narx_anomaliya_v1($1,$2,$3,$4) r', a)).rows[0].r;
  const r = await call(10, 1, null, 50);
  assert.equal(r.ok, true);
  const j = r.jami;
  // N-01: exactly one group; codes '050781' and '50781' merged; 3 prices? only two distinct (zero and inactive ignored)
  const g = r.bir_kod_ikki_narx.find((x) => x.kod === '50781');
  assert.ok(g, 'N-01 group'); assert.equal(g.narxlar.length, 2); assert.equal(g.qator_soni, 4);
  assert.equal(r.bir_kod_ikki_narx.some((x) => x.kod === '3456'), false);
  // N-02
  assert.equal(j.birlik_masshtab, 1); assert.equal(r.birlik_masshtab[0].kod, '032721'.replace(/^0+/, '')); assert.equal(r.birlik_masshtab[0].qimmat, true);
  // N-03
  assert.equal(j.shubhali_narx_chetlangan, 1); assert.equal(r.shubhali_narx.chetlangan[0].kod, 'K-9');
  assert.equal(j.shubhali_narx_bir_xil, 1); assert.deepEqual(r.shubhali_narx.bir_xil_narx_turli_kod[0].kodlar, ['S1', 'S2']);
  // N-07
  const n7 = r.obyekt_ichida_ikki_narx.filter((x) => Number(x.obyekt_id) === 2 && x.kalit_turi === 'nom');
  assert.equal(n7.length, 1); assert.equal(n7[0].farqli_narx, 2);
  // N-05
  const ids5 = r.norma_narxsiz.map((x) => x.kod).sort(); assert.deepEqual(ids5, ['W1', 'W2']);
  assert.equal(r.norma_narxsiz.find((x) => x.kod === 'W1').narxsiz_resurs_soni, 1);
  assert.equal(r.norma_narxsiz.find((x) => x.kod === 'W2').sabab, 'resursi_yoq');
  // N-06
  assert.equal(j.norma_takror_resurs, 1); assert.equal(r.norma_xatolari.takror_resurs[0].marta, 2);
  assert.equal(j.norma_mashina_soat, 1); assert.equal(Number(r.norma_xatolari.mashina_soat_katta[0].norma), 30);
  assert.equal(j.norma_mehnat_farqi, 1); assert.equal(Number(r.norma_xatolari.mehnat_farqi[0].eng_katta), 91.4); assert.equal(Number(r.norma_xatolari.mehnat_farqi[0].eng_kam), 12.64);
  // limit clamps lists, totals stay
  const l1 = await call(10, 1, null, 1); assert.equal(l1.bir_kod_ikki_narx.length, 1);
  // object scope + wrong object
  assert.equal((await call(10, 1, 2, 50)).jami.bir_kod_ikki_narx, 0);
  assert.equal((await call(10, 1, 3, 50)).code, 'TOPILMADI');
  // access
  await assert.rejects(call(11, 1, null, 50), /NOT_MEMBER/);
  // strictly read-only
  const after = (await db.query('select count(*)::int n, coalesce(sum(narx),0)::text s from public.t2_qator')).rows[0];
  assert.deepEqual(after, before);
  for (const role of ['anon', 'authenticated']) {
    await db.exec(`begin; set local role ${role}`);
    await assert.rejects(db.query('select public.t2_narx_anomaliya_v1(10,1,null,5)'), /permission denied/);
    await db.exec('rollback');
  }
  await db.exec('begin; set local role service_role'); assert.equal((await db.query('select public.t2_narx_anomaliya_v1(10,1,null,5) r')).rows[0].r.ok, true); await db.exec('rollback');
  // rollback / reapply
  await db.exec(await file('.rollback'));
  assert.equal((await db.query("select to_regprocedure('public.t2_narx_anomaliya_v1(bigint,bigint,bigint,integer,numeric,numeric,numeric)') f")).rows[0].f, null);
  await db.exec(await file(''));
  console.log('PASS narx anomaliya: N-01/02/03/05/06/07 detectors, N-08 key, tenant isolation, read-only, grants, rollback/reapply');
} finally { await db.close(); }
