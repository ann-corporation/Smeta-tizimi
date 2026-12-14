// 20270212004920 (t2_bux_avto_sync_v1): sverka F-3 obyekti + provodka avto-sync navbati/ishchisi + token to'lov xabari navbati.
// FAQAT sintetik pglite; prod DB ga tegilmaydi. Haqiqiy t2_bux migratsiyalari (asos..p4) + S1 + S4 + kesh asosi + SHU migratsiya yuklanadi; tashqi jadvallar - minimal stub.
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
const MIG = '20270212004920_t2_bux_avto_sync_v1';

const STUB = `
create role anon; create role authenticated; create role service_role;
set check_function_bodies = off;
create table public.t2_kompaniya(id bigint generated always as identity primary key, nom text, kod text, inn text, faol boolean default true);
create table public.t2_obyekt(id bigint generated always as identity primary key, nom text, kompaniya_id bigint, holat text, versiya int, loyiha_id bigint, yangilandi timestamptz);
create table public.t2_kontragent(id bigint generated always as identity primary key, kompaniya_id bigint, nom text, inn text, qqs_tolovchi boolean, holat text default 'faol');
create table public.t2_shartnoma(id bigint generated always as identity primary key, kompaniya_id bigint, raqam text, asosiy boolean default false, zakazchik_inn text, holat text default 'faol', loyiha_id bigint);
create table public.t2_shartnoma_tomon(id bigint generated always as identity primary key, kompaniya_id bigint, shartnoma_id bigint, kontragent_id bigint, rol text, tartib int, nom text);
create table public.t2_shartnoma_qoshimcha_bog(id bigint generated always as identity primary key, shartnoma_id bigint, obyekt_id bigint, holat text default 'faol');
create table public.t2_shartnoma_bog(id bigint generated always as identity primary key, shartnoma_id bigint, obyekt_id bigint, holat text default 'faol');
create table public.t2_forma3(id bigint generated always as identity primary key, kompaniya_id bigint, shartnoma_id bigint, obyekt_id bigint, holat text, sotuv_summa numeric, sotuv_sana date, davr_oxiri date, nds_foiz numeric, raqam text, bajarilgan_f2_summa numeric,
  loyiha_id bigint, davr_boshi date, izoh text, operation_id uuid, actor_id bigint, manba text default 'f2', versiya int default 1, yangilandi timestamptz);
create table public.t2_akt(id bigint generated always as identity primary key, kompaniya_id bigint, tur text, holat text, oy date, obyekt_id bigint);
create table public.t2_akt_qator(id bigint generated always as identity primary key, akt_id bigint, summa numeric, certified_amount numeric, certified_quantity numeric, hajm numeric);
create table public.t2_forma3_akt(forma3_id bigint not null, akt_id bigint not null, primary key (forma3_id, akt_id));
create table public.t2_f2_reestr_jami(forma3_id bigint);
create table public.t2_tolov(id bigint generated always as identity primary key, kompaniya_id bigint, shartnoma_id bigint, obyekt_id bigint, sana date, summa numeric, tur text, holat text default 'faol', hujjat_raqam text, manba text,
  operation_id uuid, izoh text, kim text);
create table public.t2_sklad_harakat(id bigint generated always as identity primary key, kompaniya_id bigint not null, obyekt_id bigint, operatsiya text not null, turi text default 'material', sana date not null,
  nomi text not null, birligi text default 'kg', obyomi numeric not null, narx numeric, postavshik text, manba text, holat text default 'faol');
create table public.t2_qarz_asos(id bigint generated always as identity primary key, kompaniya_id bigint, tur text, sana date, yaratildi timestamptz default now(), summa numeric, shartnoma_id bigint,
  sklad_harakat_id bigint, tolov_id bigint, holat text default 'faol', hujjat_raqam text, nomi text);
create table public.t2_xarajat(id bigint generated always as identity primary key, kompaniya_id bigint, obyekt_id bigint, shartnoma_id bigint, sana date, kat text, summa numeric not null, holat text default 'faol', hujjat_ref text, izoh text);
create table public.t2_tomon_taqdim(id bigint generated always as identity primary key, qabul_qiluvchi_kompaniya_id bigint, taqdim_etuvchi_kompaniya_id bigint, holat text, resurs text, summa numeric, qaror_vaqti timestamptz, taqdim_vaqti timestamptz, oldingi_taqdim_id bigint, nom text);
create table public.t2_hr_oylik(id bigint generated always as identity primary key, kompaniya_id bigint, kadr_id bigint, oy date, holat text, hisoblangan numeric, ndfl numeric, inps numeric);
create table public.t2_azolik_stub(kompaniya_id bigint, actor_id bigint, rol text);
create table public.t2_foydalanuvchi(id bigint primary key, holat text);
create table public.t2_azolik(id bigint generated always as identity primary key, foydalanuvchi_id bigint, kompaniya_id bigint, rol text, holat text default 'faol');
create table public.t2_tolov_sorov(id bigint generated always as identity primary key, kompaniya_id bigint, token numeric, summa_som numeric, usul text, paket_kod text, holat text default 'kutilmoqda', yaratildi timestamptz default now());
create table public.t2_onboarding_command_log(operation_id uuid primary key, actor_id bigint, command text, natija jsonb);
create table public.t2_obyekt_jurnal(id bigint generated always as identity primary key, kompaniya_id bigint, obyekt_id bigint);
create table public.t2_obyekt_jurnal_chegara(id int primary key, pastki bigint);
create function public.t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) returns text language sql as 'select (select rol from public.t2_azolik_stub where kompaniya_id=k and actor_id=a limit 1)';
create function public.t2_require_permission_v2(k bigint, a bigint, p text) returns void language sql as 'select 1';
create function public.t2_audit_yoz(k bigint, a text, b text, c bigint, d text, e text, f text) returns void language sql as 'select 1';
create function public._t2_hr_naryad_bor_v1() returns boolean language sql as 'select false';
create function public.t2_manba_belgila(t text) returns void language sql as 'select 1';
create function public._t2_forma3_akt_avto_bog_v1(k bigint, f bigint) returns jsonb language sql as $$select '{"stub":true}'::jsonb$$;
create function public._t2_forma3_f2_bog(k bigint, f bigint, a bigint[], r bigint[]) returns jsonb language sql as $$select '{"stub":true}'::jsonb$$;
`;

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

const db = new PGlite();
await db.exec(STUB);
for (const f of BUX) await db.exec(await sql(`../migrations/${f}.sql`));
await db.exec(await sql(`../migrations/${S1}.sql`));
await db.exec(await sql(`../migrations/${S4}.sql`));
await keshAsos(db);
const MIG_SQL = await sql(`../migrations/${MIG}.sql`);
await db.exec(MIG_SQL);
await db.exec(MIG_SQL); // idempotent (create or replace / drop trigger if exists / add column if not exists)

const q = async (text, params = []) => (await db.query(text, params)).rows;
const call = async (text, params = []) => (await q(text, params))[0].r;
const n = (v) => (v === null || v === undefined ? v : Number(v));
const navbat = () => q(`select kalit, so_ralgan is not null as ochiq, oxirgi_xato, kompaniya_id from public.t2_hisob_navbat where tur = 'bux_sync' order by kalit`);

await db.exec(`
  insert into public.t2_kompaniya(nom,kod) values ('A','a'),('B','b'),('C','c');
  insert into public.t2_obyekt(nom,kompaniya_id) values ('O1',1),('O2',1),('O3',1),('OB',2);
  insert into public.t2_azolik_stub values (1,10,'bugalter'),(2,20,'bugalter');
  insert into public.t2_foydalanuvchi values (10,'faol'),(20,'faol'),(30,'faol');
  insert into public.t2_azolik(foydalanuvchi_id,kompaniya_id,rol) values (10,1,'bugalter'),(20,2,'bugalter'),(30,1,'superadmin');
  insert into public.t2_kontragent(kompaniya_id,nom,qqs_tolovchi) values (1,'YETK',false);
  insert into public.t2_shartnoma(kompaniya_id,raqam,asosiy,loyiha_id) values (1,'S-A',false,7),(1,'S-B',false,7),(1,'S-C',false,7),(1,'S-D',false,7),(2,'S-E',false,8);
  insert into public.t2_shartnoma_tomon(kompaniya_id,shartnoma_id,kontragent_id,rol,tartib,nom) values (1,1,1,'Yetkazuvchi',1,'YETK');
  -- S-A: bitta faol obyekt (O1). S-B: ikki faol obyekt (O1,O2), qoshimcha bog' yo'q -> NOMA'LUM. S-C: ikki faol bog' + bitta qoshimcha bog' (O3) -> zaxira.
  -- S-D: bog' yo'q, qoshimcha bog' bitta (O2) -> zaxira. Bekor qilingan bog' hisobga olinmaydi.
  insert into public.t2_shartnoma_bog(shartnoma_id,obyekt_id,holat) values (1,1,'faol'),(1,2,'bekor'),(2,1,'faol'),(2,2,'faol'),(3,1,'faol'),(3,2,'faol');
  insert into public.t2_shartnoma_qoshimcha_bog(shartnoma_id,obyekt_id) values (3,3),(4,2);`);
await call(`select public.t2_bux_boshlash_v1(10,1,$1) as r`, [randomUUID()]);
await call(`select public.t2_bux_boshlash_v1(20,2,$1) as r`, [randomUUID()]);

// ================= 1) SVERKA F-3 OBYEKTI =================
const OB = (sh, ex = null) => call(`select public._t2_sverka_obyekt_v1($1,$2) as r`, [sh, ex]);
assert.equal(n(await OB(1)), 1, 'yagona faol bog\' -> shu obyekt (bekor bog\' sanalmaydi)');
assert.equal(await OB(2), null, 'ikki faol obyekt, zaxira yo\'q -> noma\'lum (null, 0 emas)');
assert.equal(n(await OB(3)), 3, 'ikki faol bog\' -> _t2_bux_sh_obyekt zaxirasi (qoshimcha bog\')');
assert.equal(n(await OB(4)), 2, 'bog\' yo\'q -> zaxira');
assert.equal(n(await OB(2, 2)), 2, 'aniq obyekt shartnomada faol bo\'lsa - o\'sha');
assert.equal(await OB(2, 3), null, 'aniq obyekt shartnomada yo\'q -> e\'tiborsiz, hosila (noma\'lum)');
assert.equal(n(await OB(1, 3)), 1, 'aniq yaroqsiz -> hosila');

const imp = (qatorlar, op = randomUUID()) => call(`select public.t2_sverka_import_v1(10,1,$1::jsonb,$2) as r`, [JSON.stringify(qatorlar), op]);
const f3 = (id) => q(`select obyekt_id, loyiha_id, manba, holat from public.t2_forma3 where id = $1`, [id]).then((r) => r[0]);
const row = (sh, raqam, ex = {}) => ({ tur: 'sotuv', shartnoma_id: sh, sana: '2026-03-15', summa: 1120, raqam, operation_id: randomUUID(), f2_akt_ids: [], ...ex });
let r = await imp([row(1, 'I-A'), row(2, 'I-B'), row(3, 'I-C'), row(2, 'I-B2', { obyekt_id: 2 })]);
assert.equal(r.ok, true); assert.equal(r.yangi, 4, JSON.stringify(r));
const ids = r.natija.map((x) => x.id);
assert.equal(n((await f3(ids[0])).obyekt_id), 1, 'import: S-A -> O1'); assert.equal(n((await f3(ids[0])).loyiha_id), 7);
assert.equal((await f3(ids[1])).obyekt_id, null, 'import: S-B noma\'lum, null qoldi');
assert.equal(n((await f3(ids[2])).obyekt_id), 3, 'import: S-C zaxira');
assert.equal(n((await f3(ids[3])).obyekt_id), 2, 'import: aniq obyekt (shartnomada faol)');
// takror import o'zgartirmaydi (idempotent)
const r2 = await imp([{ ...row(1, 'I-A'), operation_id: randomUUID() }]); assert.equal(r2.takror, 1);

const YOZ = (sh, malumot, yid = null, ver = null) => call(`select public.t2_sverka_yozuv_v1(10,1,$1,'f3_sotuv',$2,$3,$4::jsonb,$5) as r`, [sh, yid, ver, JSON.stringify(malumot), randomUUID()]);
const y1 = await YOZ(1, { sotuv_sana: '2026-04-02', sotuv_summa: 560, raqam: 'Y-1', holat: 'tayyor' });
assert.equal(y1.ok, true, JSON.stringify(y1)); assert.equal(n((await f3(y1.id)).obyekt_id), 1, 'yozuv: S-A -> O1');
const y2 = await YOZ(2, { sotuv_sana: '2026-04-03', sotuv_summa: 100, raqam: 'Y-2', holat: 'tayyor' });
assert.equal((await f3(y2.id)).obyekt_id, null, 'yozuv: S-B noma\'lum -> null');
// shartnomaga faol bog' qo'shilsa, tahrirlash faqat NULL obyektni to'ldiradi (mavjud obyektga tegmaydi)
await db.exec(`update public.t2_shartnoma_bog set holat = 'bekor' where shartnoma_id = 2 and obyekt_id = 2`);
const y2b = await YOZ(2, { sotuv_summa: 101 }, y2.id, y2.versiya); assert.equal(y2b.ok, true, JSON.stringify(y2b));
assert.equal(n((await f3(y2.id)).obyekt_id), 1, 'tahrir: null obyekt hosila bilan to\'ldirildi');
await db.exec(`update public.t2_shartnoma_bog set holat = 'faol' where shartnoma_id = 2 and obyekt_id = 2`);
const y1b = await YOZ(1, { sotuv_summa: 561, obyekt_id: 2 }, y1.id, y1.versiya);
assert.equal(n((await f3(y1.id)).obyekt_id), 1, 'tahrir: mavjud obyekt o\'zgarmaydi');

// ================= 2) PROVODKA AVTO-SYNC NAVBATI (trigger: faqat enqueue, dedup, idempotent) =================
await db.exec(`delete from public.t2_hisob_navbat where tur = 'bux_sync'`);
assert.equal((await q(`select count(*)::int c from pg_trigger where not tgisinternal and tgname like 't2_bux_sync_navbat_%'`))[0].c, 9, '3 jadval x 3 amal');
await db.exec(`insert into public.t2_forma3(kompaniya_id,shartnoma_id,obyekt_id,holat,sotuv_summa,sotuv_sana,nds_foiz,raqam) values (1,1,1,'tayyor',100,'2026-05-10',12,'N-1')`);
let nv = await navbat(); assert.deepEqual(nv.map((x) => x.kalit), ['k=1|d=2026-05']); assert.equal(nv[0].ochiq, true);
// bitta statement 200 qator, bir oy -> hali bitta element; boshqa oy -> ikkinchi element
await db.exec(`insert into public.t2_forma3(kompaniya_id,shartnoma_id,obyekt_id,holat,sotuv_summa,sotuv_sana,nds_foiz,raqam) select 1,1,1,'tayyor',1,('2026-05-'||lpad((1+g%28)::text,2,'0'))::date,12,'B-'||g from generate_series(1,200) g`);
nv = await navbat(); assert.equal(nv.length, 1, '200 qatorli statement + takror yozuv - bitta element');
await db.exec(`insert into public.t2_forma3(kompaniya_id,shartnoma_id,obyekt_id,holat,sotuv_summa,sotuv_sana,nds_foiz,raqam) values (1,1,1,'tayyor',5,'2026-06-02',12,'N-2')`);
assert.deepEqual((await navbat()).map((x) => x.kalit), ['k=1|d=2026-05', 'k=1|d=2026-06']);
// to'lov, fakt (t2_akt tur='fakt'), update, delete; F2 aktlari navbat qo'ymaydi; bux boshlanmagan kompaniya (3) navbat olmaydi
await db.exec(`delete from public.t2_hisob_navbat where tur = 'bux_sync'`);
await db.exec(`insert into public.t2_akt(kompaniya_id,tur,holat,oy) values (1,'f2','tasdiqlangan','2026-07-01')`);
assert.equal((await navbat()).length, 0, 'F2 akt navbat qo\'ymaydi');
await db.exec(`insert into public.t2_akt(kompaniya_id,tur,holat,oy) values (1,'fakt','tasdiqlangan','2026-07-01')`);
assert.deepEqual((await navbat()).map((x) => x.kalit), ['k=1|d=2026-07'], 'fakt -> navbat');
await db.exec(`insert into public.t2_tolov(kompaniya_id,shartnoma_id,sana,summa,tur) values (1,1,'2026-08-05',10,'tolov')`);
await db.exec(`update public.t2_tolov set summa = 11 where kompaniya_id = 1 and sana = '2026-08-05'`);
assert.deepEqual((await navbat()).map((x) => x.kalit), ['k=1|d=2026-07', 'k=1|d=2026-08'], 'tolov insert/update -> bitta element');
await db.exec(`delete from public.t2_tolov where kompaniya_id = 1 and sana = '2026-08-05'`);
await db.exec(`insert into public.t2_forma3(kompaniya_id,shartnoma_id,obyekt_id,holat,sotuv_summa,sotuv_sana,nds_foiz,raqam) values (3,1,1,'tayyor',5,'2026-06-02',12,'K3')`);
assert.equal((await navbat()).filter((x) => x.kompaniya_id === 3).length, 0, 'buxgalteriya boshlanmagan kompaniya - navbat yo\'q');
// ochiq element ichki holati: qayta yozilganda oxirgi_ochilish 5 soniya ichida o'zgarmaydi (yozish o'zgarsagina)
const och0 = (await q(`select oxirgi_ochilish from public.t2_hisob_navbat where kalit = 'k=1|d=2026-07'`))[0].oxirgi_ochilish;
await db.exec(`insert into public.t2_akt(kompaniya_id,tur,holat,oy) values (1,'fakt','tasdiqlangan','2026-07-02')`);
assert.equal(String((await q(`select oxirgi_ochilish from public.t2_hisob_navbat where kalit = 'k=1|d=2026-07'`))[0].oxirgi_ochilish), String(och0), 'ochiq element qayta yozilmadi (5 s debounce)');

// ================= 3) ISHCHI: mavjud t2_bux_avto_provodka_v1 (delta, idempotent) =================
const provN = async () => (await q(`select count(*)::int c, coalesce(sum(summa),0)::text s from public.t2_bux_provodka where kompaniya_id = 1`))[0];
await db.exec(`delete from public.t2_hisob_navbat where tur = 'bux_sync'`);
await call(`select public.t2_bux_avto_provodka_v1(10,1,false,$1) as r`, [randomUUID()]);   // mavjud holat (qo'lda) - bazaviy
const p0 = await provN();
await db.exec(`insert into public.t2_forma3(kompaniya_id,shartnoma_id,obyekt_id,holat,sotuv_summa,sotuv_sana,nds_foiz,raqam) values (1,1,1,'tayyor',1120,'2026-09-15',12,'W-1')`);
assert.equal((await navbat()).length, 1);
await db.exec(`update public.t2_hisob_navbat set oxirgi_ochilish = now() - interval '10 seconds', so_ralgan = now() - interval '10 seconds' where tur = 'bux_sync'`);
let w = await call(`select public.t2_kesh_bux_sync_fon_ishchi_v1() as r`);
assert.equal(w.ok, true); assert.equal(w.kompaniyalar, 1); assert.equal(w.ish[0].ok, true, JSON.stringify(w));
const p1 = await provN(); assert.ok(p1.c > p0.c, 'F-3 uchun provodka avtomatik yozildi'); assert.ok(Number(p1.s) !== Number(p0.s));
assert.equal((await navbat())[0].ochiq, false, 'navbat yopildi');
assert.equal((await q(`select count(*)::int c from public.t2_bux_provodka where kompaniya_id = 1 and tur = 'avto' and manba_tur = 'forma3' and manba_id = (select id from public.t2_forma3 where raqam = 'W-1')`))[0].c > 0, true);
// qayta yurgizish - yangi yozuv yo'q (delta 0), idempotent; bo'sh navbat - hech narsa qilmaydi
w = await call(`select public.t2_kesh_bux_sync_fon_ishchi_v1() as r`); assert.equal(w.kompaniyalar, 0);
await db.exec(`update public.t2_hisob_navbat set so_ralgan = now() - interval '10 seconds', oxirgi_ochilish = now() - interval '10 seconds' where tur = 'bux_sync'`);
await call(`select public.t2_kesh_bux_sync_fon_ishchi_v1() as r`);
assert.deepEqual(await provN(), p1, 'takroriy sync provodkani ko\'paytirmaydi (delta=0)');
// F-3 summasi o'zgardi -> navbat -> storno+yangi (sof farq yig'indisi bilan mos)
await db.exec(`update public.t2_forma3 set sotuv_summa = 2240 where raqam = 'W-1'`);
await db.exec(`update public.t2_hisob_navbat set oxirgi_ochilish = now() - interval '10 seconds', so_ralgan = now() - interval '10 seconds' where tur = 'bux_sync'`);
await call(`select public.t2_kesh_bux_sync_fon_ishchi_v1() as r`);
const netto = (await q(`select sum(case when kt_kod = '9010' then summa when dt_kod = '9010' then -summa else 0 end)::text s from public.t2_bux_provodka where kompaniya_id = 1 and manba_tur = 'forma3' and qism = 'asosiy' and manba_id = (select id from public.t2_forma3 where raqam = 'W-1')`))[0].s;
assert.ok(Number(netto) > 0 && Number(netto) < 2240, 'daftar yangi summaga o\'tdi (QQS ajratilgan): ' + netto);
// yopish sync'DAN OLDIN (yozuv yo'qolmasin): ishchi elementni yopadi; keyingi yozuv (yopilgandan keyin) elementni QAYTA ochadi
await db.exec(`insert into public.t2_forma3(kompaniya_id,shartnoma_id,obyekt_id,holat,sotuv_summa,sotuv_sana,nds_foiz,raqam) values (1,1,1,'tayyor',7,'2026-10-15',12,'W-2')`);
assert.equal((await navbat()).find((x) => x.kalit === 'k=1|d=2026-10').ochiq, true);
await call(`select public.t2_kesh_bux_sync_fon_ishchi_v1() as r`);
assert.equal((await navbat()).find((x) => x.kalit === 'k=1|d=2026-10').ochiq, false, 'sync dan keyin yopildi');
await db.exec(`insert into public.t2_forma3(kompaniya_id,shartnoma_id,obyekt_id,holat,sotuv_summa,sotuv_sana,nds_foiz,raqam) values (1,1,1,'tayyor',8,'2026-10-16',12,'W-3')`);
assert.equal((await navbat()).find((x) => x.kalit === 'k=1|d=2026-10').ochiq, true, 'yopilgandan keyingi yozuv elementni qayta ochdi');
// eski yopiq oylar xato/muvaffaqiyatda qayta ochilmaydi (faqat shu yurgizishda yopilganlar)
const eski = (await navbat()).filter((x) => x.kalit !== 'k=1|d=2026-10' && x.kompaniya_id === 1).every((x) => x.ochiq === false);
assert.equal(eski, true, 'boshqa oylar yopiq qoldi');// xatolik: aktor topilmasa element ochiq qoladi va xato yoziladi (kompaniya 2: a'zo yo'q)
await db.exec(`delete from public.t2_azolik where kompaniya_id = 2; delete from public.t2_azolik_stub where kompaniya_id = 2`);
await db.exec(`insert into public.t2_forma3(kompaniya_id,shartnoma_id,obyekt_id,holat,sotuv_summa,sotuv_sana,nds_foiz,raqam) values (2,5,4,'tayyor',9,'2026-10-15',12,'E-1')`);
await db.exec(`update public.t2_hisob_navbat set oxirgi_ochilish = now() - interval '10 seconds', so_ralgan = now() - interval '10 seconds' where tur = 'bux_sync'`);
w = await call(`select public.t2_kesh_bux_sync_fon_ishchi_v1() as r`);
const e2 = (await navbat()).find((x) => x.kompaniya_id === 2); assert.equal(e2.ochiq, true); assert.ok(e2.oxirgi_xato, 'xato yozildi');
assert.equal((await navbat()).find((x) => x.kalit === 'k=1|d=2026-10').ochiq, false, 'boshqa kompaniya xatosi bu kompaniyani to\'smadi');

// ================= 4) TOKEN TO'LOV SO'ROVI XABARI =================
await db.exec(`insert into public.t2_tolov_sorov(kompaniya_id,token,summa_som,usul,paket_kod) values (1,1100,100000,'otkazma','p1100'),(1,500,50000,'payme','p500')`);
let x = await call(`select public.t2_tolov_sorov_xabar_navbat_v1(10) as r`);
assert.equal(x.ok, true); assert.equal(x.sorovlar.length, 2); assert.deepEqual(x.superadminlar.map(Number), [30]);
const s1 = x.sorovlar.find((s) => s.usul === 'otkazma'); assert.equal(n(s1.summa_som), 100000); assert.equal(s1.kompaniya, 'A'); assert.equal(n(s1.token), 1100);
x = await call(`select public.t2_tolov_sorov_xabar_navbat_v1(10) as r`); assert.equal(x.sorovlar.length, 0, 'band qilingan so\'rov qayta berilmaydi (15 daqiqa)');
await call(`select public.t2_tolov_sorov_xabar_natija_v1($1::bigint[], false) as r`, [[s1.id]]);
x = await call(`select public.t2_tolov_sorov_xabar_navbat_v1(10) as r`); assert.deepEqual(x.sorovlar.map((s) => s.id), [s1.id], 'yuborilmasa - qayta navbatga');
await call(`select public.t2_tolov_sorov_xabar_natija_v1($1::bigint[], true) as r`, [[s1.id]]);
x = await call(`select public.t2_tolov_sorov_xabar_navbat_v1(10) as r`); assert.equal(x.sorovlar.length, 0, 'yuborildi - qayta yo\'q');
// 3 urinishdan keyin to'xtaydi
await db.exec(`insert into public.t2_tolov_sorov(kompaniya_id,token,summa_som,usul) values (1,10,1000,'click')`);
const cid = (await q(`select max(id)::int id from public.t2_tolov_sorov`))[0].id;
for (let i = 0; i < 3; i++) { await call(`select public.t2_tolov_sorov_xabar_navbat_v1(10) as r`); await call(`select public.t2_tolov_sorov_xabar_natija_v1($1::bigint[], false) as r`, [[cid]]); }
x = await call(`select public.t2_tolov_sorov_xabar_navbat_v1(10) as r`); assert.equal(x.sorovlar.some((s) => s.id === cid), false, '3 urinishdan keyin to\'xtadi');
// rad etilgan so'rov xabar olmaydi
await db.exec(`insert into public.t2_tolov_sorov(kompaniya_id,token,summa_som,usul,holat) values (1,10,1000,'otkazma','rad')`);
x = await call(`select public.t2_tolov_sorov_xabar_navbat_v1(10) as r`); assert.equal(x.sorovlar.length, 0);

// ================= 5) GRANT, acceptance (123 -> 1), rollback =================
const GR = (fn, rol) => q(`select has_function_privilege($1,'public.${fn}','execute') ok`, [rol]).then((a) => a[0].ok);
for (const fn of ['t2_kesh_bux_sync_fon_ishchi_v1(integer,integer)', '_t2_sverka_obyekt_v1(bigint,bigint)', '_t2_bux_sync_navbatga_v1(jsonb)', 't2_tolov_sorov_xabar_navbat_v1(integer)', 't2_tolov_sorov_xabar_natija_v1(bigint[],boolean)']) {
  assert.equal(await GR(fn, 'authenticated'), false, fn); assert.equal(await GR(fn, 'anon'), false, fn);
}
assert.equal(await GR('t2_tolov_sorov_xabar_navbat_v1(integer)', 'service_role'), true);
const acc = (await sql(`../migrations/${MIG}.acceptance.sql`)).replace('v_k bigint := 123', 'v_k bigint := 1');
await db.exec(`select set_config('t2.kesh_rejim','aniq',false)`);
await db.exec(acc);

await db.exec(await sql(`../migrations/${MIG}.rollback.sql`));
assert.equal((await q(`select count(*)::int c from pg_trigger where not tgisinternal and tgname like 't2_bux_sync_navbat_%'`))[0].c, 0, 'triggerlar olib tashlandi');
assert.equal((await q(`select to_regprocedure('public.t2_kesh_bux_sync_fon_ishchi_v1(integer,integer)') p`))[0].p, null);
assert.equal((await q(`select to_regprocedure('public._t2_sverka_obyekt_v1(bigint,bigint)') p`))[0].p, null);
assert.equal((await q(`select count(*)::int c from information_schema.columns where table_name = 't2_tolov_sorov' and column_name like 'xabar_%'`))[0].c, 0);
assert.equal((await q(`select (prosrc like '%_t2_sverka_obyekt_v1%') b from pg_proc where proname = 't2_sverka_import_v1'`))[0].b, false, 'sverka funksiyalari avvalgi matnga qaytdi');
assert.equal((await q(`select (prosrc like '%_t2_sverka_obyekt_v1%') b from pg_proc where proname = 't2_sverka_yozuv_v1'`))[0].b, false);
assert.notEqual((await q(`select to_regproc('public.t2_bux_avto_provodka_v1') p`))[0].p, null, 'mavjud avto-provodka buzilmaydi');
await db.exec(MIG_SQL); // rollback dan keyin qayta qo'llanadi
console.log('bux-avto-sync-pglite: OK');
