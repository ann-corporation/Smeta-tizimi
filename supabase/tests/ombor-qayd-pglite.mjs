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

// rollback: yozuv bor - jadval qoladi, funksiyalar olinadi
await db.exec(await sql(mig + '.rollback.sql'));
assert.equal((await q("select to_regclass('public.t2_ombor_qayd') is not null as bor"))[0].bor, true);
assert.equal((await q("select count(*) n from pg_proc where proname like 't2_ombor_qayd%'"))[0].n, 0);
await db.exec('delete from public.t2_ombor_qayd');
await db.exec(await sql(mig + '.rollback.sql'));
assert.equal((await q("select to_regclass('public.t2_ombor_qayd') is null as yoq"))[0].yoq, true);
console.log('ombor-qayd-pglite: OK');
