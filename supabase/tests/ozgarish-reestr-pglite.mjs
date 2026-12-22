// 20270212012800_t2_ozgarish_reestr_v1 uchun lokal sintetik test (real ma'lumot yo'q, hech qaysi bazaga ulanmaydi).
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/ozgarish-reestr-pglite.mjs
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const runtime = process.env.PGLITE_DIR;
const { PGlite } = await import(runtime ? pathToFileURL(resolve(runtime, 'dist/index.js')).href : '@electric-sql/pglite');
const db = new PGlite();
const nom = '20270212012800_t2_ozgarish_reestr_v1';
const sql = await readFile(new URL(`../migrations/${nom}.sql`, import.meta.url), 'utf8');
const rollback = await readFile(new URL(`../migrations/${nom}.rollback.sql`, import.meta.url), 'utf8');
const acceptance = await readFile(new URL(`../migrations/${nom}.acceptance.sql`, import.meta.url), 'utf8');
let checks = 0;
const rpc = async (fn, ...a) => (await db.query(`select ${fn}(${a.map((_, i) => `$${i + 1}`).join(',')}) r`, a)).rows[0].r;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const OP = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table t2_kompaniya(id bigint primary key);
  create table t2_obyekt(id bigint primary key, kompaniya_id bigint);
  create table t2_qator(id bigint primary key, obyekt_id bigint, change_type text, replaces_line_id bigint, versiya_holat text);
  create table azo(actor bigint, komp bigint, huquq text);
  create function _t2_tomon_azo(a bigint, k bigint, x text) returns void language plpgsql as $$ begin
    if not exists (select 1 from azo where actor = a and komp = k) then raise exception 'AZO_EMAS' using errcode = '42501'; end if; end $$;
  create function t2_require_permission_v2(k bigint, a bigint, p text) returns void language plpgsql as $$ begin
    if not exists (select 1 from azo where actor = a and komp = k and (huquq = 'yoz' or (huquq = 'oqi' and p like '%.read'))) then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if; end $$;
  insert into t2_kompaniya values (1), (2);
  insert into t2_obyekt values (10, 1), (20, 2);
  -- sintetik zanjir: 1 (asl) -> 2 (zamena) -> 3 (keyingi zamena); 4 - oddiy qator; 5 - boshqa kompaniya zamenasi
  insert into t2_qator values (1, 10, null, null, null), (2, 10, 'REPLACEMENT', 1, 'faol'), (3, 10, 'REPLACEMENT', 2, null), (4, 10, null, null, null), (5, 20, 'REPLACEMENT', 9, null),
    (6, 10, 'REPLACEMENT', 1, 'almashtirilgan');
  insert into azo values (11, 1, 'yoz'), (12, 1, 'oqi'), (21, 2, 'yoz');
`);
await db.exec(sql);

let r = await rpc('t2_ozgarish_reestr_ol_v1', 11, 1, 10);
ok(r.ok === true && Array.isArray(r.qatorlar) && r.qatorlar.length === 0, "bo'sh reestr — massiv");
r = await rpc('t2_ozgarish_reestr_yoz_v1', 11, 1, 10, 2, 'hujjat', 'Sintetik asos-1', 'qoralama', OP(1));
ok(r.ok === true && r.versiya === 1, 'zamena qatoriga asos yoziladi');
r = await rpc('t2_ozgarish_reestr_yoz_v1', 11, 1, 10, 2, 'hujjat', 'Sintetik asos-1', 'qoralama', OP(1));
ok(r.ok === true && r.takror === true, 'bir xil operation_id — idempotent');
ok((await db.query('select count(*)::int c from t2_ozgarish_reestr')).rows[0].c === 1, 'takror yozuv qo‘shmaydi');
r = await rpc('t2_ozgarish_reestr_yoz_v1', 11, 1, 10, 2, 'qaror', 'Sintetik qaror', 'kelishilgan', OP(2), 'Sintetik shaxs', 'KJ-1', null, null);
ok(r.ok === true && r.versiya === 2, 'qayta yozish — versiya oshadi, yangi qator emas');
r = await rpc('t2_ozgarish_reestr_yoz_v1', 11, 1, 10, 3, 'hujjat', 'Sintetik asos-3', 'tasdiqlangan', OP(3));
ok(r.ok === true, 'zanjirning 3-qadami');
r = await rpc('t2_ozgarish_reestr_yoz_v1', 11, 1, 10, 3, 'hujjat', 'Boshqa matn', 'qoralama', OP(4));
ok(r.ok === false && r.code === 'TASDIQLANGAN', 'tasdiqlangan yozuv jimgina o‘zgarmaydi');
r = await rpc('t2_ozgarish_reestr_yoz_v1', 11, 1, 10, 3, 'hujjat', 'Bekor sababi', 'bekor', OP(5));
ok(r.ok === true && r.versiya === 2, 'tasdiqlangan yozuv faqat bekor qilinadi');
// tekshiruvlar
r = await rpc('t2_ozgarish_reestr_yoz_v1', 11, 1, 10, 4, 'hujjat', 'x', 'qoralama', OP(6));
ok(r.ok === false && r.code === 'ZAMENA_EMAS', 'oddiy qatorga asos yozilmaydi');
r = await rpc('t2_ozgarish_reestr_yoz_v1', 11, 1, 10, 6, 'hujjat', 'x', 'qoralama', OP(13));
ok(r.ok === false && r.code === 'QATOR_TOPILMADI', 'nofaol (almashtirilgan versiya) qatorga asos yozilmaydi');
r = await rpc('t2_ozgarish_reestr_yoz_v1', 11, 1, 10, 2, 'hujjat', '   ', 'qoralama', OP(7));
ok(r.ok === false && r.code === 'ASOS_BOSH', 'bo‘sh asos rad');
r = await rpc('t2_ozgarish_reestr_yoz_v1', 11, 1, 10, 2, 'og‘zaki', 'x', 'qoralama', OP(8));
ok(r.ok === false && r.code === 'ASOS_TUR', 'noma’lum asos turi rad');
r = await rpc('t2_ozgarish_reestr_yoz_v1', 11, 1, 10, 2, 'hujjat', 'x', 'yaxshi', OP(9));
ok(r.ok === false && r.code === 'HOLAT', 'noma’lum holat rad');
r = await rpc('t2_ozgarish_reestr_yoz_v1', 11, 1, 10, 2, 'hujjat', 'x', 'qoralama', null);
ok(r.ok === false && r.code === 'OPERATION_ID_REQUIRED', 'operation_id majburiy');
r = await rpc('t2_ozgarish_reestr_yoz_v1', 11, 1, 10, 5, 'hujjat', 'x', 'qoralama', OP(10));
ok(r.ok === false && r.code === 'QATOR_TOPILMADI', 'boshqa obyekt qatori rad');
r = await rpc('t2_ozgarish_reestr_yoz_v1', 11, 1, 20, 5, 'hujjat', 'x', 'qoralama', OP(11));
ok(r.ok === false && r.code === 'TOPILMADI', 'boshqa kompaniya obyekti rad');
// o'qish
r = await rpc('t2_ozgarish_reestr_ol_v1', 12, 1, 10);
ok(r.ok === true && r.qatorlar.length === 2 && r.qatorlar[0].qator_id === 2 && r.qatorlar[1].holat === 'bekor', "faqat o'qish huquqi — o'qiydi, qator_id tartibida");
ok(r.qatorlar[0].asos_matn === 'Sintetik qaror' && r.qatorlar[0].kelishgan_kim === 'Sintetik shaxs', 'oxirgi qiymatlar');
r = await rpc('t2_ozgarish_reestr_ol_v1', 21, 2, 10);
ok(r.ok === false && r.code === 'TOPILMADI', 'boshqa kompaniya obyektni ko‘rmaydi');
// ruxsat
await assert.rejects(rpc('t2_ozgarish_reestr_yoz_v1', 12, 1, 10, 2, 'hujjat', 'x', 'qoralama', OP(12)), /PERMISSION_DENIED/); checks++;
await assert.rejects(rpc('t2_ozgarish_reestr_ol_v1', 99, 1, 10), /AZO_EMAS/); checks++;
const p = (await db.query(`select has_function_privilege('authenticated','public.t2_ozgarish_reestr_yoz_v1(bigint,bigint,bigint,bigint,text,text,text,uuid,text,text,bigint,bigint)','execute') a,
  has_function_privilege('service_role','public.t2_ozgarish_reestr_yoz_v1(bigint,bigint,bigint,bigint,text,text,text,uuid,text,text,bigint,bigint)','execute') s`)).rows[0];
ok(p.a === false && p.s === true, 'faqat service_role');
const acc = await db.query(acceptance);
ok(acc.rows.length >= 7 && acc.rows.every((x) => x.ok === true), 'acceptance: hammasi true');
await db.exec(rollback);
ok((await db.query(`select to_regclass('public.t2_ozgarish_reestr') t`)).rows[0].t === null, 'rollback jadvalni olib tashlaydi');
await db.exec(sql); ok(true, 'qayta qo‘llash (idempotent)');
console.log(`ozgarish-reestr-pglite: ${checks} tekshiruv OK`);
