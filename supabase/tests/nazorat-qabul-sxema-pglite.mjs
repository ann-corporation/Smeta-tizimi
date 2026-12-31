// 20270303182100_t2_nazorat_qabul_sxema_sertifikat_v1 — nazoratchi ijro sxemasi va sertifikatni ko'radi. Sintetik ma'lumot; bazaga ulanmaydi.
//   PGLITE_DIR=<.../@electric-sql/pglite> node supabase/tests/nazorat-qabul-sxema-pglite.mjs
// HAQIQIY: 20270302150000, 20270302210000 va 20270303182100 migratsiyalari. STUB: jadvallar, a'zolik, ruxsat jadvali.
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
const YANGI = '20270303182100_t2_nazorat_qabul_sxema_sertifikat_v1';
const fayl = (tur, nom = '20270302210000_t2_nazorat_qabul_v1') => readFileSync(new URL(`../migrations/${nom}${tur ? '.' + tur : ''}.sql`, import.meta.url), 'utf8');
let n = 0; const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; console.log('  ok ' + m); };

await db.exec('set check_function_bodies = off');
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table public.t2_kompaniya(id bigint primary key, nom text, inn text);
  create table public.t2_obyekt(id bigint primary key, nom text, kompaniya_id bigint, holat text default 'faol');
  create table public.t2_tomon_aloqa(id bigint primary key, taklif_kompaniya_id bigint, qabul_kompaniya_id bigint, taklif_rol text, qabul_rol text, holat text default 'faol');
  create table public.t2_tomon_taqdim(id bigint generated always as identity primary key, resurs text, manba_jadval text, manba_id bigint,
    taqdim_etuvchi_kompaniya_id bigint, qabul_qiluvchi_kompaniya_id bigint, holat text, nom text, aloqa_id bigint default 1);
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
await db.exec(fayl('', ASOS));
await assert.rejects(db.exec(fayl('', YANGI)), /20270302210000/); await db.exec('rollback');
n++; console.log("  ok oldingi migratsiyasiz qo'llanmaydi");
await db.exec(fayl());
await assert.rejects(db.exec(fayl('', YANGI)), /20270212014200/); await db.exec('rollback');
n++; console.log("  ok sxema/nazorat jadvallarisiz qo'llanmaydi");
await db.exec(`
  create table public.t2_aosr_ijro_sxema(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, aosr_id bigint, qator_id bigint, nom text, raqam text, varaq text, sana date,
    document_id bigint, olchov_soni integer default 0, chetda_soni integer default 0, holat text default 'faol');
  create table public.t2_sklad_harakat(id bigint primary key, nomi text);
  create table public.t2_sklad_kirish_nazorat(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, sklad_harakat_id bigint, qator_id bigint, sertifikat_turi text, sertifikat_raqam text,
    sertifikat_sana date, sertifikat_bergan text, sertifikat_amal_gacha date, document_id bigint, natija text, holat text default 'faol');
`);
const tarif = async () => V("select pg_get_functiondef('public.t2_nazorat_qabul_v1(bigint,bigint,bigint,bigint,integer,integer)'::regprocedure)");
const royxat = async () => (await q(`select p.proname from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname='public' order by 1`)).map((x) => x.proname);
const [eskiTarif, eskiRoyxat] = [await tarif(), await royxat()];
await db.exec(fayl('', YANGI)); await db.exec(fayl('', YANGI));
await db.exec(fayl('rollback', YANGI));
eq([await tarif(), await royxat()], [eskiTarif, eskiRoyxat], "rollback oldingi ta'rifni aynan qaytaradi");
await db.exec(fayl('', YANGI));
const acc = await q(fayl('acceptance', YANGI));
eq([acc.length, acc.every((x) => x.ok === true)], [3, true], 'acceptance: 3 qator, hammasi ok');
await db.exec('set check_function_bodies = on');

// Pudratchi 1, texnik nazorat 2, begona 9. AOSR 7 nazoratchiga yuborilgan, 8 begonaga, 9 qaytarilgan, 10 yuborilmagan.
await db.exec(`
  insert into t2_kompaniya values (1,'Sinov Qurilish',null),(2,'Sinov Nazorat',null),(9,'Begona',null);
  insert into t2_obyekt(id, nom, kompaniya_id) values (101,'Obyekt A',1);
  insert into t2_tomon_aloqa values (1,1,2,'pudratchi','buyurtmachi','faol');
  insert into sinov_grant select 2,1,r,101 from unnest(array['obyekt_holat','shartnoma_xulosa','f2','fakt']) r;
  insert into t2_qator(id, obyekt_id, ota_id, tartib, tur, nom, birlik, hajm, narx) values
    (2,101,null,1,'bl','Beton','m3',100,5000),(3,101,null,2,'bl','Qazish','m3',40,7000),(20,101,2,1,'mat','Armatura A500','t',5,9000),(30,101,3,1,'mat','Qum','m3',5,100);
  insert into t2_tomon_taqdim(resurs, manba_jadval, manba_id, taqdim_etuvchi_kompaniya_id, qabul_qiluvchi_kompaniya_id, holat, nom) values
    ('aosr','t2_aosr',7,1,2,'yuborilgan','AOSR 1'),('aosr','t2_aosr',8,1,9,'yuborilgan','AOSR begona'),('aosr','t2_aosr',9,1,2,'qaytarilgan','AOSR qaytgan'),
    ('hujjat','t2_document_registry',901,1,2,'yuborilgan','Sxema fayli'),('hujjat','t2_document_registry',902,1,9,'yuborilgan','Begonaga');
  insert into t2_aosr_bog values (7,2),(7,20),(8,2),(9,3),(10,3);
  insert into t2_aosr_ijro_sxema(id,kompaniya_id,obyekt_id,aosr_id,qator_id,nom,raqam,varaq,sana,document_id,olchov_soni,chetda_soni,holat) values
    (1,1,101,7,null,'Poydevor sxemasi','C-1','1','2026-06-01',901,4,1,'faol'),
    (2,1,101,7,2,'Fayli yuborilmagan','C-2',null,'2026-06-02',902,0,0,'faol'),
    (3,1,101,8,null,'Begonaga yuborilgan akt','C-3',null,'2026-06-03',null,0,0,'faol'),
    (4,1,101,7,null,'Bekor','C-4',null,'2026-06-04',null,0,0,'bekor'),
    (5,1,101,null,2,'Aktsiz sxema','C-5',null,'2026-06-05',null,0,0,'faol'),
    (6,1,101,9,3,'Qaytarilgan akt','C-6',null,'2026-06-06',null,0,0,'faol'),(7,1,101,10,3,'Yuborilmagan akt','C-7',null,'2026-06-07',null,0,0,'faol'),
    (8,9,101,7,2,'Begona kompaniya','C-8',null,'2026-06-08',null,0,0,'faol');
  insert into t2_sklad_harakat values (1,'Armatura A500'),(2,'Qum'),(3,'Begona');
  insert into t2_sklad_kirish_nazorat values
    (1,1,101,1,20,'sertifikat','55','2026-05-01','Metall zavodi','2027-05-01',701,'qabul','faol'),
    (2,1,101,1,2,'pasport','P-7',null,null,null,null,'izohli','faol'),
    (3,1,101,1,20,'sertifikat','RAD',null,null,null,null,'rad','faol'),(4,1,101,1,20,'sertifikat','ESKI',null,null,null,null,'qabul','bekor'),
    (5,1,101,2,30,'sertifikat','QUM',null,null,null,null,'qabul','faol'),(6,1,101,1,null,'sertifikat','BOGSIZ',null,null,null,null,'qabul','faol'),
    (7,9,101,3,20,'sertifikat','BEGONA',null,null,null,null,'qabul','faol');
`);
const qabul = (actor, komp, lim = 200, off = 0) => V('select public.t2_nazorat_qabul_v1($1,$2,1,101,$3,$4)', [actor, komp, lim, off]);
const h = await qabul(21, 2);
const x = (id) => h.qatorlar.find((r) => r.qator_id === id);
eq(x(2).sxema.map((s) => [s.raqam, s.fayl_bor, s.document_id, s.chetda_soni]), [['C-1', true, 901, 1], ['C-2', true, null, 0]],
  "sxema: faqat o'ziga yuborilgan AOSR niki; yuborilmagan fayl id siz");
eq(x(2).sertifikat.map((s) => [s.raqam, s.material, s.natija, s.fayl_bor, s.document_id]), [['55', 'Armatura A500', 'qabul', true, null], ['P-7', 'Armatura A500', 'izohli', false, null]],
  "sertifikat: ish va uning materiali; rad, bekor, bog'lanmagan va begona ko'rinmaydi");
eq([x(3).sxema, x(3).sertifikat], [[], []], "qaytarilgan yoki yuborilmagan akt: hech narsa ko'rinmaydi");
eq([x(2).aosr_hujjat.map((s) => s.nom), x(2).foto, x(2).chizma], [['AOSR 1'], [], []], "oldingi dalillar o'zgarmagan");
assert.ok(!/narx|summa|5000|7000|9000/.test(JSON.stringify(h))); n++; console.log("  ok javobda pul yo'q");
eq((await qabul(21, 2, 1, 1)).qatorlar.map((r) => r.qator_id), h.qatorlar.slice(1, 2).map((r) => r.qator_id), "sahifalash o'zgarmagan");
eq((await qabul(91, 9)).code, 'TOPILMADI', 'begonaga yopiq');
await assert.rejects(qabul(99, 2), /AZO_EMAS/); n++; console.log("  ok a'zo bo'lmagan actor rad etiladi");
// Havola faqat HAQIQIY t2_tomon_hujjat_ol_v1 ochadigan holatda beriladi: har holat va uzilgan aloqa bo'yicha ikkalasi bir xil javob beradi.
await db.exec(`create table public.t2_azolik(foydalanuvchi_id bigint, kompaniya_id bigint, holat text); insert into t2_azolik values (21, 2, 'faol');
  create table public.t2_document_registry(id bigint primary key, kompaniya_id bigint, canonical_storage_status text, r2_key text, blob_key text, mime_type text, original_filename text, size_bytes bigint, sha256 text);
  insert into t2_document_registry(id, kompaniya_id, canonical_storage_status, r2_key) values (901, 1, 'stored', 'k');
  alter table public.t2_tomon_murojaat add column aloqa_id bigint; alter table public.t2_tomon_murojaat_hujjat add column id bigint, add column kompaniya_id bigint;`);
await db.exec(songiTarif('t2_tomon_hujjat_ol_v1', 2, { gacha: YANGI }).sql);
const havola = async () => (await qabul(21, 2)).qatorlar.find((r) => r.qator_id === 2).sxema.find((s) => s.raqam === 'C-1').document_id;
const ochiladi = async () => (await V('select public.t2_tomon_hujjat_ol_v1(21, 901)')).ok;
const holatlar = [];
for (const holat of ['yuborilgan', 'ko_rilmoqda', 'qabul', 'rad', 'tuzatish', 'qaytarilgan']) {
  await db.query("update t2_tomon_taqdim set holat = $1 where manba_jadval = 't2_document_registry' and manba_id = 901", [holat]);
  holatlar.push([holat, (await havola()) === 901, await ochiladi()]);
}
eq(holatlar, [['yuborilgan', true, true], ['ko_rilmoqda', true, true], ['qabul', true, true], ['rad', false, false], ['tuzatish', false, false], ['qaytarilgan', false, false]], "havola va fayl ochilishi har holatda mos (o'lik havola yo'q)");
await db.exec("update t2_tomon_taqdim set holat = 'yuborilgan' where manba_id = 901; insert into t2_tomon_aloqa values (2,1,2,'pudratchi','buyurtmachi','uzilgan'); update t2_tomon_taqdim set aloqa_id = 2 where manba_id = 901");
eq([await havola(), await ochiladi()], [null, false], "aloqa uzilgan: havola ham yo'q");
// Buyurtmachi tomoni (20270303181000) oldin qo'llangan holat: qabul qiluvchi sharti _t2_tomon_qabul_tomoni_v1 ga almashgan. Qo'shilgan bo'lak ham o'sha shartni ishlatadi.
await db.exec(fayl('rollback', YANGI));
await db.exec(`create table public.sinov_vakil(vakil bigint, beruvchi bigint); insert into t2_kompaniya values (3,'Sinov Texnadzor',null);
  create function public._t2_tomon_qabul_tomoni_v1(p_kompaniya_id bigint, p_t public.t2_tomon_taqdim) returns boolean language sql stable as
    'select p_t.qabul_qiluvchi_kompaniya_id = p_kompaniya_id or exists (select 1 from public.sinov_vakil v where v.vakil = p_kompaniya_id and v.beruvchi = p_t.qabul_qiluvchi_kompaniya_id)';`);
const bevosita = "t.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and t.holat <> 'qaytarilgan'";
const oldin181 = await tarif();
assert.equal(oldin181.split(bevosita).length - 1, 3, '181000 kutgan satr 3 marta');
await db.exec(oldin181.replaceAll(bevosita, "public._t2_tomon_qabul_tomoni_v1(p_kompaniya_id, t) and t.holat <> 'qaytarilgan'"));
const keyin181 = await tarif();
await db.exec(fayl('', YANGI)); await db.exec(fayl('', YANGI));
const birga = await tarif();
eq([birga.split(bevosita).length - 1, birga.split('_t2_tomon_qabul_tomoni_v1').length - 1], [0, 5], "181000 dan keyin: vakil sharti saqlandi va yangi bo'lakda ham bor");
eq((await qabul(21, 2)).qatorlar.find((r) => r.qator_id === 2).sxema.map((s) => s.raqam), ['C-1', 'C-2'], '181000 dan keyin: natija bir xil');
await db.exec(fayl('rollback', YANGI));
eq(await tarif(), keyin181, "rollback 181000 o'zgarishini yo'qotmaydi");
await db.exec(keyin181.replace('order by s.n), ', 'order by  s.n), '));
await assert.rejects(db.exec(fayl('', YANGI)), /drift/); await db.exec('rollback');
n++; console.log("  ok ta'rif kutilmagan bo'lsa to'xtaydi");
console.log(`nazorat-qabul-sxema-pglite: ${n} tekshiruv OK`);
