// 20270301170000: sanoq / perasxod qaydlari - tenant, ruxsat, idempotentlik, rollback. Sintetik pglite (prod emas).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { AUDIT_FK_MIGRATSIYA, auditFkSql } from './lib/audit-fk.mjs';

const dir = process.env.PGLITE_DIR;
const { PGlite } = await import(dir ? pathToFileURL(dir + '/dist/index.js').href : '@electric-sql/pglite');
const sql = (p) => readFile(new URL(p, import.meta.url), 'utf8');
const db = new PGlite();
const q = async (s, p) => (await db.query(s, p)).rows;

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table public.t2_kompaniya(id bigint primary key);
  insert into public.t2_kompaniya values (1), (2);
  create table public.t2_sklad_harakat(id bigint primary key, kompaniya_id bigint, c11_sklad_id bigint, operatsiya text, obyomi numeric, izoh text, holat text default 'faol', manba text default 'ombor_tez_v1', c11_juft_id bigint, c11_storno_of_id bigint);
  create table public.t2_erp_taminot(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, status text, requested_qty numeric, delivered_qty numeric, version int default 1);
  create table public.t2_procurement_request_operation(kompaniya_id bigint, operation_id uuid, request_id bigint, action text, result_version int, primary key (kompaniya_id, operation_id));
  create function public.t2_ombor_kirish_v1(a bigint, k bigint, s bigint, yoz boolean) returns text language sql as
    $$ select case when a = 10 and k = 1 and s = 9 then 'OK' when a = 11 and k = 1 and s = 9 and not yoz then 'OK' else 'PERMISSION_DENIED' end $$;
`);
await db.exec(auditFkSql());
await db.exec('insert into public.t2_obyekt(id, kompaniya_id) values (8, 1), (80, 2)');
await db.exec(await sql(AUDIT_FK_MIGRATSIYA + '.sql'));
const mig = '../migrations/20270301170000_t2_ombor_qayd_v1';
await db.exec(await sql(mig + '.sql'));
await db.exec(await sql(mig + '.sql')); // qayta qo'llash xavfsiz
for (const r of await q((await sql(mig + '.acceptance.sql')))) assert.equal(r.ok, true, r.tekshiruv);

const U = (i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
const yoz = async (actor, tur, obyekt, malumot, op, sana = '2026-12-26') =>
  (await q('select public.t2_ombor_qayd_yoz_v1($1,1,9,$2,$3,$4,$5,$6) as r', [actor, tur, obyekt, sana, malumot, op]))[0].r;
const oxirgi = async (actor, tur, obyekt) => (await q('select public.t2_ombor_qayd_oxirgi_v1($1,1,9,$2,$3) as r', [actor, tur, obyekt]))[0].r;

assert.equal((await oxirgi(10, 'sanoq', null)).qayd, null);
const a = await yoz(10, 'sanoq', null, { sanaldi: { 'sement|t': '4' } }, U(1));
assert.equal(a.ok, true); assert.equal(a.takror, false);
assert.deepEqual(await yoz(10, 'sanoq', null, { sanaldi: { 'sement|t': '4' } }, U(1)), { ok: true, id: a.id, takror: true });
assert.equal((await yoz(10, 'sanoq', null, { sanaldi: { 'sement|t': '5' } }, U(1))).code, 'OPERATION_ID_CONFLICT');
assert.equal((await yoz(11, 'sanoq', null, {}, U(2))).code, 'PERMISSION_DENIED'); // faqat o'qish
assert.equal((await yoz(12, 'sanoq', null, {}, U(2))).code, 'PERMISSION_DENIED');
assert.equal((await yoz(10, 'boshqa', null, {}, U(3))).code, 'INVALID_INPUT');
assert.equal((await yoz(10, 'perasxod', null, {}, U(3))).code, 'INVALID_INPUT');
assert.equal((await yoz(10, 'perasxod', 80, {}, U(3))).code, 'OBYEKT_BEGONA');
assert.equal((await yoz(10, 'sanoq', null, {}, null)).code, 'OPERATION_ID_REQUIRED');
assert.equal((await yoz(10, 'sanoq', null, {}, U(4), '2999-01-01')).code, 'DATE_IN_FUTURE');
assert.equal((await yoz(10, 'perasxod', 8, { izoh: { x: 'chiqindi' } }, U(5))).ok, true);
assert.deepEqual((await oxirgi(11, 'perasxod', 8)).qayd.malumot, { izoh: { x: 'chiqindi' } });
assert.deepEqual((await oxirgi(11, 'sanoq', null)).qayd.malumot, { sanaldi: { 'sement|t': '4' } });
assert.equal(Number((await q('select count(*) n from public.t2_audit_log'))[0].n), 2);

// storno -> zayavka holati qaytadi: faqat bekor qilingan va shu zayavkaga belgilangan kirim, bir marta
await db.exec(`insert into public.t2_erp_taminot values (5, 1, 8, 'delivered', 10, 10, 3);
  insert into public.t2_sklad_harakat(id, kompaniya_id, c11_sklad_id, operatsiya, obyomi, izoh) values
  (1, 1, 9, 'prixod', 6, 'заявка №5'), (2, 1, 9, 'prixod', 6, 'Накладная № 2; заявка №5'), (3, 1, 9, 'prixod', 1, 'заявка №55')`);
const qaytar = async (actor, h) => (await q('select public.t2_ombor_zayavka_qaytar_v1($1,1,9,$2,5) as r', [actor, h]))[0].r;
assert.equal((await qaytar(10, 2)).code, 'KIRIM_BEKOR_EMAS');
await db.exec(`insert into public.t2_sklad_harakat(id, kompaniya_id, c11_sklad_id, operatsiya, obyomi, manba, c11_juft_id) values (4, 1, 9, 'prixod', -6, 'ombor_tuzat_storno_v1', 2), (5, 1, 9, 'prixod', -1, 'ombor_tuzat_storno_v1', 3)`);
assert.equal((await qaytar(11, 2)).code, 'PERMISSION_DENIED');
assert.equal((await qaytar(10, 3)).code, 'ZAYAVKA_BOGLANMAGAN');
assert.deepEqual(await qaytar(10, 2), { ok: true, status: 'partially_delivered', delivered_qty: 6, takror: false });
assert.equal((await qaytar(10, 2)).takror, true);
await db.exec(`insert into public.t2_sklad_harakat(id, kompaniya_id, c11_sklad_id, operatsiya, obyomi, manba, c11_juft_id) values (6, 1, 9, 'prixod', -6, 'ombor_tuzat_storno_v1', 1)`);
assert.deepEqual(await qaytar(10, 1), { ok: true, status: 'ordered', delivered_qty: 0, takror: false });

// rollback: yozuv bor - jadval qoladi, funksiyalar olinadi
await db.exec(await sql(mig + '.rollback.sql'));
assert.equal((await q("select to_regclass('public.t2_ombor_qayd') is not null as bor"))[0].bor, true);
assert.equal((await q("select count(*) n from pg_proc where proname like 't2_ombor_%_v1' and proname <> 't2_ombor_kirish_v1'"))[0].n, 0);
await db.exec('delete from public.t2_ombor_qayd');
await db.exec(await sql(mig + '.rollback.sql'));
assert.equal((await q("select to_regclass('public.t2_ombor_qayd') is null as yoq"))[0].yoq, true);
console.log('ombor-qayd-pglite: OK');
