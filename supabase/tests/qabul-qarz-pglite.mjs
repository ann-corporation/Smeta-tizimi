// 20270227110000_t2_qabul_qarz_v1: qarz asosi - qabul qilingan F-2 (platformada qabul YOKI imzolangan F-3). Sintetik ma'lumot; prodga tegmaydi.
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/qabul-qarz-pglite.mjs
// HAQIQIY: migratsiya .sql/.rollback/.acceptance va to'rtta nishon funksiya ta'rifi migratsiya fayllaridan. STUB: jadvallar, ruxsat va paket yadrosi.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { songiTarif } from './lib/migratsiya-yuklash.mjs';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const Q = async (s, p = []) => (await db.query(s, p)).rows;
const mig = async (f) => (await readFile(new URL(`../migrations/${f}`, import.meta.url), 'utf8')).replace(/\r\n/g, '\n');
const NOM = '20270227110000_t2_qabul_qarz_v1';
let tekshiruv = 0;
const eq = (a, b, m) => { assert.deepEqual(a, b, m); tekshiruv++; };

await db.exec(`
  create role service_role; create role anon; create role authenticated;
  create table public.t2_tomon_taqdim(id bigint generated always as identity primary key, taqdim_etuvchi_kompaniya_id bigint, resurs text,
    manba_jadval text, manba_id bigint, holat text, versiya int not null default 1, yangilandi timestamptz not null default now());
  create table public.t2_forma3(id bigint primary key, kompaniya_id bigint, holat text, versiya int not null default 1, yangilandi timestamptz not null default now());
  create table public.t2_forma3_akt(forma3_id bigint, akt_id bigint);
  create table public.t2_akt(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, tur text, holat text, raqam text, forma3_id bigint,
    lifecycle_submitted_at timestamptz, yaratildi timestamptz default now());
  create table public.t2_kompaniya(id bigint primary key, nom text);
  create table public.t2_shartnoma_bog(shartnoma_id bigint, obyekt_id bigint, holat text default 'faol');
  create table public.sinov_summa(akt_id bigint primary key, qqs numeric);
  create table public.sinov_ruxsat(ochiq boolean); insert into public.sinov_ruxsat values (true);
  create function public._t2_tomon_mijoz_mi(p bigint, e bigint) returns boolean language sql stable as 'select p = 9';
  create function public.t2_tomon_ruxsat_bor(p bigint, e bigint, r text, a text, o bigint) returns boolean language sql stable as 'select bool_and(ochiq) from public.sinov_ruxsat';
  create function public._t2_tomon_f2_yuborilgan(a bigint, e bigint, p bigint) returns boolean language sql stable as 'select a <> 13';
  create function public._t2_summa_paket_v1(o bigint[], tur text, ids bigint[]) returns table(obyekt_id bigint, paket jsonb) language sql stable as
    'select o[1], jsonb_build_object(''qqs_bilan'', sum(s.qqs)) from public.sinov_summa s where s.akt_id = any(ids)';
  create function public.t2_permission_allowed_v2(k bigint, a bigint, p text) returns boolean language sql stable as 'select a = 7 and p = ''f2.approve''';
  create function public._t2_obyekt_doira_ok(a bigint, k bigint, o bigint) returns boolean language sql stable as 'select o <> 99';
`);
await db.exec('set check_function_bodies = off');
for (const [n, a] of [['t2_rahbar_panel_v1', 5], ['t2_kesh_rahbar_panel_v1', 5], ['t2_zakazchik_bugun_v1', 2]]) await db.exec(songiTarif(n, a).sql);
await db.exec(songiTarif('t2_kutilmoqda_v1', 5, { gacha: '20270227100000' }).sql);
await db.exec('alter function public.t2_kutilmoqda_v1(bigint,bigint,integer,integer,bigint) rename to _t2_kutilmoqda_asos');
const tanalar = async () => Q(`select proname n, pg_get_functiondef(oid) d from pg_proc
  where proname in ('t2_rahbar_panel_v1', 't2_kesh_rahbar_panel_v1', 't2_zakazchik_bugun_v1', '_t2_kutilmoqda_asos') order by 1`);
const eski = await tanalar();
eq(eski.length, 4, 'to\'rt nishon funksiya yuklandi');

await db.exec(await mig(`${NOM}.sql`));
await db.exec('set check_function_bodies = on');
await db.exec(await mig(`${NOM}.acceptance.sql`)); tekshiruv++;
// Patchlangan tanalar plpgsql sintaksisidan o'tadi (check_function_bodies yoqilgan).
for (const x of await tanalar()) await db.exec(x.d);
tekshiruv++;

// Uch holat: akt 10 - ulangan buyurtmachi qabul qilgan; akt 11 - ulanmagan, imzolangan F-3; akt 12 - hech biri.
const akt = (id, obyekt_id, qqs_bilan, holat = 'tasdiqlangan') => ({ id, obyekt_id, qqs_bilan, sana: '2026-01-31', oy: '2026-01-01', holat });
const AKT = [akt(10, 1, 100.01), akt(11, 1, 200.01), akt(12, 2, 200), akt(30, 2, 999, 'qoralama')];
const F2 = { 1: { qqs_bilan: 300.02 }, 2: { qqs_bilan: 200 } };
const xulosa = async (aktlar = AKT, f2 = F2, jami = 500.02, tolov = 50) => (await Q(`select public._t2_qabul_xulosa_v1(1, '{1,2}', $1::jsonb, $2::jsonb, $3, $4) r`,
  [JSON.stringify(aktlar), JSON.stringify(f2), jami, tolov]))[0].r;

let r = await xulosa();
eq([r.jami.qabul, r.jami.qabul_qilinmagan, r.jami.akt_soni, r.jami.qabul_soni], [0, 500.02, 3, 0], 'hali hech narsa: hammasi qabul kutilmoqda; qoralama kirmaydi');

await db.exec(`insert into public.t2_tomon_taqdim(taqdim_etuvchi_kompaniya_id, resurs, manba_jadval, manba_id, holat) values
  (1,'f2','t2_akt',10,'qabul'), (2,'f2','t2_akt',12,'qabul'), (1,'hujjat','t2_akt',12,'qabul'), (1,'f2','t2_akt',12,'yuborilgan');
  insert into public.t2_akt(id, kompaniya_id, obyekt_id, tur, holat) values (10,1,1,'f2','tasdiqlangan'), (11,1,1,'f2','tasdiqlangan'),
    (12,1,2,'f2','tasdiqlangan'), (13,1,2,'f2','tasdiqlangan');
  insert into public.t2_forma3(id, kompaniya_id, holat) values (5,1,'tayyor'), (6,2,'imzolangan');
  insert into public.t2_forma3_akt values (5,11), (6,12);`);
r = await xulosa();
eq([r.jami.qabul, r.jami.qabul_qilinmagan], [100.01, 400.01], 'platforma qabuli; imzolanmagan va begona F-3 sanalmaydi');

const b0 = (await Q('select public._t2_qabul_belgi_v1(1) b'))[0].b;
await db.exec(`update public.t2_forma3 set holat = 'imzolangan', versiya = 2 where id = 5`);
assert.notEqual((await Q('select public._t2_qabul_belgi_v1(1) b'))[0].b, b0, 'F-3 imzolansa belgi o\'zgaradi'); tekshiruv++;
r = await xulosa();
eq([r.jami.tasdiqlangan, r.jami.qabul, r.jami.qabul_qilinmagan, r.jami.yuborilgan], [500.02, 300.02, 200, 200], 'qabul + imzolangan F-3; qolgani qabul kutilmoqda');
eq(r.obyektlar.map((o) => [o.obyekt_id, o.qabul, o.qabul_qilinmagan, o.qabul_soni]), [[1, 300.02, 0, 2], [2, 0, 200, 0]], 'obyekt kesimi');
eq(r.jami.yosh.k60, 250.02, 'FIFO: to\'lov eng eskisini yopadi');
eq((await xulosa(AKT, F2, 500.02, null)).jami.yosh, null, 'to\'lov kiritilmagan - yosh noma\'lum');
r = await xulosa([akt(10, 1, 100), akt(12, 1, null)], { 1: { qqs_bilan: null } }, null, 0);
eq([r.jami.qabul, r.jami.qabul_qilinmagan], [null, null], 'noma\'lum akt - null (0 emas)');
// t2_akt.forma3_id orqali bog'langan imzolangan F-3 ham qabul.
await db.exec(`update public.t2_akt set forma3_id = 5 where id = 13`);
eq((await Q('select public._t2_tomon_f2_qabul_mi(1, 13) a, public._t2_tomon_f2_qabul_mi(1, 12) b'))[0], { a: true, b: false }, 'akt.forma3_id bog\'i');

// ───────── buyurtmachi «Bugun» qatori (buyurtmachi = 9, pudratchi = 1) ─────────
await db.exec(`insert into public.sinov_summa values (10,100.01), (11,200.01), (12,200), (13,70)`);
const mijoz = async (x) => (await Q('select public._t2_tomon_qabul_mijoz_v1(9, $1::jsonb) r', [JSON.stringify(x)]))[0].r;
const qator = (o = {}) => ({ qarshi_kompaniya_id: 1, obyekt_id: 1, shartnoma_id: null, f2: { soni: 2, qqs_bilan: 300.02 }, tolangan: { summa: 50 }, qarz: 123, ...o });
let m = await mijoz(qator());
eq([m.f2.qabul_qqs, m.qarz], [300.02, 250.02], 'qabul qilingan + imzolangan F-3, to\'lov ayriladi');
m = await mijoz(qator({ obyekt_id: 2, f2: { soni: 1, qqs_bilan: 200 }, tolangan: { summa: null } }));
eq([m.f2.qabul_qqs, m.f2.qabul_belgisiz, m.qarz], [undefined, true, 200], 'qamrovda belgi yo\'q (13 - yuborilmagan): qarz tasdiqlangan F-2 dan, ajratishsiz');
await db.exec(`insert into public.t2_shartnoma_bog(shartnoma_id, obyekt_id) values (4,1), (4,2)`);
m = await mijoz(qator({ shartnoma_id: 4, obyekt_id: 2 }));
eq([m.f2.qabul_qqs, m.qarz], [0, 250.02], 'umumiy shartnoma: qarz shartnoma qamrovida, obyekt F-2 si alohida');
// Uch holat (egasi qarori): belgi umuman yo'q -> birinchi belgi -> to'lov aktlardan oshgan.
await db.exec(`update public.t2_tomon_taqdim set holat = 'yuborilgan'; update public.t2_forma3 set holat = 'tayyor' where kompaniya_id = 1`);
r = await xulosa();
eq([r.jami.qabul_soni, r.jami.akt_soni], [0, 3], 'belgi yo\'q: ekran tasdiqlangan asosda qoladi');
m = await mijoz(qator());
eq([m.f2.qabul_belgisiz, m.qarz], [true, 250.02], 'belgi yo\'q: tasdiqlangan 300.02 - 50 (manfiy emas)');
eq((await mijoz(qator({ tolangan: { summa: 400 } }))).qarz, -99.98, 'belgi yo\'q, to\'lov aktlardan oshgan: haqiqiy avans');
await db.exec(`update public.t2_tomon_taqdim set holat = 'qabul' where taqdim_etuvchi_kompaniya_id = 1 and manba_id = 10 and resurs = 'f2' and id = 1`);
eq((await xulosa()).jami.qabul_soni, 1, 'birinchi belgi');
m = await mijoz(qator());
eq([m.f2.qabul_qqs, m.f2.qabul_belgisiz, m.qarz], [100.01, undefined, 50.01], 'birinchi belgidan keyin: qabul qilingan - to\'lov');
eq((await mijoz(qator({ tolangan: { summa: 400 } }))).qarz, -299.99, 'to\'lov qabul qilingandan oshgan: avans');
await db.exec(`update public.t2_forma3 set holat = 'imzolangan' where id = 5`);
eq((await mijoz(qator({ tolangan: null }))).qarz, null, 'to\'lov ruxsati yo\'q - noma\'lum');
eq((await mijoz(qator({ f2: null }))).qarz, null, 'F-2 ruxsati yo\'q - noma\'lum');
eq((await Q('select public._t2_tomon_qabul_mijoz_v1(8, $1::jsonb) r', [JSON.stringify(qator())]))[0].r.qarz, 123, 'buyurtmachi bo\'lmasa - tegilmaydi');
await db.exec(`update public.sinov_ruxsat set ochiq = false`);
eq((await mijoz(qator())).qarz, null, 'qamrovdagi obyekt yopiq - noma\'lum');

// ───────── «Sizdan kutilmoqda»: qoralama F-2 ─────────
const asos = (await tanalar()).find((x) => x.n === '_t2_kutilmoqda_asos').d;
const tarmoq = asos.slice(asos.indexOf("(select 'tasdiq', 't2_akt'"), asos.indexOf("(select 'javob', 't2_izoh'")).replace(/\s*union all\s*$/, '');
await db.exec(`insert into public.t2_kompaniya values (1,'Sinov pudratchi');
  insert into public.t2_akt(id, kompaniya_id, obyekt_id, tur, holat, raqam) values (30,1,2,'f2','qoralama','F2-7'), (31,1,99,'f2','qoralama',null), (32,1,2,'fakt','qoralama',null), (33,2,2,'f2','qoralama',null);`);
const kut = async (actor) => (await db.query(tarmoq.slice(1, -1).replaceAll('p_kompaniya_id', '1').replaceAll('p_actor_id', String(actor)), [], { rowMode: 'array' })).rows;
eq((await kut(7)).map((x) => x.slice(0, 5)), [['tasdiq', 't2_akt', 30, 2, 'F-2 F2-7']], 'faqat o\'z qoralama F-2, doiradagi obyekt');
eq(await kut(8), [], 'f2.approve ruxsatisiz ko\'rinmaydi');

// ───────── qayta qo'llash, rollback, drift ─────────
await db.exec('set check_function_bodies = off');
const yangi = await tanalar();
await db.exec(await mig(`${NOM}.sql`)); eq(await tanalar(), yangi, 'qayta qo\'llash o\'zgartirmaydi');
await db.exec(await mig(`${NOM}.rollback.sql`)); eq(await tanalar(), eski, 'rollback tanalarni aynan tiklaydi');
await db.exec(eski.find((x) => x.n === 't2_rahbar_panel_v1').d.replace("'shartnomalar', v_shartnoma);", "'shartnomalar', v_shartnoma );"));
await assert.rejects(async () => db.exec(await mig(`${NOM}.sql`)), /drift/); tekshiruv++;
console.log(`qabul-qarz-pglite: ${tekshiruv} tekshiruv OK`);
