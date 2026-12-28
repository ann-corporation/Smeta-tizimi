// 20270302150000_t2_zakazchik_hajm_sverka_v1 — buyurtmachi qator hajmlari va akt-sverka. Sintetik ma'lumot; bazaga ulanmaydi.
//   PGLITE_DIR=<.../@electric-sql/pglite> node supabase/tests/zakazchik-hajm-sverka-pglite.mjs
// HAQIQIY: migratsiya .sql/.rollback/.acceptance va maxfiylik yordamchilari (migratsiya fayllaridan). STUB: jadvallar, a'zolik, ruxsat jadvali, pul yadrosi.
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
const NOM = '20270302150000_t2_zakazchik_hajm_sverka_v1';
const fayl = (tur) => readFileSync(new URL(`../migrations/${NOM}${tur ? '.' + tur : ''}.sql`, import.meta.url), 'utf8');
let n = 0; const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; console.log('  ok ' + m); };

await db.exec('set check_function_bodies = off');
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table public.t2_kompaniya(id bigint primary key, nom text, inn text);
  create table public.t2_obyekt(id bigint primary key, nom text, kompaniya_id bigint, holat text default 'faol');
  create table public.t2_shartnoma(id bigint primary key, raqam text, sana date, holat text default 'faol', asosiy boolean default true);
  create table public.t2_shartnoma_bog(shartnoma_id bigint, obyekt_id bigint, holat text default 'faol');
  create table public.t2_tomon_aloqa(id bigint primary key, taklif_kompaniya_id bigint, qabul_kompaniya_id bigint, taklif_rol text, qabul_rol text, holat text default 'faol');
  create table public.t2_tomon_taqdim(id bigint generated always as identity primary key, resurs text, manba_jadval text, manba_id bigint,
    taqdim_etuvchi_kompaniya_id bigint, qabul_qiluvchi_kompaniya_id bigint, holat text);
  create table public.t2_qator(id bigint primary key, obyekt_id bigint, ota_id bigint, tartib int, tur text, kod text, nom text, birlik text, hajm numeric, narx numeric, versiya_holat text default 'faol');
  create table public.t2_qator_holat(id bigint, obyekt_id bigint, fakt_hajm numeric);
  create table public.t2_akt(id bigint primary key, obyekt_id bigint, kompaniya_id bigint, tur text, raqam text, oy date, holat text, lifecycle_status text);
  create table public.t2_akt_qator(id bigserial primary key, akt_id bigint, qator_id bigint, hajm numeric, certified_quantity numeric);
  create table public.t2_aosr_bog(aosr_id bigint, qator_id bigint);
  create table public.t2_tomon_murojaat(id bigint primary key, turi text, holat text, qator_id bigint, beruvchi_kompaniya_id bigint, ijrochi_kompaniya_id bigint);
  create table public.t2_tolov(id bigint generated always as identity primary key, kompaniya_id bigint, shartnoma_id bigint, obyekt_id bigint, sana date, summa numeric, tur text, holat text default 'faol', hujjat_raqam text);
  create table public.t2_forma3(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, shartnoma_id bigint, manba text, holat text, sotuv_summa numeric, sotuv_sana date);
  create table public.sinov_grant(oluvchi bigint, beruvchi bigint, resurs text, obyekt_id bigint);
  create function public._t2_yonalish_munosabat_kalit_v1(r text) returns text language sql immutable as 'select lower(btrim(r))';
  create function public.t2_tomon_ruxsat_bor(p bigint, e bigint, r text, a text, o bigint) returns boolean language sql stable as
    'select exists (select 1 from public.sinov_grant g where g.oluvchi = p and g.beruvchi = e and g.resurs = r and g.obyekt_id = o)';
  create function public._t2_tomon_azo(a bigint, k bigint, amal text) returns text language plpgsql stable as
    $$ begin if a <> k * 10 + 1 then raise exception 'AZO_EMAS' using errcode = '42501'; end if; return 'boss'; end $$;
  create function public._t2_f2_ustamali(k bigint, sh bigint, ids bigint[]) returns jsonb language sql stable as
    $$ select jsonb_build_object('paket', jsonb_build_object('qqs_bilan', case when ids[1] = 301 then 1000.01 else 250.5 end)) $$;
`);
// Fail-closed: maxfiylik yordamchilari yo'q bo'lsa qo'llanmaydi.
await assert.rejects(db.exec(fayl()), /20270227100000/);
await db.exec('rollback');
n++; console.log('  ok yordamchisiz qo\'llanmaydi');
for (const [nom, k] of [['_t2_tomon_aloqa_sub', 2], ['_t2_tomon_sub_mi', 2], ['_t2_tomon_mijoz_mi', 2], ['_t2_tomon_f2_yuborilgan', 3]]) await db.exec(songiTarif(nom, k, { gacha: NOM }).sql);
const funksiyalar = async () => (await q(`select p.proname from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname='public' order by 1`)).map((x) => x.proname);
const oldin = await funksiyalar();
await db.exec(fayl()); await db.exec(fayl());
n++; console.log('  ok qo\'llandi (ikki marta)');
await db.exec(fayl('rollback'));
eq(await funksiyalar(), oldin, 'rollback funksiyalar ro\'yxatini qaytaradi');
await db.exec(fayl());
const acc = await q(fayl('acceptance'));
eq([acc.length, acc.every((x) => x.ok === true)], [2, true], 'acceptance: 2 qator, hammasi ok');
await db.exec('set check_function_bodies = on');

// Pudratchi 1, buyurtmachi 2, subpudratchi 3, begona 9. Obyekt 101, 102 (bitta shartnoma 201).
await db.exec(`
  insert into t2_kompaniya values (1,'Sinov Qurilish','111111111'),(2,'Sinov Buyurtmachi','222222222'),(3,'Sinov Sub',null),(9,'Begona',null);
  insert into t2_obyekt(id, nom, kompaniya_id) values (101,'Obyekt A',1),(102,'Obyekt B',1);
  insert into t2_shartnoma(id, raqam, sana) values (201,'SH-1','2026-01-10');
  insert into t2_shartnoma_bog(shartnoma_id, obyekt_id) values (201,101),(201,102);
  insert into t2_tomon_aloqa values (1,1,2,'pudratchi','buyurtmachi','faol'),(2,1,3,'bosh_pudratchi','subpudratchi','faol');
  insert into sinov_grant select 2,1,r,o from unnest(array['obyekt_holat','shartnoma_xulosa','f2','fakt','tolov_holati']) r, unnest(array[101,102]::bigint[]) o;
  insert into sinov_grant select 3,1,r,101 from unnest(array['obyekt_holat','f2','fakt','tolov_holati']) r;
  insert into t2_qator(id, obyekt_id, ota_id, tartib, tur, kod, nom, birlik, hajm, narx, versiya_holat) values
    (1,101,null,1,'rz',null,'Poydevor','',null,null,'faol'),
    (2,101,1,2,'bl','E1','Qazish','m3',100,5000,'faol'),
    (3,101,1,3,'bl','E2','Beton','m3',40,7000,'faol'),
    (4,101,1,4,'bl','E3','Armatura','t',10,9000,'faol'),
    (5,101,1,5,'bl','E4','Eski','m3',10,1,'arxiv'),
    (6,101,1,6,'rs','M','Resurs','kg',10,1,'faol');
  insert into t2_qator_holat values (2,101,100),(3,101,12.5);
  -- 301 (oktyabr, yuborilgan), 302 (noyabr, yuborilmagan — ko'rinmaydi), 303 (dekabr, yuborilgan — joriy), 304 bekor
  insert into t2_akt values (301,101,1,'f2','1','2026-10-01','tasdiqlangan','approved'),(302,101,1,'f2','2','2026-11-01','tasdiqlangan','approved'),
    (303,101,1,'f2','3','2026-12-01','tasdiqlangan','approved'),(304,101,1,'f2','4','2026-12-01','bekor','approved');
  insert into t2_akt_qator(akt_id, qator_id, hajm, certified_quantity) values (301,2,30,null),(302,2,999,null),(303,2,25,20),(303,3,12,null),(304,2,777,null);
  insert into t2_tomon_taqdim(resurs, manba_jadval, manba_id, taqdim_etuvchi_kompaniya_id, qabul_qiluvchi_kompaniya_id, holat) values
    ('f2','t2_akt',301,1,2,'qabul'),('f2','t2_akt',303,1,2,'yuborilgan'),('f2','t2_akt',304,1,2,'qaytarilgan'),
    ('aosr','t2_aosr',7,1,2,'yuborilgan'),('aosr','t2_aosr',8,1,9,'yuborilgan');
  insert into t2_aosr_bog values (7,2),(8,2);
  insert into t2_tomon_murojaat values (11,'remark','ochiq',2,2,1),(12,'predpisaniya','qoralama',2,1,2),(13,'remark','bekor',2,2,1),(14,'remark','ochiq',2,9,1);
  insert into t2_tolov(kompaniya_id, shartnoma_id, obyekt_id, sana, summa, tur, hujjat_raqam) values
    (1,201,101,'2026-11-05',500,'bank','P-1'),(1,201,null,'2026-11-20',100,'qaytarim','P-2'),(1,999,null,'2026-11-21',12345,'bank','X');
  insert into t2_tolov(kompaniya_id, shartnoma_id, obyekt_id, sana, summa, tur, holat) values (1,201,101,'2026-11-22',777,'bank','bekor');
  insert into t2_forma3 values (1,1,101,201,'sotuv','imzolangan',900,'2026-10-31'),(2,1,101,201,'sotuv','bekor',1,'2026-10-31');
`);
const hajm = (actor, komp, al, ob, lim = 200, off = 0) => V('select public.t2_zakazchik_hajm_v1($1,$2,$3,$4,$5,$6)', [actor, komp, al, ob, lim, off]);
const sverka = (actor, komp, al, ob) => V('select public.t2_zakazchik_sverka_v1($1,$2,$3,$4)', [actor, komp, al, ob]);

let h = await hajm(21, 2, 1, 101);
eq([h.ok, h.ruxsat, h.akt_soni, h.joriy_akt.akt_id], [true, { smeta: true, f2: true, fakt: true }, 2, 303], 'buyurtmachi: ruxsatlar, faqat yuborilgan aktlar');
eq(h.xulosa, { jami: 3, boshlangan: 2, tugagan: 1 }, 'progress: 3 ishdan 2 boshlangan, 1 tugagan');
eq(h.qatorlar.map((x) => [x.qator_id, x.smeta_hajm, x.oldingi_hajm, x.joriy_hajm, x.fakt_hajm]), [[2, 100, 30, 20, 100], [3, 40, 0, 12, 12.5], [4, 10, 0, 0, 0]], 'hajmlar: oldingi 30, joriy sertifikatlangan 20');
eq([h.qatorlar[0].bolim, h.qatorlar[0].aosr.length, h.qatorlar[0].murojaat], ['Poydevor', 1, [{ id: 11, turi: 'remark', meniki: true }]], 'dalil: faqat o\'ziga yuborilgan АОСР, begona/qoralama/bekor remark yo\'q');
assert.ok(!/narx|summa|5000|7000/.test(JSON.stringify(h))); n++; console.log('  ok javobda pul yo\'q');
h = await hajm(21, 2, 1, 101, 1, 1);
eq([h.qatorlar.map((x) => x.qator_id), h.xulosa.jami], [[3], 3], 'sahifalash xulosaga ta\'sir qilmaydi');
await db.exec(`delete from sinov_grant where oluvchi = 2 and resurs in ('shartnoma_xulosa','fakt')`);
h = await hajm(21, 2, 1, 101);
eq([h.ruxsat.smeta, h.ruxsat.fakt, h.qatorlar[0].smeta_hajm, h.qatorlar[0].fakt_hajm, h.xulosa.boshlangan, h.qatorlar[0].oldingi_hajm], [false, false, null, null, null, 30], 'ruxsatsiz ustun null (0 emas)');
eq((await hajm(31, 3, 2, 101)).code, 'TOPILMADI', 'subpudratchiga yopiq');
eq((await hajm(91, 9, 1, 101)).code, 'TOPILMADI', 'begonaga yopiq');
await assert.rejects(hajm(99, 2, 1, 101), /AZO_EMAS/); n++; console.log('  ok a\'zo bo\'lmagan actor rad etiladi');

const s = await sverka(21, 2, 1, 101);
eq([s.ok, s.obyekt_soni, s.shartnoma.raqam, s.pudratchi.nom], [true, 2, 'SH-1', 'Sinov Qurilish'], 'sverka: shartnoma obyektlari va tomonlar');
eq(s.aktlar.map((a) => [a.akt_id, a.qqs_bilan, a.taqdim_holat]), [[301, 1000.01, 'qabul'], [303, 250.5, 'yuborilgan']], 'sverka aktlari: faqat yuborilganlari');
eq(s.tolovlar.map((t) => [t.summa, t.raqam]), [[500, 'P-1'], [-100, 'P-2']], 'to\'lovlar: qaytarim manfiy; begona shartnoma va bekor yo\'q');
eq(s.forma3, [{ sana: '2026-10-31', summa: 900 }], 'forma-3 bekorlarsiz');
await db.exec(`delete from sinov_grant where oluvchi = 2 and resurs in ('f2','tolov_holati')`);
const s2 = await sverka(21, 2, 1, 101);
eq([s2.aktlar, s2.tolovlar, s2.forma3], [null, null, null], 'ruxsatsiz bo\'limlar null');
eq((await sverka(31, 3, 2, 101)).code, 'TOPILMADI', 'subpudratchiga sverka yopiq');
console.log(`zakazchik-hajm-sverka-pglite: ${n} tekshiruv OK`);
