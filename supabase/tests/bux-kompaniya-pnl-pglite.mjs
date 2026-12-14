// S4b (20270212004100): t2_bux_kompaniya_pnl_v1 + t2_bux_pnl_tenglik_v1 + t2_kesh_bux_pnl_v1 + fon ishchi.
// FAQAT sintetik pglite; prod DB ga tegilmaydi. Haqiqiy t2_bux migratsiyalari (asos..p4) + S1 + S4 + S4b yuklanadi; tashqi jadvallar - minimal stub.
// Kesh asosiy funksiyalari (_t2_kesh_ol/_t2_kesh_yoz/_t2_hisob_versiya_v1/_t2_hisob_navbatga_v1/...) HAQIQIY migratsiya matnidan AYNAN ko'chiriladi (20270212002400 / 002800).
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
];
const S1 = '20270204001200_t2_bux_analitika_mat_sverka_v1';
const S4 = '20270204002000_t2_bux_obyekt_pnl_v1';
const S4B = '20270212004100_t2_bux_kompaniya_pnl_kesh_v1';

const STUB = `
create role anon; create role authenticated; create role service_role;
set check_function_bodies = off;
create table public.t2_kompaniya(id bigint generated always as identity primary key, nom text, kod text, inn text, faol boolean default true);
create table public.t2_obyekt(id bigint generated always as identity primary key, nom text, kompaniya_id bigint, holat text, versiya int, loyiha_id bigint, yangilandi timestamptz);
create table public.t2_kontragent(id bigint generated always as identity primary key, kompaniya_id bigint, nom text, inn text, qqs_tolovchi boolean, holat text default 'faol');
create table public.t2_shartnoma(id bigint generated always as identity primary key, kompaniya_id bigint, raqam text, asosiy boolean default false, zakazchik_inn text, holat text default 'faol');
create table public.t2_shartnoma_tomon(id bigint generated always as identity primary key, kompaniya_id bigint, shartnoma_id bigint, kontragent_id bigint, rol text, tartib int, nom text);
create table public.t2_shartnoma_qoshimcha_bog(id bigint generated always as identity primary key, shartnoma_id bigint, obyekt_id bigint, holat text default 'faol');
create table public.t2_forma3(id bigint generated always as identity primary key, kompaniya_id bigint, shartnoma_id bigint, obyekt_id bigint, holat text, sotuv_summa numeric, sotuv_sana date, davr_oxiri date, nds_foiz numeric, raqam text, bajarilgan_f2_summa numeric);
create table public.t2_akt(id bigint generated always as identity primary key, kompaniya_id bigint, tur text, holat text);
create table public.t2_akt_qator(id bigint generated always as identity primary key, akt_id bigint, summa numeric, certified_amount numeric, certified_quantity numeric, hajm numeric);
create table public.t2_forma3_akt(forma3_id bigint not null, akt_id bigint not null, primary key (forma3_id, akt_id));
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
create table public.t2_obyekt_jurnal(id bigint generated always as identity primary key, kompaniya_id bigint, obyekt_id bigint);
create table public.t2_obyekt_jurnal_chegara(id int primary key, pastki bigint);
create function public.t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) returns text language sql as 'select (select rol from public.t2_azolik_stub where kompaniya_id=k and actor_id=a limit 1)';
create function public.t2_require_permission_v2(k bigint, a bigint, p text) returns void language sql as 'select 1';
create function public.t2_audit_yoz(k bigint, a text, b text, c bigint, d text, e text, f text) returns void language sql as 'select 1';
create function public._t2_hr_naryad_bor_v1() returns boolean language sql as 'select false';
`;

// Haqiqiy kesh migratsiyalaridan AYNAN ko'chirish (jadval + funksiya matni).
const jadval = (src, nom) => { const i = src.indexOf(`create table if not exists public.${nom}`); const j = src.indexOf('\n);', i); return src.slice(i, j + 3); };
const funksiya = (src, nom) => {
  const i = src.indexOf(`create or replace function public.${nom}(`); assert.ok(i >= 0, nom);
  const m = /(\$\$|\$function\$);/.exec(src.slice(i + 40)); return src.slice(i, i + 40 + m.index + m[0].length);
};
async function keshAsos(db) {
  const k = await sql('../migrations/20270212002400_t2_hisob_kesh_v1.sql');
  const f = await sql('../migrations/20270212002800_t2_kesh_fon_hisob_v1.sql');
  await db.exec(jadval(k, 't2_hisob_oqim')); await db.exec(jadval(k, 't2_hisob_kesh')); await db.exec(jadval(f, 't2_hisob_navbat'));
  for (const n of ['_t2_hisob_oqim_komp_tr', '_t2_hisob_versiya_v1', '_t2_kesh_ol', '_t2_kesh_yoz']) await db.exec(funksiya(k, n));
  for (const n of ['_t2_kesh_ms_v1', '_t2_hisob_navbatga_v1']) await db.exec(funksiya(f, n));
}

async function nuevo() {
  const db = new PGlite();
  await db.exec(STUB);
  for (const f of BUX) await db.exec(await sql(`../migrations/${f}.sql`));
  await db.exec(await sql(`../migrations/${S1}.sql`));
  await db.exec(await sql(`../migrations/${S4}.sql`));
  await keshAsos(db);
  await db.exec(await sql(`../migrations/${S4B}.sql`));
  return db;
}
const q = async (db, text, params = []) => (await db.query(text, params)).rows;
const call = async (db, text, params = []) => (await q(db, text, params))[0].r;
const n = (v) => (v === null || v === undefined ? v : Number(v));

const db = await nuevo();
await db.exec(`
  insert into public.t2_kompaniya(nom,kod) values ('A','a'),('B','b');
  insert into public.t2_obyekt(nom,kompaniya_id) values ('O1',1),('O2',1),('O3',1),('OB',2);
  insert into public.t2_azolik_stub values (1,10,'bugalter'),(2,20,'bugalter');
  insert into public.t2_kontragent(kompaniya_id,nom,qqs_tolovchi) values (1,'YETK',false);
  insert into public.t2_shartnoma(kompaniya_id,raqam,asosiy) values (1,'PZ-1',false),(1,'PZ-2',false);
  insert into public.t2_shartnoma_tomon(kompaniya_id,shartnoma_id,kontragent_id,rol,tartib,nom) values (1,1,1,'Yetkazuvchi',1,'YETK'),(1,2,1,'Yetkazuvchi',1,'YETK');
  insert into public.t2_shartnoma_qoshimcha_bog(shartnoma_id,obyekt_id) values (1,1),(2,2);`);
await call(db, `select public.t2_bux_boshlash_v1(10,1,$1) as r`, [randomUUID()]);
await call(db, `select public.t2_bux_boshlash_v1(20,2,$1) as r`, [randomUUID()]);
await db.exec(`
  insert into public.t2_sklad_harakat(kompaniya_id,obyekt_id,operatsiya,sana,nomi,obyomi,narx) values
    (1,1,'prixod','2026-03-05','Beton M300',10,100), (1,2,'prixod','2026-03-05','Qum',7,10);
  -- O1: F-3 1120 (QQS 12%), O2: F-3 560 (nds 12%) + F-3 333.33 (nds 12 -> yaxlitlash tiyin), O3: F-3 yo'q
  insert into public.t2_forma3(kompaniya_id,shartnoma_id,obyekt_id,holat,sotuv_summa,sotuv_sana,nds_foiz,raqam,bajarilgan_f2_summa) values
    (1,1,1,'imzolangan',1120,'2026-03-15',12,'F3-1',900),
    (1,2,2,'tayyor',560,'2026-03-16',12,'F3-2',450),
    (1,2,2,'tayyor',333.33,'2026-04-02',12,'F3-3',null),
    (1,1,1,'bekor',777,'2026-03-20',12,'F3-X',null);
  insert into public.t2_xarajat(kompaniya_id,obyekt_id,sana,kat,summa,hujjat_ref) values
    (1,1,'2026-03-10','ЧЕЛ',300,'X1'),(1,1,'2026-03-10','МАШ',200,'X2'),(1,2,'2026-03-11','ЧЕЛ',77.77,'X3'),(1,null,'2026-03-12','ЧЕЛ',5,'X4');
  -- F-2: F-3#1 uchun 2 akt (certified 600 + 300 = 900) -> saqlangan 900 bilan teng; F-3#2: akt 440 (saqlangan 450 - ESKIRGAN F-3)
  insert into public.t2_akt(kompaniya_id,tur,holat) values (1,'f2','tasdiqlangan'),(1,'f2','tasdiqlangan'),(1,'f2','tasdiqlangan'),(1,'f2','bekor');
  insert into public.t2_akt_qator(akt_id,summa,certified_amount) values (1,650,600),(2,300,null),(3,440,440),(4,99,99);
  insert into public.t2_forma3_akt values (1,1),(1,2),(2,3),(2,4);`);
const SYNC = `select public.t2_bux_avto_provodka_v1(10,1,false,$1) as r`;
await call(db, SYNC, [randomUUID()]);

const PNL = (k, a, d = null, g = null, ids = null) => call(db, `select public.t2_bux_kompaniya_pnl_v1($1,$2,$3,$4,$5) as r`, [k, a, d, g, ids]);
const TEN = (k, a, d = null, g = null, ids = null) => call(db, `select public.t2_bux_pnl_tenglik_v1($1,$2,$3,$4,$5) as r`, [k, a, d, g, ids]);
const OB = (k, a, o, d = null, g = null) => call(db, `select public.t2_bux_obyekt_pnl_v1($1,$2,$3,$4,$5,null,1) as r`, [k, a, o, d, g]);

// ================= 1) KOMPANIYA = obyektlar yig'indisi (qayta hisoblanmaydi), tiyinigacha =================
for (const [dan, gacha] of [[null, null], ['2026-03-01', '2026-03-31'], ['2026-04-01', '2026-04-30'], ['2026-06-01', '2026-06-30']]) {
  const r = await PNL(1, 10, dan, gacha);
  assert.equal(r.ok, true); assert.equal(r.obyektlar.length, 3, 'O1,O2,O3 (OB boshqa kompaniya)');
  const ob = []; for (const o of [1, 2, 3]) ob.push(await OB(1, 10, o, dan, gacha));
  const sum = (f) => { const v = ob.map(f).filter((x) => x !== null && x !== undefined).map(Number); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) * 100) / 100 : null; };
  assert.equal(n(r.jami.daromad), sum((x) => x.daromad.summa), `daromad ${dan}`);
  assert.equal(n(r.jami.qqs), sum((x) => x.daromad.qqs));
  assert.equal(n(r.jami.foyda_A), sum((x) => x.foyda_A));
  assert.equal(n(r.jami.foyda_B), sum((x) => x.foyda_B));
  assert.equal(n(r.jami.boshqa_xarajat), sum((x) => x.boshqa_xarajat.summa));
  assert.equal(r.jami.foyda_A_nomalum, ob.filter((x) => x.foyda_A === null).length, 'noma\'lum soni');
  r.obyektlar.forEach((row, i) => { assert.equal(row.obyekt_id, [1, 2, 3][i]); assert.equal(n(row.foyda_A), n(ob[i].foyda_A)); assert.equal(n(row.daromad), n(ob[i].daromad.summa)); });
}
let r = await PNL(1, 10);
assert.equal(n(r.jami.daromad), 1797.62); assert.equal(n(r.jami.qqs), 215.71);
assert.equal(r.jami.daromad_nomalum, 1, 'O3 daromad noma\'lum (0 emas)');
assert.equal(n(r.obyektsiz.xarajat_2010), 5, 'obyektsiz xarajat alohida, foydaga kirmaydi');
assert.equal((await PNL(1, 10, null, null, [2])).obyektlar.length, 1);
assert.equal((await PNL(1, 10, '2026-05-01', '2026-04-01')).code, 'DAVR_NOTOGRI');
await assert.rejects(() => PNL(1, 20), /PERMISSION_DENIED/);
await assert.rejects(() => PNL(2, 10), /PERMISSION_DENIED/);
r = await PNL(2, 20); assert.equal(r.obyektlar.length, 1, 'tenant izolyatsiyasi'); assert.equal(r.jami.daromad, null);

// ================= 2) TENGLIK: F-3 manba <-> daftar (9010 + QQS), tiyinigacha; F-2 saqlangan <-> jonli =================
let t = await TEN(1, 10);
assert.equal(t.ok, true); assert.equal(t.f3.soni, 3, 'bekor F-3 kirmaydi');
assert.equal(n(t.f3.manba), 2013.33); assert.equal(n(t.f3.daftar), n(t.f3.manba), 'F-3 manba = daftar (daromad + QQS) tiyinigacha');
assert.equal(n(t.f3.farq), 0); assert.equal(t.f3.mos, true); assert.equal(t.f3.farqli.length, 0);
assert.equal(n(t.f2.farq) !== 0, true, 'F-3#2: saqlangan 450, jonli 440 -> eskirgan F-3 ushlandi');
assert.deepEqual(t.f2.farqli.map((x) => [x.forma3_id, n(x.saqlangan), n(x.jonli), n(x.farq)]), [[2, 450, 440, 10]]);
assert.equal(n(t.f2.saqlangan), 1350); assert.equal(n(t.f2.jonli), 1340);
assert.equal(t.mos, false, 'F-2 farqi bor -> umumiy mos emas');
assert.equal(t.f2.nomalum_soni, 1, 'F-3#3 saqlangan f2 noma\'lum (null != 0)');
const o1 = t.obyektlar.find((x) => x.obyekt_id === 1); assert.equal(n(o1.f3_farq), 0); assert.equal(n(o1.f2_saqlangan), 900); assert.equal(n(o1.f2_jonli), 900);
// F-2 ni F-3 ga moslash (qayta hisoblash simulyatsiyasi) -> mos
await db.exec(`update public.t2_forma3 set bajarilgan_f2_summa = 440 where id = 2`);
t = await TEN(1, 10); assert.equal(t.f2.mos, true); assert.equal(t.mos, true); assert.equal(t.f2.farqli.length, 0);
// F-3 summa o'zgardi, daftar hali sinxronlanmagan -> farq ushlanadi
await db.exec(`update public.t2_forma3 set sotuv_summa = 1200 where id = 1`);
t = await TEN(1, 10); assert.equal(n(t.f3.farq), 80); assert.equal(t.f3.mos, false); assert.equal(t.f3.farqli[0].forma3_id, 1); assert.equal(t.f3.farqli[0].holat, 'farq'); assert.equal(t.mos, false);
await call(db, SYNC, [randomUUID()]);
t = await TEN(1, 10); assert.equal(n(t.f3.farq), 0); assert.equal(t.f3.mos, true, 'sync dan keyin (delta) qayta mos');
// yangi F-3: sync bo'lmaguncha sinxronlanmagan
await db.exec(`insert into public.t2_forma3(kompaniya_id,shartnoma_id,obyekt_id,holat,sotuv_summa,sotuv_sana,nds_foiz,raqam) values (1,1,1,'tayyor',100,'2026-03-25',12,'F3-4')`);
t = await TEN(1, 10); assert.equal(t.f3.sinxronlanmagan_soni, 1); assert.equal(t.f3.farqli[0].holat, 'sinxronlanmagan'); assert.equal(n(t.f3.farq), 100);
await call(db, SYNC, [randomUUID()]);
// davr + obyekt filtri
t = await TEN(1, 10, '2026-04-01', '2026-04-30'); assert.equal(t.f3.soni, 1); assert.equal(n(t.f3.manba), 333.33); assert.equal(t.f3.mos, true);
t = await TEN(1, 10, null, null, [1]); assert.equal(t.f3.soni, 2); assert.equal(n(t.f3.manba), 1300); assert.equal(n(t.f3.daftar), 1300);
// yetim: F-3 bekor qilindi, sync hali yo'q -> daftarda yetim qoldiq
await db.exec(`update public.t2_forma3 set holat = 'bekor' where id = 3`);
t = await TEN(1, 10); assert.equal(n(t.yetim_daftar.summa), 333.33); assert.equal(t.mos, false);
await call(db, SYNC, [randomUUID()]);
t = await TEN(1, 10); assert.equal(n(t.yetim_daftar.summa), 0, 'storno dan keyin yetim yo\'q'); assert.equal(t.f3.mos, true);
await assert.rejects(() => TEN(1, 20), /PERMISSION_DENIED/);

// ================= 3) KESH: bir marta hisoblanadi, o'zgarguncha keshdan; fon rejimi =================
await db.exec(`select set_config('t2.kesh_rejim','aniq',false)`);
const KESH = (k, a, d = null, g = null, ids = null) => call(db, `select public.t2_kesh_bux_pnl_v1($1,$2,$3,$4,$5) as r`, [k, a, d, g, ids]);
const kn = async () => (await q(db, `select count(*)::int n from public.t2_hisob_kesh where tur='bux_pnl'`))[0].n;
const a1 = await KESH(1, 10); assert.equal(a1.ok, true); assert.equal(await kn(), 1, 'yozildi');
assert.equal(n(a1.pnl.jami.daromad), n((await PNL(1, 10)).jami.daromad), 'kesh = asl hisob');
assert.equal(a1.tenglik.f3.mos, true);
await db.exec(`update public.t2_hisob_kesh set natija = jsonb_set(natija, '{belgi}', '"keshdan"') where tur='bux_pnl'`);
const a2 = await KESH(1, 10); assert.equal(a2.belgi, 'keshdan', 'o\'zgarmagan manba -> keshdan (qayta hisoblanmadi)');
await call(db, `select public.t2_kesh_bux_pnl_fon_ishchi_v1() as r`);
assert.equal((await KESH(1, 10)).belgi, 'keshdan');
// boshqa kalit (davr) alohida; boshqa kompaniya aralashmaydi
await KESH(1, 10, '2026-03-01', '2026-03-31'); assert.equal(await kn(), 2);
const b1 = await KESH(2, 20); assert.equal(n(b1.pnl.jami.daromad), null); assert.equal(await kn(), 3);
assert.equal((await KESH(1, 10)).belgi, 'keshdan', 'kompaniya 2 kesh kompaniya 1 ni buzmadi');
// manba o'zgardi (yangi xarajat -> daftar) -> versiya o'zgaradi -> qayta hisob
await db.exec(`insert into public.t2_xarajat(kompaniya_id,obyekt_id,sana,kat,summa,hujjat_ref) values (1,1,'2026-03-11','ЧЕЛ',1000,'X9')`);
await call(db, SYNC, [randomUUID()]);
const a3 = await KESH(1, 10); assert.equal(a3.belgi, undefined, 'daftar o\'zgardi -> yangi hisob');
assert.equal(n(a3.pnl.jami.boshqa_xarajat), n((await PNL(1, 10)).jami.boshqa_xarajat));
// ruxsat keshdan OLDIN: begona actor keshni o'qiy olmaydi
await assert.rejects(() => KESH(1, 20), /PERMISSION_DENIED/);
await assert.rejects(() => KESH(2, 10), /PERMISSION_DENIED/);
assert.equal((await KESH(1, 10, '2026-05-01', '2026-04-01')).code, 'DAVR_NOTOGRI');
// ombor (B manbasi) o'zgarsa ham eskiradi
await db.exec(`select set_config('t2.kesh_rejim','aniq',false)`);
await db.exec(`update public.t2_hisob_kesh set natija = jsonb_set(natija, '{belgi}', '"keshdan"') where tur='bux_pnl'`);
assert.equal((await KESH(1, 10)).belgi, 'keshdan');
await db.exec(`insert into public.t2_sklad_harakat(kompaniya_id,obyekt_id,operatsiya,sana,nomi,obyomi,narx) values (1,1,'prixod','2026-03-06','Sement',5,200)`);
const a4 = await KESH(1, 10); assert.equal(a4.belgi, undefined, 'ombor kirimi -> eskirdi');
assert.equal(n(a4.pnl.obyektlar.find((x) => x.obyekt_id === 1).mat_b), n((await OB(1, 10, 1)).mat.b_summa));

// fon rejimi: kesh yo'q -> hisoblanmoqda + navbat; ishchi to'ldiradi; keyin yangi
await db.exec(`select set_config('t2.kesh_rejim','fon',false)`);
let f = await KESH(1, 10, '2026-04-01', '2026-04-30');
assert.equal(f.hisoblanmoqda, true); assert.equal((await q(db, `select count(*)::int n from public.t2_hisob_navbat where tur='bux_pnl' and so_ralgan is not null`))[0].n, 1);
const w = await call(db, `select public.t2_kesh_bux_pnl_fon_ishchi_v1() as r`); assert.equal(w.hisoblandi, 1, JSON.stringify(w));
f = await KESH(1, 10, '2026-04-01', '2026-04-30'); assert.equal(f.ok, true); assert.equal(f.hisoblanmoqda, undefined); assert.equal(f.eskirgan, undefined);
assert.equal(n(f.pnl.jami.daromad), n((await PNL(1, 10, '2026-04-01', '2026-04-30')).jami.daromad));
// eskirgan + fon: eskisi + belgisi, navbatga
await db.exec(`insert into public.t2_xarajat(kompaniya_id,obyekt_id,sana,kat,summa,hujjat_ref) values (1,2,'2026-04-11','ЧЕЛ',1,'X10')`);
await call(db, SYNC, [randomUUID()]);
await db.exec(`update public.t2_hisob_navbat set oxirgi_ms = 5000 where tur='bux_pnl'`); // og'ir deb ma'lum
f = await KESH(1, 10, '2026-04-01', '2026-04-30'); assert.equal(f.eskirgan, true); assert.equal(f.ok, true);
await db.exec(`update public.t2_hisob_navbat set oxirgi_urinish = null where tur='bux_pnl'`);
await call(db, `select public.t2_kesh_bux_pnl_fon_ishchi_v1() as r`);
f = await KESH(1, 10, '2026-04-01', '2026-04-30'); assert.equal(f.eskirgan, undefined, 'ishchi yangiladi');
await db.exec(`select set_config('t2.kesh_rejim','aniq',false)`);

// ================= acceptance.sql sintaksisi va mantig'i (123 -> 1, [151,153] -> [1,2]) =================
await db.exec(`create table public.t2_azolik(foydalanuvchi_id bigint, kompaniya_id bigint, rol text, holat text); insert into public.t2_azolik values (10,1,'bugalter','faol'); create table public.t2_foydalanuvchi(id bigint, holat text); insert into public.t2_foydalanuvchi values (10,'faol'),(20,'faol'); create function public.t2_platforma_superadmin(a bigint) returns boolean language sql as 'select false';`);
const acc = (await sql(`../migrations/${S4B}.acceptance.sql`)).replaceAll('k=123|', 'k=1|').replace('v_k bigint := 123', 'v_k bigint := 1').replace('array[151, 153]', 'array[1, 2]');
await db.exec(acc);
await db.exec(`select set_config('t2.kesh_rejim','aniq',false)`);

// ================= faqat o'qish, grant, rollback =================
const cnt = () => q(db, `select count(*)::int n, coalesce(sum(summa),0)::text s from public.t2_bux_provodka`);
const c0 = await cnt(); await PNL(1, 10); await TEN(1, 10); assert.deepEqual(await cnt(), c0, 'RPC daftarga yozmaydi');
const GR = (fn) => `select has_function_privilege($1,'public.${fn}','execute') ok`;
for (const fn of ['t2_bux_kompaniya_pnl_v1(bigint,bigint,date,date,bigint[])', 't2_bux_pnl_tenglik_v1(bigint,bigint,date,date,bigint[])', 't2_kesh_bux_pnl_v1(bigint,bigint,date,date,bigint[])']) {
  assert.equal((await q(db, GR(fn), ['authenticated']))[0].ok, false); assert.equal((await q(db, GR(fn), ['anon']))[0].ok, false); assert.equal((await q(db, GR(fn), ['service_role']))[0].ok, true);
}
assert.equal((await q(db, GR('t2_kesh_bux_pnl_fon_ishchi_v1(integer,interval)'), ['authenticated']))[0].ok, false);
await db.exec(await sql(`../migrations/${S4B}.sql`)); // idempotent
await db.exec(await sql(`../migrations/${S4B}.rollback.sql`));
assert.equal((await q(db, `select to_regprocedure('public.t2_kesh_bux_pnl_v1(bigint,bigint,date,date,bigint[])') p`))[0].p, null);
assert.equal((await q(db, `select count(*)::int n from pg_trigger where tgname like 't2_hisob_oqim_%' and tgrelid = 'public.t2_bux_provodka'::regclass`))[0].n, 0, 'triggerlar olib tashlandi');
assert.notEqual((await q(db, `select to_regproc('public.t2_bux_obyekt_pnl_v1') p`))[0].p, null, 'S4 buzilmaydi');
console.log('bux-kompaniya-pnl-pglite: OK');
