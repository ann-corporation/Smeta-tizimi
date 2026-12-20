// 20270212010000_t2_esf_kod_xotira_v1 uchun lokal sintetik test (real ma'lumot yo'q, prodga ulanmaydi).
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/esf-kod-xotira-pglite.mjs
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const runtime = process.env.PGLITE_DIR;
const { PGlite } = await import(runtime ? pathToFileURL(resolve(runtime, 'dist/index.js')).href : '@electric-sql/pglite');
const db = new PGlite();
const nom = '20270212010000_t2_esf_kod_xotira_v1';
const m = (n) => readFile(new URL(`../migrations/${n}`, import.meta.url), 'utf8');
let checks = 0;
const OL = async (a, k, nomlar) => (await db.query('select public.t2_esf_kod_ol_v1($1,$2,$3) r', [a, k, nomlar])).rows[0].r;
const YOZ = async (a, k, q, op) => (await db.query('select public.t2_esf_kod_saqla_v1($1,$2,$3::jsonb,$4) r', [a, k, JSON.stringify(q), op])).rows[0].r;

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table t2_kompaniya(id bigint primary key, nom text);
  create table t2_azolik(foydalanuvchi_id bigint, kompaniya_id bigint, rol text, holat text default 'faol');
  create table t2_audit(id bigint generated always as identity primary key, kompaniya_id bigint, amal text, tafsilot text);
  create function t2_audit_yoz(k bigint, amal text, modul text, o bigint, t text, kim text, ip text) returns void language sql as $$insert into t2_audit(kompaniya_id, amal, tafsilot) values (k, amal, t)$$;
  create function t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) returns text language plpgsql as $$declare r text; begin
    select rol into r from t2_azolik z where z.kompaniya_id = k and z.foydalanuvchi_id = a and z.holat = 'faol';
    if r is null then raise exception 'COMPANY_ACCESS_DENIED' using errcode = '42501'; end if; return r; end$$;
  insert into t2_kompaniya values (1,'A'),(2,'B');
  insert into t2_azolik values (10,1,'bugalter'),(11,1,'pto'),(12,2,'boss');
`);
await db.exec(await m(`${nom}.sql`));
await db.exec(await m(`${nom}.acceptance.sql`)); checks++;

// ruxsat
assert.equal((await OL(11, 1, ['x'])).code, 'ESF_DENIED'); checks++;
assert.equal((await YOZ(11, 1, [{ nom: 'x', ikpu: '1' }], 'op0')).code, 'ESF_DENIED'); checks++;
await assert.rejects(OL(12, 1, ['x']), /ACCESS|42501/); checks++;

// yozish: bo'sh qator, bo'sh kodli qator tashlanadi; boshqa nom bo'shliq/registr bilan bitta kalit
let r = await YOZ(10, 1, [{ nom: 'Цемент М400', ikpu: '02523001001000000', birlik_kodi: '1234' }, { nom: '  ', ikpu: '5' }, { nom: 'Песок', ikpu: '', birlik_kodi: '' }], 'op1');
assert.equal(r.ok, true); assert.equal(r.soni, 1); checks += 2;
r = await OL(10, 1, ['цемент   м400', 'Песок', 'Цемент М400']);
assert.equal(r.kodlar.length, 2); checks++;   // ikki xil yozilgan nom bir xil kalit — ikkalasiga ham javob
assert.ok(r.kodlar.every((x) => x.ikpu === '02523001001000000' && x.birlik_kodi === '1234')); checks++;
// boshqa kompaniya ko'rmaydi
assert.equal((await OL(12, 2, ['Цемент М400'])).kodlar.length, 0); checks++;

// qisman yangilash: bo'sh maydon eskisini o'chirmaydi; idempotent operation_id
r = await YOZ(10, 1, [{ nom: 'цемент м400', ikpu: '', birlik_kodi: '5678' }], 'op2');
assert.equal(r.ok, true);
r = await OL(10, 1, ['Цемент М400']);
assert.equal(r.kodlar[0].ikpu, '02523001001000000'); assert.equal(r.kodlar[0].birlik_kodi, '5678'); checks += 2;
await YOZ(10, 1, [{ nom: 'цемент м400', ikpu: '999', birlik_kodi: '5678' }], 'op2');   // takror: o'zgarmaydi
assert.equal((await OL(10, 1, ['Цемент М400'])).kodlar[0].ikpu, '02523001001000000'); checks++;
assert.equal((await YOZ(10, 1, [{ nom: 'a', ikpu: '1' }], null)).code, 'OPERATION_ID_REQUIRED'); checks++;
assert.equal((await db.query('select count(*)::int c from t2_audit')).rows[0].c, 3); checks++;

console.log(`esf-kod-xotira-pglite: ${checks} tekshiruv OK`);
