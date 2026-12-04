// S4 (ADR_BUXGALTERIYA_DAFTAR §3.2; yo'l xaritasi S4): t2_bux_obyekt_pnl_v1 - obyekt foyda/zarar daftardan, MAT ikki o'lchov (A, B), foyda_A/foyda_B.
// FAQAT sintetik pglite; prod DB ga tegilmaydi. Haqiqiy t2_bux migratsiyalari (asos..p4) + S1 + S4 yuklanadi; tashqi jadvallar - minimal stub.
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
const S4 = '20270204002000_t2_bux_obyekt_pnl_v1';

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

async function nuevo() {
  const db = new PGlite();
  await db.exec(STUB);
  for (const f of BUX) await db.exec(await sql(`../migrations/${f}.sql`));
  await db.exec(await sql(`../migrations/${S1}.sql`));
  await db.exec(await sql(`../migrations/${S4}.sql`));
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

const db = await nuevo();
await seed(db); await ombor(db);
const SYNC = `select public.t2_bux_avto_provodka_v1(10,1,false,$1) as r`;
const PNL = `select public.t2_bux_obyekt_pnl_v1($1,$2,$3,$4,$5,$6,$7) as r`;
const pnl = (k, a, o = null, d = null, g = null, qism = null, l = 200) => call(db, PNL, [k, a, o, d, g, qism, l]);
const n = (v) => (v === null || v === undefined ? v : Number(v));
const el = (r) => Object.fromEntries(r.elementlar.map((x) => [x.kat, x]));

// ---- O1 daftar: daromad 1000 (+QQS 120), ЧЕЛ 300, МАШ 200, ОБ 50, SUB 560 (qarz_ish), МАТ xarajat (A, daftarga TUSHMAYDI) 2500
await db.exec(`
  insert into public.t2_forma3(kompaniya_id,shartnoma_id,obyekt_id,holat,sotuv_summa,sotuv_sana,nds_foiz,raqam) values (1,1,1,'imzolangan',1120,'2026-03-15',12,'F3-1');
  insert into public.t2_xarajat(kompaniya_id,obyekt_id,sana,kat,summa,hujjat_ref) values
    (1,1,'2026-03-10','ЧЕЛ',300,'X-CHEL'),(1,1,'2026-03-11','МАШ',200,'X-MASH'),(1,1,'2026-03-12','ОБ',50,'X-OB'),
    (1,1,'2026-03-10','МАТ',2500,'X-MAT'),(1,2,'2026-03-11','ЧЕЛ',77,'X-O2');
  insert into public.t2_qarz_asos(kompaniya_id,tur,sana,summa,shartnoma_id,hujjat_raqam) values (1,'bajarilgan_ish','2026-03-13',560,1,'SUB-1');`);
await call(db, SYNC, [randomUUID()]);

// ================= pul_korinish_v1 bilan TENGLIK (manba farqi bo'lmaganda) =================
// qolda: kategoriyasiz 2010 (NOMALUM), davr xarajati 9420, tannarx 9110 (yopish)
await db.exec(`insert into public.t2_bux_provodka(kompaniya_id,sana,dt_kod,kt_kod,summa,obyekt_id,manba_tur,qism,tur) values
  (1,'2026-03-18','2010','6010',33,1,'qolda','asosiy','qolda'),(1,'2026-03-19','9420','6010',7,1,'qolda','asosiy','qolda')`);
await call(db, `select public.t2_bux_tannarx_v1(10,1,'2026-03-01','yop',false,$1) as r`, [randomUUID()]);
const pk = async (dan, gacha) => {
  const r = await call(db, `select public.t2_bux_pul_korinish_v1(1,10,$1,$2) as r`, [dan, gacha]);
  const s = (k) => r.qatorlar.filter((x) => x.obyekt_id === 1).reduce((a, x) => a + Number(x[k]), 0);
  return Object.fromEntries(['daromad', 'daromad_qqs', 'xarajat', 'xarajat_chel', 'xarajat_mat', 'xarajat_mash', 'xarajat_ob', 'xarajat_sub', 'tannarx', 'davr_xarajat'].map((k) => [k, s(k)]));
};
for (const [dan, gacha] of [[null, null], ['2026-03-01', '2026-03-31'], ['2026-03-11', '2026-03-14'], ['2026-04-01', '2026-04-30']]) {
  const old = await pk(dan, gacha);
  const r = await pnl(1, 10, 1, dan, gacha);
  assert.equal(r.ok, true);
  const e = el(r); const kat = (k) => n(e[k]?.summa ?? 0);
  const nov = {
    daromad: n(r.daromad.summa ?? 0), daromad_qqs: n(r.daromad.qqs ?? 0), xarajat: n(r.xarajat_daftar ?? 0),
    xarajat_chel: kat('ЧЕЛ'), xarajat_mat: kat('МАТ'), xarajat_mash: kat('МАШ'), xarajat_ob: kat('ОБ'), xarajat_sub: kat('SUB'),
    tannarx: n(r.tannarx_9110 ?? 0), davr_xarajat: n(r.davr_xarajat ?? 0),
  };
  assert.deepEqual(nov, old, `OLD(pul_korinish_v1)-vs-NEW(obyekt_pnl_v1) davr ${dan}..${gacha}`);
}
let r = await pnl(1, 10, 1);
assert.equal(n(r.daromad.summa), 1000); assert.equal(n(r.daromad.qqs), 120);
assert.deepEqual(Object.fromEntries(r.elementlar.map((x) => [x.kat, n(x.summa)])), { 'ЧЕЛ': 300, 'МАШ': 200, 'ОБ': 50, 'SUB': 560, 'NOMALUM': 33 }, 'element kesimi (МАТ xarajati daftarga tushmaydi)');
assert.equal(n(r.xarajat_daftar), 1143); assert.equal(r.qamrov.nomalum_element_soni, 1); assert.equal(n(r.qamrov.nomalum_element_summa), 33);
assert.equal(n(r.boshqa_xarajat.summa), 1143, 'МАТ-siz 2010 (NOMALUM ham xarajat)');
assert.ok(n(r.tannarx_9110) > 0, 'tannarx (9110) tannarx yopishdan');
assert.equal(n(r.davr_xarajat), 7);

// ================= MAT ikki o'lchov: A=2500 (xarajat), B: narxsiz prixod bor -> foyda_B null =================
assert.equal(r.a_manba, 'xarajat');
assert.equal(n(r.mat.a_summa), 2500); assert.equal(n(r.mat.b_summa), 2400); assert.equal(r.mat.narxsiz_qator, 1);
assert.equal(r.mat.farq, null); assert.equal(r.mat.holat, 'narxsiz');
assert.equal(n(r.foyda_A), 1000 - (1143 + 2500), 'foyda_A = daromad - (МАТ-siz 2010 + A)');
assert.equal(r.foyda_B, null); assert.deepEqual(r.sabab_B, ['narxsiz'], 'B to\'liq emas -> foyda_B null (0 emas)'); assert.deepEqual(r.sabab_A, []);
assert.equal(r.foyda_farq, null);
// narx qo'yiladi: B = 2600 -> ikkalasi hisoblanadi; foyda_A - foyda_B = B - A
await db.exec(`update public.t2_sklad_harakat set narx = 50 where nomi = 'Armatura'`);
r = await pnl(1, 10, 1);
assert.equal(n(r.mat.b_summa), 2600); assert.equal(n(r.mat.farq), -100); assert.equal(r.mat.holat, 'b_kop');
assert.equal(n(r.foyda_A), -2643); assert.equal(n(r.foyda_B), 1000 - (1143 + 2600)); assert.equal(n(r.foyda_B), -2743);
assert.equal(n(r.foyda_farq), 100);
assert.equal(n(r.foyda_A) - n(r.foyda_B), n(r.mat.b_summa) - n(r.mat.a_summa), 'foyda_A - foyda_B = B - A');
// ustama taqsimlanmagan -> ustamali null + sabab (0 emas)
assert.equal(r.ustama.holat, 'taqsimlanmagan'); assert.equal(r.ustama.summa, null);
assert.equal(r.ustamali.foyda_A, null); assert.equal(r.ustamali.foyda_B, null); assert.deepEqual(r.ustamali.sabablar, ['ustama_taqsimlanmagan']);

// ================= A yo'q (МАТ xarajat yo'q): foyda_A null + A_yoq, foyda_B bor =================
await db.exec(`update public.t2_xarajat set holat = 'bekor' where kat = 'МАТ' and obyekt_id = 1`);
r = await pnl(1, 10, 1);
assert.equal(r.mat.a_summa, null); assert.equal(r.foyda_A, null); assert.deepEqual(r.sabab_A, ['A_yoq']);
assert.equal(n(r.foyda_B), -2743); assert.equal(r.foyda_farq, null); assert.equal(r.mat.farq, null);
await db.exec(`update public.t2_xarajat set holat = 'faol' where kat = 'МАТ' and obyekt_id = 1`);

// ================= noma'lum tarkib: daromad yo'q / 2010 yo'q / bo'sh obyekt / bo'sh davr =================
r = await pnl(1, 10, 2); // O2: faqat xarajat ЧЕЛ 77 + prixod qum 70; daromad yo'q
assert.equal(r.daromad.summa, null); assert.deepEqual(r.daromad.sabablar, ['daromad_yoq']);
assert.equal(n(r.boshqa_xarajat.summa), 77); assert.equal(r.foyda_A, null); assert.equal(r.foyda_B, null);
assert.ok(r.sabab_A.includes('daromad_yoq') && r.sabab_B.includes('daromad_yoq'));
assert.equal(r.mat.a_summa, null); assert.equal(n(r.mat.b_summa), 70); assert.equal(r.mat.holat, 'bir_tomon_yoq'); assert.equal(r.mat.farq, null);
r = await pnl(1, 10, 1, '2026-04-01', '2026-04-30'); // bo'sh davr: hamma narsa NULL (0 emas)
for (const k of ['summa', 'qqs']) assert.equal(r.daromad[k], null);
assert.equal(r.boshqa_xarajat.summa, null); assert.equal(r.xarajat_daftar, null); assert.deepEqual(r.elementlar, []);
assert.equal(r.foyda_A, null); assert.equal(r.foyda_B, null); assert.equal(r.tannarx_9110, null); assert.equal(r.davr_xarajat, null);
assert.ok(r.sabab_A.includes('xarajat_2010_yoq') && r.sabab_A.includes('A_yoq') && r.sabab_B.includes('B_yoq'));
assert.equal(r.qamrov.daftar_qator_soni, 0);

// ================= A manbasi 'daftar' (S2 modeli: 2010 МАТ kat bilan): МАТ qo'sh sanalmaydi =================
await call(db, `select public.t2_bux_mat_manba_v1(10,1,'daftar',$1) as r`, [randomUUID()]);
r = await pnl(1, 10, 1);
assert.equal(r.a_manba, 'daftar'); assert.equal(r.mat.a_summa, null); assert.deepEqual(r.sabab_A, ['A_yoq'], 'daftarda 2010 МАТ yo\'q -> A null, xarajat jim ishlatilmaydi');
assert.equal(n(r.foyda_B), -2743);
await db.exec(`insert into public.t2_bux_provodka(kompaniya_id,sana,dt_kod,kt_kod,summa,obyekt_id,manba_tur,qism,tur,kat,material) values
  (1,'2026-03-20','2010','1010',2000,1,'m29','asosiy','avto','МАТ','beton m300'),(1,'2026-03-21','2010','1010',700,1,'m29','asosiy','avto','МАТ','sement'),
  (1,'2026-03-22','1010','2010',100,1,'m29','asosiy','avto','МАТ','sement')`);
r = await pnl(1, 10, 1);
assert.equal(n(r.mat.a_summa), 2600, 'A = daftar 2010 МАТ sof (2000+700-100)');
assert.equal(n(el(r)['МАТ'].summa), 2600, 'elementlarda МАТ (daftar) ko\'rinadi');
assert.equal(n(r.boshqa_xarajat.summa), 1143, 'МАТ boshqa xarajatga kirmaydi (qo\'sh sanash yo\'q)');
assert.equal(n(r.foyda_A), 1000 - (1143 + 2600)); assert.equal(n(r.foyda_B), 1000 - (1143 + 2600)); assert.equal(r.mat.holat, 'mos'); assert.equal(n(r.foyda_farq), 0);
// 'xarajat' manbasiga qaytganda daftar МАТ qatorlari foydaga QO'SHILMAYDI (A = t2_xarajat)
await call(db, `select public.t2_bux_mat_manba_v1(10,1,'xarajat',$1) as r`, [randomUUID()]);
r = await pnl(1, 10, 1);
assert.equal(n(r.mat.a_summa), 2500); assert.equal(n(r.foyda_A), 1000 - (1143 + 2500)); assert.equal(n(el(r)['МАТ'].summa), 2600, 'daftar МАТ faqat ma\'lumot sifatida');

// ================= ustama (NAK, S3 taqsimoti) kiritilgan =================
await db.exec(`insert into public.t2_bux_provodka(kompaniya_id,sana,dt_kod,kt_kod,summa,obyekt_id,manba_tur,qism,tur,kat) values (1,'2026-03-31','2010','2510',100,1,'qolda','asosiy','qolda','NAK')`);
r = await pnl(1, 10, 1);
assert.equal(r.ustama.holat, 'taqsimlangan'); assert.equal(n(r.ustama.summa), 100);
assert.equal(n(r.boshqa_xarajat.summa), 1143, 'ustamasiz boshqa: NAK kirmaydi'); assert.equal(n(r.foyda_A), 1000 - (1143 + 2500));
assert.equal(n(r.ustamali.foyda_A), n(r.foyda_A) - 100); assert.equal(n(r.ustamali.foyda_B), n(r.foyda_B) - 100); assert.deepEqual(r.ustamali.sabablar, []);
assert.equal(n(r.xarajat_daftar), 1143 + 2600 + 100);

// ================= drill-down =================
r = await pnl(1, 10, 1, null, null, 'ЧЕЛ'); assert.equal(r.rejim, 'hujjatlar'); assert.equal(r.qatorlar.length, 1);
assert.equal(n(r.qatorlar[0].summa), 300); assert.equal(r.qatorlar[0].hujjat, 'X-CHEL'); assert.equal(r.qatorlar[0].manba_tur, 'xarajat');
r = await pnl(1, 10, 1, null, null, 'daromad'); assert.deepEqual(r.qatorlar.map((x) => [x.dt, x.kt, n(x.summa), x.hujjat]), [['4010', '9010', 1000, 'F3-1']], 'daromad drill: 9010 (QQS siz)');
r = await pnl(1, 10, 1, null, null, 'SUB'); assert.equal(n(r.qatorlar.reduce((a, x) => a + Number(x.summa), 0)), 560); assert.equal(r.qatorlar[0].hujjat, 'SUB-1');
r = await pnl(1, 10, 1, null, null, 'NOMALUM'); assert.equal(r.qatorlar.length, 1); assert.equal(n(r.qatorlar[0].summa), 33);
// drill yig'indisi element yig'indisiga teng (har element)
const full = await pnl(1, 10, 1);
for (const e of full.elementlar) {
  const d = await pnl(1, 10, 1, null, null, e.kat);
  assert.equal(n(d.qatorlar.reduce((a, x) => a + Number(x.summa), 0)), n(e.summa), `drill = element: ${e.kat}`);
  assert.equal(d.jami, e.soni);
}
r = await pnl(1, 10, 1, null, null, 'ЧЕЛ', 1); assert.equal(r.limit, 1);

// ================= tenant, ruxsat, xato kirishlar, grant =================
assert.equal((await pnl(1, 10, 3)).code, 'OBYEKT_YOQ', 'boshqa kompaniya obyekti');
await assert.rejects(() => pnl(2, 10, 3), /PERMISSION_DENIED/);
await assert.rejects(() => pnl(1, 20, 1), /PERMISSION_DENIED/);
assert.equal((await pnl(1, 10)).code, 'OBYEKT_KERAK');
assert.equal((await pnl(1, 10, 1, '2026-05-01', '2026-04-01')).code, 'DAVR_NOTOGRI');
r = await pnl(2, 20, 3); assert.equal(r.ok, true); assert.equal(r.daromad.summa, null); assert.equal(n(r.mat.b_summa), 999);
const GR = `select has_function_privilege($1,'public.t2_bux_obyekt_pnl_v1(bigint,bigint,bigint,date,date,text,integer)','execute') ok`;
assert.equal((await q(db, GR, ['authenticated']))[0].ok, false); assert.equal((await q(db, GR, ['anon']))[0].ok, false); assert.equal((await q(db, GR, ['service_role']))[0].ok, true);

// ================= faqat o'qish: provodka o'zgarmadi; takror qo'llash; rollback =================
const cnt = () => q(db, `select count(*)::int n, coalesce(sum(summa),0)::text s from public.t2_bux_provodka`);
const c0 = await cnt(); await pnl(1, 10, 1); await pnl(1, 10, 2); assert.deepEqual(await cnt(), c0, 'RPC hech narsa yozmaydi');
await db.exec(await sql(`../migrations/${S4}.sql`)); // idempotent (create or replace)
await db.exec(await sql(`../migrations/${S4}.rollback.sql`));
assert.equal((await q(db, `select to_regprocedure('public.t2_bux_obyekt_pnl_v1(bigint,bigint,bigint,date,date,text,integer)') p`))[0].p, null);
assert.notEqual((await q(db, `select to_regproc('public.t2_bux_mat_sverka_v1') p`))[0].p, null, 'S1 buzilmaydi');
console.log('bux-obyekt-pnl-pglite: OK');
