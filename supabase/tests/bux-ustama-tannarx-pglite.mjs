// S3 (ADR_BUXGALTERIYA_DAFTAR §2.6/§3.1): ustama 2510 -> 2010 taqsimoti + 9110 ulushli tannarx. FAQAT sintetik pglite; prod DB ga tegilmaydi.
// Haqiqiy t2_bux migratsiyalari (asos, rpc, yadro_v2, p2, p3, p4) + S1 + S2 + S3 yuklanadi; tashqi jadvallar - minimal stub.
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
const S2 = '20270204001900_t2_bux_m29_sarf_v1';
const S3 = '20270204002100_t2_bux_ustama_tannarx_v1';

const STUB = `
create role anon; create role authenticated; create role service_role;
set check_function_bodies = off;
create table public.t2_kompaniya(id bigint generated always as identity primary key, nom text, kod text, inn text, faol boolean default true);
create table public.t2_obyekt(id bigint generated always as identity primary key, nom text, kompaniya_id bigint);
create table public.t2_kontragent(id bigint generated always as identity primary key, kompaniya_id bigint, nom text, inn text, qqs_tolovchi boolean, holat text default 'faol');
create table public.t2_shartnoma(id bigint generated always as identity primary key, kompaniya_id bigint, raqam text, asosiy boolean default false, zakazchik_inn text, holat text default 'faol');
create table public.t2_shartnoma_tomon(id bigint generated always as identity primary key, kompaniya_id bigint, shartnoma_id bigint, kontragent_id bigint, rol text, tartib int, nom text);
create table public.t2_shartnoma_qoshimcha_bog(id bigint generated always as identity primary key, shartnoma_id bigint, obyekt_id bigint, holat text default 'faol');
create table public.t2_forma3(id bigint generated always as identity primary key, kompaniya_id bigint, shartnoma_id bigint, obyekt_id bigint, holat text, sotuv_summa numeric, sotuv_sana date, davr_oxiri date, nds_foiz numeric, raqam text, bajarilgan_f2_summa numeric);
create table public.t2_tolov(id bigint generated always as identity primary key, kompaniya_id bigint, shartnoma_id bigint, obyekt_id bigint, sana date, summa numeric, tur text, holat text default 'faol', hujjat_raqam text, manba text);
create table public.t2_sklad_harakat(id bigint generated always as identity primary key, kompaniya_id bigint not null, obyekt_id bigint, operatsiya text not null, turi text default 'material', sana date not null,
  nomi text not null, birligi text default 'kg', obyomi numeric not null, narx numeric, postavshik text, manba text, holat text default 'faol', m29_hujjat_id bigint);
create table public.t2_m29_hujjat(id bigint generated always as identity primary key, kompaniya_id bigint not null, obyekt_id bigint not null, davr text not null, holat text not null default 'bajarildi');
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

async function nuevo(...qosh) {
  const db = new PGlite();
  await db.exec(STUB);
  for (const f of BUX) await db.exec(await sql(`../migrations/${f}.sql`));
  for (const f of qosh) await db.exec(await sql(`../migrations/${f}.sql`));
  return db;
}
const q = async (db, text, params = []) => (await db.query(text, params)).rows;
const call = async (db, text, params = []) => (await q(db, text, params))[0].r;
const SYNC = `select public.t2_bux_avto_provodka_v1(10,1,false,$1) as r`;
const sync = (db) => call(db, SYNC, [randomUUID()]);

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
// O1: beton 10x100 + "БЕТОН М300" 2x200 (kirill), sement 5x200, armatura narxsiz, qum faqat M-29 da (prixod yo'q); qarz asosi (nakladnoy) beton/sement prixodiga.
async function ombor(db) {
  await db.exec(`
    insert into public.t2_sklad_harakat(kompaniya_id,obyekt_id,operatsiya,sana,nomi,obyomi,narx) values
      (1,1,'prixod','2026-03-05','Beton M300',10,100),
      (1,1,'prixod','2026-03-06','Sement',5,200),
      (1,1,'prixod','2026-03-07','БЕТОН М300',2,200),
      (1,1,'prixod','2026-03-08','Armatura',4,null),
      (2,3,'prixod','2026-03-05','Beton M300',1,999);
    insert into public.t2_qarz_asos(kompaniya_id,tur,sana,summa,shartnoma_id,sklad_harakat_id,hujjat_raqam) values
      (1,'yetkazib_berish','2026-03-05',1120,1,1,'NAKL-1'),
      (1,'yetkazib_berish','2026-03-06',1120,1,2,'NAKL-2');`);
}
const proj = `select sana::text, dt_kod, kt_kod, summa::text, kontragent_id, shartnoma_id, obyekt_id, manba_tur, manba_id, qism, tur, kat, material, qator_id from public.t2_bux_provodka order by manba_tur, manba_id, qism, sana, dt_kod, kt_kod, summa`;
const netM29 = `select kat, material, obyekt_id, dt_kod, kt_kod, sum(summa)::text s from public.t2_bux_provodka where manba_tur='m29' group by 1,2,3,4,5 order by 2,1`;
const pk = (db) => call(db, `select public.t2_bux_pul_korinish_v1(1,10,null,null) as r`);
const jur = (db) => call(db, `select public.t2_bux_jurnal_v1(1,10,null,null,null,null,null,2000) as r`);
const defOf = async (db, sig) => (await q(db, `select pg_get_functiondef(to_regprocedure($1)) d`, [sig]))[0].d;


// ---------- yordamchilar ----------
const UST = `select public.t2_bux_ustama_taqsimot_v1(10,1,$1,$2,$3,$4) as r`;
const ust = (db, dan, gacha = null, dry = false) => call(db, UST, [dan, gacha, dry, randomUUID()]);
const TAN = `select public.t2_bux_tannarx_ulushli_v1(10,1,$1,$2,$3,$4) as r`;
const tan = (db, dan, gacha = null, dry = false) => call(db, TAN, [dan, gacha, dry, randomUUID()]);
const qolda = (db, sana, dt, kt, summa, obyekt = null) => call(db, `select public.t2_bux_qolda_provodka_v1(10,1,$1,$2,$3,$4,null,null,$5,'t',$6) as r`, [sana, dt, kt, summa, obyekt, randomUUID()]);
const sumQ = async (db, where) => (await q(db, `select coalesce(sum(summa),0)::text s from public.t2_bux_provodka where kompaniya_id=1 and ${where}`))[0].s;
const ustamaByObj = async (db, oy) => Object.fromEntries((await q(db, `select obyekt_id, sum(summa)::text s from public.t2_bux_provodka where kompaniya_id=1 and manba_tur='ustama' and dt_kod='2010' and to_char(sana,'YYYY-MM')=$1 group by 1 order by 1`, [oy])).map((x) => [x.obyekt_id, x.s]));
const cntUstOy = async (db, oy) => (await q(db, `select count(*)::int n from public.t2_bux_provodka where manba_tur='ustama' and to_char(sana,'YYYY-MM')=$1`, [oy]))[0].n;
const cntUst = async (db) => (await q(db, `select count(*)::int n from public.t2_bux_provodka where manba_tur='ustama'`))[0].n;
async function seed3(db) {
  await seed(db);
  await db.exec(`insert into public.t2_obyekt(nom,kompaniya_id) values ('O3',1);`); // id 4 (1,2 - A, 3 - B, 4 - A)
}
const O1 = 1, O2 = 2, O3 = 4;

// ================= OLD-vs-NEW: ustama o'chirilgan -> jurnal AYNAN bir xil =================
const oldDb = await nuevo(S1, S2);
const newDb = await nuevo(S1, S2, S3);
for (const db of [oldDb, newDb]) { await seed3(db); await ombor(db); }
for (const db of [oldDb, newDb]) await db.exec(`insert into public.t2_xarajat(kompaniya_id,obyekt_id,sana,kat,summa) values
  (1,1,'2026-03-10','МАШ',100),(1,2,'2026-03-11','МАШ',200),(1,4,'2026-03-12','ОБ',200),(1,1,'2026-03-13','NAK',1000.01)`);
// NAK qoidasi o'chirilgan (dt NULL): NAK xarajat jurnalga tushmaydi -> eski zanjir bilan bir xil
await newDb.exec(`update public.t2_bux_moslik set dt_kod=null, kt_kod=null where kompaniya_id=1 and kalit='xarajat.nak'`);
for (const db of [oldDb, newDb]) await sync(db);
assert.ok((await q(oldDb, proj)).length >= 5);
assert.deepEqual(await q(newDb, proj), await q(oldDb, proj), 'OLD-vs-NEW: ustama o\'chirilgan -> jurnal bir xil');
assert.deepEqual(await pk(newDb), await pk(oldDb), 'OLD-vs-NEW: pul_korinish bir xil');
assert.deepEqual(await jur(newDb), await jur(oldDb), 'OLD-vs-NEW: jurnal RPC bir xil');
// NAK xarajat, qoida yoqilgan, lekin NAK qatori YO'Q: ham bir xil
const old2 = await nuevo(S1, S2); const new2 = await nuevo(S1, S2, S3);
for (const db of [old2, new2]) { await seed3(db); await ombor(db); await db.exec(`insert into public.t2_xarajat(kompaniya_id,obyekt_id,sana,kat,summa) values (1,1,'2026-03-10','МАШ',100)`); await sync(db); }
assert.deepEqual(await q(new2, proj), await q(old2, proj), 'OLD-vs-NEW: NAK qatori yo\'q -> bir xil');
for (const sig of ['public._t2_bux_sync(bigint,bigint,text[],jsonb,boolean)', 'public.t2_bux_tannarx_v1(bigint,bigint,date,text,boolean,uuid)', 'public.t2_bux_pul_korinish_v1(bigint,bigint,date,date)']) {
  assert.equal(await defOf(newDb, sig), await defOf(oldDb, sig), sig + ' o\'zgarmagan');
}
// qoida o'chirilgan: RPC rad, jurnalga tegmaydi
await newDb.exec(`update public.t2_bux_moslik set dt_kod=null, kt_kod=null where kompaniya_id=1 and kalit='ustama.taqsimot'`);
let r = await ust(newDb, '2026-03-01');
assert.deepEqual([r.ok, r.code, r.sabab], [false, 'QOIDA_OCHIRILGAN', 'qoida_yoq']); assert.equal(await cntUst(newDb), 0);
assert.deepEqual(await q(newDb, proj), await q(oldDb, proj));
// seed qoidalari: shablon + mavjud kompaniya
const rules = await q(newDb, `select kalit, dt_kod, kt_kod, qiymat::text from public.t2_bux_moslik where kompaniya_id=2 and kalit in ('xarajat.nak','ustama.taqsimot','ustama.qoldiq','param.ustama_baza','param.ustama_ulush') order by kalit`);
assert.deepEqual(rules, [
  { kalit: 'param.ustama_baza', dt_kod: null, kt_kod: null, qiymat: '1' }, { kalit: 'param.ustama_ulush', dt_kod: null, kt_kod: null, qiymat: '100' },
  { kalit: 'ustama.qoldiq', dt_kod: '9420', kt_kod: '2510', qiymat: null }, { kalit: 'ustama.taqsimot', dt_kod: '2010', kt_kod: '2510', qiymat: null }, { kalit: 'xarajat.nak', dt_kod: '2510', kt_kod: '6010', qiymat: null }]);
const mid = await nuevo(S1, S2); await seed(mid); await mid.exec(await sql(`../migrations/${S3}.sql`));
assert.equal((await q(mid, `select count(*)::int n from public.t2_bux_moslik where kalit in ('xarajat.nak','ustama.taqsimot','ustama.qoldiq','param.ustama_baza','param.ustama_ulush')`))[0].n, 10, 'mavjud kompaniyalar (2 ta) uchun 5 qoida');
await mid.exec(await sql(`../migrations/${S3}.sql`)); // takror qo'llash xavfsiz
assert.equal((await q(mid, `select count(*)::int n from public.t2_bux_moslik where kalit like 'ustama.%'`))[0].n, 4);

// ================= 1-oy (2026-03): NAK -> 2510 -> obyektlarga (tiyingacha), qoldiq yo'q =================
const db = await nuevo(S1, S2, S3);
await seed3(db);
await db.exec(`insert into public.t2_xarajat(kompaniya_id,obyekt_id,sana,kat,summa) values
  (1,1,'2026-03-10','МАШ',100),(1,2,'2026-03-11','МАШ',200),(1,4,'2026-03-12','ОБ',200),
  (1,null,'2026-03-13','NAK',1000.01),(1,null,'2026-03-15','NAK',77)`);
await db.exec(`update public.t2_xarajat set holat='bekor' where summa=77`);
await db.exec(`insert into public.t2_xarajat(kompaniya_id,obyekt_id,sana,kat,summa) values (2,3,'2026-03-13','NAK',5000)`); // boshqa kompaniya
await sync(db);
assert.equal(await sumQ(db, `dt_kod='2510'`), '1000.01', 'NAK -> Dt 2510 (bekor tushmaydi; boshqa kompaniya tushmaydi)');
assert.equal(await sumQ(db, `dt_kod='2010'`), '500.00', 'to\'g\'ri xarajat 2010 (ustamasiz) - NAK 2010 ga TUSHMAYDI');
const nakRow = (await q(db, `select kat, kt_kod, obyekt_id from public.t2_bux_provodka where dt_kod='2510'`))[0];
assert.deepEqual(nakRow, { kat: 'NAK', kt_kod: '6010', obyekt_id: null });
let dry = await ust(db, '2026-03-15', null, true);
assert.equal(dry.ok, true); assert.equal(dry.dry, true); assert.equal(dry.oylar[0].holat, 'ko_rik'); assert.equal(await cntUst(db), 0, 'ko\'rik jurnalga yozmaydi');
assert.equal(Number(dry.oylar[0].pool), 1000.01); assert.equal(Number(dry.oylar[0].baza), 500);
r = await ust(db, '2026-03-01');
assert.equal(r.yozildi, 3); assert.equal(r.oylar[0].holat, 'yozildi');
assert.deepEqual(await ustamaByObj(db, '2026-03'), { [O1]: '200.00', [O2]: '400.01', [O3]: '400.00' }, 'eng katta qoldiq usuli: 200.00 / 400.01 / 400.00');
assert.equal(await sumQ(db, `manba_tur='ustama' and dt_kod='2010'`), '1000.01', 'taqsimot yig\'indisi AYNAN 2510 oyligiga teng');
const saldo2510 = (await q(db, `select (coalesce(sum(case when dt_kod='2510' then summa end),0) - coalesce(sum(case when kt_kod='2510' then summa end),0))::text s from public.t2_bux_provodka where kompaniya_id=1`))[0].s;
assert.equal(saldo2510, '0.00', '2510 qoldig\'i 0: hammasi 2010 ga o\'tdi');
assert.deepEqual((await q(db, `select distinct kat from public.t2_bux_provodka where manba_tur='ustama'`)), [{ kat: 'NAK' }]);
assert.equal(await sumQ(db, `dt_kod='9420'`), '0', 'qoldiq yo\'q (ulush 100)');
// pul ko'rinishi: obyekt xarajati = to'g'ri + ustama; jami xarajat = 500 + 1000.01
const pkx = (await pk(db)).jami; assert.equal(Number(pkx.xarajat), 1500.01);
// delta idempotent
r = await ust(db, '2026-03-01'); assert.equal(r.yozildi, 0); assert.equal(r.oylar[0].holat, 'ozgarish_yoq');
const n0 = (await q(db, 'select count(*)::int n from public.t2_bux_provodka'))[0].n; await ust(db, '2026-03-01'); assert.equal((await q(db, 'select count(*)::int n from public.t2_bux_provodka'))[0].n, n0);
// operation_id takrori: o'sha natija, yangi yozuv yo'q
const op = randomUUID(); const a1 = await call(db, UST, ['2026-03-01', null, false, op]); const a2 = await call(db, UST, ['2026-03-01', null, false, op]); assert.deepEqual(a1, a2);
// sinxron ustama provodkalariga tegmaydi (manba 'ustama' sinxron turlarida emas)
const k0 = await cntUst(db); await sync(db); assert.equal(await cntUst(db), k0); assert.equal(await sumQ(db, `manba_tur='ustama'`), '1000.01');

// ================= manba o'zgarsa faqat FARQ =================
await db.exec(`insert into public.t2_xarajat(kompaniya_id,obyekt_id,sana,kat,summa) values (1,null,'2026-03-20','NAK',99.99)`);
await sync(db);
r = await ust(db, '2026-03-01');
assert.equal(r.oylar[0].qatorlar.length, 3, 'har obyektga faqat farq');
assert.equal(await sumQ(db, `manba_tur='ustama' and dt_kod='2010'`), '1100.00');
assert.deepEqual(await ustamaByObj(db, '2026-03'), { [O1]: '220.00', [O2]: '440.00', [O3]: '440.00' });
// 2010 jami = to'g'ri 500 + ustama 1100 (ikki marta sanash yo'q); 2510 qoldig'i 0
assert.equal(await sumQ(db, `dt_kod='2010'`), '1600.00');
r = await ust(db, '2026-03-01'); assert.equal(r.yozildi, 0);
// NAK xarajat bekor -> storno (taqsimot kamayadi)
await db.exec(`update public.t2_xarajat set holat='bekor' where summa=99.99`); await sync(db);
r = await ust(db, '2026-03-01'); assert.equal(await sumQ(db, `manba_tur='ustama' and dt_kod='2010'`), '1000.01');
assert.deepEqual(await ustamaByObj(db, '2026-03'), { [O1]: '200.00', [O2]: '400.01', [O3]: '400.00' });
assert.ok((await q(db, `select count(*)::int n from public.t2_bux_provodka where manba_tur='ustama' and summa < 0`))[0].n >= 3, 'storno: manfiy yozuvlar (jurnal o\'zgarmas)');

// ================= 2-oy (aprel): ulush 60% -> qoldiq 9420 =================
await db.exec(`update public.t2_bux_moslik set qiymat=60 where kompaniya_id=1 and kalit='param.ustama_ulush'`);
await db.exec(`insert into public.t2_xarajat(kompaniya_id,obyekt_id,sana,kat,summa) values
  (1,1,'2026-04-05','МАШ',300),(1,2,'2026-04-06','МАШ',100),(1,null,'2026-04-07','NAK',1000)`);
await sync(db);
r = await ust(db, '2026-04-20');
assert.equal(Number(r.oylar[0].taqsimot), 600); assert.equal(Number(r.oylar[0].qoldiq), 400);
assert.deepEqual(await ustamaByObj(db, '2026-04'), { [O1]: '450.00', [O2]: '150.00' });
assert.equal(await sumQ(db, `dt_kod='9420' and kt_kod='2510'`), '400.00', 'qoldiq Dt 9420 / Kt 2510');
assert.equal((await q(db, `select (coalesce(sum(case when dt_kod='2510' then summa end),0) - coalesce(sum(case when kt_kod='2510' then summa end),0))::text s from public.t2_bux_provodka where kompaniya_id=1`))[0].s, '0.00');
assert.equal(Number((await pk(db)).jami.davr_xarajat), 400, 'pul_korinish: 9420 davr xarajati');
r = await ust(db, '2026-04-01'); assert.equal(r.yozildi, 0, 'qoldiq ham delta');
for (const bad of [0, 101, null]) {
  await db.exec(`update public.t2_bux_moslik set qiymat=${bad === null ? 'null' : bad} where kompaniya_id=1 and kalit='param.ustama_ulush'`);
  r = await ust(db, '2026-04-01'); assert.deepEqual([r.ok, r.sabab], [false, 'ulush_notogri'], 'ulush ' + bad);
}
await db.exec(`update public.t2_bux_moslik set qiymat=60 where kompaniya_id=1 and kalit='param.ustama_ulush'`);
// qoldiq qoidasi o'chirilsa 2510 da qoladi
await db.exec(`update public.t2_bux_moslik set dt_kod=null where kompaniya_id=1 and kalit='ustama.qoldiq'`);
r = await ust(db, '2026-04-01'); assert.equal(Number(r.oylar[0].qoldiq === null ? 0 : 1), 0, 'qoldiq qoidasi yo\'q: qoldiq null');
assert.equal(await sumQ(db, `dt_kod='9420'`), '0.00', 'qoldiq qoidasi o\'chirilgach 9420 storno qilindi (2510 da qoladi)');
await db.exec(`update public.t2_bux_moslik set dt_kod='9420' where kompaniya_id=1 and kalit='ustama.qoldiq'`);
await ust(db, '2026-04-01'); assert.equal(await sumQ(db, `dt_kod='9420'`), '400.00');

// ================= 3-oy (may): baza yo'q -> sabab, 0 emas, 2510 da qoladi =================
await db.exec(`insert into public.t2_xarajat(kompaniya_id,obyekt_id,sana,kat,summa) values (1,null,'2026-05-07','NAK',50)`);
await sync(db);
r = await ust(db, '2026-05-01');
assert.deepEqual([r.oylar[0].holat, r.oylar[0].sabab, r.oylar[0].taqsimot, r.oylar[0].baza], ['baza_yoq', 'baza_yoq', null, null], 'baza yo\'q: null + sabab (0 emas)');
assert.equal(Number(r.oylar[0].pool), 50); assert.equal(r.yozildi, 0);
// ustama yo'q oy
r = await ust(db, '2026-08-01'); assert.deepEqual([r.oylar[0].holat, r.oylar[0].pool], ['ustama_yoq', null]);

// ================= yopiq oy: o'tkaziladi va sanaladi =================
await db.exec(`insert into public.t2_bux_davr(kompaniya_id, oy, holat) values (1, '2026-03-01', 'yopiq'), (1, '2026-04-01', 'yopiq')`);
const pc = (await q(db, 'select count(*)::int n from public.t2_bux_provodka'))[0].n;
r = await ust(db, '2026-03-01', '2026-05-01');
assert.equal(r.yopiq_otkazildi, 2); assert.deepEqual(r.oylar.map((x) => x.holat), ['yopiq_otkazildi', 'yopiq_otkazildi', 'baza_yoq']);
assert.equal((await q(db, 'select count(*)::int n from public.t2_bux_provodka'))[0].n, pc, 'yopiq oyga hech narsa yozilmadi');
r = await tan(db, '2026-03-01', '2026-04-01'); assert.equal(r.yopiq_otkazildi, 2);
// ochiq davr_blok=false: yoziladi va ogohlantiradi
await db.exec(`insert into public.t2_bux_sozlama(kompaniya_id, davr_blok) values (1, false) on conflict (kompaniya_id) do update set davr_blok=false`);
r = await ust(db, '2026-03-01'); assert.equal(r.yopiq_ogohlantirish, 1); assert.equal(r.oylar[0].holat, 'yopiq_ogohlantirish');
await db.exec(`update public.t2_bux_sozlama set davr_blok=true where kompaniya_id=1; delete from public.t2_bux_davr where kompaniya_id=1`);
// davr xatolari
assert.equal((await ust(db, null)).code, 'DAVR_NOTOGRI'); assert.equal((await ust(db, '2026-05-01', '2026-01-01')).code, 'DAVR_NOTOGRI'); assert.equal((await ust(db, '2020-01-01', '2026-01-01')).code, 'DAVR_NOTOGRI');
// ruxsat + tenant
await assert.rejects(() => call(db, `select public.t2_bux_ustama_taqsimot_v1(20,1,'2026-03-01',null,false,$1) as r`, [randomUUID()]), /PERMISSION_DENIED/);
await assert.rejects(() => call(db, `select public.t2_bux_tannarx_ulushli_v1(20,1,'2026-03-01',null,false,$1) as r`, [randomUUID()]), /PERMISSION_DENIED/);
assert.deepEqual(await q(db, `select has_function_privilege('authenticated','public.t2_bux_ustama_taqsimot_v1(bigint,bigint,date,date,boolean,uuid,integer)','execute') a, has_function_privilege('service_role','public.t2_bux_ustama_taqsimot_v1(bigint,bigint,date,date,boolean,uuid,integer)','execute') s`), [{ a: false, s: true }]);
assert.equal((await q(db, `select count(*)::int n from public.t2_bux_provodka where kompaniya_id=2`))[0].n, 0, 'boshqa kompaniya jurnaliga tegilmagan');

// ================= baza = daromad (param.ustama_baza=2) =================
await db.exec(`update public.t2_bux_moslik set qiymat=100 where kompaniya_id=1 and kalit='param.ustama_ulush'; update public.t2_bux_moslik set qiymat=2 where kompaniya_id=1 and kalit='param.ustama_baza'`);
await qolda(db, '2026-06-10', '4010', '9010', 300, O1); await qolda(db, '2026-06-11', '4010', '9010', 100, O2); await qolda(db, '2026-06-12', '2510', '6010', 400);
r = await ust(db, '2026-06-01');
assert.deepEqual(await ustamaByObj(db, '2026-06'), { [O1]: '300.00', [O2]: '100.00' }, 'baza = daromad 9010');
await db.exec(`update public.t2_bux_moslik set qiymat=3 where kompaniya_id=1 and kalit='param.ustama_baza'`);
assert.equal((await ust(db, '2026-06-01')).sabab, 'baza_notogri');
await db.exec(`update public.t2_bux_moslik set qiymat=1 where kompaniya_id=1 and kalit='param.ustama_baza'`);
// boshlang'ich saldo 2510 oyligi sanalmaydi (qolda emas, manba boshlangich_saldo)
await db.exec(`insert into public.t2_bux_provodka(kompaniya_id,sana,dt_kod,kt_kod,summa,manba_tur,qism,tur) values (1,'2026-07-05','2510','8710',999,'boshlangich_saldo','asosiy','qolda'),(1,'2026-07-06','2010','8710',500,'boshlangich_saldo','asosiy','qolda')`);
r = await ust(db, '2026-07-01'); assert.equal(r.oylar[0].holat, 'ustama_yoq', 'boshlang\'ich saldo ustama puli emas');

// ================= p_baza: shu yurgizish uchun bazani tanlash; holat RPC; hujjat yorliqlari =================
await db.exec(`insert into public.t2_xarajat(kompaniya_id,obyekt_id,sana,kat,summa) values (1,1,'2026-10-05','МАШ',100),(1,2,'2026-10-06','МАШ',300),(1,null,'2026-10-07','NAK',400)`);
await sync(db); await qolda(db, '2026-10-10', '4010', '9010', 300, O1); await qolda(db, '2026-10-11', '4010', '9010', 100, O2);
const ustB = (dry, baza) => call(db, `select public.t2_bux_ustama_taqsimot_v1(10,1,'2026-10-01',null,$1,$2,$3) as r`, [dry, randomUUID(), baza]);
r = await ustB(true, null); assert.deepEqual(r.oylar[0].qatorlar.map((x) => Number(x.summa)), [100, 300], 'sukut baza=1 (togri xarajat)');
r = await ustB(true, 2); assert.deepEqual(r.oylar[0].qatorlar.map((x) => Number(x.summa)), [300, 100], 'p_baza=2 (daromad): korik'); assert.equal(r.baza_turi, 2);
assert.equal(await cntUstOy(db, '2026-10'), 0, 'korik yozmaydi');
assert.equal((await ustB(false, 3)).code, 'BAZA_NOTOGRI');
r = await ustB(false, 2); assert.deepEqual(await ustamaByObj(db, '2026-10'), { [O1]: '300.00', [O2]: '100.00' });
const h = await call(db, `select public.t2_bux_ustama_holat_v1(1,10) as r`);
assert.equal(h.ok, true); assert.equal(h.qoida.yoqilgan, true); assert.equal(h.tannarx.yoqilgan, true); assert.ok(h.nak_soni === 4);
await assert.rejects(() => call(db, `select public.t2_bux_ustama_holat_v1(1,20) as r`), /PERMISSION_DENIED/);
const lab = (await jur(db)).qatorlar.filter((x) => x.manba_tur === 'ustama').map((x) => x.hujjat);
assert.ok(lab.includes('Ustama taqsimoti: O1') && lab.every((x) => /^Ustama (taqsimoti: |qoldig)/.test(x)), 'hujjat yorligi: ' + [...new Set(lab)].join('|'));
assert.equal(await call(db, `select public._t2_bux_hujjat_nomi(1,'tannarx',1) as r`), 'Tannarx: O1');
assert.equal(await call(db, `select public._t2_bux_hujjat_nomi(1,'forma3',null) as r`), null, 'boshqa turlar ozgarmagan');

// ================= tannarx ulushli =================
const tdb = await nuevo(S1, S2, S3); await seed3(tdb);
await tdb.exec(`insert into public.t2_forma3(kompaniya_id,obyekt_id,holat,davr_oxiri,bajarilgan_f2_summa) values (1,1,'imzolangan','2026-03-31',1000),(1,1,'bekor','2026-03-31',5000),(1,1,'tayyor','2026-09-30',777)`);
await tdb.exec(`insert into public.t2_xarajat(kompaniya_id,obyekt_id,sana,kat,summa) values (1,1,'2026-03-10','МАШ',1000),(1,2,'2026-03-10','МАШ',500),(1,4,'2026-03-10','МАШ',400)`);
await sync(tdb);
await qolda(tdb, '2026-03-20', '4010', '9010', 600, O1); await qolda(tdb, '2026-03-21', '4010', '9010', 300, O2);
const t9110 = async (o) => (await q(tdb, `select coalesce(sum(summa),0)::text s from public.t2_bux_provodka where manba_tur='tannarx' and dt_kod='9110' and obyekt_id=$1`, [o]))[0].s;
r = await tan(tdb, '2026-03-01', null, true);
const byO = Object.fromEntries(r.oylar[0].qatorlar.map((x) => [x.obyekt_id, x]));
assert.equal(Number(byO[O1].summa), 600); assert.equal(Number(byO[O1].ulush), 0.6); assert.equal(byO[O2].summa, null, 'F-2 bazasi yo\'q: null (0 emas)'); assert.equal(byO[O2].sabab, 'f2_baza_yoq');
assert.equal(byO[O3], undefined, 'daromadsiz obyekt: maqsad 0, o\'zgarish yo\'q');
assert.equal(await t9110(O1), '0', 'ko\'rik yozmaydi');
r = await tan(tdb, '2026-03-01');
assert.equal(r.yozildi, 1); assert.equal(await t9110(O1), '600.00'); assert.equal(await t9110(O2), '0'); assert.equal(r.oylar[0].baza_yoq_soni, 1);
assert.equal((await tan(tdb, '2026-03-01')).yozildi, 0, 'tannarx delta idempotent');
await qolda(tdb, '2026-03-25', '4010', '9010', 400, O1);
r = await tan(tdb, '2026-03-01'); assert.equal(await t9110(O1), '1000.00', 'daromad 1000 / F-2 1000 -> butun xarajat; faqat farq 400');
assert.equal((await q(tdb, `select summa::text s from public.t2_bux_provodka where manba_tur='tannarx' and obyekt_id=1 order by id desc limit 1`))[0].s, '400.00');
await qolda(tdb, '2026-03-26', '4010', '9010', 200, O1);
assert.equal((await tan(tdb, '2026-03-01')).yozildi, 0, 'daromad F-2 dan oshsa ulush 1 bilan cheklanadi');
// mavjud (hammasi) usul bilan BIR yig'ma: ikki marta sanalmaydi
r = await call(tdb, `select public.t2_bux_tannarx_v1(10,1,'2026-03-01','yop',false,$1) as r`, [randomUUID()]);
assert.equal(await t9110(O1), '1000.00', 'eski usul: o\'sha yig\'ma, takror yo\'q'); assert.equal(await t9110(O2), '500.00'); assert.equal(await t9110(O3), '0');
assert.equal((await tan(tdb, '2026-03-01')).yozildi, 0);
// ustama + ulushli tannarx: 2010 yig'masi ustamani ham o'z ichiga oladi (bir marta)
await tdb.exec(`update public.t2_xarajat set holat='bekor' where obyekt_id is not null; insert into public.t2_xarajat(kompaniya_id,obyekt_id,sana,kat,summa) values (1,1,'2026-04-02','МАШ',1000),(1,null,'2026-04-03','NAK',200)`);
await sync(tdb); await ust(tdb, '2026-04-01');
assert.equal(await sumQ(tdb, `manba_tur='ustama' and dt_kod='2010' and to_char(sana,'YYYY-MM')='2026-04'`), '200.00');
// tannarx bekor (qoida o'chirilgan) -> rad
await tdb.exec(`update public.t2_bux_moslik set dt_kod=null where kalit='tannarx.yopish'`);
assert.equal((await tan(tdb, '2026-03-01')).code, 'QOIDA_OCHIRILGAN');
await tdb.exec(`update public.t2_bux_moslik set dt_kod='9110' where kalit='tannarx.yopish'`);

// ================= rollback: S2 holatiga qaytadi; jurnaldagi ustama QOLADI; NAK qator bo'lsa rad =================
const ust0 = await cntUst(db);
const rb = await sql(`../migrations/${S3}.rollback.sql`);
await assert.rejects(() => db.exec(rb), /ROLLBACK_RAD/); await db.exec('rollback');
await db.exec(`update public.t2_xarajat set kat = null where kat = 'NAK'`);
await db.exec(rb);
assert.equal((await q(db, `select to_regproc('public.t2_bux_ustama_taqsimot_v1') a, to_regprocedure('public._t2_bux_kerak_v3_s3asos(bigint)') b`))[0].a, null);
assert.equal(await cntUst(db), ust0, 'jurnal o\'zgarmas');
assert.equal((await q(db, `select count(*)::int n from public.t2_bux_moslik where kalit like 'ustama.%' or kalit='xarajat.nak' or kalit like 'param.ustama%'`))[0].n, 0);
assert.equal(await defOf(db, 'public._t2_bux_kerak_v3(bigint)'), await defOf(oldDb, 'public._t2_bux_kerak_v3(bigint)'), 'rollback: v3 S2 dagi bilan bir xil');
assert.equal(await defOf(db, 'public._t2_bux_hujjat_nomi(bigint,text,bigint)'), await defOf(oldDb, 'public._t2_bux_hujjat_nomi(bigint,text,bigint)'), 'rollback: hujjat yorligi S2 dagi bilan bir xil');
assert.equal((await q(db, `select to_regproc('public.t2_bux_ustama_holat_v1') a`))[0].a, null);
await db.exec(await sql(`../migrations/${S3}.sql`)); // qayta qo'llash
await sync(db);
console.log('bux-ustama-tannarx-pglite: OK');
