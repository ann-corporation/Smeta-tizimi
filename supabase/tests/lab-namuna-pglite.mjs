// 20270301100000_t2_lab_namuna_sozlama_v1 uchun lokal sintetik test (real ma'lumot yo'q, prodga ulanmaydi).
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/lab-namuna-pglite.mjs
// Katalog va rol funksiyalari REAL migratsiya faylidan yuklanadi; qolgani stub.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const runtime = process.env.PGLITE_DIR;
const { PGlite } = await import(runtime ? pathToFileURL(resolve(runtime, 'dist/index.js')).href : '@electric-sql/pglite');
const m = (n) => readFile(new URL(`../migrations/${n}`, import.meta.url), 'utf8');
const kesim = (t, bosh, oxir) => { const i = t.indexOf(bosh); const j = t.indexOf(oxir, i + 1); assert.ok(i >= 0 && j > i, `kesim: ${bosh}`); return t.slice(i, j); };
const nom = '20270301100000_t2_lab_namuna_sozlama_v1';
const d = new PGlite();
let checks = 0;
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };
const xato = async (p, re) => { await assert.rejects(p, re); checks++; };
const rpc = async (fn, ...a) => (await d.query(`select ${fn}(${a.map((_, i) => `$${i + 1}`).join(',')}) r`, a)).rows[0].r;
const op = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

await d.exec(`
  create role anon; create role authenticated; create role service_role;
  create table t2_kompaniya(id bigint primary key, nom text);
  create table t2_azolik(foydalanuvchi_id bigint, kompaniya_id bigint, rol text);
  create table t2_lab_protokol(id bigint primary key);
  create table t2_tomon_murojaat(id bigint primary key);
  create table t2_obyekt(id bigint primary key);
  create table t2_aosr(id bigint primary key); create table t2_qator(id bigint primary key); create table t2_qarz_asos(id bigint primary key);
  create function t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) returns text language plpgsql as $$declare r text; begin
    select rol into r from t2_azolik z where z.kompaniya_id = k and z.foydalanuvchi_id = a;
    if r is null then raise exception 'COMPANY_ACCESS_DENIED' using errcode = '42501'; end if; return r; end$$;
`);
const lb = await m('20261214500000_t2_lab_sinov_sorov_v1.sql');
await d.exec(kesim(lb, 'create table if not exists public.t2_lab_sinov_turi', '-- 3. Rol qoidasi'));
await d.exec(kesim(lb, 'create or replace function public._t2_lab_rol_ok', 'create or replace function public._t2_lab_aosr_holat'));
await d.exec(`insert into t2_kompaniya values (3,'Laboratoriya A'),(4,'Laboratoriya B');
  insert into t2_azolik values (30,3,'inspektor'),(31,3,'kuzatuvchi'),(40,4,'inspektor');`);
await d.exec(await m(`${nom}.sql`));
await d.exec(await m(`${nom}.sql`));            // takroriy qo'llash xavfsiz
await d.exec(await m(`${nom}.acceptance.sql`)); checks++;

// 1. Talab jadvali BO'SH boshlanadi; qiymat tekshiriladi; versiya to'qnashuvi
let r = await rpc('t2_lab_ish_v1', 30, 3);
eq([r.sozlama.klass_talab, r.sozlama.versiya, r.namunalar], [{}, 0, []]);
eq((await rpc('t2_lab_sozlama_saqla_v1', 30, 3, JSON.stringify({ B25: -1 }), null, 0)).code, 'QIYMAT');
eq((await rpc('t2_lab_sozlama_saqla_v1', 30, 3, JSON.stringify({ beton: 25 }), null, 0)).code, 'FORMAT');
eq((await rpc('t2_lab_sozlama_saqla_v1', 30, 3, JSON.stringify({ B25: 25, 'B22,5': '22.5' }), 'ГОСТ 18105', 0)).versiya, 1);
eq((await rpc('t2_lab_sozlama_saqla_v1', 30, 3, JSON.stringify({}), null, 0)).code, 'VERSIYA');
await xato(rpc('t2_lab_sozlama_saqla_v1', 31, 3, '{}', null, 1), /TOMON_ROL_YETARLI_EMAS/);
await xato(rpc('t2_lab_ish_v1', 40, 3), /COMPANY_ACCESS_DENIED/);
eq((await rpc('t2_lab_ish_v1', 40, 4)).sozlama.klass_talab, {});   // begona kompaniya jadvalni ko'rmaydi

// 2. Namuna: takroriy operation_id bitta yozuv; xato sana/konstruksiya
const nam = { konstruksiya: 'Fundament Fm-1', klass: 'B25', quyish_sana: '2026-01-10', kub_soni: 3, obyekt_nom: 'Obyekt A' };
r = await rpc('t2_lab_namuna_yoz_v1', 30, 3, JSON.stringify(nam), op(1));
eq(r.ok, true);
eq((await rpc('t2_lab_namuna_yoz_v1', 30, 3, JSON.stringify(nam), op(1))).qayta, true);
eq((await rpc('t2_lab_namuna_yoz_v1', 30, 3, JSON.stringify({ ...nam, konstruksiya: ' ' }), op(2))).code, 'KONSTRUKSIYA');
eq((await rpc('t2_lab_namuna_yoz_v1', 30, 3, JSON.stringify({ ...nam, quyish_sana: '2999-01-01' }), op(3))).code, 'SANA');
eq((await rpc('t2_lab_namuna_yoz_v1', 30, 3, JSON.stringify({ ...nam, kub_soni: 0 }), op(4))).code, 'KUB_SONI');
const id = r.id;

// 3. Protokolga bog'lash: faqat o'z protokoli
await d.exec(`insert into t2_obyekt values (1); insert into t2_tomon_murojaat values (500),(501);
  insert into t2_lab_sinov_sorov(murojaat_id,kompaniya_id,lab_kompaniya_id,obyekt_id,sinov_turi,natija) values (500,3,3,1,'beton_kub','mos'),(501,4,4,1,'beton_kub','mos');`);
eq((await rpc('t2_lab_namuna_amal_v1', 30, 3, id, 'bog', 7, 501)).code, 'SINOV_BEGONA');
eq((await rpc('t2_lab_namuna_amal_v1', 30, 3, id, 'bog', 14, 500)).code, 'AMAL');
eq((await rpc('t2_lab_namuna_amal_v1', 40, 4, id, 'bekor', null, null)).code, 'TOPILMADI');
eq((await rpc('t2_lab_namuna_amal_v1', 30, 3, id, 'bog', 7, 500)).ok, true);
r = await rpc('t2_lab_ish_v1', 30, 3);
eq([r.namunalar.length, r.namunalar[0].sinov7_natija, r.namunalar[0].sinov28_id], [1, 'mos', null]);
eq((await rpc('t2_lab_namuna_amal_v1', 30, 3, id, 'bekor', null, null)).ok, true);
eq((await rpc('t2_lab_ish_v1', 30, 3)).namunalar, []);

// 4. Rollback: funksiya/jadval yo'qoladi, katalog asl holiga qaytadi
await d.exec(await m(`${nom}.rollback.sql`));
eq((await d.query(`select to_regclass('public.t2_lab_namuna') r`)).rows[0].r, null);
eq((await d.query(`select count(*)::int n from t2_lab_sinov_turi t, jsonb_array_elements(t.maydonlar) x where t.kalit='beton_kub' and x->>'kalit' like 'kub%'`)).rows[0].n, 0);
console.log(`lab-namuna-pglite: ${checks} tekshiruv OK`);
