// 20270212012500_t2_ish_tashkil_v1 uchun lokal sintetik test (real ma'lumot yo'q, hech qaysi bazaga ulanmaydi).
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/ish-tashkil-pglite.mjs
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const runtime = process.env.PGLITE_DIR;
const { PGlite } = await import(runtime ? pathToFileURL(resolve(runtime, 'dist/index.js')).href : '@electric-sql/pglite');
const db = new PGlite();
const nom = '20270212012500_t2_ish_tashkil_v1';
const sql = await readFile(new URL(`../migrations/${nom}.sql`, import.meta.url), 'utf8');
const rollback = await readFile(new URL(`../migrations/${nom}.rollback.sql`, import.meta.url), 'utf8');
const acceptance = await readFile(new URL(`../migrations/${nom}.acceptance.sql`, import.meta.url), 'utf8');
let checks = 0;
const rpc = async (fn, ...a) => (await db.query(`select ${fn}(${a.map((_, i) => `$${i + 1}`).join(',')}) r`, a)).rows[0].r;
const ok = (c, m) => { assert.ok(c, m); checks++; };
let n = 0;
const op = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table t2_kompaniya(id bigint primary key);
  create table t2_foydalanuvchi(id bigint primary key);
  create table t2_obyekt(id bigint primary key, kompaniya_id bigint);
  create table t2_azolik(kompaniya_id bigint, foydalanuvchi_id bigint, holat text);
  create table azo(actor bigint, komp bigint, rol text, huquq text);
  create table t2_topshiriq(id bigint generated always as identity primary key, kompaniya_id bigint, obyekt_id bigint,
    ijrochi_kompaniya_id bigint, ijrochi_foydalanuvchi_id bigint, sarlavha text, matn text, muddat date,
    holat text default 'berildi', versiya integer default 1, yaratildi timestamptz default now(), yangilandi timestamptz default now());
  create function t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) returns text language plpgsql as $$ declare r text; begin
    select rol into r from azo where actor = a and komp = k;
    if r is null then raise exception 'AZO_EMAS' using errcode = '42501'; end if; return r; end $$;
  create function t2_require_permission_v2(k bigint, a bigint, p text) returns void language plpgsql as $$ begin
    if not exists (select 1 from azo where actor = a and komp = k and (huquq = 'yoz' or (huquq = 'oqi' and p like '%.read'))) then
      raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if; end $$;
  create function _t2_topshiriq_doira(a bigint, k bigint, o bigint) returns boolean language sql as $$ select true $$;
  insert into t2_kompaniya values (1), (2);
  insert into t2_foydalanuvchi values (11), (12), (13), (21);
  insert into t2_obyekt values (100, 1), (200, 2);
  insert into azo values (11, 1, 'pto', 'yoz'), (12, 1, 'pto', 'yoz'), (13, 1, 'kuzatuvchi', 'oqi'), (21, 2, 'pto', 'yoz');
  insert into t2_azolik values (1, 11, 'faol'), (1, 12, 'faol'), (1, 13, 'faol'), (2, 21, 'faol');
  insert into t2_topshiriq(kompaniya_id, obyekt_id, ijrochi_kompaniya_id, sarlavha, muddat) values (1, 100, 1, 'sintetik savol', '2027-01-10'), (1, 100, 1, 'oddiy ish', null);
`);
await db.exec(sql);

// в”Ђв”Ђ O-01: ochiq savollar bitta ro'yxatda в”Ђв”Ђ
let r = await rpc('t2_ochiq_savollar_v1', 11, 1, 100, 50);
ok(r.ok === true && r.qatorlar.length === 0, "belgisiz topshiriq savollar ro'yxatida yo'q");
r = await rpc('t2_topshiriq_belgi_v1', 11, 1, op(), 1, 1, true, 12, '  natija/fayl.pdf ');
ok(r.ok === true && r.versiya === 2, 'savol belgilandi, kutayotgan kishi va fayl yozildi');
r = await rpc('t2_topshiriq_belgi_v1', 11, 1, op(), 1, 2, true, 12, 'natija/fayl.pdf');
ok(r.ok === true && r.takror === true && r.versiya === 2, 'bir xil qiymat qayta - versiya oshmaydi');
r = await rpc('t2_topshiriq_belgi_v1', 11, 1, op(), 1, 1, false, null, null);
ok(r.ok === false && r.code === 'VERSIYA_ESKI', 'eski versiya rad');
r = await rpc('t2_topshiriq_belgi_v1', 11, 1, op(), 1, 2, true, 21, null);
ok(r.ok === false && r.code === 'KUTAYOTGAN_AZO_EMAS', 'boshqa kompaniya a\'zosi kutayotgan bo\'la olmaydi');
r = await rpc('t2_ochiq_savollar_v1', 12, 1, null, 50);
ok(r.qatorlar.length === 1 && r.qatorlar[0].kutayotgan_foydalanuvchi_id === 12 && r.qatorlar[0].natija_fayl === 'natija/fayl.pdf', 'ro\'yxatda bitta savol: kim kutadi, natija fayli');
r = await rpc('t2_ochiq_savollar_v1', 21, 2, null, 50);
ok(r.qatorlar.length === 0, 'boshqa kompaniya ko\'rmaydi');
await db.exec(`update t2_topshiriq set holat = 'tasdiqlandi' where id = 1`);
r = await rpc('t2_ochiq_savollar_v1', 11, 1, null, 50);
ok(r.qatorlar.length === 0, 'yopilgan topshiriq ochiq savol emas');
await assert.rejects(rpc('t2_topshiriq_belgi_v1', 13, 1, op(), 1, 1, true, null, null), /PERMISSION_DENIED/); checks++;

// в”Ђв”Ђ O-02: qarorlar jurnali в”Ђв”Ђ
const q1 = op();
r = await rpc('t2_qaror_yoz_v1', 11, 1, q1, 100, 55, 'sintetik mavzu', 'sintetik qaror', 'egasi', '2027-01-05', 'suhbat 05.01', null);
ok(r.ok === true && Number.isInteger(r.id), 'qaror yozildi');
const qid = r.id;
r = await rpc('t2_qaror_yoz_v1', 11, 1, q1, 100, 55, 'x', 'x', 'x', '2027-01-05', 'x', null);
ok(r.ok === true && r.takror === true && r.id === qid, 'operation_id takrori - bitta yozuv');
r = await rpc('t2_qaror_yoz_v1', 11, 1, op(), 100, 55, 'm', 'q', 'egasi', '2027-01-05', '', null);
ok(r.ok === false && r.code === 'ASOS_KERAK', 'asossiz qaror rad');
r = await rpc('t2_qaror_yoz_v1', 11, 1, op(), 100, 55, 'm', 'q', '  ', '2027-01-05', 'a', null);
ok(r.ok === false && r.code === 'KIM_KERAK', 'kimsiz qaror rad');
r = await rpc('t2_qaror_yoz_v1', 11, 1, op(), 200, 55, 'm', 'q', 'egasi', '2027-01-05', 'a', null);
ok(r.ok === false && r.code === 'OBYEKT_BEGONA', 'begona obyekt rad');
r = await rpc('t2_qaror_royxat_v1', 12, 1, 100, 55, true, 100);
ok(r.qatorlar.length === 1 && r.qatorlar[0].kim === 'egasi' && r.qatorlar[0].asos === 'suhbat 05.01' && r.qatorlar[0].amalda === true, 'qator yonida: kim, asos, amalda');
r = await rpc('t2_qaror_royxat_v1', 12, 1, 100, 56, true, 100);
ok(r.qatorlar.length === 0, 'boshqa qatorda ko\'rinmaydi');
r = await rpc('t2_qaror_yoz_v1', 12, 1, op(), 100, 55, 'sintetik mavzu', 'yangi qaror', 'egasi', '2027-01-09', 'yangi suhbat', qid);
ok(r.ok === true, 'almashtiruvchi qaror');
r = await rpc('t2_qaror_yoz_v1', 12, 1, op(), 100, 55, 'm', 'q', 'egasi', '2027-01-09', 'a', qid);
ok(r.ok === false && r.code === 'ALLAQACHON_ALMASHGAN', 'ikki marta almashtirib bo\'lmaydi');
r = await rpc('t2_qaror_royxat_v1', 12, 1, 100, 55, true, 100);
ok(r.qatorlar.length === 1 && r.qatorlar[0].qaror === 'yangi qaror', 'amalda faqat yangisi');
r = await rpc('t2_qaror_royxat_v1', 12, 1, 100, 55, false, 100);
ok(r.qatorlar.length === 2 && r.qatorlar.filter((x) => x.amalda).length === 1, 'tarix: eskisi ham bor, amalda emas');

// в”Ђв”Ђ O-03: topilma holati в”Ђв”Ђ
r = await rpc('t2_topilma_yoz_v1', 11, 1, op(), 100, null, 'sintetik topilma', null, '12.50', null, 'x', 'agent-1');
ok(r.ok === false, 'darajasiz raqam rad');
r = await rpc('t2_topilma_yoz_v1', 11, 1, op(), 100, null, 'sintetik topilma', null, 12.5, 'ustamasiz', 'sintetik manba', 'agent-1');
ok(r.ok === true, 'topilma yozildi');
const tid = r.id;
r = await rpc('t2_topilma_royxat_v1', 12, 1, 100, null, 50);
ok(r.qatorlar[0].tekshirilmagan === true && r.qatorlar[0].holat === 'topildi' && r.qatorlar[0].qiymat === '12.5', 'tekshirilmagan belgili, qiymat matn');
r = await rpc('t2_topilma_otish_v1', 11, 1, op(), tid, 1, 'tekshirildi', 'men', 'o\'zim tekshirdim');
ok(r.ok === false && r.code === 'MUSTAQIL_EMAS', 'topuvchi o\'zi tekshira olmaydi');
r = await rpc('t2_topilma_otish_v1', 12, 1, op(), tid, 1, 'tasdiqlandi', 'egasi', null);
ok(r.ok === false && r.code === 'OTISH_MUMKIN_EMAS', 'tekshirilmay tasdiqlab bo\'lmaydi');
r = await rpc('t2_topilma_otish_v1', 12, 1, op(), tid, 1, 'tekshirildi', 'tekshiruvchi', '');
ok(r.ok === false && r.code === 'DALIL_KERAK', 'dalilsiz tekshiruv rad');
const tOp = op();
r = await rpc('t2_topilma_otish_v1', 12, 1, tOp, tid, 1, 'tekshirildi', 'tekshiruvchi', 'mustaqil hisob');
ok(r.ok === true && r.versiya === 2, 'mustaqil tekshirildi');
r = await rpc('t2_topilma_otish_v1', 12, 1, tOp, tid, 1, 'tekshirildi', 'tekshiruvchi', 'mustaqil hisob');
ok(r.ok === true && r.takror === true, 'takror idempotent');
r = await rpc('t2_topilma_otish_v1', 12, 1, op(), tid, 1, 'tasdiqlandi', 'egasi', null);
ok(r.ok === false && r.code === 'VERSIYA_ESKI', 'eski versiya rad');

// в”Ђв”Ђ R-10: bugungi holat в”Ђв”Ђ
const h1 = op();
r = await rpc('t2_holat_yoz_v1', 11, 1, h1, 100, 'f2_jami', 1234.5, 'ustamali', 'sintetik manba v1', tid);
ok(r.ok === true && r.versiya === 1, 'birinchi versiya');
r = await rpc('t2_holat_yoz_v1', 12, 1, op(), 100, 'f2_jami', 1234.5, 'ustamali', 'sintetik manba v1', tid);
ok(r.ok === true && r.o_zgarmadi === true && r.versiya === 1, 'ikkinchi sessiya bir xil raqam - bitta versiya');
r = await rpc('t2_holat_yoz_v1', 12, 1, op(), 100, 'f2_jami', 1234.5, null, 'm', null);
ok(r.ok === false && r.code === 'DARAJA_KERAK', 'darajasiz raqam rad');
r = await rpc('t2_holat_yoz_v1', 12, 1, op(), 100, 'Yomon Kalit', null, null, 'm', null);
ok(r.ok === false && r.code === 'KALIT_NOTOGRI', 'kalit tekshiruvi');
r = await rpc('t2_holat_yoz_v1', 12, 1, op(), 100, 'f2_jami', 2000, 'ustamali', 'sintetik manba v2', null);
ok(r.ok === true && r.versiya === 2, 'yangi qiymat - yangi versiya');
r = await rpc('t2_holat_yoz_v1', 12, 1, op(), 100, 'bosh', null, null, 'sintetik', null);
ok(r.ok === true && r.versiya === 1, 'noma\'lum (NULL) qiymat saqlanadi');
const o1 = await rpc('t2_holat_ol_v1', 11, 1, 100, null);
const o2 = await rpc('t2_holat_ol_v1', 12, 1, 100, null);
ok(JSON.stringify(o1) === JSON.stringify(o2), 'ikki sessiya bir xil javob oladi');
const f2 = o1.qatorlar.find((x) => x.kalit === 'f2_jami');
ok(f2.versiya === 2 && f2.qiymat === '2000' && f2.daraja === 'ustamali' && f2.manba === 'sintetik manba v2' && f2.hisoblangan && f2.tekshiruv === 'tekshirilmagan', 'oxirgi versiya: daraja, manba, vaqt, tekshiruv');
ok(o1.qatorlar.find((x) => x.kalit === 'bosh').qiymat === null, 'NULL nol emas');
r = await rpc('t2_holat_yoz_v1', 12, 1, op(), 100, 'f2_jami', 2000, 'ustamali', 'sintetik manba v2', tid);
const o3 = await rpc('t2_holat_ol_v1', 11, 1, 100, 'f2_jami');
ok(o3.qatorlar.length === 1 && o3.qatorlar[0].tekshiruv === 'mustaqil_tekshirilgan', 'topilma tekshirilgach holat belgisi o\'zgaradi');
r = await rpc('t2_holat_ol_v1', 21, 2, 100, null).catch(() => null);
ok(r === null || r.qatorlar.length === 0, 'boshqa kompaniya ko\'rmaydi');

// в”Ђв”Ђ O-05: kim nima ustida в”Ђв”Ђ
r = await rpc('t2_ish_joyi_belgila_v1', 11, 1, 100, 'f2:7', 'sess-a', 'A', 300);
ok(r.ok === true && r.ogohlantirish === false, 'yolg\'iz ishlayotganda ogohlantirish yo\'q');
r = await rpc('t2_ish_joyi_belgila_v1', 12, 1, 100, 'f2:7', 'sess-b', 'B', 300);
ok(r.ogohlantirish === true && r.boshqalar.length === 1 && r.boshqalar[0].sessiya === 'sess-a', 'ikkinchi sessiya ogohlantiriladi');
r = await rpc('t2_ish_joyi_belgila_v1', 11, 1, 100, 'f2:7', 'sess-c', 'A2', 300);
ok(r.boshqalar.length === 2, 'bir kishining ikkinchi sessiyasi ham ko\'rinadi');
r = await rpc('t2_ish_joyi_belgila_v1', 12, 1, 100, 'f2:8', 'sess-b', 'B', 300);
ok(r.ogohlantirish === false, 'boshqa resurs - ogohlantirish yo\'q');
r = await rpc('t2_ish_joyi_belgila_v1', 12, 1, 100, 'f2:7', 'sess-b', 'B', 300);
ok(r.boshqalar.length === 2, 'o\'z yurak urishi o\'zini ko\'rsatmaydi');
await db.exec(`update t2_ish_joyi_hozir set tugaydi = now() - interval '1 minute' where sessiya = 'sess-a'`);
r = await rpc('t2_ish_joyi_belgila_v1', 12, 1, 100, 'f2:7', 'sess-b', 'B', 300);
ok(r.boshqalar.length === 1 && r.boshqalar[0].sessiya === 'sess-c', 'muddati o\'tgan belgi hisobga olinmaydi');
await rpc('t2_ish_joyi_chiq_v1', 11, 1, 100, 'f2:7', 'sess-c');
r = await rpc('t2_ish_joyi_royxat_v1', 12, 1, 100);
ok(r.qatorlar.filter((x) => x.resurs === 'f2:7').length === 1, 'chiqqach ro\'yxatdan ketadi');
r = await rpc('t2_ish_joyi_belgila_v1', 11, 1, 200, 'f2:7', 's', 'A', 300);
ok(r.ok === false && r.code === 'OBYEKT_BEGONA', 'begona obyekt rad');
r = await rpc('t2_ish_joyi_belgila_v1', 11, 1, 100, 'Yomon Resurs', 's', 'A', 300);
ok(r.ok === false && r.code === 'RESURS_NOTOGRI', 'resurs nomi tekshiruvi');
await assert.rejects(rpc('t2_ish_joyi_belgila_v1', 21, 1, 100, 'f2:7', 's', 'A', 300), /AZO_EMAS/); checks++;

// в”Ђв”Ђ acceptance va rollback в”Ђв”Ђ
const acc = await db.query(acceptance);
ok(acc.rows.length >= 6 && acc.rows.every((x) => x.ok === true), 'acceptance hammasi true: ' + JSON.stringify(acc.rows.filter((x) => x.ok !== true)));
await db.exec(rollback);
ok((await db.query(`select to_regclass('public.t2_qaror') is null and to_regprocedure('public.t2_holat_ol_v1(bigint,bigint,bigint,text)') is null as g`)).rows[0].g, 'rollback hamma narsani olib tashladi');
ok((await db.query(`select count(*)::int c from information_schema.columns where table_name = 't2_topshiriq' and column_name = 'savol'`)).rows[0].c === 0, 'rollback ustunlarni olib tashladi');
await db.exec(sql);
ok(true, 'migratsiya rollbackdan keyin qayta qo\'llanadi');
console.log(`ish-tashkil-pglite: ${checks} tekshiruv o'tdi`);

