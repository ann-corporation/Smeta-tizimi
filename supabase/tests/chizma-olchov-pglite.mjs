// 20270212010900_t2_chizma_olchov_v1 uchun lokal sintetik test (real ma'lumot yo'q, hech qaysi bazaga ulanmaydi).
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/chizma-olchov-pglite.mjs
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const runtime = process.env.PGLITE_DIR;
const { PGlite } = await import(runtime ? pathToFileURL(resolve(runtime, 'dist/index.js')).href : '@electric-sql/pglite');
const db = new PGlite();
const nom = '20270212010900_t2_chizma_olchov_v1';
const sql = await readFile(new URL(`../migrations/${nom}.sql`, import.meta.url), 'utf8');
const rollback = await readFile(new URL(`../migrations/${nom}.rollback.sql`, import.meta.url), 'utf8');
const acceptance = await readFile(new URL(`../migrations/${nom}.acceptance.sql`, import.meta.url), 'utf8');
let checks = 0;
const rpc = async (fn, ...a) => (await db.query(`select ${fn}(${a.map((_, i) => `$${i + 1}`).join(',')}) r`, a)).rows[0].r;
const ok = (c, m) => { assert.ok(c, m); checks++; };

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table t2_kompaniya(id bigint primary key);
  create table t2_chizma_toplam(id bigint primary key, kompaniya_id bigint);
  create table t2_chizma_revizya(id bigint primary key, toplam_id bigint);
  create table t2_tomon_taqdim(id bigint generated always as identity primary key, manba_jadval text, manba_id bigint, qabul_qiluvchi_kompaniya_id bigint);
  create table azo(actor bigint, komp bigint, huquq text);
  create function _t2_tomon_azo(a bigint, k bigint, x text) returns void language plpgsql as $$ begin
    if not exists (select 1 from azo where actor = a and komp = k) then raise exception 'AZO_EMAS' using errcode = '42501'; end if; end $$;
  create function t2_require_permission_v2(k bigint, a bigint, p text) returns void language plpgsql as $$ begin
    if not exists (select 1 from azo where actor = a and komp = k and (huquq = 'yoz' or (huquq = 'oqi' and p like '%.read'))) then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if; end $$;
  insert into t2_kompaniya values (1), (2), (3);
  insert into t2_chizma_toplam values (10, 1);
  insert into t2_chizma_revizya values (100, 10), (101, 10);
  insert into t2_tomon_taqdim(manba_jadval, manba_id, qabul_qiluvchi_kompaniya_id) values ('t2_chizma_revizya', 100, 2);
  insert into azo values (11, 1, 'yoz'), (21, 2, 'yoz'), (22, 2, 'oqi'), (31, 3, 'yoz');
`);
await db.exec(sql);
const h = (revizyaId, n = 1) => ({ sxema: 'chizma-olchov-v1', toplamId: 10, revizyaId, revizya: 0, masshtablar: {}, olchovlar: Array.from({ length: n }, (_, i) => ({ id: `o${i}` })), yangilandi: 'x' });

// kuchli saqlash/o'qish: pudratchi (qabul qilgan) o'z nusxasini yozadi
let r = await rpc('t2_chizma_olchov_ol_v1', 21, 2, 100);
ok(r.ok === true && r.hujjat === null && r.versiya === 0, "bo'sh o'qish");
r = await rpc('t2_chizma_olchov_saqla_v1', 21, 2, 100, JSON.stringify(h(100)), 0);
ok(r.ok === true && r.versiya === 1, 'birinchi saqlash');
r = await rpc('t2_chizma_olchov_saqla_v1', 21, 2, 100, JSON.stringify(h(100)), 0);
ok(r.ok === true && r.versiya === 1, 'bir xil hujjat qayta — idempotent, versiya oshmaydi');
r = await rpc('t2_chizma_olchov_saqla_v1', 21, 2, 100, JSON.stringify(h(100, 3)), 1);
ok(r.ok === true && r.versiya === 2, 'kutilgan versiya mos — yangilanadi');
r = await rpc('t2_chizma_olchov_saqla_v1', 21, 2, 100, JSON.stringify(h(100, 5)), 1);
ok(r.ok === false && r.code === 'VERSIYA', 'eskirgan versiya — rad');
r = await rpc('t2_chizma_olchov_ol_v1', 21, 2, 100);
ok(r.hujjat.olchovlar.length === 3 && r.versiya === 2, "o'qiganda oxirgi to'g'ri hujjat");
// kompaniyalar ajratilgan: loyihachi (1) o'zinikini ko'radi, pudratchining nusxasini emas
r = await rpc('t2_chizma_olchov_ol_v1', 11, 1, 100);
ok(r.ok === true && r.hujjat === null, 'boshqa kompaniya nusxasi ko‘rinmaydi');
// 3-kompaniyaga taqdim qilinmagan → topilmadi
r = await rpc('t2_chizma_olchov_ol_v1', 31, 3, 100);
ok(r.ok === false && r.code === 'TOPILMADI', 'taqdimsiz kompaniya revizyani ko‘rmaydi');
r = await rpc('t2_chizma_olchov_saqla_v1', 31, 3, 100, JSON.stringify(h(100)), 0);
ok(r.ok === false && r.code === 'TOPILMADI', 'taqdimsiz kompaniya yoza olmaydi');
// 101-revizya 2-kompaniyaga berilmagan
r = await rpc('t2_chizma_olchov_saqla_v1', 21, 2, 101, JSON.stringify(h(101)), 0);
ok(r.ok === false && r.code === 'TOPILMADI', 'boshqa revizya taqdim qilinmagan');
// hujjat tekshiruvi
r = await rpc('t2_chizma_olchov_saqla_v1', 11, 1, 101, JSON.stringify(h(100)), 0);
ok(r.ok === false && r.code === 'HUJJAT', 'boshqa revizya hujjati rad');
r = await rpc('t2_chizma_olchov_saqla_v1', 11, 1, 101, JSON.stringify({ sxema: 'boshqa', revizyaId: 101 }), 0);
ok(r.ok === false && r.code === 'HUJJAT', 'noto‘g‘ri sxema rad');
r = await rpc('t2_chizma_olchov_saqla_v1', 11, 1, 101, JSON.stringify(h(101)), 0);
ok(r.ok === true && r.versiya === 1, 'egasi o‘z revizyasiga yozadi; yangi revizya — alohida qator');
// ruxsat
await assert.rejects(rpc('t2_chizma_olchov_saqla_v1', 22, 2, 100, JSON.stringify(h(100)), 2), /PERMISSION_DENIED/); checks++;
r = await rpc('t2_chizma_olchov_ol_v1', 22, 2, 100); ok(r.ok === true, "faqat o'qish huquqi — o'qiydi");
await assert.rejects(rpc('t2_chizma_olchov_ol_v1', 99, 2, 100), /AZO_EMAS/); checks++;
// huquqlar
const p = (await db.query(`select has_function_privilege('authenticated','public.t2_chizma_olchov_saqla_v1(bigint,bigint,bigint,jsonb,integer)','execute') a,
  has_function_privilege('service_role','public.t2_chizma_olchov_saqla_v1(bigint,bigint,bigint,jsonb,integer)','execute') s`)).rows[0];
ok(p.a === false && p.s === true, 'faqat service_role');
const acc = await db.query(acceptance);
ok(acc.rows.length >= 6 && acc.rows.every(x => x.ok === true), 'acceptance: hammasi true');
// rollback
await db.exec(rollback);
ok((await db.query(`select to_regclass('public.t2_chizma_olchov') t`)).rows[0].t === null, 'rollback jadvalni olib tashlaydi');
await db.exec(sql); ok(true, 'qayta qo‘llash (idempotent)');
console.log(`chizma-olchov-pglite: ${checks} tekshiruv OK`);
