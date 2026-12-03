// S7 (QQS/ESF) pglite acceptance: haqiqiy t2_bux asos + rpc migratsiyalari + 20270204001400. Sintetik ma'lumot, haqiqiy DB yo'q.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const sql = f => readFile(new URL(`../migrations/${f}`, import.meta.url), 'utf8');
const q = async (text, params = []) => (await db.query(text, params)).rows;
const J = async (text, params = []) => (await q(text, params))[0].r;

await db.exec(`
  set check_function_bodies = off;
  create role anon; create role authenticated; create role service_role;
  create table public.t2_kompaniya(id bigint primary key, nom text, toliq_nom text, inn text);
  create table public.t2_kontragent(id bigint generated always as identity primary key, kompaniya_id bigint, nom text, inn text, qqs_tolovchi boolean);
  create table public.t2_shartnoma(id bigint generated always as identity primary key, kompaniya_id bigint, raqam text, asosiy boolean default false, obyekt_id bigint);
  create table public.t2_tolov(id bigint generated always as identity primary key, kompaniya_id bigint, shartnoma_id bigint, sana date, summa numeric, tur text, hujjat_raqam text,
    izoh text, manba text, holat text, obyekt_id bigint);
  create table public.t2_forma3(id bigint generated always as identity primary key, kompaniya_id bigint, shartnoma_id bigint, obyekt_id bigint, raqam text,
    holat text, sotuv_summa numeric, sotuv_sana date, nds_foiz numeric, esf_holat text);
  create table public.t2_sklad_harakat(id bigint generated always as identity primary key);
  create table public.t2_qarz_asos(id bigserial primary key, kompaniya_id bigint not null, shartnoma_id bigint, tur text not null, hujjat_raqam text, sana date, nomi text,
    summa numeric, sklad_harakat_id bigint, tolov_id bigint, holat text not null default 'faol', yaratildi timestamptz not null default now(), yangilandi timestamptz not null default now());
  create table public.t2_onboarding_command_log(operation_id uuid primary key, actor_id bigint, command text, natija jsonb);
  create table public.t2_audit_log(id bigserial primary key, amal text, tafsilot text);
  create function public.t2_audit_yoz(bigint, text, text, bigint, text, text, text) returns void language sql as $$ insert into public.t2_audit_log(amal, tafsilot) values ($2, $5) $$;
  -- a'zolik: actor 1 = bugalter (kompaniya 1), actor 2 = prorab (huquqsiz), actor 3 = bugalter boshqa kompaniya (2)
  create function public.t2_actor_kompaniya_azo_tekshir(p_k bigint, p_a bigint) returns text language sql as
    $$ select case when p_a = 1 and p_k = 1 then 'bugalter' when p_a = 3 and p_k = 2 then 'bugalter' when p_a = 2 then 'prorab' else null end $$;
  create function public.t2_require_permission_v2(bigint, bigint, text) returns void language sql as $$ select 1 $$;
  insert into public.t2_kompaniya values (1, 'A', 'A', null), (2, 'B', 'B', null);
`);
for (const f of ['20261126500000_t2_buxgalteriya_asos_v1.sql', '20261126500100_t2_buxgalteriya_rpc_v1.sql', '20270204001400_t2_bux_qqs_esf_v1.sql']) {
  await db.exec(await sql(f)); // haqiqiy migratsiyalar
}

// Fixture: 1 kompaniya. Kontragent 1 = QQS to'lovchi, 2 = to'lamaydi. Xarid hujjatlari: har holat uchun bittadan.
await db.exec(`
  insert into public.t2_kontragent(kompaniya_id, nom, inn, qqs_tolovchi) values (1,'YETK-1','1',true),(1,'YETK-2','2',false);
  insert into public.t2_shartnoma(kompaniya_id, raqam) values (1,'SH-1');
  insert into public.t2_qarz_asos(kompaniya_id, shartnoma_id, tur, hujjat_raqam, sana, summa) values
    (1,1,'yetkazib_berish','N-1','2027-02-10',1120),  -- 1 past xavf, qabul           -> tan_olingan
    (1,1,'yetkazib_berish','N-2','2027-02-10',2240),  -- 2 yuqori xavf, to'lanmagan   -> tolov_kutilmoqda
    (1,1,'yetkazib_berish','N-3','2027-02-10',3360),  -- 3 yuqori xavf, to'langan     -> tan_olingan
    (1,1,'bajarilgan_ish','N-4','2027-02-11',1120),   -- 4 xavf noma'lum              -> xavf_nomalum
    (1,1,'bajarilgan_ish','N-5','2027-02-11',1120),   -- 5 ESF yo'q                   -> esf_yoq
    (1,1,'yetkazib_berish','N-6','2027-02-12',1120),  -- 6 ESF rad                    -> esf_rad
    (1,1,'yetkazib_berish','N-7','2027-02-12',1120),  -- 7 ESF kutilmoqda             -> esf_kutilmoqda
    (1,1,'yetkazib_berish','N-8','2027-02-12',4480),  -- 8 yuqori xavf, to'lov keyingi oyda (gacha dan keyin) -> tolov_kutilmoqda
    (1,1,'yetkazib_berish','N-9','2027-02-12',null),  -- 9 summasiz (provodka yo'q)
    (1,1,'tolov','T-1','2027-02-13',500);
  -- jurnal (avto-provodka shaklida): asosiy + nds_xarid; qarz_yetkazish/qarz_ish
  insert into public.t2_bux_provodka(kompaniya_id, sana, dt_kod, kt_kod, summa, kontragent_id, shartnoma_id, manba_tur, manba_id, qism, tur)
    select 1, '2027-02-10', '1010', '6010', 1000 * a.id, 1, 1, case when a.tur = 'bajarilgan_ish' then 'qarz_ish' else 'qarz_yetkazish' end, a.id, 'asosiy', 'avto' from public.t2_qarz_asos a where a.id <= 8;
  insert into public.t2_bux_provodka(kompaniya_id, sana, dt_kod, kt_kod, summa, kontragent_id, shartnoma_id, manba_tur, manba_id, qism, tur)
    select 1, '2027-02-10', '4410', '6010', 120 * a.id, 1, 1, case when a.tur = 'bajarilgan_ish' then 'qarz_ish' else 'qarz_yetkazish' end, a.id, 'nds_xarid', 'avto' from public.t2_qarz_asos a where a.id <= 8;
  -- QQS to'lamaydigan kontragent hujjati: QQS qatori yo'q, faqat asosiy
  insert into public.t2_qarz_asos(kompaniya_id, shartnoma_id, tur, hujjat_raqam, sana, summa) values (1,1,'yetkazib_berish','N-10','2027-02-14',700);
  insert into public.t2_bux_provodka(kompaniya_id, sana, dt_kod, kt_kod, summa, kontragent_id, shartnoma_id, manba_tur, manba_id, qism, tur)
    values (1,'2027-02-14','1010','6010',700,2,1,'qarz_yetkazish',(select max(id) from public.t2_qarz_asos),'asosiy','avto');
  -- sotuv: 3 ta F-3 (ESF yo'q / qabul / rad)
  insert into public.t2_forma3(kompaniya_id, shartnoma_id, raqam, holat, sotuv_summa, sotuv_sana, esf_holat) values
    (1,1,'F3-1','tayyor',1120,'2027-02-15',null),(1,1,'F3-2','tayyor',1120,'2027-02-15','qabul'),(1,1,'F3-3','tayyor',1120,'2027-02-15','rad');
  insert into public.t2_bux_provodka(kompaniya_id, sana, dt_kod, kt_kod, summa, kontragent_id, shartnoma_id, manba_tur, manba_id, qism, tur)
    select 1,'2027-02-15'::date,'4010','9010',1000,1,1,'forma3',f.id,'asosiy','avto' from public.t2_forma3 f
    union all select 1,'2027-02-15','4010','6410',120,1,1,'forma3',f.id,'nds_sotuv','avto' from public.t2_forma3 f;
  -- boshqa kompaniya hujjati (izolyatsiya)
  insert into public.t2_qarz_asos(kompaniya_id, shartnoma_id, tur, hujjat_raqam, sana, summa) values (2,1,'yetkazib_berish','X-1','2027-02-10',1120);
`);
const A = Object.fromEntries((await q(`select hujjat_raqam, id from public.t2_qarz_asos where kompaniya_id = 1`)).map(r => [r.hujjat_raqam, Number(r.id)]));
const yoz = (actor, komp, asos, raqam, sana, xavf, holat, tolangan, op = randomUUID()) =>
  J(`select public.t2_bux_qqs_esf_yoz_v1($1,$2,$3,$4,$5,$6,$7,$8,$9) as r`, [actor, komp, asos, raqam, sana, xavf, holat, tolangan, op]);

// 1. Yozish: validatsiya + ruxsat + izolyatsiya + idempotentlik
assert.equal((await yoz(1, 1, A['N-1'], 'E1', '2027-02-10', 'past', 'qabul', null)).ok, true);
assert.equal((await yoz(1, 1, A['N-2'], 'E2', '2027-02-10', 'yuqori', 'qabul', null)).ok, true);
assert.equal((await yoz(1, 1, A['N-3'], 'E3', '2027-02-10', 'yuqori', 'qabul', '2027-02-20')).ok, true);
assert.equal((await yoz(1, 1, A['N-4'], 'E4', '2027-02-11', null, 'qabul', null)).ok, true);
assert.equal((await yoz(1, 1, A['N-6'], 'E6', '2027-02-12', 'orta', 'rad', null)).ok, true);
assert.equal((await yoz(1, 1, A['N-7'], 'E7', '2027-02-12', null, 'kutilmoqda', null)).ok, true);
assert.equal((await yoz(1, 1, A['N-8'], 'E8', '2027-02-12', 'yuqori', 'qabul', '2027-03-05')).ok, true);
assert.equal((await yoz(1, 1, A['N-1'], null, null, 'juda_yuqori', 'qabul', null)).code, 'ESF_XAVF_INVALID');
assert.equal((await yoz(1, 1, A['N-1'], null, null, null, 'tasdiqlandi', null)).code, 'ESF_HOLAT_INVALID');
assert.equal((await yoz(1, 1, A['N-5'], null, null, 'past', null, null)).code, 'ESF_HOLAT_KERAK', 'holatsiz xavf yozilmaydi');
assert.equal((await yoz(1, 1, A['N-1'], null, null, null, null, null, null)).code, 'OPERATION_ID_REQUIRED');
await assert.rejects(yoz(2, 1, A['N-5'], 'E', null, null, 'qabul', null), /PERMISSION_DENIED/);
await assert.rejects(yoz(3, 1, A['N-5'], 'E', null, null, 'qabul', null), /PERMISSION_DENIED/, 'boshqa kompaniya a\'zosi');
assert.equal((await yoz(3, 2, A['N-5'], 'E', null, null, 'qabul', null)).code, 'ASOS_YOQ', 'boshqa kompaniya asosi');
assert.equal((await yoz(1, 1, A['T-1'], 'E', null, null, 'qabul', null)).code, 'ASOS_TURI_NOTOGRI', 'tolov asosiga ESF yozilmaydi');
const op = randomUUID();
const r1 = await yoz(1, 1, A['N-5'], null, null, null, null, null, op); // N-5: ESF yo'q holatida qoladi
const r2 = await yoz(1, 1, A['N-5'], 'BOSHQA', null, 'past', 'qabul', null, op);
assert.deepEqual(r2, r1, 'bir operation_id qayta yozmaydi');
assert.equal((await q(`select esf_holat from public.t2_qarz_asos where id=$1`, [A['N-5']]))[0].esf_holat, null);
assert.equal((await q(`select count(*)::int n from public.t2_audit_log where amal='bux_qqs_esf_yoz'`))[0].n >= 8, true);

// 2. Holat: 2027-02-01 .. 2027-02-28
const H = await J(`select public.t2_bux_qqs_holat_v1(1, 1, '2027-02-01', '2027-02-28') as r`);
const x = H.xarid_jami;
const sonlar = Object.fromEntries(Object.entries(x).map(([k, v]) => [k, Number(v.soni)]));
assert.deepEqual(sonlar, { tan_olingan: 2, tolov_kutilmoqda: 2, xavf_nomalum: 1, esf_yoq: 1, esf_rad: 1, esf_kutilmoqda: 1, qqs_yoq: 1 });
assert.equal(Number(x.tan_olingan.nds), 120 * A['N-1'] + 120 * A['N-3'], 'past xavf + to\'langan yuqori xavf');
assert.equal(Number(x.tolov_kutilmoqda.nds), 120 * A['N-2'] + 120 * A['N-8'], 'yuqori xavf to\'lovsiz VA gacha dan keyin to\'langan');
assert.equal(Number(x.xavf_nomalum.nds), 120 * A['N-4'], 'noma\'lum xavf hisobga olinmaydi, 0 ham emas');
// invarianti: tasnif yig'indisi = mavjud reyestr (t2_bux_nds_v1) xarid QQS yig'indisi; pul o'zgarmagan
const reyestr = await J(`select public.t2_bux_nds_v1(1, 1, '2027-02-01', '2027-02-28') as r`);
const reyestrXarid = reyestr.xarid.reduce((s, z) => s + Number(z.nds), 0);
const tasnifJami = Object.values(x).reduce((s, v) => s + Number(v.nds), 0);
assert.equal(tasnifJami, reyestrXarid, 'tasnif jami = QQS reyestri xarid QQS');
assert.equal(Number(H.xarid_nds_reyestr), reyestrXarid);
assert.equal(Number(H.sotuv_nds_reyestr), reyestr.sotuv.reduce((s, z) => s + Number(z.nds), 0));
assert.equal(H.summasiz_asos, 1, 'summasiz hujjat alohida sanaladi');
const s = H.sotuv_jami;
assert.deepEqual(Object.fromEntries(Object.entries(s).map(([k, v]) => [k, Number(v.soni)])), { esf_yoq: 1, qabul: 1, rad: 1 });
// davr chegarasi: to'lov 03-05 bo'lgani uchun mart oxirigacha ko'rilganda N-8 hisobga olinadi (hujjat sanasi fevral — davr filtri sana bo'yicha)
const H2 = await J(`select public.t2_bux_qqs_holat_v1(1, 1, '2027-02-01', '2027-03-31') as r`);
assert.equal(Number(H2.xarid_jami.tan_olingan.nds), 120 * (A['N-1'] + A['N-3'] + A['N-8']));
// limit faqat qatorlarga ta'sir qiladi, jami emas
const H3 = await J(`select public.t2_bux_qqs_holat_v1(1, 1, '2027-02-01', '2027-02-28', null, null, null, 3) as r`);
assert.equal(H3.qatorlar.length, 3);
assert.equal(Number(H3.xarid_nds_reyestr), reyestrXarid);
// izolyatsiya va ruxsat
await assert.rejects(db.query(`select public.t2_bux_qqs_holat_v1(1, 2, '2027-02-01', '2027-02-28')`), /PERMISSION_DENIED/);
const HB = await J(`select public.t2_bux_qqs_holat_v1(2, 3, '2027-02-01', '2027-02-28') as r`);
assert.equal(Number(HB.xarid_nds_reyestr), 0);
// jurnalga TEGILMAGAN: qarz_asos yozuvi provodka ni o'zgartirmaydi
assert.equal((await q(`select count(*)::int n from public.t2_bux_provodka`))[0].n, 8 + 8 + 1 + 6);
console.log('bux-qqs-esf pglite: OK');
