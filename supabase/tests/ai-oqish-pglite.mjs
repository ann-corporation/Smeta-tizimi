// 20270302190000 uchun lokal sintetik test (real ma'lumot yo'q, prodga ulanmaydi). PGLITE_DIR=... node supabase/tests/ai-oqish-pglite.mjs
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const runtime = process.env.PGLITE_DIR;
const { PGlite } = await import(runtime ? pathToFileURL(resolve(runtime, 'dist/index.js')).href : '@electric-sql/pglite');
const m = (n) => readFile(new URL(`../migrations/${n}`, import.meta.url), 'utf8');
const nom = '20270302190000_t2_ai_oqish_v1';
const d = new PGlite();
let checks = 0;
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };
const rpc = async (f, a, b) => (await d.query(`select ${f}($1,$2) r`, [a, b])).rows[0].r;

await d.exec(`
  create role anon; create role authenticated; create role service_role;
  create table t2_obyekt(id bigint primary key, kompaniya_id bigint, nom text, holat text);
  create table t2_naryad(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, holat text, davr_dan date, davr_gacha date);
  create table t2_naryad_qator(naryad_id bigint, qator_id bigint);
  create table t2_akt(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, tur text, holat text, sana date);
  create table t2_akt_qator(akt_id bigint, qator_id bigint, hajm numeric);
  create table t2_qator(id bigint primary key, tur text, nom text);
  create table t2_aosr(id bigint primary key, holat text);
  create table t2_aosr_bog(aosr_id bigint, qator_id bigint);
  create table t2_bux_hisob(kompaniya_id bigint);
  create table t2_forma3(id bigint, kompaniya_id bigint, holat text, sotuv_summa numeric);
  create table t2_tolov(id bigint, kompaniya_id bigint, shartnoma_id bigint, holat text, summa numeric);
  create table t2_qarz_asos(id bigint, kompaniya_id bigint, holat text, tur text, summa numeric, tolov_id bigint);
  create table t2_bux_provodka(kompaniya_id bigint, manba_tur text, manba_id bigint);
  create table t2_yb_tashuvchi(id bigint primary key, foydalanuvchi_id bigint);
  create table t2_yb_mashina(id bigint, tashuvchi_id bigint, davlat_raqami text, holat text);
  create table t2_yb_haydovchi(tashuvchi_id bigint, foydalanuvchi_id bigint, holat text, dam boolean);
  create table t2_yb_bron(tashuvchi_id bigint, mashina_id bigint, haydovchi_id bigint, holat text);
  -- aktor 10 va 30 - 1-kompaniya, 20 - 2-kompaniya; 30 faqat 1-obyektga biriktirilgan
  create function t2_require_permission_v2(k bigint, a bigint, x text) returns void language plpgsql as $$begin
    if not ((k = 1 and a in (10, 30)) or (k = 2 and a = 20)) then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if; end$$;
  create function _t2_bux_ruxsat(k bigint, a bigint, x text) returns text language plpgsql as $$begin perform t2_require_permission_v2(k, a, x); return 'bugalter'; end$$;
  create function _t2_obyekt_doira_ok(a bigint, k bigint, o bigint) returns boolean language sql as $$ select a <> 30 or o = 1 $$;
  create function t2_yashirin_mi(n text) returns boolean language sql immutable as $$ select n like 'Yashirin%' $$;
  create function _t2_yb_tashuvchi_tanla(a bigint, x jsonb) returns t2_yb_tashuvchi language plpgsql stable as $$declare v t2_yb_tashuvchi; begin
    select * into v from t2_yb_tashuvchi where foydalanuvchi_id = a; if not found then raise exception 'YB_TASHUVCHI_YOQ'; end if; return v; end$$;

  insert into t2_obyekt values (1,1,'Obyekt A','faol'),(2,1,'Obyekt B','faol'),(3,2,'Begona','faol'),(4,1,'Yopiq','yopilgan');
  insert into t2_naryad values (1,1,1,'berildi',current_date - 1,current_date + 1),(2,1,2,'berildi',current_date - 1,current_date + 1),
    (3,1,2,'bekor',current_date - 1,current_date + 1),(4,2,3,'berildi',current_date - 1,current_date + 1),(5,1,1,'berildi',current_date - 30,current_date - 20);
  insert into t2_naryad_qator values (1,1),(1,2),(2,3),(3,3),(4,9),(5,1);
  insert into t2_qator values (1,'bl','Yashirin armatura'),(2,'bl','Bo''yoq'),(3,'bl','Yashirin gidroizolyatsiya'),(4,'mat','Yashirin material'),(9,'bl','Yashirin begona');
  insert into t2_aosr values (1,'faol'),(2,'bekor');
  insert into t2_aosr_bog values (2,3);
`);
// Sana «Toshkent bugun»i bo'yicha. 4-akt oy boshiga yoziladi (AOSR oyi), bugungi fakt emas — oyning 1-kunidan boshqa kunda.
await d.exec(`
  insert into t2_akt select 1,1,1,'fakt','faol',(now() at time zone 'Asia/Tashkent')::date;
  insert into t2_akt select 2,1,2,'fakt','bekor',(now() at time zone 'Asia/Tashkent')::date;
  insert into t2_akt select 3,2,3,'fakt','faol',(now() at time zone 'Asia/Tashkent')::date;
  insert into t2_akt select 4,1,2,'fakt','faol',date_trunc('month', now() at time zone 'Asia/Tashkent')::date;
  insert into t2_akt_qator values (1,1,5),(1,2,5),(1,4,5),(2,3,5),(3,9,5),(4,3,2);
`);
await d.exec(await m(`${nom}.sql`));
await d.exec(await m(`${nom}.sql`));
const acc = await d.exec(await m(`${nom}.acceptance.sql`));
eq(acc.at(-1).rows.length, 7);
eq(acc.at(-1).rows.filter((r) => !r.ok || r.tekshirilgan < 1), []);

const birinchi = (await d.query("select extract(day from now() at time zone 'Asia/Tashkent')::int = 1 b")).rows[0].b;
const p = await rpc('t2_prorab_bugun_v1', 10, 1);
eq([p.rejali_obyekt, p.rejali_ish], [2, 3]);
if (!birinchi) {
  eq([p.kiritgan_obyekt, p.kiritilgan_ish, p.kiritmagan_obyekt], [1, 3, 1]);
  eq(p.kiritmaganlar, [{ obyekt_id: 2, obyekt_nom: 'Obyekt B', rejali_ish: 1 }]);
}
eq((await rpc('t2_prorab_bugun_v1', 30, 1)).rejali_obyekt, 1);
await assert.rejects(rpc('t2_prorab_bugun_v1', 20, 1), /PERMISSION_DENIED/); checks++;

const a = await rpc('t2_aosr_yetishmaydi_v1', 10, 1);
eq([a.jami, a.obyekt_soni], [2, 2]); // 1-qator (A) va 3-qator (B); bekor akt bog'i hisobga olinmaydi, material va ochiq ish kirmaydi
eq(a.obyektlar.map((x) => x.obyekt_nom), ['Obyekt A', 'Obyekt B']);
await d.exec('insert into t2_aosr_bog values (1,1)');
eq((await rpc('t2_aosr_yetishmaydi_v1', 10, 1)).jami, 1);
eq((await rpc('t2_aosr_yetishmaydi_v1', 30, 1)).jami, 0);
await assert.rejects(rpc('t2_aosr_yetishmaydi_v1', 10, 2), /PERMISSION_DENIED/); checks++;

const bosh = await rpc('t2_bux_yozilmagan_v1', 10, 1);
eq([bosh.boshlangan, bosh.jami], [false, null]);
await d.exec(`
  insert into t2_bux_hisob values (1);
  insert into t2_forma3 values (1,1,'tayyor',100),(2,1,'qoralama',100),(3,1,'imzolangan',100),(4,2,'tayyor',100);
  insert into t2_tolov values (1,1,7,'faol',50),(2,1,7,'bekor',50);
  insert into t2_qarz_asos values (1,1,'faol','yetkazib_berish',10,null),(2,1,'faol','tolov',10,5),(3,1,'faol','bajarilgan_ish',10,null);
  insert into t2_bux_provodka values (1,'forma3',3),(1,'qarz_ish',3);
`);
const b = await rpc('t2_bux_yozilmagan_v1', 10, 1);
eq([b.forma3, b.tolov, b.qarz, b.jami, b.toliq], [1, 1, 1, 3, true]);
await assert.rejects(rpc('t2_bux_yozilmagan_v1', 20, 1), /PERMISSION_DENIED/); checks++;

await d.exec(`
  insert into t2_yb_tashuvchi values (1,10),(2,20);
  insert into t2_yb_mashina values (1,1,'T-1','faol'),(2,1,'T-2','faol'),(3,1,'T-3','arxiv'),(4,2,'B-1','faol');
  insert into t2_yb_haydovchi values (1,101,'faol',false),(1,102,'faol',false),(1,103,'faol',true),(2,201,'faol',false);
  insert into t2_yb_bron values (1,1,101,'yolda'),(1,2,102,'yopildi');
`);
const y = await rpc('t2_yb_bosh_v1', 10, {});
eq([y.jami_mashina, y.bosh_mashina, y.jami_haydovchi, y.bosh_haydovchi, y.dam_haydovchi, y.raqamlar], [2, 1, 3, 1, 1, ['T-2']]);
await assert.rejects(rpc('t2_yb_bosh_v1', 30, {}), /YB_TASHUVCHI_YOQ/); checks++;
for (const r of [p, a, b, y]) { assert.doesNotMatch(JSON.stringify(r), /narx|summa|tannarx|marja|ustama|usd/i); checks++; }

await d.exec(await m(`${nom}.rollback.sql`));
eq((await d.query("select to_regprocedure('t2_prorab_bugun_v1(bigint,bigint)') is null and to_regprocedure('t2_yb_bosh_v1(bigint,jsonb)') is null y")).rows[0].y, true);
console.log(`ai-oqish-pglite: ${checks} tekshiruv OK`);
