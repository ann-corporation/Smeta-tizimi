// S1 (ADR_BUXGALTERIYA_DAFTAR §2.2/§3.2): analitika (kat/material/qator_id) + t2_bux_mat_sverka_v1. FAQAT sintetik pglite; prod DB ga tegilmaydi.
// Haqiqiy t2_bux migratsiyalari (asos, rpc, yadro_v2, p2, p3, p4) yuklanadi; tashqi jadvallar - minimal stub.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const sql = (f) => readFile(new URL(f, import.meta.url), 'utf8');
const BUX = [
  '20261126500000_t2_buxgalteriya_asos_v1', '20261126500100_t2_buxgalteriya_rpc_v1', '20261216200000_t2_buxgalteriya_yadro_v2',
  '20261216210000_t2_buxgalteriya_p2', '20261216220000_t2_buxgalteriya_p3', '20261216230000_t2_buxgalteriya_p4',
  '20270204001000_t2_bux_pul_yadro_v1',
];
const S1 = '20270204001200_t2_bux_analitika_mat_sverka_v1';

const STUB = `
create role anon; create role authenticated; create role service_role;
set check_function_bodies = off;
create table public.t2_kompaniya(id bigint generated always as identity primary key, nom text, kod text, inn text, faol boolean default true);
create table public.t2_obyekt(id bigint generated always as identity primary key, nom text, kompaniya_id bigint);
create table public.t2_kontragent(id bigint generated always as identity primary key, kompaniya_id bigint, nom text, inn text, qqs_tolovchi boolean, holat text default 'faol');
create table public.t2_shartnoma(id bigint generated always as identity primary key, kompaniya_id bigint, raqam text, asosiy boolean default false, zakazchik_inn text, holat text default 'faol');
create table public.t2_shartnoma_tomon(id bigint generated always as identity primary key, kompaniya_id bigint, shartnoma_id bigint, kontragent_id bigint, rol text, tartib int, nom text);
create table public.t2_shartnoma_qoshimcha_bog(id bigint generated always as identity primary key, shartnoma_id bigint, obyekt_id bigint, holat text default 'faol');
create table public.t2_forma3(id bigint generated always as identity primary key, kompaniya_id bigint, shartnoma_id bigint, obyekt_id bigint, holat text, sotuv_summa numeric, sotuv_sana date, davr_oxiri date, nds_foiz numeric, raqam text);
create table public.t2_tolov(id bigint generated always as identity primary key, kompaniya_id bigint, shartnoma_id bigint, obyekt_id bigint, sana date, summa numeric, tur text, holat text default 'faol', hujjat_raqam text, manba text);
create table public.t2_sklad_harakat(id bigint generated always as identity primary key, kompaniya_id bigint not null, obyekt_id bigint, operatsiya text not null, turi text default 'material', sana date not null,
  nomi text not null, birligi text default 'kg', obyomi numeric not null, narx numeric, postavshik text, manba text, holat text default 'faol');
create table public.t2_qarz_asos(id bigint generated always as identity primary key, kompaniya_id bigint, tur text, sana date, yaratildi timestamptz default now(), summa numeric, shartnoma_id bigint,
  sklad_harakat_id bigint, tolov_id bigint, holat text default 'faol', hujjat_raqam text, nomi text);
create table public.t2_xarajat(id bigint generated always as identity primary key, kompaniya_id bigint, obyekt_id bigint, shartnoma_id bigint, sana date, kat text, summa numeric not null, holat text default 'faol', hujjat_ref text, izoh text);
create table public.t2_tomon_taqdim(id bigint generated always as identity primary key, qabul_qiluvchi_kompaniya_id bigint, taqdim_etuvchi_kompaniya_id bigint, holat text, resurs text, summa numeric, qaror_vaqti timestamptz, taqdim_vaqti timestamptz, oldingi_taqdim_id bigint, nom text);
create table public.t2_hr_oylik(id bigint generated always as identity primary key, kompaniya_id bigint, kadr_id bigint, oy date, holat text, hisoblangan numeric, ndfl numeric, inps numeric);
create table public.t2_azolik_stub(kompaniya_id bigint, actor_id bigint, rol text);
create table public.t2_onboarding_command_log(operation_id uuid primary key, actor_id bigint, command text, natija jsonb);
create function public.t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) returns text language sql as 'select (select rol from public.t2_azolik_stub where kompaniya_id=k and actor_id=a limit 1)';
create function public.t2_require_permission_v2(k bigint, a bigint, p text) returns void language sql as 'select 1';
create function public.t2_audit_yoz(k bigint, a text, b text, c bigint, d text, e text, f text) returns void language sql as 'select 1';
create function public._t2_hr_naryad_bor_v1() returns boolean language sql as 'select false';
`;

async function nuevo(withS1) {
  const db = new PGlite();
  await db.exec(STUB);
  for (const f of BUX) await db.exec(await sql(`../migrations/${f}.sql`));
  if (withS1) await db.exec(await sql(`../migrations/${S1}.sql`));
  return db;
}
const q = async (db, text, params = []) => (await db.query(text, params)).rows;
const call = async (db, text, params = []) => (await q(db, text, params))[0].r;

async function seed(db) {
  await db.exec(`
    insert into public.t2_kompaniya(nom,kod) values ('A','a'),('B','b');
    insert into public.t2_obyekt(nom,kompaniya_id) values ('O1',1),('O2',1),('OB',2);
    insert into public.t2_azolik_stub values (1,10,'bugalter'),(2,20,'bugalter');
    insert into public.t2_kontragent(kompaniya_id,nom,qqs_tolovchi) values (1,'YETK',false);
    insert into public.t2_shartnoma(kompaniya_id,raqam,asosiy) values (1,'PZ-1',false);
    insert into public.t2_shartnoma_tomon(kompaniya_id,shartnoma_id,kontragent_id,rol,tartib,nom) values (1,1,1,'Yetkazuvchi',1,'YETK');
    insert into public.t2_shartnoma_qoshimcha_bog(shartnoma_id,obyekt_id) values (1,1);`);
  await call(db, `select public.t2_bux_boshlash_v1(10,1,$1) as r`, [randomUUID()]);
  await call(db, `select public.t2_bux_boshlash_v1(20,2,$1) as r`, [randomUUID()]);
}
// O1: beton 10 x 100 = 1000 (prixod, qarz asosi bor), "Beton M300" lotin va kirill ("БЕТОН М300") ikki yozuvda; O1 da narxsiz prixod ham bor.
async function ombor(db) {
  await db.exec(`
    insert into public.t2_sklad_harakat(kompaniya_id,obyekt_id,operatsiya,sana,nomi,obyomi,narx) values
      (1,1,'prixod','2026-03-05','Beton M300',10,100),
      (1,1,'prixod','2026-03-06','Sement',5,200),
      (1,1,'prixod','2026-03-07','БЕТОН М300',2,200),
      (1,1,'prixod','2026-03-08','Armatura',4,null),
      (1,1,'rasxod','2026-03-09','Beton M300',3,100),
      (1,2,'prixod','2026-03-05','Qum',7,10),
      (1,null,'prixod','2026-03-05','Markaziy shcheben',9,10),
      (2,3,'prixod','2026-03-05','Beton M300',1,999);
    insert into public.t2_qarz_asos(kompaniya_id,tur,sana,summa,shartnoma_id,sklad_harakat_id,hujjat_raqam) values
      (1,'yetkazib_berish','2026-03-05',1120,1,1,'NAKL-1'),
      (1,'yetkazib_berish','2026-03-06',1120,1,2,'NAKL-2');`);
}
const farq = (r) => r.qatorlar;

// ================= OLD-vs-NEW: pul o'zgarmaydi =================
const oldDb = await nuevo(false);
const newDb = await nuevo(true);
for (const db of [oldDb, newDb]) { await seed(db); await ombor(db); }
const SYNC = `select public.t2_bux_avto_provodka_v1(10,1,false,$1) as r`;
const proj = `select sana::text, dt_kod, kt_kod, summa::text, kontragent_id, shartnoma_id, obyekt_id, manba_tur, manba_id, qism, tur from public.t2_bux_provodka order by manba_tur, manba_id, qism, sana, dt_kod, kt_kod, summa`;
const stepSync = async () => { for (const db of [oldDb, newDb]) await call(db, SYNC, [randomUUID()]); };
await stepSync();
const rOld1 = await q(oldDb, proj); const rNew1 = await q(newDb, proj);
assert.ok(rOld1.length >= 2, 'prixod provodkalari yozilgan');
assert.deepEqual(rNew1, rOld1, 'OLD-vs-NEW: 1-sinxron');
// 2-sinxron = 0 (idempotent)
const before = (await q(newDb, 'select count(*)::int n from public.t2_bux_provodka'))[0].n;
const again = await call(newDb, SYNC, [randomUUID()]);
assert.equal(again.yangi + again.storno, 0, 'idempotent');
assert.equal((await q(newDb, 'select count(*)::int n from public.t2_bux_provodka'))[0].n, before);
// manba o'zgaradi (summa tuzatiladi) va bekor bo'ladi: ikkalasi bir xil
for (const db of [oldDb, newDb]) await db.exec(`update public.t2_qarz_asos set summa = 2240 where id = 1; update public.t2_qarz_asos set holat = 'bekor' where id = 2;`);
await stepSync();
assert.deepEqual(await q(newDb, proj), await q(oldDb, proj), 'OLD-vs-NEW: o\'zgarish + bekor');
const sums = `select dt_kod, kt_kod, sum(summa)::text s from public.t2_bux_provodka group by 1,2 order by 1,2`;
assert.deepEqual(await q(newDb, sums), await q(oldDb, sums), 'OLD-vs-NEW: jami summalar');
// yangi ustunlar: ombor kirimi kat=МАТ + material kaliti; boshqalarda NULL
const kat = await q(newDb, `select manba_id, kat, material, sum(summa)::text s from public.t2_bux_provodka where manba_tur='ombor_kirim' and qism='asosiy' group by 1,2,3 order by 1`);
assert.deepEqual(kat.map((r) => [r.kat, r.material, r.s]), [['МАТ', 'beton m300', '2240.00'], ['МАТ', 'sement', '0.00']], 'ombor kirimi: kat/material; bekor storno ham oz kat i bilan (sof 0)');
assert.equal((await q(newDb, `select count(*)::int n from public.t2_bux_provodka where manba_tur <> 'ombor_kirim' and (kat is not null or material is not null)`))[0].n, 0);
// OLD bazada kat ustuni umuman yo'q (migratsiya additive)
assert.equal((await q(oldDb, `select count(*)::int n from information_schema.columns where table_name='t2_bux_provodka' and column_name in ('kat','material','qator_id')`))[0].n, 0);

// ================= material kaliti: TS qidiruvKaliti bilan parite (fixtures/bux-mat-kalit.json) =================
const pariteJson = JSON.parse(await sql('./fixtures/bux-mat-kalit.json'));
for (const [kirish, kutilgan] of pariteJson) {
  const r = (await q(newDb, `select public._t2_bux_mat_kalit($1) k`, [kirish]))[0].k;
  assert.equal(r ?? '', kutilgan, `mat kalit: ${kirish}`);
}
assert.equal((await q(newDb, `select public._t2_bux_mat_kalit(null) k`))[0].k, null);

// ================= MAT sverka: faza 1 (A = t2_xarajat) =================
const SV = `select public.t2_bux_mat_sverka_v1($1,$2,$3,$4,$5,$6,$7) as r`;
const sv = (db, k, a, o = null, d = null, g = null, m = null, l = 500) => call(db, SV, [k, a, o, d, g, m, l]);
// A yo'q (xarajat kiritilmagan) -> null + sabab; hech qachon 0
let r = await sv(newDb, 1, 10, 1);
assert.equal(r.ok, true); assert.equal(r.rejim, 'materiallar'); assert.equal(r.a_manba, 'xarajat');
assert.equal(r.obyekt_jami.a_summa, null); assert.equal(r.obyekt_jami.farq, null);
assert.ok(r.obyekt_jami.sabablar.includes('A_yoq') && r.obyekt_jami.sabablar.includes('narxsiz'), 'A yo\'q + narxsiz');
assert.equal(r.obyekt_jami.narxsiz_qator, 1);
assert.equal(Number(r.obyekt_jami.b_summa), 1000 + 1000 + 400, 'B: beton 1000 + sement 1000 + beton(kirill) 400');
const mats = Object.fromEntries(r.qatorlar.map((x) => [x.material, x]));
assert.equal(Number(mats['beton m300'].b_summa), 1400, 'beton lotin+kirill bitta kalit'); assert.equal(Number(mats['sement'].b_summa), 1000);
assert.equal(mats['beton m300'].b_soni, 2); assert.equal(mats['beton m300'].nomlar.length, 2);
assert.equal(mats['armatura'].b_summa, null, 'faqat narxsiz -> B null (0 emas)');
assert.equal(mats['armatura'].narxsiz_qator, 1);
assert.equal(mats['armatura'].holat, 'narxsiz');
// A (xarajat) kiritiladi: 2400 -> narxsiz tufayli farq baribir null; narxsiz yo'qolgach hisoblanadi
await newDb.exec(`insert into public.t2_xarajat(kompaniya_id,obyekt_id,sana,kat,summa) values (1,1,'2026-03-10','МАТ',2500),(1,1,'2026-03-11','ЧЕЛ',777),(1,2,'2026-03-11','МАТ',70),(1,null,'2026-03-11','МАТ',5)`);
r = await sv(newDb, 1, 10, 1);
assert.equal(Number(r.obyekt_jami.a_summa), 2500, 'A: faqat kat=МАТ, faqat shu obyekt');
assert.equal(r.obyekt_jami.farq, null, 'narxsiz bor -> farq null'); assert.equal(r.obyekt_jami.holat, 'narxsiz');
assert.equal(mats['beton m300'].a_summa, null); r.qatorlar.forEach((x) => { if (!x.materialsiz) assert.ok(x.sabablar.includes('A_material_yoq')); });
const ms = r.qatorlar.find((x) => x.materialsiz); assert.equal(Number(ms.a_summa), 2500); assert.equal(ms.holat, 'materialsiz');
await newDb.exec(`update public.t2_sklad_harakat set narx = 50 where nomi = 'Armatura'`); // 4*50=200 -> B = 2600
r = await sv(newDb, 1, 10, 1);
assert.equal(Number(r.obyekt_jami.b_summa), 2600); assert.equal(Number(r.obyekt_jami.farq), -100); assert.equal(r.obyekt_jami.holat, 'b_kop');
await newDb.exec(`insert into public.t2_xarajat(kompaniya_id,obyekt_id,sana,kat,summa) values (1,1,'2026-03-12','МАТ',100)`);
r = await sv(newDb, 1, 10, 1); assert.equal(Number(r.obyekt_jami.farq), 0); assert.equal(r.obyekt_jami.holat, 'mos');
await newDb.exec(`insert into public.t2_xarajat(kompaniya_id,obyekt_id,sana,kat,summa) values (1,1,'2026-03-13','МАТ',50)`);
r = await sv(newDb, 1, 10, 1); assert.equal(Number(r.obyekt_jami.farq), 50); assert.equal(r.obyekt_jami.holat, 'a_kop');
// davr filtri: B yo'q oraliq -> B null + B_yoq (0 emas)
r = await sv(newDb, 1, 10, 1, '2026-04-01', '2026-04-30');
assert.equal(r.obyekt_jami.a_summa, null); assert.equal(r.obyekt_jami.b_summa, null);
assert.deepEqual(r.obyekt_jami.sabablar.sort(), ['A_yoq', 'B_yoq']); assert.equal(r.obyekt_jami.holat, 'malumot_yoq');
// obyektlar darajasi: O1, O2, obyektsiz A (xarajat) va obyektsiz prixod soni alohida
r = await sv(newDb, 1, 10);
assert.equal(r.rejim, 'obyektlar'); assert.equal(r.obyektsiz_prixod_soni, 1);
const ob = Object.fromEntries(r.qatorlar.map((x) => [String(x.obyekt_id), x]));
assert.equal(Number(ob['1'].a_summa), 2650); assert.equal(Number(ob['2'].b_summa), 70); assert.equal(ob['2'].holat, 'bir_tomon_yoq' === ob['2'].holat ? 'bir_tomon_yoq' : ob['2'].holat);
assert.equal(Number(ob['2'].a_summa), 70); assert.equal(ob['2'].holat, 'mos');
assert.equal(ob['null'].nom, null); assert.equal(Number(ob['null'].a_summa), 5); assert.equal(ob['null'].b_summa, null);
// hujjatlar: material bo'yicha B (qarz asosi hujjati) va materialsiz A
r = await sv(newDb, 1, 10, 1, null, null, 'БЕТОН м300');
assert.equal(r.rejim, 'hujjatlar'); assert.equal(r.material, 'beton m300');
assert.deepEqual(r.qatorlar.map((x) => x.tomon), ['B', 'B']); assert.equal(r.qatorlar[0].hujjat, 'NAKL-1'); assert.equal(Number(r.qatorlar[0].summa), 1000); assert.equal(r.qatorlar[1].hujjat, null);
r = await sv(newDb, 1, 10, 1, null, null, '');
assert.ok(r.qatorlar.length === 3 && r.qatorlar.every((x) => x.tomon === 'A' && x.manba === 'xarajat'));
// tenant izolyatsiyasi: B kompaniya A obyektini ko'rmaydi; A ning aktori B ga kira olmaydi
assert.equal((await sv(newDb, 2, 20, 1)).code, 'OBYEKT_YOQ');
await assert.rejects(() => sv(newDb, 2, 10, 3), /PERMISSION_DENIED/);
r = await sv(newDb, 2, 20); assert.equal(r.qatorlar.length, 1); assert.equal(Number(r.qatorlar[0].b_summa), 999);
// xato kirishlar
assert.equal((await sv(newDb, 1, 10, null, null, null, 'x')).code, 'MATERIAL_OBYEKT_KERAK');
assert.equal((await sv(newDb, 1, 10, 1, '2026-05-01', '2026-04-01')).code, 'DAVR_NOTOGRI');

// ================= Faza 2: A = daftar 2010 kat=МАТ (qo'lda provodka bilan, S2 gacha) =================
const op = () => randomUUID();
assert.equal((await call(newDb, `select public.t2_bux_mat_manba_v1(10,1,'daftar',$1) as r`, [op()])).mat_manba_a, 'daftar');
assert.equal((await call(newDb, `select public.t2_bux_mat_manba_v1(10,1,'xato',$1) as r`, [op()])).code, 'MANBA_NOTOGRI');
r = await sv(newDb, 1, 10, 1);
assert.equal(r.a_manba, 'daftar'); assert.equal(r.obyekt_jami.a_summa, null); assert.ok(r.obyekt_jami.sabablar.includes('A_yoq'), 'daftarda 2010 МАТ yo\'q -> null, xarajat jim ishlatilmaydi');
// daftarga kat/material bilan 2010 provodka (S2 modeli): Dt 2010 / Kt 1010 beton 1000, sement 1400, + storno qismi
await newDb.exec(`insert into public.t2_bux_provodka(kompaniya_id,sana,dt_kod,kt_kod,summa,obyekt_id,manba_tur,qism,tur,kat,material) values
  (1,'2026-03-20','2010','1010',1400,1,'m29','asosiy','avto','МАТ','beton m300'),
  (1,'2026-03-20','2010','1010',1000,1,'m29','asosiy','avto','МАТ','sement'),
  (1,'2026-03-21','2010','1010',-100,1,'m29','asosiy','avto','МАТ','sement'),
  (1,'2026-03-21','2010','1010',11,1,'m29','asosiy','avto',null,null)`);
await newDb.exec(`update public.t2_sklad_harakat set narx = 50 where nomi='Armatura'`);
r = await sv(newDb, 1, 10, 1);
const m2 = Object.fromEntries(r.qatorlar.map((x) => [x.material, x]));
assert.equal(Number(m2['sement'].a_summa), 900); assert.equal(Number(m2['sement'].b_summa), 1000); assert.equal(Number(m2['sement'].farq), -100); assert.equal(m2['sement'].holat, 'b_kop');
assert.equal(Number(m2['beton m300'].farq), 0); assert.equal(m2['beton m300'].holat, 'mos');
assert.equal(m2['armatura'].a_summa, null); assert.ok(m2['armatura'].sabablar.includes('A_yoq'));
assert.equal(Number(r.obyekt_jami.a_summa), 2300, 'kat=NULL qator (11) МАТ ga qoshilmaydi');
r = await sv(newDb, 1, 10, 1, null, null, 'sement'); assert.ok(r.qatorlar.some((x) => x.tomon === 'A' && x.manba === 'daftar' && Number(x.summa) === -100));
// avto-sinxron ombor_kirim provodkasi A tomonga TUSHMAYDI (u 1010, 2010 emas) - qo'sh sanash yo'q
assert.equal(Number(m2['beton m300'].a_summa), 1400);

// ================= qolda/storno oqimi buzilmaydi, grant va immutability =================
assert.equal((await q(newDb, `select has_function_privilege('authenticated','public.t2_bux_mat_sverka_v1(bigint,bigint,bigint,date,date,text,integer)','execute') a, has_function_privilege('service_role','public.t2_bux_mat_sverka_v1(bigint,bigint,bigint,date,date,text,integer)','execute') s`))[0].a, false);
await assert.rejects(() => newDb.exec(`update public.t2_bux_provodka set kat = null`), /BUX_PROVODKA_OZGARMAS/);
await assert.rejects(() => newDb.exec(`insert into public.t2_bux_provodka(kompaniya_id,sana,dt_kod,kt_kod,summa,manba_tur,tur,kat) values (1,'2026-03-01','2010','1010',1,'qolda','qolda','XXX')`), /t2_bux_provodka_kat_chk/);
// takror qo'llash (idempotent migratsiya)
await newDb.exec(await sql(`../migrations/${S1}.sql`));
await call(newDb, SYNC, [randomUUID()]);

// ================= rollback tiklaydi =================
await newDb.exec(await sql(`../migrations/${S1}.rollback.sql`));
assert.equal((await q(newDb, `select count(*)::int n from information_schema.columns where table_name='t2_bux_provodka' and column_name in ('kat','material','qator_id')`))[0].n, 0);
assert.equal((await q(newDb, `select to_regproc('public.t2_bux_mat_sverka_v1') p`))[0].p, null);
assert.equal((await q(newDb, `select to_regprocedure('public._t2_bux_kerak_v3_s1asos(bigint)') p`))[0].p, null);
await call(newDb, SYNC, [randomUUID()]); // eski zanjir ishlaydi
console.log('bux-mat-sverka-pglite: OK');

// ================= OLD-vs-NEW: markaziy _t2_bux_pul_v1 == eski (hajm*narx)::numeric(18,2) =================
{
  const db = await nuevo(true);
  const g = await q(db, `
    with v(h, n) as (values (10,100),(3,33.335),(0.5,0.01),(1.005,1),(7,0.005),(2.5,0.5),(-4,12.345),(0.001,0.001),(123456.789,987.654),(null,5),(5,null),(null,null),(0,10))
    select h::text ht, n::text nt, public._t2_bux_pul_v1(h::numeric, n::numeric)::text yangi,
           case when n is null or h is null then null else (h::numeric * n::numeric)::numeric(18, 2)::text end eski from v`);
  assert.ok(g.length === 13);
  for (const r of g) assert.equal(r.yangi, r.eski, `bux_pul OLD=NEW: ${r.ht} x ${r.nt}`);
  assert.equal(g.filter((r) => r.yangi === null).length, 3, 'null kirish -> null (0 emas)');
}
