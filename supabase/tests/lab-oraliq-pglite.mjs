// 20270301220000 uchun lokal sintetik test (real ma'lumot yo'q, prodga ulanmaydi). PGLITE_DIR=... node supabase/tests/lab-oraliq-pglite.mjs
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const runtime = process.env.PGLITE_DIR;
const { PGlite } = await import(runtime ? pathToFileURL(resolve(runtime, 'dist/index.js')).href : '@electric-sql/pglite');
const m = (n) => readFile(new URL(`../migrations/${n}`, import.meta.url), 'utf8');
const kesim = (t, bosh, oxir) => { const i = t.indexOf(bosh); const j = t.indexOf(oxir, i + 1); assert.ok(i >= 0 && j > i, `kesim: ${bosh}`); return t.slice(i, j); };
const nom = '20270301220000_t2_lab_oraliq_predpisaniya_v1';
const d = new PGlite();
let checks = 0;
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };
const rpc = async (fn, ...a) => (await d.query(`select ${fn}(${a.map((_, i) => `$${i + 1}`).join(',')}) r`, a)).rows[0].r;
const bir = async (s) => (await d.query(s)).rows[0];

await d.exec(`
  create role anon; create role authenticated; create role service_role;
  create table t2_kompaniya(id bigint primary key, nom text);
  create table t2_azolik(foydalanuvchi_id bigint, kompaniya_id bigint, rol text);
  create table t2_lab_protokol(id bigint primary key);
  create table t2_tomon_murojaat(id bigint primary key, aloqa_id bigint, holat text, matn text, joy text, muddat date, versiya int not null default 1,
    beruvchi_kompaniya_id bigint, beruvchi_actor_id bigint, yopildi_actor_id bigint, yopildi_vaqti timestamptz, yopish_izoh text, yangilandi timestamptz);
  create table t2_tomon_taqdim(id bigint primary key, resurs text, manba_jadval text, manba_id bigint, holat text, taqdim_actor_id bigint);
  create table t2_tomon_hodisa(id bigint generated always as identity, aloqa_id bigint, murojaat_id bigint, taqdim_id bigint, meta jsonb, kompaniya_id bigint, actor_id bigint, tur text, matn text);
  create table t2_tomon_murojaat_hujjat(id bigint, murojaat_id bigint, document_id bigint);
  create table t2_document_registry(id bigint, original_filename text, mime_type text, size_bytes bigint);
  create table t2_obyekt(id bigint primary key, nom text);
  create table t2_aosr(id bigint primary key, raqam text); create table t2_qator(id bigint primary key); create table t2_qarz_asos(id bigint primary key);
  create function t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) returns text language plpgsql as $$declare r text; begin
    select rol into r from t2_azolik z where z.kompaniya_id = k and z.foydalanuvchi_id = a;
    if r is null then raise exception 'COMPANY_ACCESS_DENIED' using errcode = '42501'; end if; return r; end$$;
  create function _t2_lab_sana(v text) returns date language sql immutable as $$ select nullif(v, '')::date $$;
`);
const lb = await m('20261214500000_t2_lab_sinov_sorov_v1.sql');
await d.exec(kesim(lb, 'create table if not exists public.t2_lab_sinov_turi', '-- 3. Rol qoidasi'));
await d.exec(kesim(lb, 'create or replace function public._t2_lab_rol_ok', 'create or replace function public._t2_lab_aosr_holat'));
await d.exec('alter table t2_lab_sinov_sorov add column if not exists namuna text');
/* Egasi domen (tomonlar) funksiyalari REAL fayldan; a'zolik tekshiruvi stub. */
await d.exec(`create function _t2_tomon_azo(a bigint, k bigint, x text) returns void language plpgsql as $$begin perform t2_actor_kompaniya_azo_tekshir(k, a); end$$;`);
const qoralama = await m('20270228100000_t2_lab_predpisaniya_qoralama_v1.sql');
await d.exec(kesim(qoralama, 'create or replace function public.t2_tomon_murojaat_bekor_v1', 'revoke all on function public._t2_tomon_lab_fayl_biriktir_v1'));
const aloqa = await m('20261106200000_t2_tomon_aloqa_v1.sql');
await d.exec(kesim(aloqa, 'create or replace function public._t2_tomon_hodisa_yoz', '-- Qarshi tomon'));
await d.exec(`insert into t2_kompaniya values (3,'Laboratoriya A'),(4,'Pudratchi'); insert into t2_azolik values (30,3,'inspektor'),(40,4,'inspektor'); insert into t2_obyekt values (1,'Obyekt A');`);
await d.exec(await m('20270301100000_t2_lab_namuna_sozlama_v1.sql'));
await d.exec(await m(`${nom}.sql`));
await d.exec(await m(`${nom}.sql`));
const acc = await d.exec(await m(`${nom}.acceptance.sql`));
eq(acc.at(-1).rows.length, 6);
eq(acc.at(-1).rows.every((r) => r.ok), true);

// yoshli talab kaliti
eq((await rpc('t2_lab_sozlama_saqla_v1', 30, 3, JSON.stringify({ B25: 22, 'B25@7': 15 }), null, 0)).versiya, 1);
eq((await rpc('t2_lab_sozlama_saqla_v1', 30, 3, JSON.stringify({ 'B25@28': 15 }), null, 1)).code, 'FORMAT');
// oraliq natija namunaga yoziladi
const id = (await rpc('t2_lab_namuna_yoz_v1', 30, 3, JSON.stringify({ konstruksiya: 'Fm-1', klass: 'B25', quyish_sana: '2026-01-10' }), null)).id;
const oraliq = { oraliq_namuna_id: id, oraliq_kun: 7, oraliq: { kublar: ['15', '16', '17'], sana: '2026-01-17' } };
eq((await rpc('t2_lab_namuna_yoz_v1', 30, 3, JSON.stringify(oraliq), null)).ok, true);
eq((await rpc('t2_lab_namuna_yoz_v1', 40, 4, JSON.stringify(oraliq), null)).code, 'TOPILMADI');
eq((await rpc('t2_lab_namuna_yoz_v1', 30, 3, JSON.stringify({ ...oraliq, oraliq_kun: 28 }), null)).code, 'FORMAT');
eq((await rpc('t2_lab_ish_v1', 30, 3)).namunalar[0].oraliq['7'].sana, '2026-01-17');

// predpisaniya matni (natija funksiyasi) va qaytarib olish
const def = (await bir("select pg_get_functiondef('t2_lab_sorov_natija_v1(bigint,bigint,bigint,integer,jsonb,bigint[])'::regprocedure) d")).d;
eq(def.split('O‘lchangan: ').length - 1, 2);
await d.exec(`insert into t2_tomon_murojaat(id,aloqa_id,holat,matn,beruvchi_kompaniya_id,beruvchi_actor_id) values (500,1,'bajarildi','s',4,40),(501,1,'bajarildi','s2',4,40),(900,1,'ochiq','a',3,30),(901,1,'bajarildi','b',3,30),(902,1,'ochiq','c',3,99);
  insert into t2_lab_sinov_sorov(murojaat_id,kompaniya_id,lab_kompaniya_id,obyekt_id,sinov_turi,namuna,predpisaniya_id) values (500,4,3,1,'beton_kub','Ustun K-3',900),(501,4,3,1,'beton_kub',null,901);
  insert into t2_tomon_taqdim values (1,'lab_protokol','t2_lab_sinov_sorov',500,'yuborilgan',30),(2,'lab_protokol','t2_lab_sinov_sorov',501,'yuborilgan',30);`);
eq((await rpc('t2_lab_sorov_tafsilot_v1', 30, 3, 500)).sorov.namuna, 'Ustun K-3');
await d.exec("update t2_tomon_taqdim set holat='tuzatish' where id=1");
eq((await bir('select holat from t2_tomon_murojaat where id=900')).holat, 'ochiq');
eq((await bir("select count(*)::int n from t2_tomon_hodisa where taqdim_id=1 and tur='izoh'")).n, 1);
await d.exec("update t2_tomon_taqdim set holat='qaytarilgan' where id=1");
eq((await bir('select holat from t2_tomon_murojaat where id=900')).holat, 'bekor');
eq((await bir('select predpisaniya_id from t2_lab_sinov_sorov where murojaat_id=500')).predpisaniya_id, null);
await d.exec("update t2_tomon_taqdim set holat='qaytarilgan' where id=2");
eq((await bir('select holat from t2_tomon_murojaat where id=901')).holat, 'bajarildi');
await d.exec("update t2_lab_sinov_sorov set predpisaniya_id=902 where murojaat_id=500; update t2_tomon_taqdim set holat='yuborilgan' where id=1; update t2_tomon_taqdim set holat='qaytarilgan' where id=1");
eq([(await bir('select holat from t2_tomon_murojaat where id=902')).holat, (await bir('select holat from t2_tomon_taqdim where id=1')).holat], ['ochiq', 'qaytarilgan']);

// rollback
await d.exec(await m(`${nom}.rollback.sql`));
eq((await bir("select count(*)::int n from pg_trigger where tgname like 't2_lab_%'")).n, 0);
eq(Object.keys((await rpc('t2_lab_ish_v1', 30, 3)).sozlama.klass_talab), ['B25']);
console.log(`lab-oraliq-pglite: ${checks} tekshiruv OK`);
