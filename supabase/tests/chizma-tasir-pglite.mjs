// 20270302120000 - chizma revizyasi ta'siri. Sintetik pglite; fixture chizma-ishga-ruxsat-pglite.mjs bilan bir xil (L=1, B=2, P=3, X=9).
// Tekshiriladi: bo'lim belgilash (faqat egasi), ta'sir kartasi ko'rinishi (pudratchi o'zi; loyihachi/buyurtmachi faqat obyekt ochilgan bo'lsa; begona - yo'q), rollback.
//
// Ishga tushirish: PGLITE_DIR=<.../@electric-sql/pglite> node supabase/tests/chizma-tasir-pglite.mjs
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { songiTarif, jadvalDDL, iboralar, oqi } from './lib/migratsiya-yuklash.mjs';
import { auditFkSql } from './lib/audit-fk.mjs';
const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const NOM = '20270221100000_t2_chizma_ishga_ruxsat_v1';
const G = { gacha: NOM };
const db = new PGlite();
const q = async (s, p = []) => (await db.query(s, p)).rows;
const V = async (s, p = []) => Object.values((await q(s, p))[0])[0];
const call = (fn, ...a) => V(`select public.${fn}(${a.map((_, i) => '$' + (i + 1)).join(',')})`, a);
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; console.log('  ok ' + m); };

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table public.t2_foydalanuvchi(id bigint primary key, login text, ism text, holat text not null default 'faol');
  create table public.t2_kompaniya(id bigint primary key, nom text, kod text, faol boolean not null default true, inn text, telefon text, turi text not null default 'tashkilot');
  create table public.t2_azolik(id bigint generated always as identity primary key, foydalanuvchi_id bigint, kompaniya_id bigint, rol text not null, holat text not null default 'faol', ruxsat_versiya bigint not null default 0);
  create table public.t2_azolik_ruxsat_qoshimcha(azolik_id bigint, ruxsat text, berilgan boolean not null default true);
  create table public.t2_obuna(id bigint generated always as identity primary key, kompaniya_id bigint, tarif_kod text, boshlandi date, tugaydi date, kim text);
  create table public.t2_loyiha(id bigint primary key, kompaniya_id bigint, nom text, holat text default 'faol');
  create table public.t2_obyekt(id bigint primary key, nom text, kompaniya_id bigint, loyiha_id bigint, holat text default 'faol');
  create table public.t2_shartnoma(id bigint primary key, kompaniya_id bigint, raqam text, nom text, holat text default 'faol', loyiha_id bigint);
  create table public.t2_shartnoma_bog(id bigserial primary key, shartnoma_id bigint, obyekt_id bigint, holat text default 'faol');
  create table public.t2_obyekt_foydalanuvchi_ruxsat(id bigserial primary key, obyekt_id bigint, foydalanuvchi_id bigint, holat text default 'faol');
  create table public.t2_kontragent(id bigint generated always as identity primary key, kompaniya_id bigint not null, nom text, tomon_kompaniya_id bigint, versiya integer not null default 1);
  create table public.t2_document_registry(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, document_type text, original_filename text, mime_type text, size_bytes bigint,
    sha256 text, revision_seq int, canonical_storage_status text, status text, finalized_at timestamptz, r2_key text, blob_key text);
  create table public.t2_aosr(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, holat text, ish_nomi text, raqam text, tur text, sana date, boshlanish_sana date, tugash_sana date, loyiha_hujjati text);
  create table public.t2_qator(id bigint primary key, obyekt_id bigint, tartib int, kod text, nom text, birlik text, tur text, kat text, versiya_holat text default 'faol');
  create table public.t2_tekshiruv(id bigint primary key);
  create table public.t2_forma3(id bigint primary key, kompaniya_id bigint);
  create table public.t2_forma3_akt(forma3_id bigint, akt_id bigint);
  create table public.t2_akt(id bigint primary key, obyekt_id bigint, kompaniya_id bigint, tur text, raqam text, oy date, sana date, hujjat_jami numeric, holat text, lifecycle_status text, shartnoma_id bigint, forma3_id bigint, versiya int default 1);
  create table public.t2_akt_qator(id bigserial primary key, akt_id bigint, qator_id bigint, hajm numeric, narx numeric, summa numeric, certified_quantity numeric, certified_unit_price numeric, certified_amount numeric, narx_manba text);
  ${auditFkSql()}
  create function public._t2_stir_tekshir_v1(a bigint, b text, c numeric) returns jsonb language sql as $$ select null::jsonb $$;
  create function public._t2_tomon_aosr_xesh(a bigint) returns text language sql stable as $$ select 'aosr-' || a $$;
  create table public.t2_aosr_bog(aosr_id bigint); create table public.t2_lab_protokol(id bigint primary key, holat text, raqam text, sana date, sinov_turi text, natija text); create table public.t2_lab_protokol_bog(aosr_id bigint, protokol_id bigint);
`);
const jadval = async (...nomlar) => { for (const j of nomlar) for (const d of jadvalDDL(j, G)) { try { await db.exec(d.sql); } catch (e) { if (!/already exists/.test(e.message)) throw new Error(`${j} (${d.fayl}): ${e.message}`); } } };
const f = async (nom, k) => { const t = songiTarif(nom, k, G); try { await db.exec(t.sql); } catch (e) { throw new Error(`${nom} (${t.fayl}): ${e.message}`); } };
await jadval('t2_onboarding_command_log', 't2_shartnoma_tomon', 't2_outbox', 't2_outbox_kursor', 't2_bildirishnoma', 't2_outbox_mavzu_ruxsat', 't2_yonalish', 't2_tomon_resurs', 't2_tomon_aloqa', 't2_tomon_grant', 't2_tomon_taqdim', 't2_tomon_murojaat_turi', 't2_tomon_murojaat', 't2_tomon_hodisa');
const T1 = '20261106200000_t2_tomon_aloqa_v1.sql';
for (const s of iboralar(T1)) if (/^create (unique )?index/i.test(s) || /^insert into public\.t2_tomon_resurs/i.test(s)) await db.exec(s);
for (const [nom, k] of [['t2_permission_catalog_v2', 0], ['t2_role_permissions_v2', 1], ['t2_platforma_superadmin', 1], ['t2_azolik_permissions_v2', 1], ['t2_permission_allowed_v2', 3], ['t2_require_permission_v2', 3],
  ['t2_actor_kompaniya_azo_tekshir', 2], ['_t2_obyekt_doira_ok', 3], ['_t2_tomon_rol_ok', 2], ['_t2_tomon_azo', 3], ['_t2_tomon_hodisa_yoz', 7], ['_t2_tomon_qarshi', 2], ['t2_outbox_yoz', 11], ['_t2_tomon_hodisa_outbox', 0],
  ['_t2_tomon_hodisa_ozgarmas', 0], ['_t2_tomon_f2_xesh', 1], ['t2_tomon_taqdim_yarat_v1', 7], ['t2_tomon_taqdimlar_v1', 6], ['t2_tomon_taqdim_tafsilot_v1', 3],
  ['t2_outbox_ishlov_v1', 2]]) await f(nom, k);
for (const s of iboralar('20261218300000_t2_nazorat_uch_tur_v1.sql')) if (!/^(begin|commit)/i.test(s)) { try { await db.exec(s); } catch (e) { throw new Error('nazorat: ' + e.message + '\n' + s.slice(0, 200)); } }
await db.exec(`
  create trigger t2_tomon_hodisa_ozgarmas before update or delete on public.t2_tomon_hodisa for each row execute function public._t2_tomon_hodisa_ozgarmas();
  create trigger t2_tomon_hodisa_outbox_trg after insert on public.t2_tomon_hodisa for each row execute function public._t2_tomon_hodisa_outbox();`);
await db.exec(oqi('20261214200000_t2_loyihachi_chizma_v1.sql'));
await db.exec(oqi('20270212010900_t2_chizma_olchov_v1.sql'));

const tarif = async () => q(`select p.oid::regprocedure::text as imzo, md5(replace(pg_get_functiondef(p.oid), chr(13), '')) as xesh from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname='public' and p.prokind='f' order by 1`);
const oldin = await tarif();
const qosh = (tur) => readFileSync(new URL(`../migrations/${NOM}.${tur}.sql`, import.meta.url), 'utf8');
const mig = oqi(NOM + '.sql');
await db.exec(mig); await db.exec(mig);
ok(true, "migratsiya qo'llandi va takror qo'llash xavfsiz");
await db.exec(qosh('rollback'));
assert.deepEqual(await tarif(), oldin);
ok(true, "rollback funksiyalarni aynan avvalgi ta'rifga qaytaradi");
await db.exec(mig);
ok((await q(qosh('acceptance'))).every((x) => x.ok === true), 'acceptance');

// ───── Fixture: L loyihachi(1), B buyurtmachi(2), P pudratchi(3), Y boshqa buyurtmachi(4), X begona(9) ─────
await db.exec(`
  insert into t2_foydalanuvchi(id, login, ism) values (11,'l','Loyihachi Sinov'),(21,'b','Buyurtmachi Sinov'),(31,'p','Pudratchi Sinov'),(91,'x','Begona');
  insert into t2_kompaniya(id, nom) values (1,'Sinov Loyiha'),(2,'Sinov Buyurtmachi'),(3,'Sinov Qurilish'),(4,'Boshqa Buyurtmachi'),(9,'Begona MChJ');
  insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol) values (11,1,'loyihachi'),(21,2,'buyurtmachi'),(31,3,'pto'),(91,9,'boss');
  insert into t2_obyekt(id, nom, kompaniya_id) values (500,'Sinov obyekti',3), (501,'Buyurtmachisiz obyekt',3);
`);
const aloqa = async (kim, rol, qabulRol) => Number(await V(`insert into t2_tomon_aloqa(taklif_kompaniya_id, qabul_kompaniya_id, taklif_rol, qabul_rol, holat, taklif_actor_id)
  values (1, $1, $2, $3, 'faol', 11) returning id`, [kim, rol, qabulRol]));
const AP = await aloqa(3, 'loyihachi', 'pudratchi');
const AB = await aloqa(2, 'loyihachi', 'buyurtmachi');
const AY = await aloqa(4, 'loyihachi', 'zakazchik');
// pudratchi obyektni loyihachiga ochgan va buyurtmachiga ko'rinish bergan
await db.exec(`
  insert into t2_tomon_grant(aloqa_id, beruvchi_kompaniya_id, oluvchi_kompaniya_id, resurs, amallar, obyekt_id, berdi_actor_id) values (${AP},3,1,'obyekt_holat','{korish}',500,31), (${AP},3,1,'obyekt_holat','{korish}',501,31);
  insert into t2_tomon_aloqa(taklif_kompaniya_id, qabul_kompaniya_id, taklif_rol, qabul_rol, holat, taklif_actor_id) values (3,2,'pudratchi','buyurtmachi','faol',31);
  insert into t2_tomon_grant(aloqa_id, beruvchi_kompaniya_id, oluvchi_kompaniya_id, resurs, amallar, obyekt_id, berdi_actor_id)
    select id,3,2,'obyekt_holat','{korish}',500,31 from t2_tomon_aloqa where taklif_kompaniya_id = 3 and qabul_kompaniya_id = 2;
`);
let doc = 900;
const hujjat = async () => { doc++; await db.query(`insert into t2_document_registry(id, kompaniya_id, original_filename, mime_type, size_bytes, sha256, canonical_storage_status, r2_key)
  values ($1, 1, $2, 'application/pdf', 100, $3, 'stored', $4)`, [doc, `sinov-${doc}.pdf`, `sha-${doc}`, `r2/${doc}`]); return doc; };
const toplam = (await call('t2_chizma_toplam_saqla_v1', 11, 1, AP, 500, 'RD', 'KJ', '1', 'Sinov varagi', randomUUID())).id;
const revizya = async (izoh, tid = toplam) => { const d = await hujjat(); const r = await call('t2_chizma_revizya_yarat_v1', 11, 1, tid, d, izoh, null, randomUUID()); return { id: Number(r.id), doc: d }; };
const royxat = async (actor, komp) => (await call('t2_chizma_royxat_v1', actor, komp, null)).toplamlar;
const fayl = async (actor, d) => (await call('t2_chizma_fayl_ol_v1', actor, d));
const taqdimId = async (rev, al) => Number(await V(`select id from t2_tomon_taqdim where manba_jadval='t2_chizma_revizya' and manba_id=$1 and aloqa_id=$2 order by id desc limit 1`, [rev, al]));

// ----- 20270302120000 -----
await db.exec(`alter table t2_qator add column ota_id bigint; create table t2_qator_holat(qator_id bigint primary key, obyekt_id bigint, fakt_hajm numeric);`);
const M = '20270302120000_t2_chizma_tasir_v1';
const fx = (tur) => readFileSync(new URL(`../migrations/${M}${tur === 'sql' ? '' : '.' + tur}.sql`, import.meta.url), 'utf8');
const oldinF = await tarif();
await db.exec(fx('sql')); await db.exec(fx('sql'));
ok(true, "migratsiya qo'llandi va takror qo'llash xavfsiz");
await db.exec(fx('rollback'));
assert.deepEqual(await tarif(), oldinF);
ok(true, 'rollback funksiyalar ro`yxatini avvalgi holatga qaytaradi');
await db.exec(fx('sql'));
const acc = await q(fx('acceptance'));
ok(acc.length === 3 && acc.every((x) => x.ok === true), 'acceptance: 3 qator, hammasi ok');

await db.exec(`
  insert into t2_qator(id, obyekt_id, tartib, kod, nom, birlik, tur, ota_id, versiya_holat) values
    (1,500,1,null,'Sinov bo''limi: poydevor','', 'rz', null, 'faol'),
    (2,500,2,'E6-1','Sinov betonlash','m3','bl',1,'faol'),
    (3,500,3,null,'Eski bo''lim','', 'rz', null, 'arxiv');
  insert into t2_qator_holat(qator_id, obyekt_id, fakt_hajm) values (2,500,12.5);
  insert into t2_aosr(id, kompaniya_id, obyekt_id, holat, ish_nomi, raqam) values (7,3,500,'faol','Sinov yashirin ish','A-1');
`);
const s0 = await revizya(null);
await call('t2_chizma_togridan_chiqar_v1', 11, 1, s0.id, [AP], null);
ok((await call('t2_chizma_boglash_v1', 31, 3, toplam, 0, 500, 2, null, 'qosh')).ok === true, 'pudratchi smeta qatorini rev.0 ga bog`ladi');
ok((await call('t2_chizma_boglash_v1', 31, 3, toplam, 0, 500, null, 7, 'qosh')).ok === true, 'pudratchi AOSR ni rev.0 ga bog`ladi');
const s1 = await revizya('sinov o`zgarishi');

const bl = await call('t2_chizma_bolimlar_v1', 11, 1, s1.id);
ok(bl.ok === true && bl.yopiq === false && bl.bolimlar.length === 1 && bl.bolimlar[0] === "Sinov bo'limi: poydevor", 'loyihachi ochilgan obyektning faol bo`limlarini ko`radi');
const b9 = await call('t2_chizma_bolimlar_v1', 91, 9, s1.id);
ok(b9.ok === false && b9.code === 'TOPILMADI', 'begona bo`limlarni ko`rmaydi');
const y = await V(`select public.t2_chizma_bolim_belgila_v1(11, 1, $1, array['  Sinov bo''limi: poydevor ', '', 'Sinov bo''limi: poydevor']::text[])`, [s1.id]);
ok(y.ok === true && y.soni === 1, 'belgilash: bo`sh va takror olib tashlanadi');
ok((await V(`select public.t2_chizma_bolim_belgila_v1(31, 3, $1, array['x']::text[])`, [s1.id]).catch((e) => ({ ok: false, code: e.code }))).ok === false, 'pudratchi belgilay olmaydi');

const kp = await call('t2_chizma_tasir_karta_v1', 11, 1, s1.id);
ok(kp.ok === true && kp.qatorlar.length === 1 && kp.aosr.length === 1 && Number(kp.qatorlar[0].fakt_hajm) === 12.5 && kp.qatorlar[0].bolim === "Sinov bo'limi: poydevor"
  && kp.bolimlar.length === 1, 'loyihachi (obyekt ochilgan): qator, bo`lim, fakt 12.5 va AOSR');
await call('t2_chizma_togridan_chiqar_v1', 11, 1, s1.id, [AP], null);
const kc = await call('t2_chizma_tasir_karta_v1', 31, 3, s1.id);
ok(kc.ok === true && kc.egasi === false && kc.qatorlar.length === 1 && kc.aosr.length === 1, 'pudratchi o`z bog`lanishlarini ko`radi');
ok(!JSON.stringify(kc).match(/narx|summa/), 'javobda pul yo`q');
const kb = await call('t2_chizma_tasir_karta_v1', 21, 2, s1.id);
ok(kb.ok === false, 'revizyani olmagan buyurtmachiga yopiq');
ok((await call('t2_chizma_tasir_karta_v1', 91, 9, s1.id)).code === 'TOPILMADI', 'begonaga yopiq');
await call('t2_chizma_chiqar_v1', 11, 1, (await revizya('sinov 2')).id, [AB], null);
const oxirgi = Number(await V('select max(id) from t2_chizma_revizya where toplam_id=$1', [toplam]));
const kb2 = await call('t2_chizma_tasir_karta_v1', 21, 2, oxirgi);
ok(kb2.ok === true && kb2.qatorlar.length === 1, 'buyurtmachi (pudratchi obyektni ochgan) ta`sirni ko`radi');
await db.exec('delete from t2_tomon_grant where beruvchi_kompaniya_id = 3 and oluvchi_kompaniya_id = 2');
const kb3 = await call('t2_chizma_tasir_karta_v1', 21, 2, oxirgi);
ok(kb3.ok === true && kb3.qatorlar.length === 0 && kb3.aosr.length === 0, 'obyekt yopilsa buyurtmachi pudratchi qatorlarini ko`rmaydi');
console.log(`chizma-tasir-pglite: ${n} tekshiruv OK`);