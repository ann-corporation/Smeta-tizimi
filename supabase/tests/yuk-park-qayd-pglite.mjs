// 20270302100000 — park qaydi va reys qaydi: pglite qabul testi (sintetik ma'lumot, prodga TEGMAYDI).
// PGLITE_DIR=<...>/@electric-sql/pglite node supabase/tests/yuk-park-qayd-pglite.mjs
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
const M = '20270302100000_t2_yuk_park_qayd_v1';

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
`);
const p1 = await sql('20261201000000_t2_yuk_birjasi_v1.sql');
for (const t of ['t2_yb_tashuvchi', 't2_yb_mashina', 't2_yb_yuk', 't2_yb_bron', 't2_yb_baho', 't2_yb_hodisa', 't2_yb_operation']) {
  await db.exec(jadval(p1, t).replace(/references public\.(t2_(?!yb_tashuvchi|yb_mashina|yb_yuk|yb_bron|foydalanuvchi|kompaniya|document_registry|tr_mashina)\w+)\(id\)( on delete \w+( null)?)?/g, ''));
}
for (const f of ['_t2_yb_son', '_t2_yb_matn', '_t2_yb_sana', '_t2_yb_takror', '_t2_yb_saqla_op', '_t2_yb_hodisa', '_t2_yb_tashuvchi_ruxsat', '_t2_yb_tashuvchi_tanla']) await db.exec(fn(p1, f));
const p2 = await sql('20261216410000_t2_logistika_yuk_p2_v1.sql');
await db.exec(jadval(p2, 't2_yb_haydovchi'));
await db.exec('alter table public.t2_yb_bron alter column taklif_id drop not null; alter table public.t2_yb_bron add column if not exists haydovchi_id bigint; alter table public.t2_yb_bron add column if not exists qadam text not null default \'bron\';');
const hz = await sql('20270212013400_t2_yuk_bitim_hujjat_v1.sql');
await db.exec(jadval(hz, 't2_yb_haydovchi_hujjat'));
await db.exec(fn(hz, '_t2_yb_reys_rol_v1'));
const oz = await sql('20270228110000_t2_yuk_oz_reys_v1.sql');
await db.exec(oz);
await db.exec(`
  insert into t2_foydalanuvchi values (1,'Boss A','boss.a','faol'),(2,'Haydovchi A','drv.a','faol'),(3,'Boss B','boss.b','faol'),(7,'Ega','ega','faol'),(6,'Begona','begona','faol');
  insert into t2_kompaniya values (10,'Tashuvchi A'),(20,'Firma B'),(30,'Yuk egasi');
  insert into t2_azolik values (1,10,'boss','faol'),(2,10,'haydovchi','faol'),(3,20,'boss','faol'),(7,30,'boss','faol');
  insert into t2_yb_tashuvchi(id,foydalanuvchi_id,kompaniya_id,tur,ism) values (100,1,10,'firma','A'),(200,3,20,'firma','B');
  insert into t2_yb_mashina(id,tashuvchi_id,davlat_raqami,turi) values (1000,100,'01A001AA','samosval'),(1001,100,'01A002AA','tent'),(2000,200,'01B002BB','tent');
  insert into t2_yb_haydovchi(id,tashuvchi_id,foydalanuvchi_id,ism,telefon) values (1,100,2,null,null),(2,100,null,'Vali','+998901234567');
  insert into t2_yb_yuk(id,kompaniya_id,yaratuvchi_id,nom,holat) values (1,30,7,'Qum','bron');
  insert into t2_yb_bron(id,yuk_id,tashuvchi_id,mashina_id,narx_qqs_siz,qqs_foiz,tolov_shakli,qabul_kod,holat,haydovchi_id,qadam) values (50,1,100,1000,100,0,'naqd','1234','bron',2,'keldi');
  insert into t2_yb_baho(bron_id,kimdan_turi,kimdan_id,ball) values (50,'ega',7,4);
`);
await db.exec(await sql(`${M}.sql`));
const acc = await q(await sql(`${M}.acceptance.sql`)); assert.ok(acc.length >= 4 && acc.every((r) => r.ok === true), JSON.stringify(acc)); ok('migratsiya va acceptance');

// Haydovchi kartochkasi
assert.equal((await call('t2_yb_park_haydovchi_v1', 1, U(), { haydovchi_karta_id: 2, mashina_id: 1000, guvohnoma_raqam: 'AB 1234567', guvohnoma_muddat: '2027-05-01' })).ok, true);
assert.equal((await call('t2_yb_park_haydovchi_v1', 1, U(), { haydovchi_karta_id: 1, mashina_id: 1000, guvohnoma_raqam: 'CD 7654321' })).ok, true);
assert.deepEqual(await q('select id::int i, mashina_id::int m from t2_yb_haydovchi order by id'), [{ i: 1, m: 1000 }, { i: 2, m: null }]); ok('mashina bitta haydovchida');
assert.deepEqual(await q('select foydalanuvchi_id::int f, guvohnoma_raqam from t2_yb_haydovchi_hujjat'), [{ f: 2, guvohnoma_raqam: 'CD 7654321' }]); ok('boglangan haydovchi raqami TTN manbasiga yoziladi');
await call('t2_yb_park_haydovchi_v1', 1, U(), { haydovchi_karta_id: 2, dam: true });
assert.deepEqual((await q('select dam, guvohnoma_raqam from t2_yb_haydovchi where id=2'))[0], { dam: true, guvohnoma_raqam: 'AB 1234567' }); ok('berilmagan maydon saqlanadi');
assert.equal((await call('t2_yb_park_haydovchi_v1', 1, U(), { haydovchi_karta_id: 1, mashina_id: 2000 })).code, 'MASHINA_FIRMANIKI_EMAS');
await assert.rejects(call('t2_yb_park_haydovchi_v1', 3, U(), { tashuvchi_id: 100, haydovchi_karta_id: 1, dam: true }), /PERMISSION_DENIED/); ok('begona mashina va begona firma rad');

// Hujjat muddati
assert.equal((await call('t2_yb_park_mashina_hujjat_v1', 1, U(), { mashina_id: 1000, turi: 'sugurta', muddat: '2027-01-15' })).ok, true);
assert.equal((await call('t2_yb_park_mashina_hujjat_v1', 1, U(), { mashina_id: 1000, turi: 'soliq', muddat: '2027-01-15' })).code, 'HUJJAT_TURI_NOTOGRI');
assert.equal((await call('t2_yb_park_mashina_hujjat_v1', 1, U(), { mashina_id: 2000, turi: 'sugurta', muddat: '2027-01-15' })).code, 'MASHINA_FIRMANIKI_EMAS');
let p = await call('t2_yb_park_qayd_ol_v1', 1, {});
assert.equal(p.hujjatlar.length, 1); assert.equal(p.haydovchilar.length, 2);
const h1 = p.haydovchilar.find((h) => h.haydovchi_karta_id === 1);
assert.equal(Number(h1.reyting), 4); assert.equal(h1.reyting_soni, 1); assert.equal(h1.guvohnoma_raqam, 'CD 7654321');
assert.equal(p.haydovchilar.find((h) => h.haydovchi_karta_id === 2).reyting, null); ok('park o‘qish: hujjat, guvohnoma, haydovchi bahosi (yo‘q = null)');
await call('t2_yb_park_mashina_hujjat_v1', 1, U(), { mashina_id: 1000, turi: 'sugurta', muddat: null });
assert.equal((await call('t2_yb_park_qayd_ol_v1', 1, {})).hujjatlar.length, 0); ok('muddat null — o‘chiriladi');

// Reys qaydi
const op = U();
assert.equal((await call('t2_yb_reys_qayd_v1', 2, op, { bron_id: 50, yuklangan_t: 9.5 })).ok, true);
assert.equal((await call('t2_yb_reys_qayd_v1', 2, op, { bron_id: 50, yuklangan_t: 9.5 })).takror, true);
assert.equal((await call('t2_yb_reys_qayd_v1', 2, U(), { bron_id: 50, tushirishga_keldi: true })).code, 'QADAM_TARTIB');
assert.equal((await call('t2_yb_reys_qayd_v1', 2, U(), { bron_id: 50, yuklangan_t: -1 })).code, 'MIQDOR_NOTOGRI');
assert.equal((await call('t2_yb_reys_qayd_v1', 6, U(), { bron_id: 50, yuklangan_t: 1 })).code, 'BRON_TOPILMADI');
await db.exec(`update t2_yb_bron set qadam = 'yolda' where id = 50`);
assert.equal((await call('t2_yb_reys_qayd_v1', 1, U(), { bron_id: 50, tushirishga_keldi: true })).ok, true);
assert.equal((await call('t2_yb_reys_qayd_v1', 2, U(), { bron_id: 50, yuklangan_t: 1 })).code, 'QADAM_TARTIB');
const r = await call('t2_yb_reys_qayd_ol_v1', 7, 50);
assert.equal(Number(r.yuklangan_t), 9.5); assert.ok(r.tushirishga_keldi); assert.equal(r.yuklangan_m3, null);
assert.equal((await call('t2_yb_reys_qayd_ol_v1', 6, 50)).code, 'BRON_TOPILMADI'); ok('reys qaydi: tartib, takror, ruxsat, egasi o‘qiydi');

await db.exec(await sql(`${M}.rollback.sql`));
assert.equal(Number((await q(`select count(*) c from information_schema.tables where table_name in ('t2_yb_mashina_hujjat','t2_yb_reys_qayd')`))[0].c), 0); ok('rollback');
console.log(`YUK_PARK_QAYD_PGLITE_PASS checks=${n}`);
