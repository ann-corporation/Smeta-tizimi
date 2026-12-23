// Sintetik pglite testi (prodga ulanmaydi): 20270219140000_t2_qr_dalil_v1 - kim, qachon, qanday imzolagan; ko'rish darajalari.
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/qr-dalil-pglite.mjs
// Boshlang'ich sxema qr-kengaytma-pglite.mjs bilan bir xil.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { MIG_DIR, jadvalDDL, oqi, songiTarif } from './lib/migratsiya-yuklash.mjs';
import { auditFkSql } from './lib/audit-fk.mjs';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const ASOS = '20270212017100_t2_qr_holati_v1', OLDIN = '20270215120000_t2_qr_kengaytma_v1', QOLGAN = '20270218120000_t2_qr_qolgan_v1', NOM = '20270219140000_t2_qr_dalil_v1';
let checks = 0;
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const ok = (a, m) => { assert.ok(a, m); checks++; };
const q1 = async (sql, p = []) => Object.values((await db.query(sql, p)).rows[0])[0];
const mig = (s) => readFileSync(`${MIG_DIR}${s}.sql`, 'utf8');

const cols = JSON.parse(readFileSync(MIG_DIR + '../baseline/inventory/columns.json', 'utf8').replace(/^\uFEFF/, ''));
const asos = (t) => `create table public.${t}(${cols.filter((c) => c.table_name === t).map((c) => `${c.column_name} ${c.data_type}${c.column_name === 'id' ? ' primary key' : ''}`).join(', ')});`;
await db.exec('create role anon; create role authenticated; create role service_role;');
for (const t of ['t2_kompaniya', 't2_foydalanuvchi', 't2_azolik', 't2_obyekt', 't2_forma3_akt', 't2_akt', 't2_akt_qator', 't2_aosr', 't2_forma3', 't2_shartnoma', 't2_tolov', 't2_qator', 't2_sklad_harakat', 't2_kadr_mustaqil', 't2_smeta_ozgarish']) await db.exec(asos(t));
await db.exec(`
  alter table t2_akt add column lifecycle_status text;
  alter table t2_akt_qator add column certified_quantity numeric, add column certified_unit_price numeric, add column certified_amount numeric, add column manba_akt_qator_id bigint;
  alter table t2_aosr add column tur text default 'aosr', add column ish_tavsifi text, add column loyiha_hujjati text, add column materiallar text, add column chetlanishlar text,
    add column keyingi_ishlar text, add column komissiya jsonb not null default '[]', add column sana date;
  alter table t2_forma3 add column manba text not null default 'f2', add column sotuv_summa numeric(20,2), add column sotuv_sana date, add column nds_foiz numeric(5,2);
  alter table t2_shartnoma add column zakazchik_kompaniya_id bigint, add column sana date, add column predmet text, add column imzo_vaqti timestamptz;
  alter table t2_tolov add column akt_id bigint, add column sub_akt_id bigint, add column hujjat_raqam text;
  alter table t2_qator add column versiya_holat text default 'faol'; alter table t2_sklad_harakat add column narx numeric;
  create table t2_document_registry(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, sha256 text, r2_key text, blob_key text, status text default 'active', canonical_storage_status text default 'stored',
    mime_type text, original_filename text, size_bytes bigint, document_type text, revision text, revision_seq int, created_at timestamptz default now());
  create table t2_tomon_aloqa(id bigint primary key, holat text default 'faol');
  create table t2_tomon_resurs(kalit text primary key); insert into t2_tomon_resurs values ('f2');
  create table t2_hm_fayl(id bigint primary key); create table t2_sub_topshiriq(id bigint primary key); create table t2_xarajat(id bigint primary key);
  create table t2_kontragent(id bigint primary key); create table t2_hr_sxema(id bigint primary key); create table t2_sklad_mjsh(id bigint primary key); create table t2_m29_hujjat(id bigint primary key);
  create table sinov_ruxsat(kompaniya_id bigint, actor bigint, kalit text); create table sinov_grant(oluvchi bigint, beruvchi bigint, obyekt bigint);
  create function t2_permission_allowed_v2(bigint, bigint, text) returns boolean language sql stable as $$ select exists (select 1 from sinov_ruxsat where kompaniya_id = $1 and actor = $2 and kalit = $3) $$;
  create function _t2_obyekt_doira_ok(bigint, bigint, bigint) returns boolean language sql stable as $$ select true $$;
  create function t2_tomon_ruxsat_bor(bigint, bigint, text, text, bigint) returns boolean language sql stable as $$ select exists (select 1 from sinov_grant where oluvchi = $1 and beruvchi = $2 and obyekt = $5) $$;
`);
const real = async (t) => { for (const d of jadvalDDL(t)) if (/^create/i.test(d.sql)) await db.exec(d.sql); };
for (const t of ['t2_nashr', 't2_akt_holat_tarix', 't2_akt_correction_link', 't2_akt_podval', 't2_akt_rekvizit', 't2_aosr_fayl', 't2_tomon_taqdim', 't2_sub_akt', 't2_sub_akt_qator', 't2_hujjat_zanjir', 't2_hujjat_zanjir_qadam',
  't2_f2_tekshiruv_bog', 't2_f2_tekshiruv_ruxsat', 't2_f2_tekshiruv', 't2_f2_tekshiruv_taklif', 't2_shartnoma_ds', 't2_naryad', 't2_naryad_qator', 't2_m29_tasdiq', 't2_hr_xodim', 't2_hr_tatil', 't2_hr_tabel']) await real(t);
await db.exec('create table t2_imzo(id bigint generated always as identity primary key, token text, hujjat_id bigint);');
const IMZO = oqi('20261218000000_t2_shaxsiy_imzo_v1.sql');
await db.exec(IMZO.match(/create unique index if not exists t2_nashr_token_uq[^;]+;/)[0] + IMZO.match(/create unique index if not exists t2_nashr_mazmun_uq[^;]+;/)[0]);
for (const f of ['_t2_nashr_joriy_v1', 't2_nashr_tayyor_v1', 't2_nashr_tozala_v1', '_t2_imzo_grant_v1', '_t2_f2_tekshiruv_rol_v1', 't2_f2_tekshiruv_bog_v1']) await db.exec(songiTarif(f, undefined, { gacha: ASOS }).sql + ';');

// 1 = pudratchi, 2 = buyurtmachi, 3 = begona. 10 pto, 11 kadr bo'limi, 12 usta, 13 boss, 14 omborchi, 20 buyurtmachi, 30/33 begona pto/boss
await db.exec(`
  insert into t2_kompaniya(id, nom) values (1,'SINOV PUDRAT'),(2,'SINOV BUYURTMACHI'),(3,'SINOV BEGONA');
  insert into t2_foydalanuvchi(id, login, ism, holat) values (10,'pto','Sinov Pto','faol'),(11,'hr','Sinov Kadr','faol'),(12,'usta','Sinov Usta','faol'),(13,'boss','Sinov Boss','faol'),(14,'ombor','Sinov Ombor','faol'),
    (20,'zak','Sinov Zakazchik','faol'),(30,'beg','Sinov Begona','faol'),(33,'begboss','Sinov Begona Boss','faol'),(60,'blok','Sinov Blok','bloklangan');
  insert into t2_azolik(id, kompaniya_id, foydalanuvchi_id, rol, holat) values (1,1,10,'pto','faol'),(2,1,11,'hr','faol'),(3,1,12,'usta','faol'),(4,1,13,'boss','faol'),(5,1,14,'omborchi','faol'),
    (6,2,20,'buyurtmachi','faol'),(7,3,30,'pto','faol'),(8,3,33,'boss','faol'),(9,1,60,'boss','faol');
  insert into sinov_ruxsat select 1, 13, k from unnest(array['f2.read','document.read','smeta.read','hr.read','warehouse.read']) k;
  insert into sinov_ruxsat values (1,10,'f2.read'),(1,10,'document.read'),(1,10,'smeta.read'),(1,11,'hr.read'),(1,14,'warehouse.read'),(2,20,'document.read'),(3,30,'document.read'),(3,30,'hr.read'),(3,30,'warehouse.read');
  insert into t2_obyekt(id, nom, kompaniya_id) values (100,'SINOV-OBYEKT-MAXFIY',1),(300,'SINOV-BEGONA-OBYEKT',3);
  insert into t2_shartnoma(id, kompaniya_id, raqam, nom, taraf, holat, zakazchik_kompaniya_id, sana, jami_nds_bilan, yangilandi) values
    (5,1,'SH-1','Sinov ishi','SINOV BUYURTMACHI','qoralama',2,'2027-01-10',777123.45, now()),(6,1,'SH-2','Boshqa ish','SINOV TARAF','imzolashda',null,null,555,now() - interval '9 days'),(7,3,'B-1','x','x','imzolashda',null,null,1,now());
  insert into t2_shartnoma_ds(id, kompaniya_id, shartnoma_id, raqam, sana, jami_nds_bilan) values (1,1,5,'1','2027-02-01',888123);
  insert into t2_smeta_ozgarish(id, kompaniya_id, obyekt_id, tur, holat, delta_summa, qator_soni) values (1,1,100,'qoshimcha_ish','qoralama',999321,2);
  insert into t2_akt(id, obyekt_id, kompaniya_id, tur, raqam, oy, holat, lifecycle_status, versiya, yaratildi, yangilandi) values
    (1,100,1,'f2','7','2027-01-01','tasdiqlangan','approved',1,now()-interval '20 days',now()),(2,100,1,'f2','8','2027-02-01','qoralama','submitted',1,now()-interval '20 days',now()-interval '4 days'),
    (3,300,3,'f2','B','2027-02-01','qoralama','submitted',1,now(),now());
  insert into t2_akt_qator(id, akt_id, qator_id, hajm, narx, summa) values (1,1,501,10.50,100,1050),(2,2,501,1,100,100);
  insert into t2_qator(id, kompaniya_id, obyekt_id, hajm, narx, norma, versiya_holat) values (501,1,100,50,100,1.2,'faol'),(502,1,100,3,7,1,'arxiv');
  insert into t2_sklad_harakat(id, kompaniya_id, obyekt_id, operatsiya, sana, nomi, birligi, obyomi, postavshik, holat, narx) values (40,1,100,'prixod','2027-01-05','Sement','t',5,'SINOV YETKAZUVCHI','faol',321987),(41,1,100,'prixod','2027-01-05','Qum','m3',9,'SINOV YETKAZUVCHI','faol',10),(42,1,100,'prixod','2027-01-06','Boshqa','t',1,'BOSHQA','faol',1);
  insert into t2_sklad_harakat(id, kompaniya_id, obyekt_id, operatsiya, sana, nomi, birligi, obyomi, qabul_qiluvchi, qabul_turi, holat) values (43,1,100,'rasxod','2027-01-07','Sement','t',2,'Sinov Prorab','prarab','faol'),(44,1,100,'rasxod','2027-01-07','Sement','t',1,'SINOV SUB','subpudrat','faol');
  insert into t2_naryad(id, kompaniya_id, obyekt_id, raqam, usta_nom, holat) values (1,1,100,'N-001','MAXFIY USTA','berildi'); insert into t2_naryad_qator(id, kompaniya_id, naryad_id, nom, birlik, hajm, usta_narx) values (1,1,1,'Suvoq','m2',10,45678);
  insert into t2_m29_tasdiq(kompaniya_id, obyekt_id, davr, qatorlar, tuzdi, tuzildi, operation_id) values (1,100,'2027-01','[{"n":1}]',14,now()-interval '6 days',gen_random_uuid());
  insert into t2_kadr_mustaqil(id, kompaniya_id, ism_sharif, lavozim, holat) values (80,1,'MAXFIY XODIM','Payvandchi','faol'),(81,3,'BEGONA XODIM','x','faol');
  insert into t2_hr_xodim(kadr_id, kompaniya_id, baza_summa, qabul_sana) values (80,1,6543210,'2027-01-03'),(81,3,1,'2027-01-03');
  insert into t2_hr_tatil(id, kompaniya_id, kadr_id, tur, dan, gacha) values (1,1,80,'otpusk','2027-03-01','2027-03-10');
  insert into t2_hr_tabel(kadr_id, oy, kompaniya_id, kunlar) values (80,'2027-01-01',1,'{"4":"K"}');
`);
// Yangi manbalar o'qiydigan qo'shimcha jadvallar (audit chegarasi prod bilan bir xil: lib/audit-fk.mjs).
await db.exec(auditFkSql());
await db.exec(`
  alter table t2_kontragent add column kompaniya_id bigint, add column inn text, add column nom text;
  alter table t2_tomon_aloqa add column taklif_kompaniya_id bigint, add column qabul_kompaniya_id bigint;
  alter table t2_kompaniya add column if not exists inn text;
  create table t2_bux_provodka(id bigint primary key, kompaniya_id bigint, kontragent_id bigint, sana date, dt_kod text, kt_kod text, summa numeric(18,2));
  create table t2_hr_hse_instruktaj(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, kadr_id bigint, tur text, sana date, instruktor text, mavzu text, bekor timestamptz);
  create table t2_kadr_bog(id bigint primary key, kadr_id bigint, obyekt_id bigint, holat text);
  create table t2_qator_bajarilmadi(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, qator_id bigint, hajm numeric, holat text default 'faol');
  create table t2_erp_taminot(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, item_text text, requested_qty numeric, unit text, required_date date, status text);
`);
await db.exec(`
  alter table t2_shartnoma add column if not exists imzoladi_actor bigint, add column if not exists imzo_usul text;
  create table if not exists t2_loyiha(id bigint primary key, nom text);
  alter table t2_obyekt add column if not exists loyiha_id bigint;
`);
await db.exec(mig(ASOS)); await db.exec(mig(OLDIN)); await db.exec(mig(QOLGAN)); await db.exec(mig(NOM)); await db.exec(mig(NOM));   // takror qo'llash xavfsiz

let nomer = 0; const TOK = {};
const xesh = () => (++nomer).toString(16).padStart(64, '0');
const chiqar = async (k, turi, komp = 1, actor = 10, ob = 100) => { TOK[k] = ('q' + nomer).padEnd(22, 'x'); eq((await q1('select t2_nashr_tayyor_v1($1,$2,$3,$4,$5,$6,$7)', [actor, komp, ob, turi, k, xesh(), TOK[k]])).ok, true, k); };
const bogla = (k, jadval, id, actor = 10) => q1('select t2_nashr_manba_v1($1,$2,$3,$4)', [actor, TOK[k], jadval, id]);
const dalil = (k, actor = null) => q1('select t2_nashr_dalil_v1($1,$2)', [TOK[k], actor]);
const ixcham = (d) => d.yoli.map((e) => [e.tur, e.holat, e.kim ?? null, e.rol ?? null]);
const SIR = ['Sinov Pto', 'Sinov Boss', 'SINOV-OBYEKT-MAXFIY', 'SINOV LOYIHA', 'SH-1', '1050', 'Sinov Texnadzor', 'Sinov A'];
const sirsiz = (d, m) => { for (const s of SIR) ok(!JSON.stringify(d).includes(s), `${m}: ${s} chiqmasin`); };

await db.exec(`
  insert into t2_loyiha(id, nom) values (9,'SINOV LOYIHA'); update t2_obyekt set loyiha_id = 9 where id = 100;
  update t2_akt set shartnoma_id = 5, hujjat_jami = 1050 where id = 1;
  insert into sinov_ruxsat values (1,13,'financial.read');
`);
await db.exec(`insert into t2_akt_holat_tarix(kompaniya_id, akt_id, from_status, to_status, actor_id, created_at) values
  (1,1,'draft','submitted',10,'2027-01-31T06:00:00Z'),(1,1,'submitted','rejected',13,'2027-02-01T06:00:00Z'),
  (1,1,'rejected','submitted',10,'2027-02-02T06:00:00Z'),(1,1,'submitted','approved',13,'2027-02-03T07:15:00Z')`);

// 1) Soxta token va shakli buzuq token
for (const t of ['x', '0'.repeat(22)]) eq((await q1('select t2_nashr_dalil_v1($1,null)', [t])).code, 'TOPILMADI');
// 2) Tasdiqlangan F-2: kim, qachon (soat bilan); oxirgi qaytarishdan oldingi topshirish ko'rinmaydi, qaytarishning o'zi ko'rinadi
await chiqar('f2', 'f2'); eq((await bogla('f2', 't2_akt', 1)).ok, true);
let d = await dalil('f2', 13);
eq(ixcham(d), [['qaytardi', 'rad', 'Sinov Boss', 'boss'], ['topshirdi', 'bajarildi', 'Sinov Pto', 'pto'], ['tasdiqladi', 'bajarildi', 'Sinov Boss', 'boss']]);
eq(new Date(d.yoli[2].vaqt).toISOString(), '2027-02-03T07:15:00.000Z', 'soat va daqiqa yo\'qolmaydi');
eq(d.yol, [{ tur: 'loyiha', nom: 'SINOV LOYIHA' }, { tur: 'shartnoma', nom: '№ SH-1' }, { tur: 'obyekt', nom: 'SINOV-OBYEKT-MAXFIY' }]);
eq([Number(d.summa), d.chiqargan.kim, d.boglangan], [1050, 'Sinov Pto', true]);
eq((await dalil('f2', 10)).summa, null, 'moliya huquqisiz summa yo\'q');
// 3) Kirmagan, begona, huquqsiz xodim, bloklangan: rol va vaqt bor; ism, obyekt, summa yo'q
for (const a of [null, 30, 12, 60]) { d = await dalil('f2', a); sirsiz(d, 'ochiq ' + a); eq([d.yol, d.summa, d.yoli[2].rol, d.yoli[2].kim, d.yoli[2].vaqt != null], [[], null, 'boss', null, true]); }
// 4) Ikkinchi tomon (buyurtmachi): ism va obyekt bor, ichki loyiha nomi va summa yo'q
d = await dalil('f2', 20); eq([d.yol.map((y) => y.tur), d.summa, d.chiqargan.kim, d.yoli[2].kim], [['shartnoma', 'obyekt'], null, null, 'Sinov Boss']);
// 5) Topshirilgan, hali tasdiqlanmagan: tarixsiz eski akt - tasdiq kutilmoqda, ism o'ylab topilmaydi
await chiqar('f2b', 'f2'); eq((await bogla('f2b', 't2_akt', 2)).ok, true); eq(ixcham(await dalil('f2b', 13)), [['tasdiqladi', 'kutilmoqda', null, 'rahbar']]);
await db.exec("update t2_akt set lifecycle_status='approved' where id=2"); d = await dalil('f2b', 13); eq([d.yoli[0].holat, d.yoli[0].usul, d.yoli[0].vaqt, d.yoli[0].kim], ['bajarildi', 'yozilmagan', null, null], 'eski tasdiq: vaqt va ism yozilmagan');
// 6) Qog'ozdagi imzo sanasi: faqat sana (soat o'ylab topilmaydi)
await db.exec("insert into t2_akt_rekvizit(akt_id, kompaniya_id, imzo_sana, skan_ref, yangiladi_actor_id) values (1,1,'2027-02-05','x',10)"); d = await dalil('f2'); eq([d.yoli.at(-1).tur, d.yoli.at(-1).sana, d.yoli.at(-1).vaqt, d.yoli.at(-1).usul], ['qogoz_imzo', '2027-02-05', null, 'qogoz_skan']);
// 7) Tasdiqlash yo'li: bajarilgan, navbatdagi va kutilayotgan bosqich
await db.exec(`insert into t2_hujjat_zanjir(id, kompaniya_id, hujjat_turi, sarlavha, manba_jadval, manba_id, actor_id) overriding system value values (1,1,'f2','Sinov','t2_akt',1,10);
  insert into t2_hujjat_zanjir_qadam(zanjir_id, tartib, rol, kompaniya_id, holat, actor_id, qaror_vaqti) values (1,1,'pto',1,'tasdiqlandi',10,'2027-02-04T05:00:00Z'),(1,2,'boss',1,'navbat',null,null),(1,3,'buyurtmachi',2,'kutilmoqda',null,null)`);
const zan = (x) => x.yoli.filter((e) => e.tur === 'zanjir').map((e) => [e.holat, e.kim ?? null, e.rol, e.tashkilot]);
eq(zan(await dalil('f2', 13)), [['bajarildi', 'Sinov Pto', 'pto', 'SINOV PUDRAT'], ['navbatda', null, 'boss', 'SINOV PUDRAT'], ['kutilmoqda', null, 'buyurtmachi', 'SINOV BUYURTMACHI']]);
eq(zan(await dalil('f2')), [['bajarildi', null, 'pto', 'SINOV PUDRAT'], ['navbatda', null, 'boss', 'SINOV PUDRAT'], ['kutilmoqda', null, 'buyurtmachi', null]]);
// 8) AOSR: skan yo'q - komissiya kutilmoqda; skan bor - qog'ozdan tekshiriladi; ism faqat tomonga
await db.exec(`insert into t2_aosr(id, kompaniya_id, obyekt_id, raqam, holat, sana, komissiya) values (50,1,100,'1','tayyor','2027-02-01','[{"rol":"texnadzor","fio":"Sinov A","tashkilot":"SINOV T"},{"rol":"pudratchi"}]')`);
await chiqar('ao', 'aosr'); eq((await bogla('ao', 't2_aosr', 50)).ok, true); eq(ixcham(await dalil('ao', 10)), [['komissiya', 'kutilmoqda', 'Sinov A', 'texnadzor'], ['komissiya', 'kutilmoqda', null, 'pudratchi']]);
await db.exec("insert into t2_aosr_fayl(aosr_id, document_id, kompaniya_id, tur, imzolangan, actor_id) values (50,1,1,'skan',true,10)");
d = await dalil('ao'); eq(ixcham(d), [['imzoli_skan', 'bajarildi', null, null], ['komissiya', 'qogozda', null, 'texnadzor'], ['komissiya', 'qogozda', null, 'pudratchi']]); sirsiz(d, 'aosr ochiq');
// 9) Shartnoma: ko'chirishda to'ldirilgan vaqt imzo deb ko'rsatilmaydi
await chiqar('sh', 'shartnoma'); eq((await bogla('sh', 't2_shartnoma', 5)).ok, true);
await db.exec("update t2_shartnoma set imzo_vaqti='2027-01-10T04:30:00Z', imzo_usul='migratsiya' where id=5"); eq((await dalil('sh', 10)).yoli, []);
await db.exec("update t2_shartnoma set imzo_usul='hisob', imzoladi_actor=13 where id=5"); eq(ixcham(await dalil('sh', 10)), [['shartnoma_imzo', 'bajarildi', 'Sinov Boss', null]]);
// 10) Manbaga bog'lanmagan eski nusxa: bo'sh yo'l, lekin kim va qachon chiqargani bor
await chiqar('eski', 'f2'); d = await dalil('eski', 13); eq([d.boglangan, d.yoli, d.chiqargan.kim, d.chiqargan.vaqt != null], [false, [], 'Sinov Pto', true]);
// 11) Boshqa kompaniya yozuvi hech qachon qo'shilmaydi
eq((await bogla('eski', 't2_akt', 3)).code, 'MANBA_TOPILMADI');
// 12) Huquq, qabul, qaytarish
eq(await q1("select array[has_function_privilege('anon','public.t2_nashr_dalil_v1(text,bigint)','execute'), has_function_privilege('authenticated','public.t2_nashr_dalil_v1(text,bigint)','execute'), has_function_privilege('service_role','public.t2_nashr_dalil_v1(text,bigint)','execute')]"), [false, false, true]);
await db.exec(mig(NOM + '.acceptance')); checks++;
await db.exec(mig(NOM + '.rollback')); eq(await q1("select to_regprocedure('public.t2_nashr_dalil_v1(text,bigint)') is null"), true);
eq((await q1('select t2_nashr_holat_v1($1,null)', [TOK.f2])).xulosa, 'amalda', 'xulosa funksiyasi tegilmagan');
await db.exec(mig(NOM)); console.log(`qr-dalil-pglite: ${checks} tekshiruv OK`);
await db.close();
