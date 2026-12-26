// 20270228110000 — tashuvchining o'z reysi: pglite qabul testi (sintetik ma'lumot, prodga TEGMAYDI).
// t2_yb_* jadvallari va yordamchilari ASL migratsiyalardan kesib olinadi. PGLITE_DIR=<...>/@electric-sql/pglite node supabase/tests/yuk-oz-reys-pglite.mjs
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const sql = async (f) => (await readFile(new URL('../migrations/' + f, import.meta.url), 'utf8')).replace(/\r\n/g, '\n');
const jadval = (s, nom) => { const i = s.indexOf(`create table if not exists public.${nom} (`); assert.ok(i >= 0, nom); return s.slice(i, s.indexOf('\n);', i) + 3); };
const fn = (s, nom) => { const i = s.indexOf(`function public.${nom}(`); assert.ok(i >= 0, nom); return 'create or replace ' + s.slice(i, s.indexOf('$$;', s.indexOf('$$', i) + 2) + 3); };
const q = async (t, p = []) => (await db.query(t, p)).rows;
const call = async (f, ...a) => (await q(`select public.${f}(${a.map((_, i) => '$' + (i + 1)).join(',')}) as r`, a.map((x) => (x && typeof x === 'object' ? JSON.stringify(x) : x))))[0].r;
let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };
const U = () => randomUUID();
const M = '20270228110000_t2_yuk_oz_reys_v1';

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table public.t2_foydalanuvchi(id bigint primary key, ism text, login text, holat text not null default 'faol');
  create table public.t2_kompaniya(id bigint primary key, nom text);
  create table public.t2_azolik(foydalanuvchi_id bigint, kompaniya_id bigint, rol text, holat text default 'faol');
  create table public.t2_document_registry(id bigint primary key);
  create table public.t2_tr_mashina(id bigint primary key);
  create table public.t2_obyekt(id bigint primary key);
  create table public.t2_sklad_mustaqil(id bigint primary key);
  create function public.t2_permission_allowed_v2(p_k bigint, p_a bigint, p_p text) returns boolean language sql stable as $$
    select exists (select 1 from public.t2_azolik where kompaniya_id = p_k and foydalanuvchi_id = p_a and holat = 'faol' and rol = 'boss') $$;
  create function public.t2_outbox_yoz() returns void language sql as 'select';
`);
const p1 = await sql('20261201000000_t2_yuk_birjasi_v1.sql');
for (const t of ['t2_yb_tashuvchi', 't2_yb_mashina', 't2_yb_yuk', 't2_yb_hodisa', 't2_yb_operation']) {
  await db.exec(jadval(p1, t).replace(/references public\.(t2_(?!yb_tashuvchi|yb_mashina|yb_yuk|foydalanuvchi|kompaniya|document_registry|tr_mashina)\w+)\(id\)( on delete \w+( null)?)?/g, ''));
}
for (const f of ['_t2_yb_son', '_t2_yb_matn', '_t2_yb_takror', '_t2_yb_saqla_op', '_t2_yb_hodisa', '_t2_yb_tashuvchi_ruxsat', '_t2_yb_tashuvchi_tanla']) await db.exec(fn(p1, f));
await db.exec(jadval(await sql('20261216410000_t2_logistika_yuk_p2_v1.sql'), 't2_yb_haydovchi'));
await db.exec(fn(await sql('20261216410000_t2_logistika_yuk_p2_v1.sql'), 't2_yb_p2_park_ol_v1'));
await db.exec(`
  insert into t2_foydalanuvchi values (1,'Boss A','boss.a','faol'),(2,'Haydovchi A','drv.a','faol'),(3,'Boss B','boss.b','faol'),(4,'Kuzatuvchi','kuz','faol'),(5,'Yakka','yakka','faol'),(6,'Begona','begona','faol');
  insert into t2_kompaniya values (10,'Tashuvchi A'),(20,'Firma B');
  insert into t2_azolik values (1,10,'boss','faol'),(2,10,'haydovchi','faol'),(4,10,'kuzatuvchi','faol'),(3,20,'boss','faol');
  insert into t2_yb_tashuvchi(id,foydalanuvchi_id,kompaniya_id,tur,ism) values (100,1,10,'firma','A'),(200,3,20,'firma','B'),(300,5,null,'yakka','Y');
  insert into t2_yb_mashina(id,tashuvchi_id,davlat_raqami,turi) values (1000,100,'01A001AA','samosval'),(2000,200,'01B002BB','tent');
  insert into t2_yb_yuk(id,kompaniya_id,yaratuvchi_id,nom,holat) values (1,10,1,'Qum','qoralama'),(2,20,3,'Begona yuk','qoralama'),(3,10,1,'E''londagi','elon');
`);
await db.exec(await sql(`${M}.sql`));
const acc = await q(await sql(`${M}.acceptance.sql`)); assert.ok(acc.length >= 5 && acc.every((r) => r.ok === true), JSON.stringify(acc)); ok('migratsiya va acceptance');

// Login-siz haydovchi
const soniF = async () => Number((await q('select count(*) c from t2_foydalanuvchi'))[0].c);
const oldin = await soniF();
const op = U();
let r = await call('t2_yb_haydovchi_karta_qosh_v1', 1, op, { ism: 'Vali', telefon: '+998 90 123-45-67' });
assert.equal(r.ok, true); const karta = r.haydovchi_karta_id;
assert.equal((await call('t2_yb_haydovchi_karta_qosh_v1', 1, op, { ism: 'Vali', telefon: '+998901234567' })).takror, true);
assert.equal((await call('t2_yb_haydovchi_karta_qosh_v1', 1, U(), { ism: 'Vali aka', telefon: '+998901234567' })).haydovchi_karta_id, karta);
assert.deepEqual((await q('select foydalanuvchi_id, telefon from t2_yb_haydovchi')), [{ foydalanuvchi_id: null, telefon: '+998901234567' }]);
assert.equal(await soniF(), oldin); ok('login-siz haydovchi qo‘shildi (takrorsiz, akkaunt yaratilmadi)');
assert.equal((await call('t2_yb_haydovchi_karta_qosh_v1', 1, U(), { ism: 'V', telefon: '+998901234567' })).code, 'ISM_KERAK');
assert.equal((await call('t2_yb_haydovchi_karta_qosh_v1', 1, U(), { ism: 'Vali', telefon: '12' })).code, 'TELEFON_NOTOGRI');
assert.equal((await call('t2_yb_haydovchi_karta_qosh_v1', 1, null, { ism: 'Vali', telefon: '+998901112233' })).code, 'OPERATION_ID_REQUIRED'); ok('ism/telefon/operation_id tekshiriladi');
await assert.rejects(call('t2_yb_haydovchi_karta_qosh_v1', 4, U(), { tashuvchi_id: 100, ism: 'X y', telefon: '+998901112233' }), /PERMISSION_DENIED/);
await assert.rejects(call('t2_yb_haydovchi_karta_qosh_v1', 3, U(), { tashuvchi_id: 100, ism: 'X y', telefon: '+998901112233' }), /PERMISSION_DENIED/);
await assert.rejects(call('t2_yb_haydovchi_karta_qosh_v1', 5, U(), { ism: 'X y', telefon: '+998901112233' }), /FAQAT_FIRMA/); ok('kuzatuvchi, begona firma va yakka rad');
assert.equal((await call('t2_yb_p2_park_ol_v1', 1, {})).haydovchilar.length, 0); ok('eski park ro‘yxati login-siz haydovchini ko‘rsatmaydi (ekran o‘zgarmaydi)');

// O'z reys
r = await call('t2_yb_oz_reys_saqla_v1', 1, U(), { yuk_id: 1, mashina_id: 1000, haydovchi_karta_id: karta, mijoz_ism: 'Karim MChJ', mijoz_telefon: '+998933334455' });
assert.equal(r.ok, true);
assert.deepEqual((await q('select oz_mashina_id::int m, oz_haydovchi_id::int h, mijoz_ism, holat from t2_yb_yuk where id=1'))[0], { m: 1000, h: karta, mijoz_ism: 'Karim MChJ', holat: 'qoralama' });
r = await call('t2_yb_oz_reys_saqla_v1', 1, U(), { yuk_id: 1, mijoz_telefon: '+998900000000' });
assert.equal(r.mashina_id, 1000); ok('o‘z qoralama yukiga mashina, haydovchi, mijoz; berilmagan maydon saqlanadi');
assert.equal((await call('t2_yb_oz_reys_saqla_v1', 1, U(), { yuk_id: 2, mashina_id: 1000 })).code, 'YUK_TOPILMADI');
assert.equal((await call('t2_yb_oz_reys_saqla_v1', 1, U(), { yuk_id: 1, mashina_id: 2000 })).code, 'MASHINA_FIRMANIKI_EMAS');
const kb = (await call('t2_yb_haydovchi_karta_qosh_v1', 3, U(), { ism: 'B drv', telefon: '+998907778899' })).haydovchi_karta_id;
assert.equal((await call('t2_yb_oz_reys_saqla_v1', 1, U(), { yuk_id: 1, haydovchi_karta_id: kb })).code, 'HAYDOVCHI_FIRMANIKI_EMAS');
assert.equal((await call('t2_yb_oz_reys_saqla_v1', 1, U(), { yuk_id: 3, mashina_id: 1000 })).code, 'HOLAT');
await assert.rejects(call('t2_yb_oz_reys_saqla_v1', 3, U(), { tashuvchi_id: 100, yuk_id: 1, mashina_id: 1000 }), /PERMISSION_DENIED/);
ok('begona yuk / mashina / haydovchi va qoralama bo‘lmagan yuk rad');
r = await call('t2_yb_oz_park_v1', 1, {});
assert.equal(r.haydovchilar.length, 1); assert.equal(r.haydovchilar[0].boglangan, false); assert.deepEqual(r.yuklar.map((y) => y.id), [1]); ok('o‘z park ro‘yxati faqat o‘z firmasi');

// Bog'lash
assert.equal((await call('t2_yb_haydovchi_bogla_v1', 1, U(), { haydovchi_karta_id: karta, login: 'begona' })).code, 'FIRMA_AZOSI_EMAS');
assert.equal((await call('t2_yb_haydovchi_bogla_v1', 1, U(), { haydovchi_karta_id: kb, login: 'drv.a' })).code, 'HAYDOVCHI_FIRMANIKI_EMAS');
assert.equal((await call('t2_yb_haydovchi_bogla_v1', 1, U(), { haydovchi_karta_id: karta, login: 'DRV.A' })).haydovchi_id, 2);
assert.equal((await call('t2_yb_haydovchi_bogla_v1', 1, U(), { haydovchi_karta_id: karta, login: 'drv.a' })).code, 'ALLAQACHON_BOGLANGAN');
assert.equal((await call('t2_yb_p2_park_ol_v1', 1, {})).haydovchilar.length, 1); ok('kartochka keyin akkauntga bog‘lanadi');

// E'lon qilinsa biriktiruv tozalanadi, mijoz qoladi
await db.exec(`update t2_yb_yuk set holat = 'elon' where id = 1`);
assert.deepEqual((await q('select oz_mashina_id m, oz_haydovchi_id h, mijoz_ism from t2_yb_yuk where id=1'))[0], { m: null, h: null, mijoz_ism: 'Karim MChJ' }); ok('e’londa o‘z-reys biriktiruvi tozalanadi');

await db.exec(`insert into t2_yb_haydovchi(tashuvchi_id, ism, telefon) values (100, 'Qoldiq', '+998901010101')`);
await db.exec(await sql(`${M}.rollback.sql`));
assert.equal(Number((await q(`select count(*) c from information_schema.columns where table_name = 't2_yb_yuk' and column_name like 'mijoz%'`))[0].c), 0);
await assert.rejects(q('insert into t2_yb_haydovchi(tashuvchi_id) values (100)')); ok('rollback');
console.log(`YUK_OZ_REYS_PGLITE_PASS checks=${n}`);
