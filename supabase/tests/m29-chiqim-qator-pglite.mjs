// Material izi 1-bosqich: M-29 chiqimi -> smeta qatori (20270212009100). FAQAT sintetik pglite; prod DB ga tegilmaydi.
// Haqiqiy t2_m29_chiqim_v1 (v1) + yangi migratsiya yuklanadi; tashqi jadvallar — minimal stub.
// Ishga tushirish: npm i --prefix "$TMP/m29" @electric-sql/pglite && PGLITE_DIR="$TMP/m29/node_modules/@electric-sql/pglite" node supabase/tests/m29-chiqim-qator-pglite.mjs
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const sql = (f) => readFile(new URL(f, import.meta.url), 'utf8');
const V1 = '20261106680000_t2_m29_chiqim_v1';
const V2 = '20270212009100_t2_m29_chiqim_qator_v1';

const STUB = `
do $r$ begin create role anon; exception when duplicate_object then null; end $r$;
do $r$ begin create role authenticated; exception when duplicate_object then null; end $r$;
do $r$ begin create role service_role; exception when duplicate_object then null; end $r$;
create table public.t2_kompaniya(id bigint generated always as identity primary key, nom text);
create table public.t2_obyekt(id bigint generated always as identity primary key, nom text, kompaniya_id bigint not null);
create table public.t2_qator(id bigint generated always as identity primary key, obyekt_id bigint, kompaniya_id bigint, ota_id bigint,
  tur text, kod text, nom text, birlik text, hajm numeric, norma numeric, versiya_holat text default 'faol');
create table public.t2_akt_qator(id bigint generated always as identity primary key);
create table public.t2_sklad_harakat(id bigint generated always as identity primary key, kompaniya_id bigint not null, obyekt_id bigint,
  operatsiya text not null, turi text default 'mat', sana date not null, nomi text not null, birligi text, obyomi numeric not null,
  izoh text, manba text, holat text default 'faol', kim text);
create table public.t2_sklad_qoldiq(id bigint generated always as identity primary key, kompaniya_id bigint, obyekt_id bigint, turi text,
  nomi text, birligi text, qoldiq numeric default 0, versiya int default 0, oxirgi_harakat timestamptz, unique (obyekt_id, nomi));
create table public.t2_azolik_stub(kompaniya_id bigint, actor_id bigint);
create table public.t2_audit_stub(amal text, izoh text);
create function public.t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) returns void language plpgsql as $f$
begin if not exists (select 1 from public.t2_azolik_stub where kompaniya_id = k and actor_id = a) then raise exception 'NOT_MEMBER'; end if; end $f$;
create function public.t2_require_permission_v2(k bigint, a bigint, p text) returns void language sql as 'select';
create function public.t2_audit_yoz(k bigint, a text, b text, c bigint, d text, e text, f text) returns void language sql
  as $f$ insert into public.t2_audit_stub values (a, d) $f$;
`;

async function nuevo() {
  const db = new PGlite();
  await db.exec(STUB);
  await db.exec(await sql(`../migrations/${V1}.sql`));
  await db.exec(await sql(`../migrations/${V2}.sql`));
  await db.exec(`
    insert into public.t2_kompaniya(nom) values ('A'), ('B');
    insert into public.t2_obyekt(nom, kompaniya_id) values ('O1', 1), ('O2', 1), ('OB', 2);
    insert into public.t2_azolik_stub values (1, 10), (2, 20);
    -- O1 smetasi: ikki ish (bl) va ularning resurslari.
    insert into public.t2_qator(obyekt_id, kompaniya_id, ota_id, tur, kod, nom, birlik) values
      (1, 1, null, 'bl', 'E06-001', 'Rigel betoni', 'm3'),            -- 1
      (1, 1, 1, 'mat', 'C101', 'Beton B25', 'm3'),                    -- 2
      (1, 1, 1, 'mat', 'C201', 'Mix 4 mm', 'kg'),                     -- 3 (rigel opalubkasi)
      (1, 1, null, 'bl', 'E06-002', 'Kolonna opalubkasi', 'm2'),      -- 4
      (1, 1, 4, 'mat', 'C201', 'Mix 4 mm', 'kg'),                     -- 5
      (2, 1, null, 'mat', 'C101', 'Beton B25', 'm3'),                 -- 6 (boshqa obyekt)
      (1, 1, null, 'rz', null, 'Bo''lim', null);                      -- 7 (bo'lim)
    insert into public.t2_sklad_harakat(kompaniya_id, obyekt_id, operatsiya, sana, nomi, birligi, obyomi, manba) values
      (1, 1, 'prixod', '2026-12-01', 'Beton B25', 'm3', 100, 'test'), (1, 1, 'prixod', '2026-12-01', 'Mix 4 mm', 'kg', 50, 'test');
    insert into public.t2_sklad_qoldiq(kompaniya_id, obyekt_id, turi, nomi, birligi, qoldiq) values (1, 1, 'mat', 'Beton B25', 'm3', 100), (1, 1, 'mat', 'Mix 4 mm', 'kg', 50);
  `);
  return db;
}
const q = async (db, text, params = []) => (await db.query(text, params)).rows;
const BAJAR = `select public.t2_m29_bajar_v2(10, 1, $1, $2, $3::jsonb, $4::uuid) as r`;
const bajar = async (db, obyekt, davr, qatorlar, op = randomUUID()) => (await q(db, BAJAR, [obyekt, davr, qatorlar, op]))[0].r;
const izi = async (db, davr = null) => (await q(db, `select public.t2_m29_chiqim_izi_v1(10, 1, 1, $1) as r`, [davr]))[0].r;
const bog = (db) => q(db, `select h.nomi, c.qator_id, c.ish_qator_id, c.miqdor::float8 as miqdor, c.usul
  from public.t2_m29_chiqim_qator c join public.t2_sklad_harakat h on h.id = c.sklad_harakat_id order by h.nomi, c.qator_id`);
const qoldiq = async (db) => Object.fromEntries((await q(db, `select nomi, qoldiq::float8 as q from public.t2_sklad_qoldiq where obyekt_id = 1`)).map((x) => [x.nomi, x.q]));

let ok = 0;
async function sinov(nom, fn) { const db = await nuevo(); try { await fn(db); ok++; console.log('OK ', nom); } finally { await db.close?.(); } }

await sinov('yagona qator: butun chiqim shu qatorga (taxmin emas), ish server tomonidan ota_id dan', async (db) => {
  const r = await bajar(db, 1, '2026-12', [{ nomi: 'Beton B25', birligi: 'm3', miqdor: 12.5, qatorlar: [{ qator_id: 2 }] }]);
  assert.equal(r.ok, true); assert.equal(r.bog_soni, 1); assert.equal(r.taqsimlanmagan_soni, 0);
  assert.deepEqual(await bog(db), [{ nomi: 'Beton B25', qator_id: 2, ish_qator_id: 1, miqdor: 12.5, usul: 'yagona_qator' }]);
  assert.equal((await qoldiq(db))['Beton B25'], 87.5);
});

await sinov('bir nechta qator, miqdorsiz: bog\'lanish bor, miqdor NULL (NULL != 0), taqsim o\'ylab topilmaydi', async (db) => {
  const r = await bajar(db, 1, '2026-12', [{ nomi: 'Mix 4 mm', birligi: 'kg', miqdor: 3, qatorlar: [{ qator_id: 3 }, { qator_id: 5 }] }]);
  assert.equal(r.ok, true); assert.equal(r.taqsimlanmagan_soni, 2);
  assert.deepEqual(await bog(db), [
    { nomi: 'Mix 4 mm', qator_id: 3, ish_qator_id: 1, miqdor: null, usul: 'taqsimlanmagan' },
    { nomi: 'Mix 4 mm', qator_id: 5, ish_qator_id: 4, miqdor: null, usul: 'taqsimlanmagan' }]);
  const z = await izi(db, '2026-12');
  assert.equal(z.ok, true); assert.equal(z.jami.chiqim_soni, 1); assert.equal(z.jami.taqsimlanmagan, 1); assert.equal(z.jami.boglangan, 1);
  assert.equal(z.chiqimlar[0].qatorlar[0].ish_nom, 'Rigel betoni');
});

await sinov('qo\'lda taqsim: yig\'indi chiqimga aynan teng — rigel 2 kg, kolonna 1 kg', async (db) => {
  const r = await bajar(db, 1, '2026-12', [{ nomi: 'Mix 4 mm', birligi: 'kg', miqdor: 3, qatorlar: [{ qator_id: 3, miqdor: 2 }, { qator_id: 5, miqdor: 1 }] }]);
  assert.equal(r.ok, true);
  assert.deepEqual((await bog(db)).map((x) => [x.qator_id, x.miqdor, x.usul]), [[3, 2, 'qolda'], [5, 1, 'qolda']]);
});

await sinov('xatolar v1 dan OLDIN: ombor o\'zgarmaydi, hujjat yaratilmaydi', async (db) => {
  const xato = async (qatorlar, code) => {
    const r = await bajar(db, 1, '2026-12', qatorlar);
    assert.equal(r.ok, false); assert.equal(r.code, 'QATOR_BOG_XATO'); assert.ok(r.xatolar.some((e) => e.code === code), JSON.stringify(r));
  };
  await xato([{ nomi: 'Mix 4 mm', birligi: 'kg', miqdor: 3, qatorlar: [{ qator_id: 3, miqdor: 2 }, { qator_id: 5, miqdor: 0.5 }] }], 'TAQSIM_MOS_EMAS');
  await xato([{ nomi: 'Mix 4 mm', birligi: 'kg', miqdor: 3, qatorlar: [{ qator_id: 3, miqdor: 2 }, { qator_id: 5 }] }], 'TAQSIM_QISMAN');
  await xato([{ nomi: 'Beton B25', birligi: 'm3', miqdor: 1, qatorlar: [{ qator_id: 6 }] }], 'QATOR_BEGONA');   // boshqa obyekt
  await xato([{ nomi: 'Beton B25', birligi: 'm3', miqdor: 1, qatorlar: [{ qator_id: 1 }] }], 'QATOR_BEGONA');   // ish (bl), resurs emas
  await xato([{ nomi: 'Beton B25', birligi: 'm3', miqdor: 1, qatorlar: [{ qator_id: 7 }] }], 'QATOR_BEGONA');   // bo'lim
  await xato([{ nomi: 'Beton B25', birligi: 'm3', miqdor: 1, qatorlar: [{ qator_id: 999 }] }], 'QATOR_BEGONA'); // yo'q qator
  await xato([{ nomi: 'Mix 4 mm', birligi: 'kg', miqdor: 1, qatorlar: [{ qator_id: 3, miqdor: -1 }] }], 'MIQDOR_NOTOGRI');
  const r = await bajar(db, 1, '2026-12', [{ nomi: 'Beton B25', birligi: 'm3', miqdor: 1, qatorlar: [{ qator_id: 'abc' }] }]);
  assert.equal(r.code, 'QATOR_BOG_NOTOGRI');
  assert.equal((await q(db, `select count(*)::int n from public.t2_m29_hujjat`))[0].n, 0);
  assert.deepEqual(await qoldiq(db), { 'Beton B25': 100, 'Mix 4 mm': 50 });
});

await sinov('idempotent: bir operation_id — ikkinchi chaqiriq takror, bog\'lanish ikki marta yozilmaydi', async (db) => {
  const op = randomUUID();
  const qq = [{ nomi: 'Beton B25', birligi: 'm3', miqdor: 5, qatorlar: [{ qator_id: 2 }] }];
  assert.equal((await bajar(db, 1, '2026-12', qq, op)).ok, true);
  const r2 = await bajar(db, 1, '2026-12', qq, op);
  assert.equal(r2.ok, true); assert.equal(r2.takror, true); assert.equal(r2.bog_soni, 1);
  assert.equal((await bog(db)).length, 1);
  assert.equal((await qoldiq(db))['Beton B25'], 95);
});

await sinov('qatorlarsiz chaqiriq v1 bilan bir xil; bog\'lanmagan chiqim izda alohida sanaladi', async (db) => {
  const r = await bajar(db, 1, '2026-12', [{ nomi: 'Beton B25', birligi: 'm3', miqdor: 2 }]);
  assert.equal(r.ok, true); assert.equal(r.bog_soni, 0);
  const z = await izi(db);
  assert.equal(z.jami.boglanmagan, 1); assert.deepEqual(z.chiqimlar[0].qatorlar, []);
});

await sinov('M-29 bekor: chiqim bekor, bog\'lanish o\'chirilmaydi, izda ko\'rinmaydi', async (db) => {
  const r = await bajar(db, 1, '2026-12', [{ nomi: 'Beton B25', birligi: 'm3', miqdor: 2, qatorlar: [{ qator_id: 2 }] }]);
  const b = (await q(db, `select public.t2_m29_bekor_v1(10, 1, $1, 'xato') as r`, [r.hujjat_id]))[0].r;
  assert.equal(b.ok, true);
  assert.equal((await bog(db)).length, 1);
  assert.equal((await izi(db)).jami.chiqim_soni, 0);
  assert.equal((await qoldiq(db))['Beton B25'], 100);
});

await sinov('tenant: begona kompaniya obyekti/izi rad etiladi', async (db) => {
  await assert.rejects(() => q(db, `select public.t2_m29_bajar_v2(20, 1, 1, '2026-12', '[]'::jsonb, $1::uuid) as r`, [randomUUID()]), /NOT_MEMBER/);
  const z = (await q(db, `select public.t2_m29_chiqim_izi_v1(20, 2, 1, null) as r`))[0].r;
  assert.equal(z.code, 'OBYEKT_BEGONA');
  const r = (await q(db, `select public.t2_m29_bajar_v2(20, 2, 1, '2026-12', $1::jsonb, $2::uuid) as r`,
    [[{ nomi: 'Beton B25', birligi: 'm3', miqdor: 1, qatorlar: [{ qator_id: 2 }] }], randomUUID()]))[0].r;
  assert.equal(r.ok, false); // qator begona obyektga tegishli (obyekt 1 kompaniya 2 niki emas)
});

await sinov('rollback: yangi obyektlar olib tashlanadi, v1 qoladi', async (db) => {
  await db.exec(await sql(`../migrations/${V2}.rollback.sql`));
  const n = (await q(db, `select (to_regclass('public.t2_m29_chiqim_qator') is null and to_regprocedure('public.t2_m29_bajar_v2(bigint,bigint,bigint,text,jsonb,uuid,boolean,boolean)') is null
    and to_regprocedure('public.t2_m29_bajar_v1(bigint,bigint,bigint,text,jsonb,uuid,boolean,boolean)') is not null) as ok`))[0].ok;
  assert.equal(n, true);
});

console.log(`m29-chiqim-qator: ${ok} ta sinov o'tdi`);
