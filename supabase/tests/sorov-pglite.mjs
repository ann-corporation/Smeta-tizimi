// 20270212013200_t2_sorov_v1 uchun lokal sintetik test (real ma'lumot yo'q, hech qaysi bazaga ulanmaydi).
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/sorov-pglite.mjs
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const runtime = process.env.PGLITE_DIR;
const { PGlite } = await import(runtime ? pathToFileURL(resolve(runtime, 'dist/index.js')).href : '@electric-sql/pglite');
const db = new PGlite();
const nom = '20270212013200_t2_sorov_v1';
const sql = await readFile(new URL(`../migrations/${nom}.sql`, import.meta.url), 'utf8');
const rollback = await readFile(new URL(`../migrations/${nom}.rollback.sql`, import.meta.url), 'utf8');
const acceptance = await readFile(new URL(`../migrations/${nom}.acceptance.sql`, import.meta.url), 'utf8');
let checks = 0;
const rpc = async (fn, ...a) => (await db.query(`select ${fn}(${a.map((_, i) => `$${i + 1}`).join(',')}) r`, a)).rows[0].r;
const ok = (c, m) => { assert.ok(c, m); checks++; };

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table t2_kompaniya(id bigint primary key);
  create table azo(actor bigint, komp bigint, huquq text);
  create function _t2_tomon_azo(a bigint, k bigint, x text) returns void language plpgsql as $$ begin
    if not exists (select 1 from azo where actor = a and komp = k) then raise exception 'AZO_EMAS' using errcode = '42501'; end if; end $$;
  create function t2_require_permission_v2(k bigint, a bigint, p text) returns void language plpgsql as $$ begin
    if not exists (select 1 from azo where actor = a and komp = k and (huquq = 'yoz' or (huquq = 'oqi' and p like '%.read'))) then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if; end $$;
  insert into t2_kompaniya values (1), (2);
  insert into azo values (11, 1, 'yoz'), (12, 1, 'oqi'), (21, 2, 'yoz');
`);
await db.exec(sql);
const v = (raqam, amaldagi) => ({ raqam, sana: '2026-12-01', amaldagi, sabab: '', bandlar: [{ id: 'b1', nom: 'Band', ichkiIzoh: 'sintetik-ichki' }] });
const h = (id, versiyalar = [v(1, true)]) => ({ sxema: 'sorov-v1', id, nom: 'S', soragan: 'X', versiyalar });

let r = await rpc('t2_sorov_ol_v1', 11, 1);
ok(r.ok === true && Array.isArray(r.paketlar) && r.paketlar.length === 0 && Object.keys(r.versiyalar).length === 0, "bo'sh o'qish massiv beradi");
r = await rpc('t2_sorov_saqla_v1', 11, 1, 's1', JSON.stringify(h('s1')), 0);
ok(r.ok === true && r.versiya === 1, 'birinchi saqlash');
r = await rpc('t2_sorov_saqla_v1', 11, 1, 's1', JSON.stringify(h('s1')), 0);
ok(r.ok === true && r.versiya === 1, 'bir xil hujjat - idempotent');
r = await rpc('t2_sorov_saqla_v1', 11, 1, 's1', JSON.stringify(h('s1', [v(1, false), v(2, true)])), 1);
ok(r.ok === true && r.versiya === 2, 'yangi versiya chiqdi, eskisi arxivda');
r = await rpc('t2_sorov_saqla_v1', 11, 1, 's1', JSON.stringify(h('s1', [v(1, false), v(2, true), v(3, true)])), 2);
ok(r.ok === false && r.code === 'AMALDAGI', 'ikkita amaldagi rad');
r = await rpc('t2_sorov_saqla_v1', 11, 1, 's1', JSON.stringify(h('s1', [v(1, false), v(2, false)])), 2);
ok(r.ok === false && r.code === 'AMALDAGI', 'amaldagi yo‘q rad');
r = await rpc('t2_sorov_saqla_v1', 11, 1, 's1', JSON.stringify(h('s1', [v(1, true)])), 1);
ok(r.ok === false && r.code === 'VERSIYA', 'eskirgan versiya rad');
r = await rpc('t2_sorov_saqla_v1', 11, 1, 's1', JSON.stringify(h('boshqa')), 2);
ok(r.ok === false && r.code === 'HUJJAT', 'id mos emas rad');
r = await rpc('t2_sorov_saqla_v1', 11, 1, 's2', JSON.stringify({ sxema: 'x', id: 's2' }), 0);
ok(r.ok === false && r.code === 'HUJJAT', 'noto‘g‘ri sxema rad');
r = await rpc('t2_sorov_ol_v1', 11, 1);
ok(r.paketlar.length === 1 && r.versiyalar.s1 === 2 && r.paketlar[0].versiyalar.length === 2, "o'qiganda oxirgi hujjat va versiya");
// kompaniyalar ajratilgan
r = await rpc('t2_sorov_ol_v1', 21, 2);
ok(r.ok === true && r.paketlar.length === 0, 'boshqa kompaniya ko‘rmaydi');
// ruxsat
await assert.rejects(rpc('t2_sorov_saqla_v1', 12, 1, 's1', JSON.stringify(h('s1')), 2), /PERMISSION_DENIED/); checks++;
r = await rpc('t2_sorov_ol_v1', 12, 1); ok(r.ok === true, "faqat o'qish huquqi o'qiydi");
await assert.rejects(rpc('t2_sorov_ol_v1', 99, 1), /AZO_EMAS/); checks++;
const p = (await db.query(`select has_function_privilege('authenticated','public.t2_sorov_saqla_v1(bigint,bigint,text,jsonb,integer)','execute') a,
  has_function_privilege('service_role','public.t2_sorov_saqla_v1(bigint,bigint,text,jsonb,integer)','execute') s`)).rows[0];
ok(p.a === false && p.s === true, 'faqat service_role');
const acc = await db.query(acceptance);
ok(acc.rows.length >= 6 && acc.rows.every(x => x.ok === true), 'acceptance: hammasi true');
await db.exec(rollback);
ok((await db.query(`select to_regclass('public.t2_sorov_hujjat') t`)).rows[0].t === null, 'rollback jadvalni olib tashlaydi');
await db.exec(sql); ok(true, 'qayta qo‘llash (idempotent)');
console.log(`sorov-pglite: ${checks} tekshiruv OK`);
