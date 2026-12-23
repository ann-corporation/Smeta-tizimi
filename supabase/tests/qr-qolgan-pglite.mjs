// Sintetik pglite testi (prodga ulanmaydi): 20270218120000_t2_qr_qolgan_v1 - ostatka, slichitelniy, akt-sverka, instruktaj jurnali, shaxsiy karta, zayavka.
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/qr-qolgan-pglite.mjs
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
const ASOS = '20270212017100_t2_qr_holati_v1', OLDIN = '20270215120000_t2_qr_kengaytma_v1', NOM = '20270218120000_t2_qr_qolgan_v1';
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
await db.exec(mig(ASOS)); await db.exec(mig(OLDIN)); await db.exec(mig(NOM)); await db.exec(mig(NOM));   // takror qo'llash xavfsiz

let nomer = 0; const TOK = {};
const xesh = () => (++nomer).toString(16).padStart(64, '0');
const chiqar = async (k, turi, komp = 1, actor = 10, ob = 100) => { TOK[k] = ('q' + nomer).padEnd(22, 'x'); eq((await q1('select t2_nashr_tayyor_v1($1,$2,$3,$4,$5,$6,$7)', [actor, komp, ob, turi, k, xesh(), TOK[k]])).ok, true, k); };
const bogla = (k, jadval, id, actor = 10) => q1('select t2_nashr_manba_v1($1,$2,$3,$4)', [actor, TOK[k], jadval, id]);
const holat = (k, actor = null) => q1('select t2_nashr_holat_v1($1,$2)', [TOK[k], actor]);
const uch = (h) => [h.xulosa, h.sabab, h.dalil.ozgargan];
const SIR = ['MAXFIY', '555111', '777222', 'Payvandchi', 'Sinov Instruktor', '"id"'];
const sirsiz = (h, m) => { for (const s of SIR) ok(!JSON.stringify(h).includes(s), `${m}: ${s} chiqmasin`); };

await db.exec(`
  update t2_kompaniya set inn = case id when 1 then '111111111' when 2 then '222222222' else '333333333' end;
  insert into sinov_ruxsat values (1,13,'accounting.read'),(1,10,'accounting.read'),(1,13,'procurement.read'),(1,10,'procurement.read'),(2,20,'accounting.read'),(3,30,'accounting.read'),(3,30,'procurement.read'),(3,30,'smeta.read');
  insert into t2_kontragent(id, kompaniya_id, inn, nom) values (900,1,'222222222','Sinov Kontragent'),(901,2,'111111111','Sinov Pudrat KA'),(902,3,'222222222','Begona KA');
  insert into t2_tomon_aloqa(id, holat, taklif_kompaniya_id, qabul_kompaniya_id) values (1,'faol',1,2);
  insert into t2_bux_provodka values (1,1,900,'2027-01-10','4010','9010',555111),(2,2,901,'2027-01-11','2010','6010',777222),(3,3,902,'2027-01-10','4010','9010',1);
  insert into t2_akt(id,obyekt_id,kompaniya_id,tur,raqam,oy,holat,lifecycle_status,versiya,yaratildi,yangilandi) values (20,100,1,'fakt','f','2027-01-01','tasdiqlangan',null,1,now(),now());
  insert into t2_akt_qator(id,akt_id,qator_id,hajm,narx,summa) values (20,20,501,3,100,300);
  insert into t2_kadr_bog values (1,80,100,'faol'),(2,81,300,'faol');
  insert into t2_hr_hse_instruktaj values (1,1,100,80,'kirish','2027-01-04','Sinov Instruktor','mavzu',null);
  insert into t2_erp_taminot values (70,1,100,'MAXFIY material',5,'t','2027-02-01','submitted'),(71,3,300,'x',1,'t',null,'approved');
`);

const HOZIR = 100202701;
// 1) Ostatka va slichitelniy: fakt ikkalasiga, F-2 faqat slichitelniyga ta'sir qiladi; begona obyekt bog'lanmaydi
await chiqar('os', 'ostatka'); await chiqar('sl', 'slichitelniy');
eq((await bogla('os', 'hisobot_ostatka', 300202701)).code, 'MANBA_TOPILMADI', 'begona obyekt'); eq((await bogla('os', 'hisobot_ostatka', 100202713)).code, 'MANBA_TOPILMADI', 'noto\'g\'ri oy');
eq((await bogla('os', 'hisobot_ostatka', HOZIR)).ok, true); eq((await bogla('sl', 'hisobot_slichitelniy', HOZIR)).ok, true);
eq([uch(await holat('os')), uch(await holat('sl'))], [['amalda', 'hisobot_mos', []], ['amalda', 'hisobot_mos', []]]);
eq((await holat('os')).hujjat.turi, 'ostatka'); eq((await holat('os', 30)).korish, 'begona'); eq((await holat('os', 10)).korish, 'tomon');
await db.exec("update t2_akt_qator set certified_quantity=99 where id=1"); eq([(await holat('os')).xulosa, (await holat('sl')).dalil.ozgargan], ['amalda', ['aktlar']], 'F-2 faqat slichitelniyga');
await db.exec('update t2_akt_qator set hajm=4 where id=20'); eq((await holat('os')).dalil.ozgargan, ['hajmlar']);
await db.exec("insert into t2_qator_bajarilmadi values (1,1,100,501,2,'faol')"); eq((await holat('os')).dalil.ozgargan, ['hajmlar', 'istisno']);
await db.exec('update t2_qator set narx=101 where id=501'); ok((await holat('os')).dalil.ozgargan.includes('smeta'));
// 2) Akt-sverka (kontragent): davrgacha bo'lgan yozuv o'zgartiradi, keyingisi yo'q
await chiqar('sv', 'akt_sverki'); eq((await bogla('sv', 'bux_sverka', 90220270131)).code, 'MANBA_TOPILMADI', 'begona kontragent'); eq((await bogla('sv', 'bux_sverka', 90020270231)).code, 'MANBA_TOPILMADI', '31 fevral yo\'q');
eq((await bogla('sv', 'bux_sverka', 90020270131)).ok, true); let h = await holat('sv'); eq([h.xulosa, h.hujjat.turi, h.hujjat.sana], ['amalda', 'akt_sverki', '2027-01-31']); sirsiz(h, 'sverka');
eq([(await holat('sv', 13)).korish, (await holat('sv', 12)).korish, (await holat('sv', 30)).korish], ['tomon', 'cheklangan', 'begona']); const t13 = await holat('sv', 13); delete t13.tomon.manba; sirsiz(t13, 'sverka tomon');
await db.exec("insert into t2_bux_provodka values (4,1,900,'2027-02-01','5010','4010',1)"); eq((await holat('sv')).xulosa, 'amalda'); await db.exec("insert into t2_bux_provodka values (5,1,900,'2027-01-31','5010','4010',1)"); eq(uch(await holat('sv')), ['ozgargan', 'mazmun_ozgargan', ['hisob']]);
// 3) Akt-sverka (ikki kompaniya): ikkala daftar; aloqasiz juftlik yo'q; ikkinchi tomon ko'radi
const SVT = (1 * 100000 + 2) * 1000000 + 270131;
await chiqar('st', 'akt_sverki'); eq((await bogla('st', 'bux_sverka_tomon', (1 * 100000 + 3) * 1000000 + 270131)).code, 'MANBA_TOPILMADI', 'aloqa yo\'q');
eq((await bogla('st', 'bux_sverka_tomon', (3 * 100000 + 1) * 1000000 + 270131)).code, 'MANBA_TOPILMADI', 'boshqa kompaniya nomidan');
eq((await bogla('st', 'bux_sverka_tomon', SVT)).ok, true); h = await holat('st'); eq([h.xulosa, h.hujjat.ikkinchi_tomon], ['amalda', 'SINOV BUYURTMACHI']); sirsiz(h, 'tomon sverka');
eq([(await holat('st', 20)).korish, (await holat('st', 30)).korish], ['tomon', 'begona'], 'ikkinchi tomon (document.read bor) ko\'radi');
await db.exec('update t2_bux_provodka set summa=2 where id=2'); eq((await holat('st')).dalil.ozgargan, ['ikkinchi_hisob']);
// 4) Instruktaj jurnali: tur bo'yicha ajratilgan
await chiqar('ik', 'hse_jurnal'); await chiqar('ij', 'hse_jurnal'); eq((await bogla('ik', 'hse_kirish', HOZIR)).ok, true); eq((await bogla('ij', 'hse_ish_joyi', HOZIR)).ok, true); sirsiz(await holat('ik'), 'hse');
await db.exec("insert into t2_hr_hse_instruktaj values (2,1,100,80,'takroriy','2027-01-09','Sinov Instruktor',null,null)"); eq([(await holat('ik')).xulosa, (await holat('ij')).dalil.ozgargan], ['amalda', ['instruktaj']]);
eq((await holat('ik', 30)).korish, 'begona'); await db.exec('update t2_hr_hse_instruktaj set bekor=now() where id=1'); eq((await holat('ik')).xulosa, 'ozgargan');
// 5) Shaxsiy karta: ism va maosh chiqmaydi; hr.read siz cheklangan
await chiqar('kk', 'kadr_hujjati', 1, 11); eq((await bogla('kk', 'hr_karta', 81, 11)).code, 'MANBA_TOPILMADI'); eq((await bogla('kk', 'hr_karta', 80, 11)).ok, true);
for (const a of [null, 10, 11, 30]) sirsiz({ ...(await holat('kk', a)), tomon: null }, 'karta ' + a); eq([(await holat('kk', 10)).korish, (await holat('kk', 11)).korish, (await holat('kk', 30)).korish], ['cheklangan', 'tomon', 'begona']);
await db.exec("update t2_hr_xodim set qabul_sana='2027-01-04' where kadr_id=80"); eq((await holat('kk')).dalil.ozgargan, ['shartlar']);
// 6) Zayavka
await chiqar('zv', 'zayavka'); eq((await bogla('zv', 't2_erp_taminot', 71)).code, 'MANBA_TOPILMADI'); eq((await bogla('zv', 't2_erp_taminot', 70)).ok, true); h = await holat('zv'); eq([h.xulosa, h.hujjat.turi], ['qoralama', 'zayavka']); sirsiz(h, 'zayavka');
await db.exec("update t2_erp_taminot set status='approved' where id=70"); eq((await holat('zv')).xulosa, 'amalda'); await db.exec('update t2_erp_taminot set requested_qty=6 where id=70'); eq((await holat('zv')).dalil.ozgargan, ['qatorlar']);
await db.exec("update t2_erp_taminot set status='rejected' where id=70"); eq((await holat('zv')).xulosa, 'bekor');
// 7) Eski turlar buzilmagan; rahbar nazorati hisobot_* ni o'tkazib yuboradi, qolgan yangilarini ko'rsatadi
await chiqar('f2', 'f2'); eq((await bogla('f2', 't2_akt', 1)).ok, true); eq((await holat('f2')).xulosa, 'amalda');
const n = await q1('select t2_imzo_nazorat_v1($1,$2,$3,$4)', [13, 1, null, 50]); eq(n.ok, true); const toklar = n.nusxalar.map((x) => x.token);
ok(toklar.includes(TOK.zv) && toklar.includes(TOK.kk) && toklar.includes(TOK.sv), 'yangi turlar nazoratda'); ok(!toklar.includes(TOK.os), 'hisobot_ og\'ir - o\'tkaziladi'); sirsiz({ n: n.nusxalar }, 'nazorat');
// 8) Huquq, qabul, qaytarish
for (const f of ['_t2_nashr_manba_holat_qolgan_v1(text,bigint)', '_t2_nashr_manba_holat_v2(text,bigint)', '_t2_nashr_manba_tur_v1(text)'])
  eq(await q1(`select array[has_function_privilege('anon','public.${f}','execute'), has_function_privilege('authenticated','public.${f}','execute'), has_function_privilege('service_role','public.${f}','execute')]`), [false, false, true], f);
await db.exec(mig(NOM + '.acceptance')); checks++;
await db.exec(mig(NOM + '.rollback'));
eq([await q1("select to_regprocedure('public._t2_nashr_manba_holat_qolgan_v1(text,bigint)') is null"), await q1("select count(*)::int from t2_nashr_manba where manba_jadval <> 't2_akt'"), (await holat('f2')).xulosa, (await holat('os')).xulosa], [true, 0, 'amalda', 'kuzatilmaydi']);
await db.exec(mig(OLDIN + '.acceptance')); await db.exec(mig(NOM)); eq((await bogla('os', 'hisobot_ostatka', HOZIR)).ok, true, 'qayta qo\'llash');
console.log(`qr-qolgan-pglite: ${checks} tekshiruv OK`);
await db.close();
