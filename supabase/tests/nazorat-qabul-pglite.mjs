// 20270302210000_t2_nazorat_qabul_v1 — texnik nazorat qator bo'yicha qabul o'qishi. Sintetik ma'lumot; bazaga ulanmaydi.
//   PGLITE_DIR=<.../@electric-sql/pglite> node supabase/tests/nazorat-qabul-pglite.mjs
// HAQIQIY: 20270302150000 va 20270302210000 migratsiyalari. STUB: jadvallar, a'zolik, ruxsat jadvali.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { songiTarif } from './lib/migratsiya-yuklash.mjs';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const q = async (s, p = []) => (await db.query(s, p)).rows;
const V = async (s, p = []) => Object.values((await q(s, p))[0])[0];
const ASOS = '20270302150000_t2_zakazchik_hajm_sverka_v1';
const fayl = (tur, nom = '20270302210000_t2_nazorat_qabul_v1') => readFileSync(new URL(`../migrations/${nom}${tur ? '.' + tur : ''}.sql`, import.meta.url), 'utf8');
let n = 0; const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; console.log('  ok ' + m); };

await db.exec('set check_function_bodies = off');
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table public.t2_kompaniya(id bigint primary key, nom text, inn text);
  create table public.t2_obyekt(id bigint primary key, nom text, kompaniya_id bigint, holat text default 'faol');
  create table public.t2_tomon_aloqa(id bigint primary key, taklif_kompaniya_id bigint, qabul_kompaniya_id bigint, taklif_rol text, qabul_rol text, holat text default 'faol');
  create table public.t2_tomon_taqdim(id bigint generated always as identity primary key, resurs text, manba_jadval text, manba_id bigint,
    taqdim_etuvchi_kompaniya_id bigint, qabul_qiluvchi_kompaniya_id bigint, holat text, nom text);
  create table public.t2_qator(id bigint primary key, obyekt_id bigint, ota_id bigint, tartib int, tur text, kod text, nom text, birlik text, hajm numeric, narx numeric, versiya_holat text default 'faol');
  create table public.t2_qator_holat(id bigint, obyekt_id bigint, fakt_hajm numeric);
  create table public.t2_akt(id bigint primary key, obyekt_id bigint, kompaniya_id bigint, tur text, raqam text, oy date, holat text, lifecycle_status text);
  create table public.t2_akt_qator(id bigserial primary key, akt_id bigint, qator_id bigint, hajm numeric, certified_quantity numeric);
  create table public.t2_aosr_bog(aosr_id bigint, qator_id bigint);
  create table public.t2_aosr_foto(aosr_id bigint, document_id bigint, kompaniya_id bigint);
  create table public.t2_tomon_murojaat(id bigint primary key, turi text, holat text, qator_id bigint, beruvchi_kompaniya_id bigint, ijrochi_kompaniya_id bigint,
    obyekt_id bigint, sarlavha text, muhimlik text, muddat date, joy text, yaratildi timestamptz default '2026-05-05');
  create table public.t2_tomon_murojaat_hujjat(murojaat_id bigint, document_id bigint);
  create table public.t2_lab_protokol(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, raqam text, sana date, natija text, fayl_document_id text, holat text default 'faol');
  create table public.t2_lab_protokol_bog(protokol_id bigint, aosr_id bigint, qator_id bigint);
  create table public.t2_chizma_toplam(id bigint primary key, marka text, varaq text);
  create table public.t2_chizma_revizya(id bigint primary key, toplam_id bigint, revizya int);
  create table public.t2_chizma_boglanish(kompaniya_id bigint, toplam_id bigint, obyekt_id bigint, qator_id bigint, revizya int);
  create table public.sinov_grant(oluvchi bigint, beruvchi bigint, resurs text, obyekt_id bigint);
  create function public._t2_yonalish_munosabat_kalit_v1(r text) returns text language sql immutable as 'select lower(btrim(r))';
  create function public.t2_tomon_ruxsat_bor(p bigint, e bigint, r text, a text, o bigint) returns boolean language sql stable as
    'select exists (select 1 from public.sinov_grant g where g.oluvchi = p and g.beruvchi = e and g.resurs = r and g.obyekt_id = o)';
  create function public._t2_tomon_azo(a bigint, k bigint, amal text) returns text language plpgsql stable as
    $$ begin if a <> k * 10 + 1 then raise exception 'AZO_EMAS' using errcode = '42501'; end if; return 'boss'; end $$;
`);
for (const [nom, k] of [['_t2_tomon_aloqa_sub', 2], ['_t2_tomon_sub_mi', 2], ['_t2_tomon_mijoz_mi', 2], ['_t2_tomon_f2_yuborilgan', 3]]) await db.exec(songiTarif(nom, k, { gacha: ASOS }).sql);
await assert.rejects(db.exec(fayl()), /20270302150000/);
await db.exec('rollback');
n++; console.log('  ok oldingi migratsiyasiz qo\'llanmaydi');
await db.exec(fayl('', ASOS));
const funksiyalar = async () => (await q(`select p.proname from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname='public' order by 1`)).map((x) => x.proname);
const oldin = await funksiyalar();
await db.exec(fayl()); await db.exec(fayl());
await db.exec(fayl('rollback'));
eq(await funksiyalar(), oldin, 'rollback funksiyalar ro\'yxatini qaytaradi');
await db.exec(fayl());
const acc = await q(fayl('acceptance'));
eq([acc.length, acc.every((x) => x.ok === true)], [2, true], 'acceptance: 2 qator, hammasi ok');
await db.exec('set check_function_bodies = on');

// Pudratchi 1, texnik nazorat (mijoz tomoni) 2, begona 9.
await db.exec(`
  insert into t2_kompaniya values (1,'Sinov Qurilish',null),(2,'Sinov Nazorat',null),(9,'Begona',null);
  insert into t2_obyekt(id, nom, kompaniya_id) values (101,'Obyekt A',1);
  insert into t2_tomon_aloqa values (1,1,2,'pudratchi','buyurtmachi','faol');
  insert into sinov_grant select 2,1,r,101 from unnest(array['obyekt_holat','shartnoma_xulosa','f2','fakt']) r;
  insert into t2_qator(id, obyekt_id, tartib, tur, nom, birlik, hajm, narx) values (2,101,1,'bl','Beton','m3',100,5000),(3,101,2,'bl','Qazish','m3',40,7000);
  insert into t2_akt values (301,101,1,'f2','1','2026-10-01','tasdiqlangan','approved'),(303,101,1,'f2','3','2026-12-01','tasdiqlangan','approved');
  insert into t2_akt_qator(akt_id, qator_id, hajm) values (301,2,30),(303,2,20);
  insert into t2_tomon_taqdim(resurs, manba_jadval, manba_id, taqdim_etuvchi_kompaniya_id, qabul_qiluvchi_kompaniya_id, holat, nom) values
    ('f2','t2_akt',301,1,2,'qabul','F2-1'),('f2','t2_akt',303,1,2,'yuborilgan','F2-3'),
    ('aosr','t2_aosr',7,1,2,'yuborilgan','AOSR 1'),('aosr','t2_aosr',8,1,9,'yuborilgan','AOSR begona'),
    ('chizma','t2_chizma_revizya',61,1,2,'yuborilgan','KJ-1'),('chizma','t2_chizma_revizya',62,1,9,'yuborilgan','KJ-2');
  insert into t2_aosr_bog values (7,2),(8,2);
  insert into t2_aosr_foto values (7,501,1),(8,599,1);
  insert into t2_lab_protokol values (21,1,101,'L-1','2026-06-01','mos_emas','701','faol'),(22,1,101,'L-2','2026-06-02','mos','702','faol'),(23,9,101,'L-9','2026-06-02','mos','703','faol');
  insert into t2_lab_protokol_bog values (21,7,null),(22,null,2),(23,null,2);
  insert into t2_chizma_toplam values (51,'KJ','1'); insert into t2_chizma_revizya values (61,51,1),(62,51,2);
  insert into t2_chizma_boglanish values (1,51,101,2,1),(1,51,101,3,2);
  insert into t2_tomon_murojaat(id,turi,holat,qator_id,beruvchi_kompaniya_id,ijrochi_kompaniya_id,obyekt_id,sarlavha,muhimlik) values
    (11,'predpisaniya','yopildi',2,2,1,101,'Birinchi','yuqori'),(12,'predpisaniya','ochiq',2,2,1,101,'Ikkinchi','kritik'),
    (13,'remark','qoralama',2,1,2,101,'Qoralama','oddiy'),(14,'remark','ochiq',2,9,1,101,'Begona','oddiy');
  insert into t2_tomon_murojaat_hujjat values (12,601),(14,699);
`);
const qabul = (actor, komp) => V('select public.t2_nazorat_qabul_v1($1,$2,1,101,200,0)', [actor, komp]);
let h = await qabul(21, 2);
const [a, b] = h.qatorlar;
eq([a.smeta_hajm, a.oldingi_hajm, a.joriy_hajm, a.qoldiq_hajm], [100, 30, 20, 50], 'qoldiq: 100 - 30 - 20 = 50');
eq([a.aosr_hujjat.map((x) => x.nom), a.foto.sort(), a.chizma.map((x) => x.revizya)], [['AOSR 1'], [501, 601], [1]], 'dalil: faqat o\'ziga yuborilgan AOSR, foto va chizma');
eq(b.chizma, [], 'boshqaga yuborilgan reviziya ko\'rinmaydi');
eq(a.lab.map((x) => [x.raqam, x.natija, x.document_id]), [['L-1', 'mos_emas', 701]], 'lab ruxsatisiz: faqat yuborilgan AOSR protokoli');
eq(h.murojaatlar.map((m) => [m.id, m.raqam]), [[11, '1/2026'], [12, '2/2026']], 'predpisaniya raqami; begona va qoralama yo\'q');
assert.ok(!/narx|summa|5000|7000/.test(JSON.stringify(h))); n++; console.log('  ok javobda pul yo\'q');
await db.exec(`insert into sinov_grant values (2,1,'lab_natija',101)`);
h = await qabul(21, 2);
eq([h.ruxsat.lab, h.qatorlar[0].lab.map((x) => [x.raqam, x.document_id])], [true, [['L-1', 701], ['L-2', null]]], 'lab ruxsati: bog\'lanmagan fayl havolasiz; begona kompaniya protokoli yo\'q');
await db.exec(`delete from sinov_grant where resurs = 'shartnoma_xulosa'`);
h = await qabul(21, 2);
eq([h.qatorlar[0].smeta_hajm, h.qatorlar[0].qoldiq_hajm], [null, null], 'ruxsatsiz hajm va qoldiq null');
eq((await qabul(91, 9)).code, 'TOPILMADI', 'begonaga yopiq');
await assert.rejects(qabul(99, 2), /AZO_EMAS/); n++; console.log('  ok a\'zo bo\'lmagan actor rad etiladi');
console.log(`nazorat-qabul-pglite: ${n} tekshiruv OK`);
