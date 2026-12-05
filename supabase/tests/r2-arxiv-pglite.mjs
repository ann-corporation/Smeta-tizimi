// R2 ARXIV v1 (20270202000500) - pglite: sovuq nomzod tanlash, jonli/ochiq qatorni HECH QACHON tanlamaslik, idempotent manifest/o'chirish, tiklash, snapshot N-so'nggi.
// Ishga tushirish: PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/r2-arxiv-pglite.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const moduleName = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(moduleName);
const db = new PGlite();
const sql = (f) => readFile(new URL(f, import.meta.url), 'utf8');
const q = async (s, p) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
const fn = async (name, ...args) => (await one(`select public.${name}(${args.map((_, i) => '$' + (i + 1)).join(',')}) as r`, args)).r;

try {
  // ───────── fixture: faqat sintetik qatorlar ─────────
  await db.exec(`
    create role service_role; create role anon; create role authenticated;
    create schema snapshot;
    create table public.t2_ozgarish (id bigint generated always as identity primary key, vaqt timestamptz not null, qator_id bigint, jadval text not null, kim text, manba text);
    create table public.t2_qator_muhr (id bigint generated always as identity primary key, qator_id bigint not null, asos_vaqt timestamptz not null, yopildi timestamptz);
    create table public.t2_signal (id bigint generated always as identity primary key, state text not null, updated_at timestamptz not null, resolved_at timestamptz, title text);
    create table public.t2_onboarding_command_log (operation_id uuid primary key, created_at timestamptz not null);
    create table public.t2_addrepl_command (operation_id uuid primary key, created_at timestamptz not null);
    create table public.t2_audit_log (id bigint generated always as identity primary key, yaratilgan_vaqt timestamptz not null);
    create table public.t2_f2_import_draft_qator (id bigint generated always as identity primary key, yaratildi timestamptz not null, holat text);
    create table snapshot.obyekt_snapshot (id bigint primary key, obyekt_id bigint not null, olingan_vaqt timestamptz not null);
    create table snapshot.obyekt_snapshot_bolak (snapshot_id bigint not null, xesh text not null, jadval text not null);
    create table snapshot.bolak_mazmun (xesh text primary key, jadval text not null, qator_soni int not null default 1, qatorlar jsonb);
    create function snapshot.sovuq_nomzod(int, int, boolean) returns table (xesh text, jadval text, qator_soni int, bayt bigint) language sql as 'select null::text, null::text, null::int, null::bigint where false';
    create function snapshot.sovuq_oqi(text) returns table (jadval text, qator_soni int, matn text, bayt bigint) language sql as 'select null::text, null::int, null::text, null::bigint where false';
  `);
  await db.exec(await sql('../migrations/20261224300000_t2_arxiv_platforma_v1.sql'));
  await db.exec(await sql('../migrations/20270103000000_t2_arxiv_saqlash_7kun_v1.sql').then((s) => s.replace(/alter table snapshot\.bolak_mazmun set \([^;]*;/, '')));
  const orig = (await one(`select pg_get_functiondef('public.t2_arxiv_batch_v1(text,integer,text)'::regprocedure) as d`)).d;
  await db.exec(await sql('../migrations/20270202000500_r2_arxiv_v1.sql'));
  await db.exec(await sql('../migrations/20270202000500_r2_arxiv_v1.acceptance.sql'));

  const kunOldin = (n) => `now() - interval '${n} days'`;
  const ids = async (jadval) => (await fn('t2_arxiv_batch_v1', jadval, 2000, null)).map((x) => x.k).sort((a, b) => Number(a) - Number(b));

  // ───────── t2_signal: ochiq HECH QACHON; yopilgan va >=14 kun + muddat >= 30 kun ─────────
  await db.exec(`insert into public.t2_signal (state, updated_at, resolved_at, title) values
    ('open',      ${kunOldin(400)}, null,              'ochiq-eski'),            -- 1: ochiq - hech qachon
    ('resolved',  ${kunOldin(100)}, ${kunOldin(100)},  'yopilgan-eski'),         -- 2: nomzod
    ('dismissed', ${kunOldin(90)},  ${kunOldin(90)},   'rad-eski'),              -- 3: nomzod
    ('resolved',  ${kunOldin(40)},  ${kunOldin(5)},    'yopilgan-yaqinda'),      -- 4: resolved_at 5 kun - oyna ichida, nomzod EMAS
    ('resolved',  ${kunOldin(10)},  ${kunOldin(10)},   'yopilgan-yangi'),        -- 5: muddat (30 kun) o'tmagan
    ('resolved',  ${kunOldin(60)},  null,              'resolved_at-yoq-eski');  -- 6: resolved_at yo'q -> updated_at ishlatiladi, nomzod`);
  assert.deepEqual(await ids('t2_signal'), ['2', '3', '6'], 'faqat eski yopilgan signallar');

  // ───────── t2_ozgarish: muhr oynasidan oldingi qatorlargina ─────────
  await db.exec(`
    insert into public.t2_qator_muhr (qator_id, asos_vaqt, yopildi) values (10, ${kunOldin(20)}, null), (11, ${kunOldin(20)}, ${kunOldin(1)}), (12, ${kunOldin(20)}, null), (12, ${kunOldin(15)}, null);
    insert into public.t2_ozgarish (vaqt, qator_id, jadval, kim, manba) values
      (${kunOldin(60)}, 10, 't2_qator', 'a', 'x'),   -- 1: muhrdan OLDIN (asos 20 kun) va 30 kundan eski -> nomzod
      (${kunOldin(25)}, 10, 't2_qator', 'a', 'x'),   -- 2: 30 kun o'tmagan
      (${kunOldin(40)}, 10, 't2_qator', 'a', 'x'),   -- 3: nomzod
      (${kunOldin(10)}, 10, 't2_qator', 'a', 'x'),   -- 4: yangi
      (${kunOldin(60)}, 99, 't2_qator', 'a', 'x'),   -- 5: muhrsiz qator: jurnal_soni hamma yozuvni sanaydi -> nomzod EMAS
      (${kunOldin(60)}, 11, 't2_qator', 'a', 'x'),   -- 6: faqat YOPILGAN muhr -> ochiq muhr yo'q -> nomzod EMAS
      (${kunOldin(60)}, 12, 't2_qator', 'a', 'x'),   -- 7: ikki ochiq muhr; eng eski asos 20 kun -> nomzod
      (${kunOldin(60)}, null, 't2_qator', 'a', 'x'), -- 8: qator_id yo'q -> nomzod EMAS
      (${kunOldin(60)}, 99, 't2_obyekt', 'a', 'x');  -- 9: muhr ko'rinishi o'qimaydigan jadval -> faqat muddat -> nomzod`);
  assert.deepEqual(await ids('t2_ozgarish'), ['1', '3', '7', '9']);

  // ───────── reja_v1 batch bilan bir xil sonni beradi ─────────
  const reja = await fn('t2_arxiv_reja_v1');
  const r = Object.fromEntries(reja.map((x) => [x.jadval, x]));
  assert.equal(Number(r.t2_signal.qator), 3);
  assert.equal(Number(r.t2_ozgarish.qator), 4);
  assert.ok(Number(r.t2_ozgarish.json_bayt) > 0);

  // ───────── manifest + o'chirish: tartib, idempotentlik, jonli bo'lib qolgan qator ─────────
  const key = 'arxiv/t2_signal/2026/08/2-6-abcd1234.ndjson.gz';
  const sha = 'a'.repeat(64);
  assert.equal((await fn('t2_arxiv_ochir_v1', 't2_signal', key, ['2', '3', '6'])).code, 'MANIFEST_YOQ', 'manifestsiz o\'chirish yo\'q');
  assert.equal((await fn('t2_arxiv_yoz_v1', 't2_signal', '2..6', key, 3, sha, 100)).ok, true);
  const takror = await fn('t2_arxiv_yoz_v1', 't2_signal', '2..6', key, 3, sha, 100);
  assert.equal(takror.takror, true, 'manifest idempotent');
  assert.equal((await fn('t2_arxiv_yoz_v1', 't2_signal', '2..6', key, 3, 'b'.repeat(64), 100)).code, 'MANIFEST_ZIDDIYAT');
  assert.equal((await fn('t2_arxiv_ochir_v1', 't2_signal', key, ['2', '3'])).code, 'SON_MOS_EMAS', 'son manifestga mos bo\'lmasa rad');
  // batch va o'chirish orasida signal qayta ochildi (t2_signal_emit upsert) -> o'chirilmaydi
  await db.exec(`update public.t2_signal set state = 'open', resolved_at = null, updated_at = now() where id = 3`);
  const och = await fn('t2_arxiv_ochir_v1', 't2_signal', key, ['2', '3', '6']);
  assert.equal(och.ok, true); assert.equal(Number(och.ochirildi), 2, 'qayta ochilgan signal saqlandi');
  assert.deepEqual((await q('select id::text from public.t2_signal order by id')).map((x) => x.id), ['1', '3', '4', '5']);
  const och2 = await fn('t2_arxiv_ochir_v1', 't2_signal', key, ['2', '3', '6']);
  assert.equal(Number(och2.ochirildi), 0, 'ikkinchi o\'chirish - 0 (idempotent)');
  assert.equal((await q('select count(*)::int n from public.t2_arxiv_bolak')).at(0).n, 1);

  // ───────── tiklash: R2 dan olingan qatorlar qaytadi; mavjud qator ustiga yozilmaydi ─────────
  const tik = await fn('t2_arxiv_tikla_v1', 't2_signal', key, JSON.stringify([
    { id: 2, state: 'resolved', updated_at: '2026-08-01T00:00:00Z', resolved_at: '2026-08-01T00:00:00Z', title: 'yopilgan-eski' },
    { id: 3, state: 'dismissed', updated_at: '2026-08-02T00:00:00Z', resolved_at: '2026-08-02T00:00:00Z', title: 'ESKI-NUSXA' }]));
  assert.equal(tik.ok, true); assert.equal(Number(tik.kiritildi), 1, 'id=3 jonli - o\'tkazib yuboriladi');
  assert.equal((await one(`select state from public.t2_signal where id = 3`)).state, 'open', 'jonli qator buzilmadi');
  const man = await fn('t2_arxiv_manifest_v1', 't2_signal', 10, null);
  assert.equal(man.length, 1); assert.equal(man[0].r2_key, key); assert.ok(man[0].ochirildi && man[0].tiklandi);

  // ───────── snapshot: har obyektning so'nggi N snapshoti issiq ─────────
  await db.exec(`
    insert into snapshot.obyekt_snapshot (id, obyekt_id, olingan_vaqt) values
      (1, 1, ${kunOldin(100)}), (2, 1, ${kunOldin(90)}), (3, 1, ${kunOldin(60)}), (4, 1, ${kunOldin(50)}), (5, 1, ${kunOldin(2)}),
      (6, 2, ${kunOldin(200)});
    insert into snapshot.bolak_mazmun (xesh, jadval, qatorlar) values ('A','t2_qator','[1]'),('B','t2_qator','[2,2]'),('C','t2_qator','[3,3,3]'),('D','t2_qator','[4]'),('E','t2_qator','[5]'),('F','t2_qator','[6]'),('G','t2_qator','[7]'),('S','t2_qator',null);
    insert into snapshot.obyekt_snapshot_bolak (snapshot_id, xesh, jadval) values
      (1,'A','t2_qator'),(2,'B','t2_qator'),(3,'C','t2_qator'),(4,'D','t2_qator'),(5,'E','t2_qator'),(1,'E','t2_qator'),(6,'F','t2_qator'),(1,'G','t2_qator'),(5,'G','t2_qator'),(1,'S','t2_qator');`);
  const nom = async (kun, n) => (await fn('t2_arxiv_snap_nomzod_v2', kun, n, 50)).map((x) => x.xesh).sort();
  // N=1, 30 kun: snapshot 5 (2 kun) va 6 (obyekt 2 ning yagonasi = so'nggi) issiq; E,G snapshot 5 da; F so'nggi -> A,B,C,D
  assert.deepEqual(await nom(30, 1), ['A', 'B', 'C', 'D']);
  // N=3: snapshot 5,4,3 issiq -> D,C issiq; A,B qoladi
  assert.deepEqual(await nom(30, 3), ['A', 'B']);
  // N=5 -> hammasi issiq (obyekt 1 da 5 ta snapshot)
  assert.deepEqual(await nom(30, 5), []);
  // kun oynasi 70 kun: snapshot 3 (60), 4, 5 issiq (+N=1) -> A,B
  assert.deepEqual(await nom(70, 1), ['A', 'B']);
  await assert.rejects(() => fn('t2_arxiv_snap_nomzod_v2', 0, 1, 10));
  // sovutilgan (NULL) blok nomzod emas
  assert.ok(!(await nom(30, 1)).includes('S'));

  // ───────── ruxsatlar ─────────
  for (const f of ['public.t2_arxiv_reja_v1()', 'public.t2_arxiv_batch_v1(text,integer,text)', 'public.t2_arxiv_ochir_v1(text,text,text[])', 'public.t2_arxiv_manifest_v1(text,integer,bigint)', 'public.t2_arxiv_snap_nomzod_v2(integer,integer,integer)', 'public._t2_arxiv_shart_v1(text)']) {
    for (const role of ['anon', 'authenticated', 'public']) {
      assert.equal((await one(`select has_function_privilege('${role === 'public' ? 'public' : role}', '${f}', 'execute') as x`).catch(() => ({ x: false }))).x, false, `${role} ${f}`);
    }
    assert.equal((await one(`select has_function_privilege('service_role', '${f}', 'execute') as x`)).x, true);
  }

  // ───────── rollback: asl batch qaytadi, yangi funksiyalar yo'q; qayta qo'llash ishlaydi ─────────
  await db.exec(await sql('../migrations/20270202000500_r2_arxiv_v1.rollback.sql'));
  assert.equal((await one(`select pg_get_functiondef('public.t2_arxiv_batch_v1(text,integer,text)'::regprocedure) as d`)).d, orig, 'batch asl matniga qaytdi');
  assert.equal((await one(`select to_regprocedure('public.t2_arxiv_reja_v1()') is null as x`)).x, true);
  assert.equal((await one(`select rejim from public.t2_arxiv_siyosat where jadval = 't2_signal'`)).rejim, 'saqlanadi');
  await db.exec(await sql('../migrations/20270202000500_r2_arxiv_v1.sql'));
  await db.exec(await sql('../migrations/20270202000500_r2_arxiv_v1.acceptance.sql'));
  console.log('r2-arxiv-pglite: OK');
} finally {
  await db.close();
}
