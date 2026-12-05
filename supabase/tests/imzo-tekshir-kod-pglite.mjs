// pglite: imzo tekshiruv kodi (20270204001000). REAL eski migratsiya funksiyalari (t2_imzo jadvali, ochiq o'qish, eski manba) + yangi migratsiya.
// Tashqi jadvallar (kompaniya, foydalanuvchi, reestr, a'zolik, aloqa) - minimal fixture. Kod vektorlari TS qisqaKod() bilan bir xil.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const sql = file => readFile(new URL(file, import.meta.url), 'utf8');
const extract = (source, start, end) => {
  const from = source.indexOf(start); const to = source.indexOf(end, from);
  assert.ok(from >= 0 && to > from, 'extract: ' + start); return source.slice(from, to + end.length);
};
const NEW = '../migrations/20270204001000_t2_imzo_tekshir_kod_v1';
const OLD = await sql('../migrations/20261218000000_t2_shaxsiy_imzo_v1.sql');
const h = c => c.repeat(64);
const VEKTOR = [[h('0'), '00000-00000'], [h('f'), 'ZZZZZ-ZZZZZ'], ['0123456789abcdef'.repeat(4), '04HMA-SW9NF'],
  ['a1b2c3d4e5f60718293a4b5c6d7e8f90'.repeat(2), 'M6SC7-N75YR'], ['8' + '0'.repeat(63), 'G0000-00000'], ['deadbeefcafe0123' + '1'.repeat(48), 'VTPVX-VYAZR']];
try {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create table public.t2_kompaniya(id bigint primary key, nom text);
    create table public.t2_foydalanuvchi(id bigint primary key, ism text, login text, holat text default 'faol');
    create table public.t2_azolik(id bigint generated always as identity primary key, kompaniya_id bigint, foydalanuvchi_id bigint, holat text default 'faol', rol text);
    create table public.t2_tomon_aloqa(id bigint generated always as identity primary key, taklif_kompaniya_id bigint, qabul_kompaniya_id bigint, holat text default 'faol');
    create function public.t2_tomon_hujjat_ol_v1(bigint, bigint) returns jsonb language sql as $$ select '{"ok":false}'::jsonb $$;
    create table public.t2_document_registry(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, sha256 text, r2_key text, blob_key text,
      status text default 'active', canonical_storage_status text default 'stored', mime_type text, original_filename text, size_bytes bigint,
      document_type text, revision text, revision_seq int, created_at timestamptz default now());`);
  await db.exec(extract(OLD, 'create table if not exists public.t2_imzo_kalit (', '\n);'));
  await db.exec(extract(OLD, 'create table if not exists public.t2_imzo (', '\n);'));
  await db.exec(extract(OLD, 'create or replace function public._t2_imzo_qator_v1(', '\n$$;'));
  await db.exec(extract(OLD, 'create or replace function public.t2_imzo_ochiq_v1(', '\nend $$;'));
  const eskiManba = extract(OLD, 'create or replace function public.t2_imzo_manba_v1(', '\nend $$;');
  await db.exec(eskiManba);

  const KALIT = '11111111-1111-4111-8111-111111111111';
  await db.exec(`insert into public.t2_kompaniya values (1,'IMZO-KOD A'),(2,'IMZO-KOD B');
    insert into public.t2_foydalanuvchi values (10,'Sinov Imzochi','sinov10');
    insert into public.t2_azolik(kompaniya_id,foydalanuvchi_id,rol) values (1,10,'pto'),(2,10,'pto');
    insert into public.t2_tomon_aloqa(taklif_kompaniya_id,qabul_kompaniya_id) values (1,2);
    insert into public.t2_imzo_kalit(id,foydalanuvchi_id,qurilma,ochiq_kalit) values ('${KALIT}',10,'sinov','${'A'.repeat(87)}');
    insert into public.t2_document_registry(id,kompaniya_id,obyekt_id,sha256,r2_key,document_type,revision) values (100,1,5,'${h('a')}','k/100','F-2','1');`);
  const manba = (nomidan, skomp = 1) => db.query('select public.t2_imzo_manba_v1(10,100,$1::uuid,$2,$3,$4) as r', [KALIT, skomp, 'pudratchi', nomidan]).then(r => r.rows[0].r);

  // ESKI manba: aloqali kompaniya nomidan imzoga ruxsat berardi (o'zgarish aynan shu yerda)
  assert.equal((await manba(2, 1)).ok, true, 'eski manba nomidan ruxsat berishi kerak edi');
  assert.equal((await manba(null, 1)).ok, true);

  await db.exec(await sql(NEW + '.sql'));
  // Takror ishga tushirish xavfsiz
  await db.exec(await sql(NEW + '.sql'));

  // YANGI manba: nomidan - har doim IMZO_BOSHQA_KOMPANIYA (aloqali ham, aloqasiz ham, o'zi ham); o'z nomidan - ok
  for (const n of [2, 1, 999]) assert.equal((await manba(n, 1)).code, 'IMZO_BOSHQA_KOMPANIYA', 'nomidan=' + n);
  assert.equal((await manba(null, 1)).ok, true);
  const ozKomp = await manba(null, 2);
  assert.equal(ozKomp.ok, false);   // hujjat egasi emas va tomon ruxsati (stub) yo'q: mavjudlik sezdirilmaydi
  assert.equal(ozKomp.code, 'HUJJAT_TOPILMADI');
  const manbaOk = await manba(null, 1);
  assert.equal(manbaOk.imzolovchi_kompaniya_id, 1); assert.equal(manbaOk.nomidan_kompaniya_id, null);

  // Kod vektorlari (TS bilan bir xil)
  for (const [xesh, kod] of VEKTOR) assert.equal((await db.query('select public._t2_imzo_kod_v1($1) k', [xesh])).rows[0].k, kod, xesh);
  assert.equal((await db.query("select public._t2_imzo_kod_v1('xyz') k")).rows[0].k, null);

  // Kod -> ochiq javob: imzo yozib, kod orqali topish; javobda summa/ichki id YO'Q
  const xesh = '0123456789abcdef'.repeat(4);
  await db.exec(`insert into public.t2_imzo(token,kompaniya_id,hujjat_id,hujjat_sha256,mazmun_xesh,kalit_id,foydalanuvchi_id,imzolovchi,rol,usul,tomon,
      imzolovchi_kompaniya_id,imzolovchi_kompaniya,vaqt,nonce,oldingi_xesh,xesh,imzo)
    values ('${'T'.repeat(22)}',1,100,'${h('a')}','${h('b')}','${KALIT}',10,'Sinov Imzochi','pto','tizim','pudratchi',1,'IMZO-KOD A',now(),'${'N'.repeat(22)}','${h('0')}','${xesh}','${'B'.repeat(86)}');`);
  const topildi = (await db.query("select public.t2_imzo_kod_ochiq_v1('04HMA-SW9NF') r")).rows[0].r;
  assert.equal(topildi.ok, true);
  assert.equal(topildi.hujjat.turi, 'F-2'); assert.equal(topildi.hujjat.kompaniya, 'IMZO-KOD A');
  assert.equal(topildi.imzolar.length, 1);
  assert.equal(topildi.imzolar[0].imzolovchi_kompaniya, 'IMZO-KOD A'); assert.equal(topildi.imzolar[0].mazmun_xesh, h('b'));
  assert.equal((await db.query("select public.t2_imzo_kod_ochiq_v1('04HMA-SW9NG') r")).rows[0].r.code, 'TOPILMADI');
  assert.equal((await db.query("select public.t2_imzo_kod_ochiq_v1('04hma-sw9nf') r")).rows[0].r.code, 'TOPILMADI');   // registr/normallashtirish shlyuzda
  assert.equal((await db.query("select public.t2_imzo_kod_ochiq_v1('04HMA-SW9N') r")).rows[0].r.code, 'TOPILMADI');
  assert.equal((await db.query('select indexdef from pg_indexes where indexname = $1', ['t2_imzo_kod_ix'])).rows.length, 1);

  // Huquqlar
  const g = (await db.query(`select has_function_privilege('anon','public.t2_imzo_kod_ochiq_v1(text)','execute') a,
    has_function_privilege('authenticated','public.t2_imzo_kod_ochiq_v1(text)','execute') u,
    has_function_privilege('service_role','public.t2_imzo_kod_ochiq_v1(text)','execute') s,
    has_function_privilege('anon','public.t2_imzo_manba_v1(bigint,bigint,uuid,bigint,text,bigint)','execute') ma`)).rows[0];
  assert.deepEqual(g, { a: false, u: false, s: true, ma: false });

  // Acceptance (BEGIN..ROLLBACK ni olib tashlab)
  await db.exec((await sql(NEW + '.acceptance.sql')).replace(/^begin;\s*/m, '').replace(/^rollback;\s*/m, ''));

  // Rollback: eski xulq (nomidan ruxsat) tiklanadi, kod funksiyalari va indeks yo'q
  await db.exec(await sql(NEW + '.rollback.sql'));
  assert.equal((await manba(2, 1)).ok, true, 'rollback: nomidan yana ruxsat');
  assert.equal((await db.query("select count(*)::int n from pg_proc where proname in ('t2_imzo_kod_ochiq_v1','_t2_imzo_kod_v1')")).rows[0].n, 0);
  assert.equal((await db.query("select count(*)::int n from pg_indexes where indexname = 't2_imzo_kod_ix'")).rows[0].n, 0);
  console.log('imzo-tekshir-kod-pglite: OK');
} finally { await db.close(); }
