// Sintetik pglite testi (prodga ulanmaydi): 20270215120000_t2_qr_kengaytma_v1 - yangi hujjat turlari, rahbar nazorati, qayta chiqarish rejasi.
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/qr-kengaytma-pglite.mjs
// Yuklash usuli qr-holati-pglite.mjs bilan bir xil: ustunlar baseline inventaridan, qolgani HAQIQIY migratsiya matnidan.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { MIG_DIR, jadvalDDL, oqi, songiTarif } from './lib/migratsiya-yuklash.mjs';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const ASOS = '20270212017100_t2_qr_holati_v1', NOM = '20270215120000_t2_qr_kengaytma_v1';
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
await db.exec(mig(ASOS)); await db.exec(mig(NOM)); await db.exec(mig(NOM));   // takror qo'llash xavfsiz

let nomer = 0; const TOK = {};
const xesh = () => (++nomer).toString(16).padStart(64, '0');
const chiqar = async (k, turi, atama = k, komp = 1, actor = 10, ob = 100) => { TOK[k] = ('t' + nomer).padEnd(22, 'x'); eq((await q1('select t2_nashr_tayyor_v1($1,$2,$3,$4,$5,$6,$7)', [actor, komp, ob, turi, atama, xesh(), TOK[k]])).ok, true, k); };
const bogla = (k, jadval, id, actor = 10) => q1('select t2_nashr_manba_v1($1,$2,$3,$4)', [actor, TOK[k], jadval, id]);
const holat = (k, actor = null) => q1('select t2_nashr_holat_v1($1,$2)', [TOK[k], actor]);
const uch = (h) => [h.xulosa, h.sabab, h.dalil.ozgargan];
const SIR = ['MAXFIY', '777123', '888123', '999321', '321987', '45678', '6543210', 'Payvandchi', 'SINOV YETKAZUVCHI', 'Sinov Prorab', '"id"'];
const sirsiz = (h, m) => { for (const s of SIR) ok(!JSON.stringify(h).includes(s), `${m}: ${s} chiqmasin`); };

// 1) Shartnoma: qoralama -> amalda (elektron imzosiz: «yozuv mos») -> o'zgardi -> bekor
await chiqar('sh', 'shartnoma'); eq((await bogla('sh', 't2_shartnoma', 7)).code, 'MANBA_TOPILMADI', 'begona kompaniya shartnomasi'); eq((await bogla('sh', 't2_shartnoma', 5)).ok, true);
eq(uch(await holat('sh')), ['qoralama', 'tasdiqlanmagan', []]); await db.exec("update t2_shartnoma set holat='faol' where id=5");
let h = await holat('sh'); eq([h.xulosa, h.sabab, h.hujjat.turi, h.hujjat.raqam], ['amalda', 'yozuv_mos', 'shartnoma', 'SH-1']); sirsiz(h, 'shartnoma');
await db.exec("update t2_shartnoma set imzo_vaqti=now() where id=5"); eq((await holat('sh')).sabab, 'mos');
h = await holat('sh', 20); eq([h.korish, h.tomon.egasi], ['tomon', false], 'buyurtmachi - tomon'); h = await holat('sh', 13); eq(h.tomon.bogliq.map((x) => [x.tur, x.raqam]), [['shartnoma_ds', '1']]);
for (const s of SIR.slice(1, 7)) ok(!JSON.stringify(h).includes(s), 'tomonga ham summa yo\'q ' + s);
eq((await holat('sh', 30)).korish, 'begona'); await db.exec('update t2_shartnoma set jami_nds_bilan=1 where id=5'); eq(uch(await holat('sh')), ['ozgargan', 'mazmun_ozgargan', ['summalar']]);
// 2) Qo'shimcha kelishuv: shartnoma bekor bo'lsa u ham bekor. Smeta o'zgarishi.
await chiqar('ds', 'shartnoma_ds'); await bogla('ds', 't2_shartnoma_ds', 1); eq(uch(await holat('ds')), ['amalda', 'yozuv_mos', []]);
await db.exec("update t2_shartnoma set holat='bekor' where id=5"); eq([(await holat('ds')).xulosa, (await holat('sh')).xulosa], ['bekor', 'bekor']);
await chiqar('oz', 'zamena_akti'); await bogla('oz', 't2_smeta_ozgarish', 1); h = await holat('oz'); eq([h.xulosa, h.hujjat.turi], ['qoralama', 'zamena_akti'], 'tur nashrdan olinadi');
ok(!(await holat('oz', 13)).tomon.yetishmaydi.includes('raqam'), 'raqamsiz tur uchun raqam talab qilinmaydi');
await db.exec("update t2_smeta_ozgarish set holat='tasdiqlangan'"); eq((await holat('oz')).xulosa, 'amalda'); await db.exec("update t2_smeta_ozgarish set holat='rad'"); eq((await holat('oz')).xulosa, 'bekor');
// 3) Naryad: ichki hujjat - umumiy grant bilan ham begona ochmaydi; usta ismi ochiq javobda yo'q
await chiqar('nr', 'naryad'); await bogla('nr', 't2_naryad', 1); eq((await holat('nr')).xulosa, 'qoralama');
await db.exec("update t2_naryad set holat='qabul'; update t2_naryad_qator set qabul_hajm=9"); h = await holat('nr'); eq(uch(h), ['amalda', 'mos', []], 'qabul hajmi keyin to\'ldi - o\'zgargan emas'); sirsiz(h, 'naryad');
await db.exec('insert into sinov_grant values (3,1,100)'); eq((await holat('nr', 30)).korish, 'begona', 'grant ichki hujjatni ochmaydi'); eq((await holat('nr', 10)).korish, 'tomon'); eq((await holat('nr', 14)).korish, 'cheklangan');
await db.exec('update t2_naryad_qator set hajm=11'); h = await holat('nr', 10); eq([h.xulosa, h.tomon.amallar.map((a) => a.kalit)], ['ozgargan', ['qayta_chiqar']]);
// 4) Ombor: М-4 guruhi (sana + yetkazuvchi), М-11 / М-15 raqami
await chiqar('m4', 'm4'); await bogla('m4', 't2_sklad_harakat', 40); h = await holat('m4'); eq([h.xulosa, h.sabab, h.hujjat.raqam, h.hujjat.turi], ['amalda', 'yozuv_mos', 'ПР-40', 'm4']); sirsiz(h, 'm4'); sirsiz(await holat('m4', 10), 'm4 ombor ruxsatisiz');
await db.exec('update t2_sklad_harakat set obyomi=2 where id=42'); eq((await holat('m4')).xulosa, 'amalda', 'boshqa yetkazuvchi ta\'sir qilmaydi');
await db.exec('update t2_sklad_harakat set obyomi=10 where id=41'); eq(uch(await holat('m4')), ['ozgargan', 'mazmun_ozgargan', ['qatorlar']]); await db.exec("update t2_sklad_harakat set holat='bekor' where id=40"); eq((await holat('m4')).xulosa, 'bekor');
eq([(await q1("select _t2_nashr_manba_holat_v2('t2_sklad_harakat',43)")).surat.raqam, (await q1("select _t2_nashr_manba_holat_v2('t2_sklad_harakat',44)")).surat.raqam], ['Т-43', 'ОТ-44']);
// 5) Kadr: ism, maosh hech qayerda; hr.read siz xodim ham ko'rmaydi
for (const [k, j, id] of [['qb', 'hr_qabul', 80], ['ms', 'hr_shartnoma', 80], ['bs', 'hr_boshash', 80], ['tt', 't2_hr_tatil', 1], ['tb', 'hr_tabel', 1202701]]) {
  await chiqar(k, j === 'hr_tabel' ? 'tabel' : 'kadr_hujjati', k, 1, 11); eq((await bogla(k, j, id, 11)).ok, true, k); for (const a of [null, 10, 11, 12, 30]) sirsiz(await holat(k, a) && { ...(await holat(k, a)), tomon: null }, `${k}/${a}`);
}
eq((await bogla('qb', 'hr_qabul', 81, 11)).code, 'MANBA_TOPILMADI'); eq([(await holat('qb')).xulosa, (await holat('ms')).xulosa, (await holat('bs')).xulosa, (await holat('tt')).xulosa, (await holat('tb')).xulosa], ['amalda', 'amalda', 'qoralama', 'qoralama', 'qoralama']);
eq([(await holat('qb', 10)).korish, (await holat('qb', 11)).korish, (await holat('qb', 30)).korish], ['cheklangan', 'tomon', 'begona']);
await db.exec("update t2_hr_xodim set baza_summa=1 where kadr_id=80"); eq(uch(await holat('ms')), ['ozgargan', 'mazmun_ozgargan', ['shartlar']]); eq((await holat('qb')).xulosa, 'amalda', 'maosh qabul buyrug\'iga ta\'sir qilmaydi');
await db.exec("update t2_hr_xodim set bosh_sana='2026-01-01' where kadr_id=80"); eq([(await holat('ms')).xulosa, (await holat('bs')).xulosa], ['bekor', 'amalda']);
await db.exec("update t2_hr_tatil set holat='tasdiqlangan'; update t2_hr_tabel set holat='tasdiqlangan'"); eq([(await holat('tt')).sabab, (await holat('tb')).sabab, (await holat('tb')).hujjat.oy], ['yozuv_mos', 'mos', '2027-01-01']);
await db.exec(`update t2_hr_tabel set kunlar='{"4":"N"}'`); eq((await holat('tb')).dalil.ozgargan, ['tabel']);
// 6) Davr hisobotlari: keyingi oy, arxiv smeta qatori ta'sir qilmaydi; oy ichidagi akt/ombor ta'sir qiladi
await chiqar('m29', 'm29', 'M-29_2027-01'); await chiqar('nk', 'nakopitelniy', 'Nakopitelniy_2027-01'); await chiqar('m29b', 'm29', 'x'); eq((await bogla('m29', 'hisobot_m29', 300202701)).code, 'MANBA_TOPILMADI'); eq((await bogla('m29', 'hisobot_m29', 100202713)).code, 'MANBA_TOPILMADI');
await bogla('m29', 'hisobot_m29', 100202701); await bogla('nk', 'hisobot_nakopitelniy', 100202701); eq([uch(await holat('m29')), uch(await holat('nk'))], [['amalda', 'hisobot_mos', []], ['amalda', 'hisobot_mos', []]]); sirsiz(await holat('nk'), 'nakopitelniy');
await db.exec("update t2_akt set holat='tasdiqlangan', lifecycle_status='approved' where id=2; update t2_qator set hajm=99 where id=502; insert into t2_sklad_harakat(id,kompaniya_id,obyekt_id,operatsiya,sana,nomi,obyomi,holat) values (45,1,100,'prixod','2027-02-05','Sement',1,'faol')");
eq([(await holat('m29')).xulosa, (await holat('nk')).xulosa], ['amalda', 'amalda'], 'keyingi oy tegmaydi'); await db.exec("update t2_akt set holat='qoralama', lifecycle_status='submitted' where id=2; update t2_sklad_harakat set obyomi=3 where id=43");
eq([uch(await holat('m29'))[2], (await holat('nk')).xulosa], [['ombor'], 'amalda']); await db.exec('update t2_akt_qator set narx=101 where id=1'); eq([(await holat('nk')).dalil.ozgargan, (await holat('m29')).dalil.ozgargan], [['narxlar'], ['ombor']]);
eq((await holat('nk', 10)).tomon.amallar.map((a) => a.kalit), ['qayta_chiqar']);
// 7) Spisaniya akti: bosqichlar tugaguncha tasdiqlanmagan
await chiqar('sp', 'spisaniya_akti'); await bogla('sp', 't2_m29_tasdiq', 1); h = await holat('sp'); eq([h.xulosa, h.hujjat.raqam, h.hujjat.oy], ['qoralama', 'АС-1', '2027-01-01']);
// 8) Rahbar nazorati: faqat rahbar, faqat o'z kompaniyasi
const naz = (a, k = 1, dan = null, lim = 30) => q1('select t2_imzo_nazorat_v1($1,$2,$3,$4)', [a, k, dan, lim]);
for (const a of [null, 10, 11, 12, 20, 33, 60, 999]) eq(await naz(a), { ok: false, code: 'RUXSAT_YOQ' }, 'nazorat ' + a);
await db.exec(`insert into t2_hujjat_zanjir(id, kompaniya_id, hujjat_turi, sarlavha, manba_jadval, manba_id, actor_id, yaratildi) overriding system value values (1,1,'boshqa','Sinov xati','t2_document_registry',5,10,now()-interval '12 days'),(2,3,'boshqa','BEGONA XATI','t2_document_registry',6,30,now());
  insert into t2_hujjat_zanjir_qadam(zanjir_id, tartib, rol, kompaniya_id, holat) values (1,1,'pto',1,'navbat'),(2,1,'boss',3,'navbat')`);
let r = await naz(13); eq(r.kutmoqda.map((x) => [x.tur, x.kun]), [['zanjir', 12], ['shartnoma', 9], ['spisaniya', 6], ['f2', 4]], 'eng eskisi birinchi'); eq(r.kutmoqda_jami, 4);
eq(r.kutmoqda.map((x) => [x.rol, x.kim, x.kompaniya, x.ozimiz]), [['pto', 'Sinov Pto', 'SINOV PUDRAT', true], ['imzo', null, 'SINOV TARAF', false], ['pto', 'Sinov Pto', 'SINOV PUDRAT', true], ['boss', 'Sinov Boss', 'SINOV PUDRAT', true]], 'bloklangan xodim nomi chiqmaydi');
eq(r.nusxalar.map((x) => x.token), ['tb', 'ms', 'm4', 'nr', 'oz', 'ds', 'sh'].map((k) => TOK[k]), 'faqat amalda bo\'lmaganlari, yangisi birinchi');
for (const k of ['sh', 'ds', 'oz', 'nr', 'm4', 'ms', 'tb']) { const x = r.nusxalar.find((y) => y.token === TOK[k]); eq([x?.xulosa, x?.sabab], [(await holat(k)).xulosa, (await holat(k)).sabab], 'QR bilan bir xil: ' + k); }
eq(r.nusxalar.length, 7); eq(r.nusxalar.find((x) => x.token === TOK.nr).kim, 'Sinov Pto'); ok(!JSON.stringify(r).includes('BEGONA')); for (const s of SIR.slice(0, 7)) ok(!JSON.stringify(r).includes(s), 'nazorat: ' + s);
eq([r.tekshirildi, r.keyingi], [11, null]); const p1 = await naz(13, 1, null, 4), p2 = await naz(13, 1, p1.keyingi, 50); eq([p1.tekshirildi, p2.tekshirildi, p2.kutmoqda, p1.nusxalar.length + p2.nusxalar.length], [4, 7, null, 7]);
eq((await naz(33, 3)).kutmoqda.length, 3); eq((await naz(33, 3)).nusxalar, []);
// 9) Qayta chiqarish rejasi: hech narsa yozilmaydi
const reja = (a, k = 1, dan = null, lim = 50) => q1('select t2_nashr_qayta_reja_v1($1,$2,$3,$4)', [a, k, dan, lim]);
for (const a of [null, 10, 20, 33, 60]) eq((await reja(a)).code, 'RUXSAT_YOQ');
await db.exec("insert into t2_aosr(id, kompaniya_id, obyekt_id, raqam) values (30,1,100,'A-1'),(31,1,100,'A-11'); insert into t2_akt(id,obyekt_id,kompaniya_id,tur,raqam,oy,holat,lifecycle_status,versiya,yaratildi) values (9,100,1,'f2','7/2','2027-01-01','tasdiqlangan','approved',1,now()+interval '1 day')");
await chiqar('e1', 'f2', 'F2_2027-01'); await chiqar('e2', 'f2', 'F2 oysiz'); await chiqar('e3', 'aosr', 'АОСР A-1'); await chiqar('e4', 'nakopitelniy', 'Nakop 2027-02');
const oldin = await q1('select (select count(*) from t2_nashr)::int * 1000 + (select count(*) from t2_nashr_manba)::int'); r = await reja(13);
eq([r.dry_run, r.turlar], [true, { f2: 2, aosr: 1, m29: 1, nakopitelniy: 1 }]);
eq(r.qatorlar.map((x) => [x.nom, x.reja, x.nomzod]), [['Nakop 2027-02', 'aniq', { jadval: 'hisobot_nakopitelniy', id: 100202702 }], ['АОСР A-1', 'aniq', { jadval: 't2_aosr', id: 30 }], ['F2 oysiz', 'topilmadi', null], ['F2_2027-01', 'aniq', { jadval: 't2_akt', id: 1 }], ['x', 'topilmadi', null]], 'nashrdan keyin yaratilgan akt nomzod emas');
eq((await reja(13, 1, null, 2)).qatorlar.length, 2); eq(await q1('select (select count(*) from t2_nashr)::int * 1000 + (select count(*) from t2_nashr_manba)::int'), oldin, 'reja hech narsa yozmaydi'); eq((await holat('e1')).xulosa, 'kuzatilmaydi');
// Bajarilganda: o'sha mazmun qayta yasalsa eski token qaytadi va bog'lanadi - eski qog'oz kuzatiladigan bo'ladi
eq((await bogla('e1', 't2_akt', 1)).ok, true); eq((await holat('e1')).xulosa, 'amalda'); ok(!(await reja(13)).qatorlar.some((x) => x.token === TOK.e1));
// 10) Huquq, qabul, qaytarish
for (const f of ['t2_imzo_nazorat_v1(bigint,bigint,bigint,integer)', 't2_nashr_qayta_reja_v1(bigint,bigint,bigint,integer)', '_t2_nashr_manba_holat_v2(text,bigint)', 't2_nashr_holat_v1(text,bigint)'])
  eq(await q1(`select array[has_function_privilege('anon','public.${f}','execute'), has_function_privilege('authenticated','public.${f}','execute'), has_function_privilege('service_role','public.${f}','execute')]`), [false, false, true], f);
await db.exec(mig(NOM + '.acceptance')); checks++;
const nashrlar = await q1('select count(*)::int from t2_nashr'); await db.exec(mig(NOM + '.rollback'));
eq([await q1('select count(*)::int from t2_nashr'), await q1('select count(*)::int from t2_nashr_manba'), await q1("select to_regprocedure('public.t2_imzo_nazorat_v1(bigint,bigint,bigint,integer)') is null")], [nashrlar, 1, true]);
eq([(await holat('e1')).xulosa, (await holat('sh')).xulosa], ['amalda', 'kuzatilmaydi'], 'qaytarishdan keyin yangi tur «noma\'lum», yolg\'on «bekor» emas');
await assert.rejects(db.query('delete from t2_nashr_manba'), /NASHR_MANBA_OZGARMAS/); checks++;
await db.exec(mig(ASOS + '.acceptance')); await db.exec(mig(NOM)); eq((await naz(13)).ok, true, 'qayta qo\'llash');
console.log(`qr-kengaytma-pglite: ${checks} tekshiruv OK`);
await db.close();
