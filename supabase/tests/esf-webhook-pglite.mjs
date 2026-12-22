// 20270212011400_t2_esf_webhook_v1 uchun lokal sintetik test (real ma'lumot yo'q, prodga ulanmaydi).
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/esf-webhook-pglite.mjs
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const runtime = process.env.PGLITE_DIR;
const { PGlite } = await import(runtime ? pathToFileURL(resolve(runtime, 'dist/index.js')).href : '@electric-sql/pglite');
const db = new PGlite();
const nom = '20270212011400_t2_esf_webhook_v1';
const m = (n) => readFile(new URL(`../migrations/${n}`, import.meta.url), 'utf8');
let checks = 0;
const SHA_A = 'a'.repeat(64), SHA_B = 'b'.repeat(64);
const Q = async (pr, h, t, holat, sha) => (await db.query('select public.t2_esf_webhook_qabul_v1($1,$2,$3,$4,$5) r', [pr, h, t, holat, sha])).rows[0].r;
const holat = async (id) => (await db.query('select esf_holat from t2_forma3 where id=$1', [id])).rows[0].esf_holat;

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table t2_forma3(id bigint primary key, kompaniya_id bigint, holat text, esf_holat text, esf_tashqi_id text, esf_yangilandi timestamptz);
  create table t2_audit(id bigint generated always as identity primary key, kompaniya_id bigint, amal text, tafsilot text);
  create function t2_audit_yoz(k bigint, amal text, modul text, o bigint, t text, kim text, ip text) returns void language sql as $$insert into t2_audit(kompaniya_id, amal, tafsilot) values (k, amal, t)$$;
  insert into t2_forma3 values (1, 7, 'qoralama', 'tayyor', 'DX-1', null), (2, 7, 'bekor', 'tayyor', 'DX-2', null), (3, 8, 'qoralama', 'tayyor', 'DX-2', null),
                               (4, 7, 'qoralama', null, 'DX-K', null), (5, 8, 'qoralama', null, 'DX-K', null);
`);
await db.exec(await m(`${nom}.sql`));
await db.exec(await m(`${nom}.acceptance.sql`)); checks++;

// parametrlar
assert.equal((await Q('Didox!', 'h1', 'DX-1', 'qabul', SHA_A)).code, 'PARAMS'); checks++;
assert.equal((await Q('didox', 'h1', 'DX-1', 'imzolandi', SHA_A)).code, 'PARAMS'); checks++;
assert.equal((await Q('didox', 'h1', 'DX-1', 'qabul', 'xyz')).code, 'PARAMS'); checks++;

// birinchi hodisa: bog'lanadi va yangilanadi
let r = await Q('didox', 'h1', 'DX-1', 'yuborildi', SHA_A);
assert.deepEqual(r, { ok: true, takror: false, natija: 'yangilandi' }); checks++;
assert.equal(await holat(1), 'yuborildi'); checks++;
// takror: hech narsa o'zgarmaydi
r = await Q('didox', 'h1', 'DX-1', 'yuborildi', SHA_A);
assert.equal(r.takror, true); assert.equal(r.natija, 'yangilandi'); checks += 2;
assert.equal((await db.query('select count(*)::int c from t2_esf_hodisa')).rows[0].c, 1); checks++;
// bir xil id, boshqa tana — ziddiyat
assert.equal((await Q('didox', 'h1', 'DX-1', 'qabul', SHA_B)).code, 'HODISA_ZIDDIYAT'); checks++;
assert.equal(await holat(1), 'yuborildi'); checks++;
// boshqa provayderda shu id — alohida hodisa
assert.equal((await Q('soliq', 'h1', 'DX-1', 'qabul', SHA_B)).natija, 'yangilandi'); checks++;
assert.equal(await holat(1), 'qabul'); checks++;
// yakuniy holat kech «yuborildi» bilan pastga tushmaydi
assert.equal((await Q('didox', 'h2', 'DX-1', 'yuborildi', SHA_A)).natija, 'ozgarmadi'); checks++;
assert.equal(await holat(1), 'qabul'); checks++;
// bekor qilingan Forma 3 hisobga olinmaydi: DX-2 faqat 3-qatorga bog'lanadi
assert.equal((await Q('didox', 'h3', 'DX-2', 'rad', SHA_A)).natija, 'yangilandi'); checks++;
assert.equal(await holat(2), 'tayyor'); assert.equal(await holat(3), 'rad'); checks += 2;
// topilmadi / bir nechta mos — hech narsa o'zgarmaydi
assert.equal((await Q('didox', 'h4', 'YOQ', 'qabul', SHA_A)).natija, 'topilmadi'); checks++;
assert.equal((await Q('didox', 'h5', 'DX-K', 'qabul', SHA_A)).natija, 'kop_mos'); checks++;
assert.equal(await holat(4), null); assert.equal(await holat(5), null); checks += 2;
// audit faqat haqiqiy o'zgarishda
assert.equal((await db.query('select count(*)::int c from t2_audit')).rows[0].c, 3); checks++;
const bog = (await db.query("select forma3_id, kompaniya_id from t2_esf_hodisa where hodisa_id='h3'")).rows[0];
assert.equal(Number(bog.forma3_id), 3); assert.equal(Number(bog.kompaniya_id), 8); checks += 2;

// rollback toza
await db.exec(await m(`${nom}.rollback.sql`));
assert.equal((await db.query("select to_regclass('public.t2_esf_hodisa') r")).rows[0].r, null); checks++;
assert.equal(await holat(1), 'qabul'); checks++;

console.log(`esf-webhook-pglite: ${checks} tekshiruv OK`);
