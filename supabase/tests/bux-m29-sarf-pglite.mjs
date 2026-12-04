// S2 (ADR_BUXGALTERIYA_DAFTAR §2.4/§3.2/§4): M-29 narxli sarf -> daftar 2010 (obyekt, kat=МАТ, material). FAQAT sintetik pglite; prod DB ga tegilmaydi.
// Haqiqiy t2_bux migratsiyalari (asos, rpc, yadro_v2, p2, p3, p4) + S1 + S2 yuklanadi; tashqi jadvallar - minimal stub.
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

// ================= OLD-vs-NEW: M-29 qatorlari yo'q bo'lsa jurnal AYNAN bir xil =================
const oldDb = await nuevo(S1);          // S1 gacha
const newDb = await nuevo(S1, S2);      // S1 + S2
for (const db of [oldDb, newDb]) { await seed(db); await ombor(db); }
// m29 hujjat jadvali bo'sh, lekin boshqa 'rasxod' harakatlar (eski trigger, qo'lda) bor: ular 2010 ga TUSHMAYDI
for (const db of [oldDb, newDb]) await db.exec(`insert into public.t2_sklad_harakat(kompaniya_id,obyekt_id,operatsiya,sana,nomi,obyomi,narx,manba) values
  (1,1,'rasxod','2026-03-09','Beton M300',3,100,'trigger'),(1,1,'rasxod','2026-03-09','Sement',1,null,null)`);
for (const db of [oldDb, newDb]) await sync(db);
assert.ok((await q(oldDb, proj)).length >= 2, 'prixod provodkalari yozilgan');
assert.deepEqual(await q(newDb, proj), await q(oldDb, proj), 'OLD-vs-NEW: M-29 yo\'q -> jurnal bir xil (kat/material/qator_id ham)');
assert.deepEqual(await pk(newDb), await pk(oldDb), 'OLD-vs-NEW: pul_korinish bir xil');
assert.deepEqual(await jur(newDb), await jur(oldDb), 'OLD-vs-NEW: jurnal RPC (hujjat yorliqlari) bir xil');
for (const db of [oldDb, newDb]) await db.exec(`update public.t2_qarz_asos set summa = 2240 where id = 1; update public.t2_qarz_asos set holat = 'bekor' where id = 2;`);
for (const db of [oldDb, newDb]) await sync(db);
assert.deepEqual(await q(newDb, proj), await q(oldDb, proj), 'OLD-vs-NEW: o\'zgarish + bekor');
const dry0 = await call(newDb, `select public.t2_bux_avto_provodka_v1(10,1,true,$1) as r`, [randomUUID()]);
assert.equal(dry0.yangi + dry0.storno, 0, 'sinxron idempotent');
assert.equal((await q(newDb, `select count(*)::int n from public.t2_bux_provodka where manba_tur='m29'`))[0].n, 0);
assert.deepEqual(await call(newDb, `select public._t2_bux_turlar() as r`), ['forma3', 'tolov', 'ombor_kirim', 'qarz_yetkazish', 'qarz_ish', 'qarz_tolov', 'qarz_boshlangich', 'xarajat', 'taqdim', 'ish_haqi', 'm29']);

// ================= qoida seed: yangi kompaniya (shablon) va mavjud kompaniya (migratsiya) =================
const qoida = async (db, k) => (await q(db, `select dt_kod, kt_kod from public.t2_bux_moslik where kompaniya_id=$1 and kalit='m29.sarf'`, [k]))[0];
assert.deepEqual(await qoida(newDb, 1), { dt_kod: '2010', kt_kod: '1010' }, 'shablon: yangi kompaniya');
const mid = await nuevo(S1);
await seed(mid);
await mid.exec(`update public.t2_bux_moslik set dt_kod = null, kt_kod = null where kompaniya_id = 2 and kalit = 'xarid.ombor'; update public.t2_bux_moslik set dt_kod = '1050' where kompaniya_id = 1 and kalit = 'xarid.ombor'`);
await mid.exec(await sql(`../migrations/${S2}.sql`));
assert.deepEqual(await qoida(mid, 1), { dt_kod: '2010', kt_kod: '1050' }, 'mavjud kompaniya: Kt = xarid.ombor Dt (1050)');
assert.deepEqual(await qoida(mid, 2), { dt_kod: null, kt_kod: null }, 'xarid.ombor o\'chirilgan -> m29 ham o\'chirilgan');
await mid.exec(await sql(`../migrations/${S2}.sql`)); // takror qo'llash xavfsiz (qoida o'zgarmaydi)
assert.deepEqual(await qoida(mid, 1), { dt_kod: '2010', kt_kod: '1050' });
assert.equal((await q(mid, `select count(*)::int n from public.t2_bux_moslik where kalit='m29.sarf'`))[0].n, 2);

// ================= M-29 sarf: narx = o'rtacha prixod / harakat narxi; narxsiz -> provodka YO'Q =================
await newDb.exec(`
  insert into public.t2_m29_hujjat(kompaniya_id,obyekt_id,davr) values (1,1,'2026-03'),(2,3,'2026-03');
  insert into public.t2_sklad_harakat(kompaniya_id,obyekt_id,operatsiya,sana,nomi,birligi,obyomi,narx,manba,m29_hujjat_id) values
    (1,1,'rasxod','2026-03-31','Beton M300','m3',3,null,'m29',1),
    (1,1,'rasxod','2026-03-31','Sement','kg',2,null,'m29',1),
    (1,1,'rasxod','2026-03-31','Armatura','kg',1,null,'m29',1),
    (1,1,'rasxod','2026-03-31','Qum','m3',5,null,'m29',1),
    (1,1,'rasxod','2026-03-31','БЕТОН М300','m3',1,90,'m29',1),
    (2,3,'rasxod','2026-03-31','Beton M300','m3',1,null,'m29',2);`);
const prixodBeton = (10 * 100 + 2 * 200) / 12; // 116.666...
const bahoBeton = Math.round(3 * prixodBeton * 100) / 100; // 350.00
let r = await sync(newDb);
const m29 = await q(newDb, `select manba_id, summa::text s, dt_kod, kt_kod, obyekt_id, kat, material, qator_id, kontragent_id, shartnoma_id from public.t2_bux_provodka where manba_tur='m29' order by manba_id`);
const byMat = Object.fromEntries(m29.map((x) => [x.manba_id + ':' + x.material, x]));
assert.equal(m29.length, 3, 'beton (o\'rtacha), sement (o\'rtacha), beton kirill (harakat narxi); armatura/qum narxsiz -> provodka yo\'q');
assert.deepEqual(m29.map((x) => [x.material, x.s]), [['beton m300', String(bahoBeton.toFixed(2))], ['sement', '400.00'], ['beton m300', '90.00']], 'sarf = obyomi x narx (tiyingacha); kirill/lotin bitta kalit');
assert.ok(m29.every((x) => x.dt_kod === '2010' && x.kt_kod === '1010' && x.obyekt_id === 1 && x.kat === 'МАТ' && x.qator_id === null && x.kontragent_id === null && x.shartnoma_id === null), 'Dt 2010 / Kt 1010, obyekt, kat=МАТ, qator_id NULL (M-29 qatorida smeta qator bog\'i yo\'q)');
assert.equal((await q(newDb, `select count(*)::int n from public.t2_bux_provodka where manba_tur='m29' and obyekt_id is distinct from 1`))[0].n, 0, 'boshqa kompaniya M-29 si bu kompaniyaga tushmaydi');
assert.equal((await q(newDb, `select count(*)::int n from public.t2_bux_provodka where kompaniya_id=2`))[0].n, 0, 'B kompaniya: avto-sinxron yurgizilmagan -> provodka yo\'q');
// ikki marta sanash YO'Q: prixod Dt 1010 (zaxira), 2010 ga M-29 dan boshqa hech narsa tushmaydi (t2_xarajat МАТ ham)
await newDb.exec(`insert into public.t2_xarajat(kompaniya_id,obyekt_id,sana,kat,summa) values (1,1,'2026-03-10','МАТ',2500)`);
await sync(newDb);
const d2010 = await q(newDb, `select manba_tur, kat, sum(summa)::text s from public.t2_bux_provodka where dt_kod='2010' group by 1,2 order by 1`);
assert.deepEqual(d2010, [{ manba_tur: 'm29', kat: 'МАТ', s: (bahoBeton + 400 + 90).toFixed(2) }], '2010 Dt: faqat m29 (xarajat МАТ tushmaydi)');
const SOF = (bahoBeton + 400 + 90).toFixed(2);
const k1010 = (await q(newDb, `select coalesce(sum(case when dt_kod='1010' then summa else 0 end),0)::text d, coalesce(sum(case when kt_kod='1010' then summa else 0 end),0)::text k from public.t2_bux_provodka`))[0];
assert.equal(k1010.d, '2240.00', 'prixod Dt 1010 (qarz asosi) o\'zgarmagan'); assert.equal(k1010.k, SOF, 'M-29 sarf Kt 1010 = 2010 Dt (zaxira -> xarajat, balans muvozanatda)');
const jami = (await q(newDb, `select sum(summa)::text s from public.t2_bux_provodka where dt_kod='2010' and manba_tur='m29'`))[0].s;
assert.equal(jami, SOF);
// pul ko'rinishi: xarajat jami va МАТ kesimi M-29 dan
const sumObyekt = async (db, k) => (await pk(db)).qatorlar.filter((x) => x.obyekt_id === 1).reduce((a, x) => a + Number(x[k]), 0);
assert.equal(await sumObyekt(newDb, 'xarajat'), Number(SOF)); assert.equal(await sumObyekt(newDb, 'xarajat_mat'), Number(SOF), 'pul_korinish: m29 -> МАТ kesimi');
assert.equal(await sumObyekt(oldDb, 'xarajat'), 0, 'S2 siz: M-29 sarf daftarga tushmagan edi');
// hujjat yorlig'i
const jr = (await jur(newDb)).qatorlar.filter((x) => x.manba_tur === 'm29');
assert.equal(jr.length, 3); assert.ok(jr.every((x) => /^M-29 2026-03 \(/.test(x.hujjat)), 'hujjat yorlig\'i: ' + jr[0].hujjat);
// idempotent
const dry1 = await call(newDb, `select public.t2_bux_avto_provodka_v1(10,1,true,$1) as r`, [randomUUID()]);
assert.equal(dry1.yangi + dry1.storno, 0, 'M-29 sinxron idempotent');
const n0 = (await q(newDb, 'select count(*)::int n from public.t2_bux_provodka'))[0].n; await sync(newDb);
assert.equal((await q(newDb, 'select count(*)::int n from public.t2_bux_provodka'))[0].n, n0);

// ================= narxsiz sarf RPC =================
const NS = `select public.t2_bux_m29_narxsiz_v1($1,$2,$3,$4,$5,$6) as r`;
const ns = (db, k, a, o = null, d = null, g = null, l = 200) => call(db, NS, [k, a, o, d, g, l]);
let n = await ns(newDb, 1, 10);
assert.equal(n.ok, true); assert.equal(n.qoida.yoqilgan, true); assert.equal(n.jami.m29_qator, 5); assert.equal(n.jami.narxli_qator, 3); assert.equal(n.jami.ortacha_narxli_qator, 2); assert.equal(n.jami.narxsiz_qator, 2);
assert.equal(Number(n.jami.narxli_summa), Number(SOF));
assert.deepEqual(n.narxsiz.map((x) => x.material).sort(), ['armatura', 'qum'], 'narxsiz: armatura (prixodda narx yo\'q), qum (prixod yo\'q)');
assert.ok(n.narxsiz.every((x) => x.obyekt_nom === 'O1' && x.davr === '2026-03' && x.hujjat_id === 1));
assert.equal((await ns(newDb, 1, 10, 1, null, null, 1)).narxsiz.length, 1, 'limit');
n = await ns(newDb, 1, 10, 2);
assert.equal(n.jami.m29_qator, 0); assert.equal(n.jami.narxli_summa, null, 'M-29 yo\'q obyekt: summa null (0 emas)'); assert.equal(n.jami.narxsiz_qator, 0);
n = await ns(newDb, 1, 10, null, '2026-04-01', '2026-04-30'); assert.equal(n.jami.m29_qator, 0); assert.equal(n.jami.narxli_summa, null);
assert.equal((await ns(newDb, 1, 10, 3)).code, 'OBYEKT_YOQ'); assert.equal((await ns(newDb, 1, 10, null, '2026-05-01', '2026-04-01')).code, 'DAVR_NOTOGRI');
await assert.rejects(() => ns(newDb, 1, 20), /PERMISSION_DENIED/);
n = await ns(newDb, 2, 20); assert.equal(n.jami.m29_qator, 1, 'tenant: faqat o\'z kompaniyasi'); assert.equal(Number(n.jami.narxli_summa), 999);
assert.deepEqual(await q(newDb, `select has_function_privilege('authenticated','public.t2_bux_m29_narxsiz_v1(bigint,bigint,bigint,date,date,integer)','execute') a, has_function_privilege('service_role','public.t2_bux_m29_narxsiz_v1(bigint,bigint,bigint,date,date,integer)','execute') s`), [{ a: false, s: true }]);

// ================= MAT sverka (S1) bilan zanjir: faza 2 A = daftar 2010 МАТ endi M-29 dan to'ladi =================
assert.equal((await call(newDb, `select public.t2_bux_mat_manba_v1(10,1,'daftar',$1) as r`, [randomUUID()])).mat_manba_a, 'daftar');
let sv = await call(newDb, `select public.t2_bux_mat_sverka_v1(1,10,1,null,null,null,500) as r`);
const sm = Object.fromEntries(sv.qatorlar.map((x) => [x.material, x]));
assert.equal(Number(sm['sement'].a_summa), 400); assert.equal(Number(sm['sement'].b_summa), 1000);
assert.equal(Number(sm['beton m300'].a_summa), Number((bahoBeton + 90).toFixed(2))); assert.equal(Number(sm['beton m300'].b_summa), 1400);
assert.equal(sm['armatura'].a_summa, null, 'narxsiz sarf: A da yo\'q (null), 0 emas');

// ================= baho o'zgarishi: orqa sanadagi yangi prixod -> delta (bir marta), keyin barqaror =================
await newDb.exec(`insert into public.t2_sklad_harakat(kompaniya_id,obyekt_id,operatsiya,sana,nomi,obyomi,narx) values (1,1,'prixod','2026-03-20','Sement',5,400)`);
r = await sync(newDb);
assert.ok(r.yangi >= 1, 'delta yozildi');
assert.equal((await q(newDb, `select sum(summa)::text s from public.t2_bux_provodka where manba_tur='m29' and material='sement'`))[0].s, '600.00', 'sement: 2 x o\'rtacha(200x5 + 400x5)/10 = 600');
r = await sync(newDb); assert.equal(r.yangi + r.storno, 0);

// ================= ikki marta sanash qulflari: xarajat.mat yoqilsa M-29 to'xtaydi (xarajat o'rniga), qaytarsa tiklanadi =================
const SOF2 = (bahoBeton + 600 + 90).toFixed(2);
await newDb.exec(`update public.t2_bux_moslik set dt_kod='2010', kt_kod='6010' where kompaniya_id=1 and kalit='xarajat.mat'`);
assert.equal((await ns(newDb, 1, 10)).qoida.sabab, 'xarajat_mat_yoqilgan');
await sync(newDb);
assert.equal((await q(newDb, `select coalesce(sum(summa),0)::text s from public.t2_bux_provodka where manba_tur='m29'`))[0].s, '0.00', 'M-29 jami 0 (storno), xarajat МАТ o\'rniga');
assert.deepEqual(await q(newDb, `select manba_tur, sum(summa)::text s from public.t2_bux_provodka where dt_kod='2010' group by 1 having sum(summa) <> 0 order by 1`), [{ manba_tur: 'xarajat', s: '2500.00' }], '2010 ga МАТ faqat BIR yo\'ldan');
await newDb.exec(`update public.t2_bux_moslik set dt_kod=null, kt_kod=null where kompaniya_id=1 and kalit='xarajat.mat'`);
await sync(newDb);
assert.equal((await q(newDb, `select sum(summa)::text s from public.t2_bux_provodka where dt_kod='2010' and manba_tur='m29'`))[0].s, SOF2);
assert.deepEqual(await q(newDb, `select manba_tur from public.t2_bux_provodka where dt_kod='2010' group by 1 having sum(summa) <> 0`), [{ manba_tur: 'm29' }]);
// qoida sabablari (sinxronsiz)
const sabab = async (dt, kt, kalit = 'm29.sarf') => { await newDb.exec(`update public.t2_bux_moslik set dt_kod=${dt === null ? 'null' : "'" + dt + "'"}, kt_kod=${kt === null ? 'null' : "'" + kt + "'"} where kompaniya_id=1 and kalit='${kalit}'`); return (await ns(newDb, 1, 10)).qoida; };
let qq = await sabab('2010', '1010', 'xarid.ombor'); assert.equal(qq.sabab, 'ombor_kirim_2010');
qq = await sabab(null, null, 'xarid.ombor'); assert.equal(qq.sabab, 'ombor_kirim_ochirilgan');
qq = await sabab('1010', '6010', 'xarid.ombor'); assert.equal(qq.yoqilgan, true);
qq = await sabab('1050', '6010', 'xarid.ombor'); assert.deepEqual([qq.yoqilgan, qq.ogohlantirish], [true, ['ombor_hisobi_mos_emas']], 'Kt 1010 != ombor Dt 1050: ogohlantirish');
qq = await sabab('1010', '6010', 'xarid.ombor');
qq = await sabab(null, null); assert.equal(qq.sabab, 'qoida_yoq');
qq = await sabab('2010', '2010'); assert.equal(qq.sabab, 'dt_kt_bir_xil');
qq = await sabab('2010', '1010'); assert.equal(qq.yoqilgan, true);

// ================= yopiq davr + bekor: storno yopiq oyga yozilmaydi; ochilgach bekor storno qaytaradi =================
await newDb.exec(`insert into public.t2_bux_davr(kompaniya_id, oy, holat) values (1, '2026-03-01', 'yopiq')`);
await newDb.exec(`update public.t2_sklad_harakat set holat='bekor' where m29_hujjat_id = 1; update public.t2_m29_hujjat set holat='bekor' where id = 1`);
const cnt = async () => (await q(newDb, 'select count(*)::int n from public.t2_bux_provodka'))[0].n;
const c0 = await cnt(); r = await sync(newDb);
assert.ok(r.yopiq_davr_otkazildi > 0 && (await cnt()) === c0, 'yopiq oyga storno yozilmaydi (otkazildi)');
await newDb.exec(`delete from public.t2_bux_davr where kompaniya_id = 1`);
const neg = async () => (await q(newDb, "select count(*)::int n from public.t2_bux_provodka where manba_tur='m29' and summa < 0"))[0].n;
const neg0 = await neg();
r = await sync(newDb); assert.ok(r.storno >= 3);
assert.deepEqual((await q(newDb, netM29)).filter((x) => Number(x.s) !== 0), [], 'bekor: M-29 sof ta\'siri 0');
assert.equal((await neg()) - neg0, 3, 'jurnal o\'zgarmas: teskari yozuvlar (storno)');
r = await sync(newDb); assert.equal(r.yangi + r.storno, 0);
// narxsiz sarf: bekor hujjat hisobga olinmaydi
n = await ns(newDb, 1, 10); assert.equal(n.jami.m29_qator, 0);

// ================= rollback: S1 holatiga qaytadi, jurnaldagi m29 qatorlari QOLADI =================
const m29n = (await q(newDb, `select count(*)::int n from public.t2_bux_provodka where manba_tur='m29'`))[0].n;
await newDb.exec(await sql(`../migrations/${S2}.rollback.sql`));
assert.equal((await q(newDb, `select to_regproc('public.t2_bux_m29_narxsiz_v1') a, to_regproc('public._t2_bux_m29_hisobla') b, to_regproc('public._t2_bux_m29_qoida') c, to_regprocedure('public._t2_bux_kerak_v3_s2asos(bigint)') d`))[0].a, null);
assert.equal((await q(newDb, `select to_regprocedure('public._t2_bux_kerak_v3_s2asos(bigint)') d`))[0].d, null);
assert.equal((await q(newDb, 'select count(*)::int n from public.t2_bux_provodka where manba_tur=\'m29\''))[0].n, m29n, 'jurnal o\'zgarmas');
assert.equal((await q(newDb, `select count(*)::int n from public.t2_bux_moslik where kalit='m29.sarf'`))[0].n, 0);
for (const sig of ['public.t2_bux_pul_korinish_v1(bigint,bigint,date,date)', 'public._t2_bux_hujjat_nomi(bigint,text,bigint)', 'public._t2_bux_kerak_v3(bigint)', 'public._t2_bux_turlar()']) {
  assert.equal(await defOf(newDb, sig), await defOf(oldDb, sig), 'rollback: ' + sig + ' S1 dagi bilan bir xil');
}
await sync(newDb); // eski zanjir ishlaydi
await newDb.exec(await sql(`../migrations/${S2}.sql`)); // qayta qo'llash
assert.deepEqual(await qoida(newDb, 1), { dt_kod: '2010', kt_kod: '1010' });
await sync(newDb);
console.log('bux-m29-sarf-pglite: OK');

// ================= OLD-vs-NEW: M-29 sarf summasi: markaziy _t2_bux_pul_v1 == eski round(obyomi * coalesce(h_narx, o_narx), 2) =================
{
  const db = await nuevo(S1);
  const g = await q(db, `
    with v(h, hn, o) as (values (3,100,null),(3,null,33.335),(0.5,0.01,5),(1.005,null,1),(7,0.005,null),(2.5,null,0.5),(123456.789,987.654,1),(5,null,null),(0.001,0.001,0.001),(10,12.345,99))
    select h::text ht, public._t2_bux_pul_v1(h::numeric, coalesce(hn::numeric, o::numeric))::text yangi,
           case when coalesce(hn, o) is null then null else round(h::numeric * coalesce(hn::numeric, o::numeric), 2)::text end eski from v`);
  assert.equal(g.length, 10);
  for (const r of g) assert.equal(r.yangi, r.eski, `M-29 OLD=NEW: ${r.ht}`);
  assert.equal(g.filter((r) => r.yangi === null).length, 1, 'narxsiz -> null (0 emas)');
}
