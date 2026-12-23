// 20270219150000 — suhbat havolasi (loyiha/shartnoma/obyekt): sintetik pglite, haqiqiy bazaga tegilmaydi.
// Haqiqiy matn: migratsiya va obyekt doirasi. Stub: a'zolik va ruxsat.
// Ishga tushirish: PGLITE_DIR=<.../@electric-sql/pglite> node supabase/tests/suhbat-bog-pglite.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { auditFkSql } from './lib/audit-fk.mjs';
const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const sql = (f) => readFile(new URL('../migrations/' + f + '.sql', import.meta.url), 'utf8');
const NOM = '20270219150000_t2_suhbat_bog_v1';
const db = new PGlite();
const q = async (s, p = []) => (await db.query(s, p)).rows;
const funksiya = (src, nom) => {
  const m = new RegExp(`create or replace function public\\.${nom}\\(`).exec(src); assert.ok(m, nom);
  const rest = src.slice(m.index); const d = /\$[a-z]*\$/.exec(rest);
  const oxir = rest.indexOf(d[0], d.index + d[0].length); return rest.slice(0, rest.indexOf(';', oxir) + 1);
};

await db.exec(`
  create role anon; create role authenticated; create role service_role; set check_function_bodies = off;
  create table public.t2_kompaniya(id bigint primary key, nom text);
  create table public.t2_loyiha(id bigint primary key, kompaniya_id bigint, nom text, holat text default 'faol');
  create table public.t2_obyekt(id bigint primary key, kompaniya_id bigint, nom text, holat text default 'faol', loyiha_id bigint);
  create table public.t2_shartnoma(id bigint primary key, kompaniya_id bigint, holat text default 'faol');
  create table public.t2_azolik(kompaniya_id bigint, foydalanuvchi_id bigint, rol text, holat text default 'faol');
  create table public.t2_obyekt_foydalanuvchi_ruxsat(obyekt_id bigint, foydalanuvchi_id bigint, holat text default 'faol');
  create table public._yoq(foydalanuvchi_id bigint, ruxsat text);
  create function public.t2_platforma_superadmin(a bigint) returns boolean language sql stable as 'select false';
  create function public.t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) returns text language plpgsql stable as $$ declare r text; begin
    select rol into r from public.t2_azolik where kompaniya_id = k and foydalanuvchi_id = a and holat = 'faol';
    if r is null then raise exception 'AZO_EMAS' using errcode = '42501'; end if; return r; end $$;
  create function public.t2_permission_allowed_v2(k bigint, a bigint, p text) returns boolean language sql stable as
    'select not exists (select 1 from public._yoq y where y.foydalanuvchi_id = a and y.ruxsat = p)';
  create function public.t2_require_permission_v2(k bigint, a bigint, p text) returns void language plpgsql stable as
    'begin if not public.t2_permission_allowed_v2(k, a, p) then raise exception ''PERMISSION_DENIED'' using errcode = ''42501''; end if; end';
`);
await db.exec(auditFkSql());
await db.exec(funksiya(await sql('20261108000000_t2_ekotizim_f1_yadro_v1'), '_t2_obyekt_doira_ok'));
const yangi = await sql(NOM);
await db.exec(yangi);
await db.exec(yangi); // qayta qo'llash xavfsiz
await db.exec(await sql(NOM + '.acceptance'));

await db.exec(`
  insert into public.t2_kompaniya values (1,'K1'),(2,'K2');
  insert into public.t2_loyiha values (1,1,'Loyiha A','faol'),(9,2,'Begona','faol');
  insert into public.t2_obyekt values (10,1,'Bino','faol',1),(11,1,'Maydon','faol',null),(90,2,'Begona obyekt','faol',9);
  insert into public.t2_shartnoma values (100,1,'faol'),(101,1,'bekor');
  insert into public.t2_azolik values (1,7,'pto'),(1,8,'usta'),(1,5,'pto'),(2,20,'boss');
  insert into public.t2_obyekt_foydalanuvchi_ruxsat values (11,8);
  insert into public._yoq values (5,'document.read');
`);

const G = 'g-00000000-0000-4000-8000-000000000001', D = 'dm-7-8';
const yoz = async (a, s, l = null, sh = null, o = null, manba = 'qolda', k = 1) =>
  (await q('select public.t2_suhbat_bog_yoz_v1($1,$2,$3,$4,$5,$6,$7) r', [a, k, s, l, sh, o, manba]))[0].r;
const royxat = async (a, idlar = [G, D], k = 1) => (await q('select public.t2_suhbat_bog_royxat_v1($1,$2,$3) r', [a, k, idlar]))[0].r.boglar;
const auditSoni = async () => (await q('select count(*)::int n from public.t2_audit_log'))[0].n;
let ok = 0; const tek = async (nom, f) => { await f(); ok++; console.log('ok', nom); };

await tek('bog‘lanmagan suhbat javobda yo‘q (nomdan taxmin yo‘q)', async () => assert.deepEqual(await royxat(7), []));
await tek('bog‘lash, o‘qish, takror yozish o‘zgartirmaydi', async () => {
  assert.deepEqual(await yoz(7, G, null, null, 10), { ok: true, ozgardi: true });
  assert.deepEqual(await yoz(7, G, null, null, 10), { ok: true, ozgardi: false });
  assert.deepEqual(await royxat(7), [{ suhbat: G, loyiha_id: null, shartnoma_id: null, obyekt_id: 10 }]);
  assert.equal(await auditSoni(), 1);
});
await tek('avtomatik bog‘lash qo‘lda qo‘yilganini bosmaydi', async () => {
  assert.equal((await yoz(7, G, 1, null, null, 'yaratishda')).ozgardi, false);
  assert.equal((await royxat(7))[0].obyekt_id, 10);
});
await tek('begona kompaniya nishoni, bekor shartnoma va ikki nishon rad', async () => {
  assert.equal((await yoz(7, D, null, null, 90)).code, 'NISHON_TOPILMADI');
  assert.equal((await yoz(7, D, 9)).code, 'NISHON_TOPILMADI');
  assert.equal((await yoz(7, D, null, 101)).code, 'NISHON_TOPILMADI');
  assert.equal((await yoz(7, D, 1, null, 10)).code, 'NISHON_BITTA');
});
await tek('a’zo emas — o‘qish ham, yozish ham rad', async () => {
  await assert.rejects(royxat(20), /AZO_EMAS/);
  await assert.rejects(yoz(20, D, null, null, 10), /AZO_EMAS/);
});
await tek('ruxsat: dala roli faqat o‘z obyektiga; shartnoma ruxsatisiz shartnoma havolasi ko‘rinmaydi', async () => {
  assert.equal((await yoz(8, D, null, null, 10)).code, 'NISHON_TOPILMADI');
  assert.deepEqual(await royxat(8), []);
  await yoz(7, D, null, 100);
  assert.deepEqual((await royxat(5)).map((b) => b.suhbat), [G]);
  await assert.rejects(yoz(5, D, null, 100), /PERMISSION_DENIED/);
});
await tek('olib tashlash va obyekt o‘chsa havola o‘chadi', async () => {
  assert.equal((await yoz(7, D)).ozgardi, true);
  assert.equal((await yoz(7, D)).ozgardi, false);
  await db.exec('delete from public.t2_obyekt where id = 10');
  assert.deepEqual(await royxat(7), []);
});
await tek('rollback jadval va funksiyalarni olib tashlaydi', async () => {
  await db.exec(await sql(NOM + '.rollback'));
  assert.equal((await q(`select count(*)::int n from pg_proc where proname like 't2_suhbat_bog_%'`))[0].n, 0);
});
console.log(`suhbat-bog-pglite: ${ok} ta tekshiruv o'tdi`);
