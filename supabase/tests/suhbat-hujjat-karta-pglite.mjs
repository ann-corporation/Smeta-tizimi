// Sintetik pglite testi (haqiqiy bazaga ulanmaydi): 20270219110000_t2_suhbat_hujjat_karta_v1 - suhbatdagi hujjat kartasi va begonaga sizib chiqmasligi.
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/suhbat-hujjat-karta-pglite.mjs
// Huquq funksiyalari (_t2_nashr_korish_v1, _t2_imzo_grant_v1, _t2_f2_tekshiruv_rol_v1) HAQIQIY migratsiya matnidan; stub faqat ruxsat jadvali va obyekt doirasi.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { auditFkSql } from './lib/audit-fk.mjs';
import { MIG_DIR, jadvalDDL, songiTarif } from './lib/migratsiya-yuklash.mjs';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const NOM = '20270219110000_t2_suhbat_hujjat_karta_v1';
let checks = 0;
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const ok = (a, m) => { assert.ok(a, m); checks++; };
const q1 = async (sql, p = []) => Object.values((await db.query(sql, p)).rows[0])[0];
const mig = (s) => readFileSync(`${MIG_DIR}${s}.sql`, 'utf8');
const cols = JSON.parse(readFileSync(MIG_DIR + '../baseline/inventory/columns.json', 'utf8').replace(/^\uFEFF/, ''));
const asos = (t) => `create table public.${t}(${cols.filter((c) => c.table_name === t).map((c) => `${c.column_name} ${c.data_type}${c.column_name === 'id' ? ' primary key' : ''}`).join(', ')});`;

await db.exec('create role anon; create role authenticated; create role service_role; set check_function_bodies = off;');
for (const t of ['t2_kompaniya', 't2_foydalanuvchi', 't2_azolik', 't2_obyekt', 't2_akt', 't2_akt_qator', 't2_aosr', 't2_shartnoma', 't2_forma3', 't2_forma3_akt', 't2_qator', 't2_sklad_harakat', 't2_kadr_mustaqil', 't2_smeta_ozgarish']) await db.exec(asos(t));
await db.exec(`
  alter table t2_akt add column lifecycle_status text; alter table t2_akt_qator add column certified_quantity numeric, add column certified_unit_price numeric, add column certified_amount numeric;
  alter table t2_aosr add column tur text default 'aosr', add column ish_tavsifi text, add column loyiha_hujjati text, add column materiallar text, add column chetlanishlar text, add column keyingi_ishlar text, add column komissiya jsonb not null default '[]', add column sana date;
  alter table t2_shartnoma add column zakazchik_kompaniya_id bigint;
  create table t2_erp_taminot(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, item_text text, status text, required_date date, narx numeric);
  create table t2_document_registry(id bigint primary key); create table t2_tomon_aloqa(id bigint primary key, holat text default 'faol'); create table t2_xarajat(id bigint primary key); create table t2_kontragent(id bigint primary key); create table t2_hm_fayl(id bigint primary key); create table t2_sub_topshiriq(id bigint primary key); create table t2_tomon_resurs(kalit text primary key); insert into t2_tomon_resurs values ('f2');
  create table sinov_ruxsat(kompaniya_id bigint, actor bigint, kalit text); create table sinov_grant(oluvchi bigint, beruvchi bigint, obyekt bigint); create table sinov_doira(actor bigint, obyekt bigint);
  create function t2_permission_allowed_v2(bigint, bigint, text) returns boolean language sql stable as $$ select exists (select 1 from sinov_ruxsat where kompaniya_id = $1 and actor = $2 and kalit = $3) $$;
  create function _t2_obyekt_doira_ok(bigint, bigint, bigint) returns boolean language sql stable as $$ select not exists (select 1 from sinov_doira where actor = $1) or exists (select 1 from sinov_doira where actor = $1 and obyekt = $3) $$;
  create function t2_tomon_ruxsat_bor(bigint, bigint, text, text, bigint) returns boolean language sql stable as $$ select exists (select 1 from sinov_grant where oluvchi = $1 and beruvchi = $2 and obyekt = $5) $$;
`);
for (const t of ['t2_nashr', 't2_akt_holat_tarix', 't2_akt_correction_link', 't2_akt_podval', 't2_tomon_taqdim', 't2_akt_rekvizit', 't2_aosr_fayl', 't2_sub_akt', 't2_sub_akt_qator', 't2_hujjat_zanjir', 't2_hujjat_zanjir_qadam', 't2_f2_tekshiruv_bog', 't2_f2_tekshiruv_ruxsat', 't2_f2_tekshiruv']) {
  for (const d of jadvalDDL(t)) if (/^create/i.test(d.sql)) await db.exec(d.sql);
}
await db.exec(auditFkSql());
for (const f of ['_t2_nashr_xesh_v1', '_t2_nashr_manba_holat_v1', '_t2_nashr_manba_tur_v1', '_t2_nashr_korish_v1', '_t2_imzo_grant_v1', '_t2_f2_tekshiruv_rol_v1']) await db.exec(songiTarif(f, undefined, { gacha: NOM }).sql + ';');

// Kompaniyalar: 1 pudratchi, 2 buyurtmachi, 3 begona, 4 taqdim oluvchi. 10 pto, 11 rahbar, 12 usta (faqat 100-obyekt), 13 buxgalter (hujjat ruxsatisiz), 20 buyurtmachi, 30 begona rahbar, 40 qabul qiluvchi, 50 kompaniyasiz texnadzor, 60 bloklangan
await db.exec(`
  insert into t2_kompaniya(id, nom) values (1,'SINOV PUDRAT'),(2,'SINOV BUYURTMACHI'),(3,'SINOV BEGONA'),(4,'SINOV QABUL');
  insert into t2_foydalanuvchi(id, login, holat) select i, 'u'||i, case when i = 60 then 'bloklangan' else 'faol' end from unnest(array[10,11,12,13,20,30,40,50,60]) i;
  insert into t2_azolik(id, kompaniya_id, foydalanuvchi_id, rol, holat) values (1,1,10,'pto','faol'),(2,1,11,'boss','faol'),(3,1,12,'usta','faol'),(4,1,13,'buxgalter','faol'),(5,2,20,'buyurtmachi','faol'),(6,3,30,'boss','faol'),(7,4,40,'rahbar','faol'),(8,1,60,'boss','faol'),(9,1,30,'boss','chiqarilgan');
  insert into sinov_ruxsat select 1, a, k from unnest(array[10,11,12]) a, unnest(array['f2.read','document.read','procurement.read']) k;
  insert into sinov_ruxsat values (1,10,'f2.prepare'),(1,10,'document.write'),(1,11,'f2.approve'),(1,11,'procurement.approve'),(2,20,'document.read'),(3,30,'document.read'),(3,30,'f2.read'),(3,30,'procurement.read'),(3,30,'f2.approve'),(4,40,'document.read');
  insert into sinov_doira values (12,100);
  insert into t2_obyekt(id, nom, kompaniya_id) values (100,'MAXFIY-A',1),(101,'MAXFIY-B',1),(300,'BEGONA-OB',3);
  insert into t2_shartnoma(id, kompaniya_id, holat, zakazchik_kompaniya_id) values (5,1,'faol',2);
  insert into t2_akt(id, obyekt_id, kompaniya_id, tur, raqam, oy, holat, lifecycle_status, shartnoma_id) values
    (1,100,1,'f2','7','2027-01-01','tasdiqlangan','approved',5),(2,101,1,'f2','8','2027-02-01','qoralama','submitted',null),(3,300,3,'f2','B-1','2027-02-01','qoralama','submitted',null),
    (4,101,1,'f2','9','2027-02-01','qoralama','draft',null),(5,101,1,'f2','10','2027-02-01','bekor','cancelled',null),(6,101,1,'ish','X','2027-02-01','qoralama','draft',null),(7,101,1,'f2','11','2027-02-01','bekor','superseded',null);
  insert into t2_aosr(id, kompaniya_id, obyekt_id, raqam, ish_nomi, holat, sana) values (1,1,100,'A-1','Armatura montaji','yangi','2027-01-09'),(2,1,101,'A-2','Beton','tasdiqlangan','2027-01-10'),(3,1,101,'A-3','x','bekor',null);
  insert into t2_erp_taminot values (1,1,100,'Armatura d12','submitted','2027-03-01',987654),(2,1,101,'Sement','ordered','2027-03-02',1);
`);
await db.exec(mig(NOM)); await db.exec(mig(NOM)); // takror qo'llash xavfsiz

const JAMI = [['t2_akt', 1], ['t2_akt', 2], ['t2_akt', 3], ['t2_akt', 6], ['t2_akt', 999], ['t2_aosr', 1], ['t2_erp_taminot', 1]].map(([jadval, id]) => ({ jadval, id }));
const karta = async (a, h = JAMI) => q1('select t2_suhbat_hujjat_karta_v1($1,$2::jsonb)', [a, JSON.stringify(h)]);
const bitta = async (a, jadval, id) => (await karta(a, [{ jadval, id }])).kartalar[0];
const ochiqlar = async (a) => (await karta(a)).kartalar.filter((k) => k.ochiq).map((k) => `${k.jadval}:${k.id}`).sort();

// 1) O'z kompaniyasi: ruxsat va obyekt doirasi
eq(await ochiqlar(10), ['t2_akt:1', 't2_akt:2', 't2_aosr:1', 't2_erp_taminot:1']);
eq(await ochiqlar(12), ['t2_akt:1', 't2_aosr:1', 't2_erp_taminot:1'], 'usta: faqat biriktirilgan obyekt');
eq(await ochiqlar(13), [], 'ruxsatsiz xodim');
let k = await bitta(11, 't2_akt', 2);
eq(k, { jadval: 't2_akt', id: 2, ochiq: true, egasi: true, kompaniya_id: 1, kompaniya: 'SINOV PUDRAT', obyekt_id: 101, obyekt: 'MAXFIY-B', raqam: '8', nom: null, oy: '2027-02-01', sana: null, holat: 'qoralama', ichki_holat: 'submitted', amal: { kalit: 'f2_tasdiqla' }, ochish: null });
eq([(await bitta(10, 't2_akt', 2)).amal, (await bitta(10, 't2_akt', 4)).amal, (await bitta(10, 't2_akt', 1)).amal, (await bitta(10, 't2_aosr', 1)).amal, (await bitta(11, 't2_aosr', 1)).amal], [null, { kalit: 'f2_yakunla' }, null, { kalit: 'aosr_yakunla' }, null]);
eq([(await bitta(11, 't2_erp_taminot', 1)).amal, (await bitta(10, 't2_erp_taminot', 1)).amal, (await bitta(11, 't2_erp_taminot', 2)).amal], [{ kalit: 'zayavka_tasdiqla' }, null, null]);
ok(!JSON.stringify(await karta(11)).includes('987654'), 'narx/summa chiqmaydi');
// 2) Holat qoidasi QR bilan bir xil
for (const [j, id] of [['t2_akt', 1], ['t2_akt', 2], ['t2_akt', 4], ['t2_akt', 5], ['t2_akt', 7], ['t2_aosr', 1], ['t2_aosr', 2], ['t2_aosr', 3]]) {
  const a = await q1('select _t2_suhbat_hujjat_holat_v1($1,$2)', [j, id]), b = await q1('select _t2_nashr_manba_holat_v1($1,$2)', [j, id]);
  eq([a.holat, a.ichki_holat, a.kompaniya_id, a.obyekt_id, a.shartnoma_id, a.raqam], [b.holat, b.ichki_holat, b.kompaniya_id, b.obyekt_id, b.shartnoma_id, b.surat.raqam], `${j}:${id}`);
}
// 3) SIZIB CHIQMASIN: begona kompaniya, chiqarilgan a'zo, bloklangan, aktorsiz, mavjud emas - farqlab bo'lmaydi
eq(await ochiqlar(30), ['t2_akt:3'], 'begona faqat o\'zinikini (1-kompaniyadan chiqarilgan a\'zoligi hisobga olinmaydi)');
const yopiq = (await karta(30)).kartalar.filter((x) => !x.ochiq);
for (const x of yopiq) eq(Object.keys(x).sort(), ['id', 'jadval', 'ochiq'], 'yopiq kartada boshqa maydon yo\'q');
eq(yopiq.length, 6); ok(!/MAXFIY|SINOV PUDRAT|Armatura/.test(JSON.stringify(await karta(30))), 'begonaga nom chiqmaydi');
for (const a of [null, 60, 999]) eq(await karta(a), { ok: false, code: 'RUXSAT_YOQ' });
// 4) Boshqa tomon: faqat ANIQ qatnashgan hujjat
eq(await ochiqlar(20), ['t2_akt:1'], 'buyurtmachi: shartnomasidagi F-2; АОСР va zayavka yopiq');
k = await bitta(20, 't2_akt', 1); eq([k.egasi, k.obyekt_id, k.amal, k.ochish], [false, null, null, null]);
eq(await ochiqlar(40), []);
await db.exec(`insert into t2_tomon_aloqa values (1,'faol'); insert into t2_tomon_taqdim(id, aloqa_id, taqdim_etuvchi_kompaniya_id, qabul_qiluvchi_kompaniya_id, resurs, manba_jadval, manba_id, nom, holat, taqdim_actor_id, operation_id) overriding system value
  values (70,1,1,4,'f2','t2_akt',2,'F-2','yuborilgan',10,gen_random_uuid())`);
eq(await ochiqlar(40), ['t2_akt:2'], 'taqdim qilingani ochiladi, qolgani yo\'q');
k = await bitta(40, 't2_akt', 2); eq([k.amal, k.ochish], [{ kalit: 'taqdim_qaror', id: 70 }, { kalit: 'taqdim', id: 70 }]);
await db.exec("update t2_tomon_aloqa set holat = 'uzilgan'"); eq(await ochiqlar(40), [], 'aloqa uzilsa yopiladi'); await db.exec("update t2_tomon_aloqa set holat = 'faol'");
await db.exec("update t2_tomon_taqdim set holat = 'qaytarilgan'"); eq(await ochiqlar(40), [], 'qaytarib olingan taqdim');
await db.exec(`insert into t2_hujjat_zanjir(id, kompaniya_id, hujjat_turi, sarlavha, manba_jadval, manba_id, actor_id) overriding system value values (90,1,'aosr','Sinov yo''li','t2_aosr',1,10);
  insert into t2_hujjat_zanjir_qadam(zanjir_id, tartib, rol, kompaniya_id, holat) values (90,1,'texnadzor',4,'navbat')`);
k = await bitta(40, 't2_aosr', 1); eq([k.ochiq, k.amal, k.ochish], [true, { kalit: 'zanjir_qaror', id: 90 }, { kalit: 'zanjir', id: 90 }]);
eq((await bitta(10, 't2_aosr', 1)).amal, { kalit: 'aosr_yakunla' }, 'boshqa kompaniya navbatida egasiga qaror tugmasi chiqmaydi');
await db.exec("update t2_hujjat_zanjir_qadam set holat='tasdiqlandi'; update t2_hujjat_zanjir set holat='tasdiqlandi'"); eq((await bitta(40, 't2_aosr', 1)).amal, null, 'amal jonli holatdan');
// Grant (2 -> 1, 101-obyekt): hujjat ochiladi, ichki zayavka yo'q
await db.exec('insert into sinov_grant values (2,1,101)'); eq([(await bitta(20, 't2_akt', 2)).ochiq, (await bitta(20, 't2_erp_taminot', 2)).ochiq], [true, false]);
// Kompaniyasiz texnadzor (bir martalik kod)
eq(await ochiqlar(50), []);
await db.exec(`insert into t2_nashr(id, token, kompaniya_id, obyekt_id, turi, mazmun_xesh, chiqargan_id) overriding system value values (1,'${'t'.repeat(22)}',1,100,'f2','${'a'.repeat(64)}',10)`);
const bogCols = (await db.query("select column_name c, is_nullable n, column_default d, is_identity i, data_type t from information_schema.columns where table_name='t2_f2_tekshiruv_bog'")).rows;
const bogQiymat = { id: '1', nashr_id: '1', akt_id: '1', kompaniya_id: '1', obyekt_id: '100', akt_versiya: '1', yaratgan_id: '10' };
const kerakli = bogCols.filter((c) => bogQiymat[c.c] || (c.n === 'NO' && c.d == null && c.i !== 'YES'));
await db.exec(`insert into t2_f2_tekshiruv_bog(${kerakli.map((c) => c.c)}) overriding system value values (${kerakli.map((c) => bogQiymat[c.c] ?? (/char|text/.test(c.t) ? "'x'" : /json/.test(c.t) ? "'[]'" : '1'))})`);
await db.exec("insert into t2_f2_tekshiruv_ruxsat(bog_id, kod_xesh, muddat, foydalanuvchi_id, yaratgan_id) values (1, repeat('b',64), now() + interval '1 day', 50, 10)");
k = await bitta(50, 't2_akt', 1); eq([k.ochiq, k.amal, k.ochish], [true, { kalit: 'f2_tekshir', token: 't'.repeat(22) }, { kalit: 'tekshiruv', token: 't'.repeat(22) }]); eq(await ochiqlar(50), ['t2_akt:1']);
await db.exec("update t2_f2_tekshiruv_ruxsat set muddat = now() - interval '1 minute'"); eq(await ochiqlar(50), [], 'muddati o\'tgan kod');
// 5) Tanlov: faqat o'z kompaniyasi, ko'ra oladigani; qidiruv
const tanla = (a, kom, j, s = null, l = 20) => q1('select t2_suhbat_hujjat_tanla_v1($1,$2,$3,$4,$5)', [a, kom, j, s, l]);
const idlar = async (...p) => (await tanla(...p)).royxat.map((x) => x.id);
eq(await idlar(10, 1, 't2_akt'), [4, 2, 1], 'yangisi birinchi; bekor va F-2 bo\'lmagan akt yo\'q');
eq(await idlar(12, 1, 't2_akt'), [1]); eq(await idlar(10, 1, 't2_akt', 'maxfiy-a'), [1], 'obyekt nomi'); eq(await idlar(10, 1, 't2_akt', '9'), [4]); eq(await idlar(10, 1, 't2_akt', '%'), []); eq(await idlar(10, 1, 't2_akt', null, 1), [4]);
eq(await idlar(10, 1, 't2_aosr', 'ARMATURA'), [1]); eq(await idlar(10, 1, 't2_erp_taminot'), [2, 1]);
for (const [a, kom] of [[30, 1], [20, 1], [13, 1], [60, 1], [null, 1], [10, 3], [10, null]]) eq(await tanla(a, kom, 't2_akt'), { ok: false, code: 'RUXSAT_YOQ' }, `tanlov ${a}/${kom}`);
eq((await tanla(10, 1, 't2_shartnoma')).code, 'NOTOGRI_SOROV');
// 6) Yaroqsiz kirish
for (const x of [null, [], {}, [{ jadval: 't2_akt', id: 'a' }], [{ jadval: 't2_akt', id: 0 }], [{ jadval: 't2_shartnoma', id: 5 }], Array.from({ length: 51 }, (_, i) => ({ jadval: 't2_akt', id: i + 1 }))]) eq((await karta(10, x)).code, 'NOTOGRI_SOROV');
// 7) Qabul va qaytarish
await db.exec(mig(NOM + '.acceptance')); checks++;
await db.exec(mig(NOM + '.rollback')); eq(await q1("select count(*)::int from pg_proc where proname like '%t2_suhbat_hujjat%'"), 0); await db.exec(mig(NOM));
console.log(`suhbat-hujjat-karta: ${checks} tekshiruv o'tdi`);
await db.close();
