import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const sql = f => readFile(new URL(f, import.meta.url), 'utf8');
const base = '../migrations/20270204000800_t2_bildirishnomalar_obyekt_v1';
const f1 = await sql('../migrations/20261108000000_t2_ekotizim_f1_yadro_v1.sql');
const extract = (src, start, end) => { const a = src.indexOf(start); const b = src.indexOf(end, a); assert.ok(a >= 0 && b > a, start); return src.slice(a, b + end.length); };
const q = async (text, p = []) => (await db.query(text, p)).rows;
const list = async (...a) => (await q('select public.t2_bildirishnomalar_v1($1,$2,$3,$4,$5) as r', a))[0].r;
try {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create table public.t2_kompaniya(id bigint generated always as identity primary key, nom text not null, kod text not null default gen_random_uuid()::text);
    create table public.t2_foydalanuvchi(id bigint generated always as identity primary key, login text not null default gen_random_uuid()::text, holat text);
    create table public.t2_azolik(foydalanuvchi_id bigint, kompaniya_id bigint, holat text, rol text);`);
  // REAL outbox + bildirishnoma schema and the ORIGINAL 4-arg function from the F1 migration.
  await db.exec(extract(f1, 'create table if not exists public.t2_outbox (', '\n);'));
  await db.exec(extract(f1, 'create table if not exists public.t2_bildirishnoma (', '\n);'));
  await db.exec(extract(f1, 'create or replace function public.t2_bildirishnomalar_v1(', '\nend $$;'));
  const old = await q("select count(*)::int n from pg_proc where proname='t2_bildirishnomalar_v1'");
  assert.equal(old[0].n, 1);
  // Rows for the equivalence check are seeded BEFORE the migration.
  await db.exec(`insert into public.t2_kompaniya(nom) values ('A'); insert into public.t2_foydalanuvchi(holat) values ('faol'),('faol');
    insert into public.t2_azolik values (1,1,'faol','boss'),(2,1,'faol','boss');`);
  for (let i = 1; i <= 8; i++) {
    const obyekt = i % 3 === 0 ? 101 : i % 3 === 1 ? 102 : null;
    const [{ id }] = await q(`insert into public.t2_outbox(kompaniya_id,mavzu,entity_jadval,entity_id,obyekt_id) values (1,'test.bild','t2_obyekt',$1,$2) returning id`, [i, obyekt]);
    await q(`insert into public.t2_bildirishnoma(foydalanuvchi_id,kompaniya_id,outbox_id,mavzu,sarlavha_kalit,parametrlar,oqildi)
      values (1,1,$1,'test.bild','bildirishnoma.test.bild',$2,$3)`, [id, i === 2 ? '{"obyekt_id":"555"}' : i === 5 ? '{"obyekt_id":"x1"}' : '{}', i <= 2 ? new Date() : null]);
  }
  await q(`insert into public.t2_outbox(kompaniya_id,mavzu,entity_jadval,entity_id,obyekt_id) values (1,'test.bild','t2_obyekt',99,101)`);
  const oldRows = (await q('select public.t2_bildirishnomalar_v1(1,false,50,null) as r'))[0].r;
  const oldIds = oldRows.qatorlar.map(x => x.id);

  await db.exec(await sql(base + '.sql'));
  assert.equal((await q("select count(*)::int n from pg_proc where proname='t2_bildirishnomalar_v1'"))[0].n, 1, 'only the 5-arg signature remains');

  // OLD-vs-NEW equivalence for the unfiltered list: same ids, same order, same unread count; new keys only added.
  const nu = await list(1, false, 50, null, null);
  assert.deepEqual(nu.qatorlar.map(x => x.id), oldIds);
  assert.equal(nu.oqilmagan, oldRows.oqilmagan);
  assert.equal(nu.bor_yana, false); assert.equal(nu.keyingi_id, null);
  const strip = ({ obyekt_id, ...rest }) => rest;
  assert.deepEqual(nu.qatorlar.map(strip), oldRows.qatorlar);
  // 4-arg call (web gateway) still resolves.
  assert.equal((await q('select public.t2_bildirishnomalar_v1(1,true,50,null) as r'))[0].r.qatorlar.length, 6);

  // obyekt_id: outbox first, parametrlar fallback only when numeric, unknown stays null (never 0).
  const byId = Object.fromEntries(nu.qatorlar.map(x => [x.id, x.obyekt_id]));
  assert.equal(byId[1], 102); assert.equal(byId[3], 101); assert.equal(byId[2], 555);
  assert.equal(byId[5], null); assert.equal(byId[4], 102);
  assert.ok(Object.values(byId).every(v => v === null || v > 0));

  // Filter + keyset paging.
  const f = await list(1, false, 50, null, 102);
  assert.deepEqual(f.qatorlar.map(x => x.id), [7, 4, 1]); // i%3===1: 1,4,7
  const p1 = await list(1, false, 2, null, 102);
  assert.deepEqual(p1.qatorlar.map(x => x.id), [7, 4]); assert.equal(p1.bor_yana, true); assert.equal(p1.keyingi_id, 4);
  const p2 = await list(1, false, 2, p1.keyingi_id, 102);
  assert.deepEqual(p2.qatorlar.map(x => x.id), [1]); assert.equal(p2.bor_yana, false); assert.equal(p2.keyingi_id, null);
  assert.equal((await list(1, false, 500, null, null)).qatorlar.length, 8);
  assert.equal((await list(1, false, 0, null, null)).qatorlar.length, 1);
  assert.equal((await list(1, false, 50, null, 999)).qatorlar.length, 0);
  assert.equal((await list(2, false, 50, null, 102)).qatorlar.length, 0); // other user sees nothing
  assert.equal((await list(77, false, 50, null, null)).code, 'ACTOR');

  // 50-cap: 60 rows -> page of 50 with bor_yana.
  await db.exec(`insert into public.t2_outbox(kompaniya_id,mavzu,entity_jadval,entity_id,obyekt_id) select 1,'test.bild','t2_x',g,7 from generate_series(1,60) g;
    insert into public.t2_bildirishnoma(foydalanuvchi_id,kompaniya_id,outbox_id,mavzu,sarlavha_kalit) select 2,1,o.id,'test.bild','k' from public.t2_outbox o where o.obyekt_id = 7;`);
  const big = await list(2, false, 200, null, 7);
  assert.equal(big.qatorlar.length, 50); assert.equal(big.bor_yana, true);

  // Member who left the company sees nothing.
  await db.exec(`update public.t2_azolik set holat='bekor' where foydalanuvchi_id=1`);
  assert.equal((await list(1, false, 50, null, 102)).qatorlar.length, 0);
  await db.exec(`update public.t2_azolik set holat='faol' where foydalanuvchi_id=1`);

  const g = (await q(`select has_function_privilege('anon','public.t2_bildirishnomalar_v1(bigint,boolean,integer,bigint,bigint)','execute') a,
    has_function_privilege('authenticated','public.t2_bildirishnomalar_v1(bigint,boolean,integer,bigint,bigint)','execute') u,
    has_function_privilege('service_role','public.t2_bildirishnomalar_v1(bigint,boolean,integer,bigint,bigint)','execute') s`))[0];
  assert.deepEqual(g, { a: false, u: false, s: true });

  // Acceptance file (own synthetic data, ends with rollback).
  await db.exec(await sql(base + '.acceptance.sql'));

  // Rollback restores the original 4-arg signature and behaviour.
  await db.exec(await sql(base + '.rollback.sql'));
  assert.equal((await q("select count(*)::int n from pg_proc where proname='t2_bildirishnomalar_v1'"))[0].n, 1);
  const back = (await q('select public.t2_bildirishnomalar_v1(1,false,50,null) as r'))[0].r;
  assert.ok(!('bor_yana' in back)); assert.equal(back.qatorlar[0].obyekt_id, undefined);
  console.log('bildirishnoma-obyekt-pglite: OK');
} finally { await db.close(); }
