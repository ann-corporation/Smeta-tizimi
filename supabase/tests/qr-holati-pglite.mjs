// Sintetik pglite testi (prodga ulanmaydi): 20270212017100_t2_qr_holati_v1 - QR skaner qilinganda haqiqiy hozirgi holat.
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/qr-holati-pglite.mjs
// Asosiy jadvallar baseline inventaridan (haqiqiy ustunlar), qolgani HAQIQIY migratsiya matnidan. Stub: ruxsat katalogi, obyekt doirasi, tomon granti.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { MIG_DIR, jadvalDDL, oqi, songiTarif } from './lib/migratsiya-yuklash.mjs';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const NOM = '20270212017100_t2_qr_holati_v1';
let checks = 0;
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const ok = (a, m) => { assert.ok(a, m); checks++; };
const xato = async (sql, re) => { await assert.rejects(db.query(sql), re); checks++; };
const q1 = async (sql, p = []) => Object.values((await db.query(sql, p)).rows[0])[0];

const cols = JSON.parse(readFileSync(MIG_DIR + '../baseline/inventory/columns.json', 'utf8').replace(/^\uFEFF/, ''));
const asos = (t) => `create table public.${t}(${cols.filter((c) => c.table_name === t).map((c) => `${c.column_name} ${c.data_type}${c.column_name === 'id' ? ' primary key' : ''}`).join(', ')});`;
/** Fayldagi `alter table public.<t> ... add column` larning hammasi (ko'p ustunli ham): faqat ustun nomi va turi. */
const NOMLAR = ['t2_akt', 't2_akt_qator', 't2_aosr', 't2_forma3', 't2_shartnoma', 't2_tolov'];

await db.exec('create role anon; create role authenticated; create role service_role;');
for (const t of ['t2_kompaniya', 't2_foydalanuvchi', 't2_azolik', 't2_obyekt', 't2_forma3_akt', ...NOMLAR]) await db.exec(asos(t));
await db.exec(`
  alter table t2_akt add column lifecycle_status text;
  alter table t2_akt_qator add column certified_quantity numeric, add column certified_unit_price numeric, add column certified_amount numeric, add column manba_akt_qator_id bigint;
  alter table t2_aosr add column tur text default 'aosr', add column ish_tavsifi text, add column loyiha_hujjati text, add column materiallar text, add column chetlanishlar text,
    add column keyingi_ishlar text, add column komissiya jsonb not null default '[]', add column sana date;
  alter table t2_forma3 add column manba text not null default 'f2', add column sotuv_summa numeric(20,2), add column sotuv_sana date, add column nds_foiz numeric(5,2);
  alter table t2_shartnoma add column zakazchik_kompaniya_id bigint;
  alter table t2_tolov add column akt_id bigint, add column sub_akt_id bigint, add column hujjat_raqam text;
  create table t2_document_registry(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, sha256 text, r2_key text, blob_key text, status text default 'active', canonical_storage_status text default 'stored',
    mime_type text, original_filename text, size_bytes bigint, document_type text, revision text, revision_seq int, created_at timestamptz default now());
  create table t2_tomon_aloqa(id bigint primary key, holat text default 'faol');
  create table t2_tomon_resurs(kalit text primary key); insert into t2_tomon_resurs values ('f2');
  create table t2_qator(id bigint primary key); create table t2_hm_fayl(id bigint primary key); create table t2_sub_topshiriq(id bigint primary key); create table t2_xarajat(id bigint primary key);
  create table sinov_ruxsat(kompaniya_id bigint, actor bigint, kalit text);
  create table sinov_grant(oluvchi bigint, beruvchi bigint, obyekt bigint);
  create table sinov_doirasiz(actor bigint);
  create function t2_permission_allowed_v2(bigint, bigint, text) returns boolean language sql stable as $$ select exists (select 1 from sinov_ruxsat where kompaniya_id = $1 and actor = $2 and kalit = $3) $$;
  create function _t2_obyekt_doira_ok(bigint, bigint, bigint) returns boolean language sql stable as $$ select not exists (select 1 from sinov_doirasiz where actor = $1) $$;
  create function t2_tomon_ruxsat_bor(bigint, bigint, text, text, bigint) returns boolean language sql stable as $$ select exists (select 1 from sinov_grant where oluvchi = $1 and beruvchi = $2 and obyekt = $5) $$;
`);
const real = async (t) => { for (const d of jadvalDDL(t)) if (/^create/i.test(d.sql)) await db.exec(d.sql); };
for (const t of ['t2_nashr', 't2_akt_holat_tarix', 't2_akt_correction_link', 't2_akt_podval', 't2_akt_rekvizit', 't2_aosr_fayl', 't2_tomon_taqdim', 't2_sub_akt', 't2_sub_akt_qator',
  't2_hujjat_zanjir', 't2_hujjat_zanjir_qadam', 't2_f2_tekshiruv_bog', 't2_f2_tekshiruv_ruxsat', 't2_f2_tekshiruv', 't2_f2_tekshiruv_taklif']) await real(t);
await db.exec('create table t2_imzo(id bigint generated always as identity primary key, token text, hujjat_id bigint);');
const IMZO = oqi('20261218000000_t2_shaxsiy_imzo_v1.sql');
await db.exec(IMZO.match(/create unique index if not exists t2_nashr_token_uq[^;]+;/)[0] + IMZO.match(/create unique index if not exists t2_nashr_mazmun_uq[^;]+;/)[0]);
for (const f of ['_t2_nashr_joriy_v1', 't2_nashr_tayyor_v1', 't2_nashr_tozala_v1', '_t2_imzo_grant_v1', '_t2_f2_tekshiruv_rol_v1', 't2_f2_tekshiruv_bog_v1']) await db.exec(songiTarif(f, undefined, { gacha: NOM }).sql + ';');

// --- fixtura: 1 = pudratchi, 2 = buyurtmachi, 3 = begona, 4 = subpudratchi
await db.exec(`
  insert into t2_kompaniya(id, nom) values (1,'SINOV PUDRAT'),(2,'SINOV BUYURTMACHI'),(3,'SINOV BEGONA'),(4,'SINOV SUB');
  insert into t2_foydalanuvchi(id, login, ism, holat) values (10,'pto','Sinov Pto','faol'),(11,'bux','Sinov Bux','faol'),(12,'usta','Sinov Usta','faol'),(13,'boss','Sinov Boss','faol'),
    (20,'zak','Sinov Zakazchik','faol'),(21,'tex','Sinov Texnadzor','faol'),(30,'beg','Sinov Begona','faol'),(40,'sub','Sinov Sub','faol'),(50,'kodli','Sinov Kodli','faol'),(60,'blok','Sinov Blok','bloklangan');
  insert into t2_azolik(id, kompaniya_id, foydalanuvchi_id, rol, holat) values (1,1,10,'pto','faol'),(2,1,11,'bugalter','faol'),(3,1,12,'usta','faol'),(4,1,13,'boss','faol'),
    (5,2,20,'buyurtmachi','faol'),(6,2,21,'usta','faol'),(7,3,30,'pto','faol'),(8,4,40,'pto','faol'),(9,1,60,'pto','faol');
  insert into sinov_ruxsat select 1, a, k from unnest(array[10,13,60]::bigint[]) a, unnest(array['f2.read','f2.prepare','document.read','document.write']) k;
  insert into sinov_ruxsat values (1,13,'f2.approve'),(1,13,'financial.read'),(1,13,'financial.write'),(1,11,'f2.read'),(1,11,'document.read'),(1,11,'financial.read'),(1,11,'financial.write'),
    (2,20,'document.read'),(3,30,'document.read'),(3,30,'f2.read'),(4,40,'document.read');
  insert into t2_obyekt(id, nom, kompaniya_id) values (100,'SINOV-OBYEKT-MAXFIY',1);
  insert into t2_shartnoma(id, kompaniya_id, raqam, taraf, holat, zakazchik_kompaniya_id) values (5,1,'SH-1','SINOV BUYURTMACHI','faol',2);
  insert into t2_akt(id, obyekt_id, kompaniya_id, tur, raqam, oy, holat, lifecycle_status, hujjat_jami, versiya, shartnoma_id) values
    (1,100,1,'f2','7','2027-01-01','qoralama','draft',777123.45,1,5),(2,100,1,'f2','8','2027-01-01','tasdiqlangan','approved',1,1,5),(3,100,1,'fakt','9','2027-01-01','qoralama','draft',1,1,null),
    (4,100,1,'f2','7','2027-01-01','qoralama','draft',777123.45,1,5);
  insert into t2_akt_qator(id, akt_id, qator_id, hajm, narx, summa) values (1,1,501,10.50,100,1050),(2,1,502,2,555.55,1111.1),(3,2,501,1,1,1),(4,4,501,10.5,100.00,1050),(5,4,502,2.0,555.55,1111.10);
`);
await db.exec(readFileSync(`${MIG_DIR}${NOM}.sql`, 'utf8'));
await db.exec(readFileSync(`${MIG_DIR}${NOM}.sql`, 'utf8'));   // takror qo'llash xavfsiz

const tok = (c) => c.repeat(22); const xesh = (c) => c.repeat(64);
const chiqar = (t, x, atama = 'F2-7', actor = 10, komp = 1) => q1('select t2_nashr_tayyor_v1($1,$2,100,$3,$4,$5,$6)', [actor, komp, 'f2', atama, xesh(x), tok(t)]);
const bogla = (t, id, jadval = 't2_akt', actor = 10) => q1('select t2_nashr_manba_v1($1,$2,$3,$4)', [actor, tok(t), jadval, id]);
const holat = (t, actor = null) => q1('select t2_nashr_holat_v1($1,$2)', [tok(t), actor]);
const kalitlar = (h) => h.tomon.amallar.map((a) => a.kalit);

// 1) Topilmadi: soxta token
eq(await holat('Z'), { ok: false, code: 'TOPILMADI' }); eq((await q1("select t2_nashr_holat_v1('../x', 10)")).code, 'TOPILMADI');

// 2) Bog'lash: begona kompaniya, begona manba, noto'g'ri jadval, fakt akti - rad; takror - yangi qator yo'q
await chiqar('A', 'a');
eq((await holat('A')).xulosa, 'kuzatilmaydi'); eq((await holat('A')).sabab, 'manba_boglanmagan');
eq((await bogla('A', 1, 't2_akt', 30)).code, 'RUXSAT_YOQ'); eq((await bogla('A', 1, 't2_akt', null)).code, 'RUXSAT_YOQ');
eq((await bogla('A', 1, 't2_foydalanuvchi')).code, 'TALAB_NOTOGRI'); eq((await bogla('A', 3)).code, 'MANBA_TOPILMADI'); eq((await bogla('A', 999)).code, 'MANBA_TOPILMADI');
await db.exec("insert into t2_akt(id, obyekt_id, kompaniya_id, tur, raqam, oy, holat, lifecycle_status, versiya) values (90,900,3,'f2','1','2027-01-01','tasdiqlangan','approved',1)");
eq((await bogla('A', 90)).code, 'MANBA_TOPILMADI', 'boshqa kompaniya akti bog\'lanmaydi');
eq((await bogla('A', 1)).yangi, true); eq((await bogla('A', 1)).yangi, false); eq(await q1('select count(*)::int from t2_nashr_manba'), 1);
await xato('update t2_nashr_manba set manba_id = 2', /NASHR_MANBA_OZGARMAS/); await xato('delete from t2_nashr_manba', /NASHR_MANBA_OZGARMAS/); await xato('truncate t2_nashr_manba', /NASHR_MANBA_OZGARMAS/);

// 3) Qoralama -> tasdiq; tasdiq certified_* ni to'ldirsa ham «o'zgargan» EMAS
let h = await holat('A'); eq([h.xulosa, h.sabab, h.dalil.manba_mos], ['qoralama', 'tasdiqlanmagan', true]);
await db.exec(`update t2_akt set holat='tasdiqlangan', lifecycle_status='approved', versiya=2 where id=1; update t2_akt_qator set certified_quantity=hajm, certified_unit_price=narx, certified_amount=round(summa,2) where akt_id=1;
  insert into t2_akt_podval(akt_id, blok, kompaniya_id, manba, nk, itogo4) values (1,'',1,'smeta','{}',900000)`);
h = await holat('A'); eq([h.xulosa, h.dalil.ozgargan, h.joriy_token], ['amalda', [], null]);
eq([h.hujjat.turi, h.hujjat.raqam, h.hujjat.oy, h.hujjat.kompaniya, h.hujjat.ikkinchi_tomon], ['f2', '7', '2027-01-01', 'SINOV PUDRAT', 'SINOV BUYURTMACHI']);

// 4) Kim ko'rsa - shunga mos. Kirmagan/begona odamga ichki ma'lumot CHIQMAYDI
for (const [actor, daraja] of [[null, 'ochiq'], [30, 'begona'], [60, 'ochiq'], [12, 'cheklangan'], [21, 'cheklangan'], [50, 'begona'], [12345, 'ochiq']]) {
  h = await holat('A', actor); eq([h.korish, h.tomon], [daraja, null], 'actor ' + actor);
  for (const s of ['MAXFIY', '777123', '900000', '1050', 'Sinov Pto', 'obyekt', 'shartnoma', 'hujjat_id', '"id"']) ok(!JSON.stringify(h).includes(s), `${actor}: ${s} chiqmasin`);
}
h = await holat('A', 10); eq([h.korish, h.tomon.egasi, h.tomon.chiqargan, h.tomon.yetishmaydi], ['tomon', true, 'Sinov Pto', ['imzo_sana', 'skan']]); eq(kalitlar(h), [], 'PTO: skan yozish moliya ruxsatini talab qiladi');
eq(kalitlar(await holat('A', 11)), ['f3_yoz', 'skan_biriktir'], 'buxgalter'); ok(!JSON.stringify(h).includes('777123'), 'tomonga ham summa qaytmaydi');
h = await holat('A', 20); eq([h.korish, h.tomon.egasi, h.tomon.yetishmaydi, kalitlar(h)], ['tomon', false, [], []], 'buyurtmachi: undan hech narsa kutilmaydi');
await db.exec('insert into sinov_doirasiz values (10)'); eq((await holat('A', 10)).korish, 'cheklangan', 'obyektga biriktirilmagan xodim'); await db.exec('delete from sinov_doirasiz');
await db.exec("update t2_azolik set holat='bloklangan' where id=1"); eq((await holat('A', 10)).korish, 'begona', 'ishdan ketgan xodim'); await db.exec("update t2_azolik set holat='faol' where id=1");

// 5) Yo'l (zanjir): navbat egasi qaror tugmasini ko'radi, boshqalar yo'q
await db.exec(`insert into t2_hujjat_zanjir(kompaniya_id, obyekt_id, hujjat_turi, sarlavha, manba_jadval, manba_id, actor_id) values (1,100,'f2','Sinov F2','t2_akt',1,10);
  insert into t2_hujjat_zanjir_qadam(zanjir_id, tartib, rol, kompaniya_id, holat, actor_id, qaror_vaqti) values (1,1,'boss',1,'tasdiqlandi',13,now()),(1,2,'buyurtmachi',2,'navbat',null,null)`);
h = await holat('A', 20); eq(h.tomon.amallar[0], { kalit: 'zanjir_qaror', id: 1 }); eq(h.tomon.zanjir.qadamlar.map((x) => [x.kompaniya, x.holat, x.kim, x.sizniki]), [['SINOV PUDRAT', 'tasdiqlandi', 'Sinov Boss', false], ['SINOV BUYURTMACHI', 'navbat', null, true]]);
ok(!kalitlar(await holat('A', 13)).includes('zanjir_qaror'), 'navbat boshqa kompaniyada');

// 6) Texnadzor: kod bilan kirgan kishi, taklif -> PTO ga amal
eq((await q1('select t2_f2_tekshiruv_bog_v1(10,$1,1)', [tok('A')])).ok, true);
await db.exec(`insert into t2_f2_tekshiruv_ruxsat(bog_id, kod_xesh, muddat, foydalanuvchi_id, yaratgan_id) values (1,'${xesh('1')}',now()+interval '1 day',50,10)`);
h = await holat('A', 50); eq([h.korish, h.tomon.egasi, kalitlar(h), h.tomon.zanjir], ['tomon', false, ['f2_tekshir'], null], 'kompaniyasiz tekshiruvchiga zanjir ko\'rinmaydi');
await db.exec(`insert into t2_qator values (501); insert into t2_f2_tekshiruv(bog_id, tekshiruvchi_id, holat) values (1,50,'qaytarildi'); insert into t2_f2_tekshiruv_taklif(tekshiruv_id, qator_id, izoh) values (1,501,'sinov')`);
eq(kalitlar(await holat('A', 50)), []); eq(kalitlar(await holat('A', 10)), ['taklif_korish']); eq((await holat('A', 20)).tomon.tekshiruvlar, [], 'birovning tekshiruvi buyurtmachiga ko\'rinmaydi');
await db.exec("update t2_f2_tekshiruv_ruxsat set muddat = now() - interval '1 minute'"); eq((await holat('A', 50)).korish, 'begona', 'muddati o\'tgan kod');

// 7) F-3 va to'lov bog'liqligi
await db.exec("insert into t2_forma3(id, kompaniya_id, obyekt_id, shartnoma_id, raqam, davr_boshi, davr_oxiri, holat, bajarilgan_f2_summa) values (70,1,100,5,'3-1','2027-01-01','2027-01-31','tayyor',888); insert into t2_forma3_akt(forma3_id, akt_id) values (70,1)");
h = await holat('A', 11); eq(kalitlar(h), ['tolov_yoz', 'skan_biriktir']); eq(h.tomon.bogliq.map((x) => x.tur), ['forma3']); eq((await holat('A', 10)).tomon.bogliq, [], 'moliya ruxsatisiz xodimga F-3 ko\'rinmaydi');
await db.exec("insert into t2_tolov(id, kompaniya_id, akt_id, sana, summa, holat) values (1,1,1,'2027-02-01',5,'faol'); insert into t2_akt_rekvizit(akt_id, kompaniya_id, imzo_sana, skan_ref, yangiladi_actor_id) values (1,1,'2027-02-01','skan-1',10)");
h = await holat('A', 11); eq([kalitlar(h), h.tomon.bogliq.map((x) => x.tur), h.tomon.yetishmaydi], [[], ['forma3', 'tolov'], []]);

// 8) Nashrdan keyin o'zgardi: qaysi qismi - aytiladi, qiymati - yo'q; qaror taklif qilinmaydi
await db.exec("update t2_akt_qator set hajm=11, certified_quantity=11 where id=1; update t2_akt set raqam='7-A' where id=1");
h = await holat('A'); eq([h.xulosa, h.dalil.ozgargan, h.dalil.manba_mos, h.hujjat.raqam], ['ozgargan', ['qatorlar', 'raqam'], false, '7'], 'qog\'ozdagi raqam ko\'rsatiladi');
eq(kalitlar(await holat('A', 20)), [], 'eskirgan qog\'oz bo\'yicha qaror taklif qilinmaydi'); eq(kalitlar(await holat('A', 10)), ['qayta_chiqar']);
// 9) Yangi nashr chiqdi: eskisi «yangi tahriri bor» + havola; A -> B -> A: qayta chiqqan A yana amalda
await chiqar('B', 'b', 'F2-7-A'); await bogla('B', 1);
h = await holat('A'); eq([h.xulosa, h.sabab, h.joriy_token], ['yangi_tahrir', 'yangi_nashr', tok('B')], 'fayl nomi boshqa bo\'lsa ham topiladi'); eq((await holat('B')).xulosa, 'amalda');
await db.exec("update t2_akt_qator set hajm=10.5, certified_quantity=10.5 where id=1; update t2_akt set raqam='7' where id=1");
eq((await chiqar('Q', 'a')).token, tok('A')); await bogla('A', 1);
eq((await holat('A')).xulosa, 'amalda'); eq([(await holat('B')).xulosa, (await holat('B')).joriy_token], ['yangi_tahrir', tok('A')]);
// 10) Bekor: sabab matni faqat egasiga; aynan shu mazmunli yangi akt chiqarilsa o'sha qog'oz yana amalda (yangi aktga ishora)
await db.exec("update t2_akt set holat='bekor', lifecycle_status='cancelled' where id=1; insert into t2_akt_holat_tarix(kompaniya_id, akt_id, to_status, reason, actor_id) values (1,1,'cancelled','ICHKI-SABAB',13)");
h = await holat('A'); eq([h.xulosa, h.sabab], ['bekor', 'bekor_qilingan']); ok(!JSON.stringify(h).includes('ICHKI-SABAB')); ok(!JSON.stringify(await holat('A', 20)).includes('ICHKI-SABAB'), 'tashqi tomonga ichki sabab yo\'q');
eq((await holat('A', 10)).tomon.sabab, 'ICHKI-SABAB'); eq(kalitlar(await holat('A', 13)), []);
await db.exec("update t2_akt set holat='tasdiqlangan', lifecycle_status='approved' where id=4"); await bogla('A', 4);
eq([(await holat('A')).xulosa, (await holat('A', 10)).tomon.manba.id], ['amalda', 4]);
// 11) Almashtirilgan akt -> almashtirgan aktning QR iga havola
await chiqar('C', 'c', 'F2-8'); await bogla('C', 2); eq((await holat('C')).xulosa, 'amalda');
await db.exec("insert into t2_akt(id, obyekt_id, kompaniya_id, tur, raqam, oy, holat, lifecycle_status, versiya) values (12,100,1,'f2','8/2','2027-01-01','tasdiqlangan','approved',1); update t2_akt set lifecycle_status='superseded', holat='bekor' where id=2; insert into t2_akt_correction_link(kompaniya_id, original_akt_id, replacement_akt_id, operation_id) values (1,2,12,gen_random_uuid())");
h = await holat('C'); eq([h.xulosa, h.sabab, h.joriy_token], ['yangi_tahrir', 'almashtirilgan', null], 'yangi akt hali chiqarilmagan - havola yo\'q');
await chiqar('D', 'd', 'F2-8-2'); await bogla('D', 12); eq((await holat('C')).joriy_token, tok('D'));

// 12) Eski nashr (faqat tekshiruv bog'i, xeshsiz): versiya bir xil - holat; versiya o'zgargan - «solishtirib bo'lmaydi» deb aytiladi; bekor - bekor
await chiqar('E', 'e', 'F2-eski'); await db.exec("insert into t2_f2_tekshiruv_bog(nashr_id, kompaniya_id, obyekt_id, akt_id, akt_versiya, yaratgan_id) select id,1,100,12,1,10 from t2_nashr where token='" + tok('E') + "'");
eq((await holat('E')).xulosa, 'amalda'); await db.exec('update t2_akt set versiya=2 where id=12');
h = await holat('E'); eq([h.xulosa, h.sabab, h.dalil.manba_mos], ['kuzatilmaydi', 'eski_nashr_yangilangan', null]);
await db.exec("update t2_akt set holat='bekor', lifecycle_status='cancelled' where id=12"); eq((await holat('E')).xulosa, 'bekor');
// 13) Bog'lanmagan turlar: nom bo'yicha yangiroq nashr; atama tozalangach «joriy» deb yolg'on aytilmaydi
await chiqar('F', 'f', 'Ombor hisoboti'); await chiqar('G', '9', 'Ombor hisoboti');
eq([(await holat('F')).xulosa, (await holat('F')).joriy_token, (await holat('G')).xulosa], ['yangi_tahrir', tok('G'), 'kuzatilmaydi']);
await chiqar('Q', 'f', 'Ombor hisoboti'); eq([(await holat('F')).xulosa, (await holat('G')).xulosa], ['kuzatilmaydi', 'yangi_tahrir'], 'A -> B -> A bog\'lanmagan turda ham');
await db.exec("update t2_nashr set atama=null where token='" + tok('G') + "'"); eq((await holat('G')).sabab, 'eski_nashr');
// 14) AOSR, F-3, subpudrat akti
await db.exec(`insert into t2_aosr(id, kompaniya_id, obyekt_id, raqam, ish_nomi, holat) values (30,1,100,'A-1','Sinov ishi','yangi');
  insert into t2_tomon_aloqa(id) values (1); insert into t2_sub_topshiriq values (1);
  insert into t2_sub_akt(kompaniya_id, sub_kompaniya_id, aloqa_id, obyekt_id, oy, raqam, holat, kim_actor) values (1,4,1,100,'2027-01-01','S-1','qoralama',40); insert into t2_sub_akt_qator(sub_akt_id, topshiriq_id, hajm) values (1,1,3)`);
await chiqar('H', '2', 'AOSR A-1'); await bogla('H', 30, 't2_aosr'); eq(kalitlar(await holat('H', 10)), ['aosr_yakunla']);
await db.exec("update t2_aosr set holat='qogoz', sana='2027-01-05' where id=30"); h = await holat('H', 10); eq([h.xulosa, kalitlar(h)], ['amalda', ['skan_biriktir']], 'bo\'sh sana keyin to\'ldirildi - o\'zgargan emas');
await db.exec("insert into t2_aosr_fayl(aosr_id, document_id, kompaniya_id, tur, imzolangan) values (30,1,1,'skan',true)"); eq(kalitlar(await holat('H', 10)), []);
await db.exec("update t2_aosr set materiallar='boshqa' where id=30"); eq((await holat('H')).dalil.ozgargan, ['ish']); await db.exec("update t2_aosr set holat='bekor' where id=30"); eq((await holat('H')).xulosa, 'bekor');
await chiqar('I', '3', 'F3'); await bogla('I', 70, 't2_forma3'); eq([(await holat('I')).xulosa, (await holat('I', 10)).korish, (await holat('I', 11)).tomon.bogliq[0].tur], ['amalda', 'cheklangan', 'f2'], 'F-3: moliya ruxsatisiz PTO tafsilot ko\'rmaydi');
await db.exec("update t2_forma3 set bajarilgan_f2_summa=889 where id=70"); h = await holat('I'); eq([h.xulosa, h.dalil.ozgargan], ['ozgargan', ['summalar']]); ok(!JSON.stringify(h).includes('889'));
await q1('select t2_nashr_tayyor_v1(40,4,null,$1,$2,$3,$4)', ['sub_akt', 'Sub akt', xesh('4'), tok('J')]); eq((await bogla('J', 1, 't2_sub_akt', 40)).ok, true);
eq(kalitlar(await holat('J', 40)), ['sub_akt_tuzat']); eq([(await holat('J', 13)).korish, (await holat('J', 30)).korish], ['tomon', 'begona']);
await db.exec("update t2_sub_akt set holat='yuborilgan'; update t2_sub_akt_qator set narx=100; insert into t2_tomon_taqdim(aloqa_id, taqdim_etuvchi_kompaniya_id, qabul_qiluvchi_kompaniya_id, resurs, manba_jadval, manba_id, nom, taqdim_actor_id) values (1,4,1,'f2','t2_akt',1,'boshqa',40)".replace("'t2_akt',1,'boshqa'", "'t2_document_registry',1,'boshqa'"));
eq([(await holat('J')).xulosa, (await holat('J')).dalil.ozgargan], ['qoralama', []], 'narx yuborishda to\'ldi - o\'zgargan emas');
await db.exec(`alter table t2_tomon_taqdim drop constraint t2_tomon_taqdim_manba_jadval_check; insert into t2_tomon_taqdim(aloqa_id, taqdim_etuvchi_kompaniya_id, qabul_qiluvchi_kompaniya_id, resurs, manba_jadval, manba_id, nom, taqdim_actor_id) values (1,4,1,'f2','t2_sub_akt',1,'sub akt',40)`);
eq(kalitlar(await holat('J', 13)), ['taqdim_qaror']); eq(kalitlar(await holat('J', 11)), [], 'buxgalter qaror chiqarmaydi');
// 15) Texnadzor granti (tomon_ruxsat): boshqa kompaniya xodimi
await db.exec('insert into sinov_grant values (3,1,100)'); eq((await holat('A', 30)).korish, 'tomon'); await db.exec('delete from sinov_grant'); eq((await holat('A', 30)).korish, 'begona');
// 16) Imzo QR -> nashr
await db.exec(`insert into t2_imzo(token, hujjat_id) values ('${tok('T')}', 5); update t2_nashr set hujjat_id=5 where token='${tok('A')}'`.replace('hujjat_id=5', 'hujjat_id=null'));
eq(await q1('select t2_nashr_imzodan_v1($1)', [tok('T')]), { ok: true, nashr_token: null });
// 17) Huquq, qabul, qaytarish
for (const f of ['t2_nashr_holat_v1(text,bigint)', 't2_nashr_manba_v1(bigint,text,text,bigint)', '_t2_nashr_manba_holat_v1(text,bigint)'])
  eq(await q1(`select array[has_function_privilege('anon','public.${f}','execute'), has_function_privilege('authenticated','public.${f}','execute'), has_function_privilege('service_role','public.${f}','execute')]`), [false, false, true], f);
await db.exec(readFileSync(`${MIG_DIR}${NOM}.acceptance.sql`, 'utf8')); checks++;
const nashrlar = await q1('select count(*)::int from t2_nashr');
await db.exec(readFileSync(`${MIG_DIR}${NOM}.rollback.sql`, 'utf8'));
eq(await q1("select to_regclass('public.t2_nashr_manba') is null and to_regprocedure('public.t2_nashr_holat_v1(text,bigint)') is null"), true); eq(await q1('select count(*)::int from t2_nashr'), nashrlar, 'rollback tokenlarga tegmaydi');
eq((await chiqar('Y', '5', 'keyin')).ok, true, 'rollbackdan keyin eski nashr ishlaydi');
console.log(`qr-holati-pglite: ${checks} tekshiruv OK`);
await db.close();
