// 20270302220000 - «Buyurtmachi tasdig'i kutilmoqda» (pudratchi) va varaq belgisi bo'yicha ta'sir ishlari. Sintetik pglite; fixture
// chizma-tasir-pglite.mjs bilan bir xil (L=1 loyihachi, B=2 buyurtmachi, P=3 pudratchi, X=9 begona).
// Tekshiriladi: pudratchi tasdiqdan oldin FAQAT nom/raqam/sana ko'radi (fayl, izoh, hujjat id - yo'q), begona hech narsa ko'rmaydi, bog'lash yopiq,
// tasdiqdan keyin ro'yxat bo'shaydi, avval chiqarilgan revizyalar ishlayveradi; belgi: faqat faol smeta, manba yorlig'i, fakt ruxsati, tenant, rollback.
//
// Ishga tushirish: PGLITE_DIR=<.../@electric-sql/pglite> node supabase/tests/chizma-kutilmoqda-pglite.mjs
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
  do $$ declare r text; begin foreach r in array array['anon','authenticated','service_role'] loop if not exists (select 1 from pg_roles where rolname = r) then execute 'create role ' || r; end if; end loop; end $$;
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
  create table public.t2_qator(id bigint primary key, kompaniya_id bigint, ota_id bigint, obyekt_id bigint, tartib int, kod text, nom text, birlik text, tur text, kat text, versiya_holat text default 'faol');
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
await db.exec(oqi(NOM + '.sql'));
await db.exec('create table t2_qator_holat(qator_id bigint primary key, obyekt_id bigint, fakt_hajm numeric);');
const M = '20270302220000_t2_chizma_kutilmoqda_v1';
const fx = (tur) => readFileSync(new URL(`../migrations/${M}${tur === 'sql' ? '' : '.' + tur}.sql`, import.meta.url), 'utf8');

const oldin = await tarif();
await assert.rejects(db.exec(fx('sql'))); try { await db.exec('rollback'); } catch { /* sessiya ochiq qolgan bo'lsa yopiladi */ }
assert.deepEqual(await tarif(), oldin);
ok(true, "asos jadvallar bo'lmasa migratsiya to'xtaydi, hech narsa qolmaydi");
for (const j of ['t2_loyiha_tahrir', 't2_loyiha_miqdor', 't2_loyiha_moslik', 't2_loyiha_varaq_xarita']) for (const d of jadvalDDL(j)) await db.exec(d.sql);
await db.exec(fx('sql')); await db.exec(fx('sql'));
ok(true, "migratsiya qo'llandi va takror qo'llash xavfsiz");
await db.exec(fx('rollback'));
assert.deepEqual(await tarif(), oldin);
ok(true, 'rollback funksiyalarni avvalgi holatga qaytaradi');
await db.exec(fx('sql'));
const acc = await q(fx('acceptance').trim().replace(/;$/, ''));
ok(acc.length === 3 && acc.every((x) => x.ok === true), 'acceptance: 3 qator, hammasi ok');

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


const kut = async (actor, komp, obyekt = null) => (await call('t2_chizma_kutilmoqda_v1', actor, komp, obyekt)).kutilmoqda;
const belgi = (actor, komp, rev) => call('t2_chizma_tasir_belgi_v1', actor, komp, rev);

// ───── 1. Kutilmoqda ─────
const r0 = await revizya(null);
ok((await kut(31, 3)).length === 0, 'qoralama pudratchiga ko`rinmaydi');
await call('t2_chizma_buyurtmachiga_chiqar_v1', 11, 1, r0.id, [AP], 'ichki izoh', AB);
let k = await kut(31, 3);
ok(k.length === 1 && k[0].marka === 'KJ' && k[0].varaq === '1' && k[0].revizya === 0 && !!k[0].sana && k[0].obyekt_id === 500, 'pudratchi: nom, revizya raqami va sana');
ok(Object.keys(k[0]).sort().join() === ['bosqich', 'egasi_nom', 'marka', 'nom', 'obyekt_id', 'obyekt_nom', 'revizya', 'sana', 'toplam_id', 'varaq'].join()
  && !JSON.stringify(k).includes(String(r0.doc)) && !JSON.stringify(k).match(/sinov-\d+\.pdf|ichki izoh|sha-|r2\//), 'fayl, hujjat id, izoh, xesh javobda yo`q');
const yopiq = async (rev, m) => ok((await royxat(31, 3)).flatMap((t) => t.revizyalar).every((x) => x.id !== rev.id) && (await fayl(31, rev.doc)).code === 'DOCUMENT_FORBIDDEN'
  && (await call('t2_chizma_boglash_v1', 31, 3, toplam, Number(await V('select revizya from t2_chizma_revizya where id=$1', [rev.id])), 500, null, 7, 'qosh')).ok === false
  && (await belgi(31, 3, rev.id)).code === 'TOPILMADI', m);
await db.exec(`insert into t2_aosr(id, kompaniya_id, obyekt_id, holat, ish_nomi, raqam) values (7,3,500,'faol','Sinov yashirin ish','A-1')`);
await yopiq(r0, 'tasdiqdan oldin: reyestr, fayl, АОСР asosi va ta`sir kartasi yopiq');
await assert.rejects(kut(91, 3), (e) => e.code === '42501' || /42501|AZO|azo/i.test(e.message + (e.stderr ?? '')));
ok((await kut(91, 9)).length === 0 && (await kut(21, 2)).length === 0 && (await kut(11, 1)).length === 0, 'begona, buyurtmachi va loyihachining o`zida bo`sh');
ok((await kut(31, 3, 500)).length === 1 && (await kut(31, 3, 501)).length === 0, 'obyekt filtri');

// Bir loyihachining boshqa pudratchisi (tanlanmagan) ko'rmaydi.
await db.exec(`insert into t2_foydalanuvchi(id, login, ism) values (41,'q','Ikkinchi Sinov'); insert into t2_kompaniya(id, nom) values (5,'Ikkinchi Qurilish'); insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol) values (41,5,'pto')`);
const AQ = await aloqa(5, 'loyihachi', 'pudratchi');
ok((await kut(41, 5)).length === 0, 'tanlanmagan pudratchi ko`rmaydi');

await call('t2_tomon_qaror_v1', 21, 2, await taqdimId(r0.id, AB), 'tuzatish', 'sinov: qaytarildi');
ok((await kut(31, 3)).length === 0, 'qaytarilgan so`rov «kutilmoqda» emas');
const r1 = await revizya('1-tahrir');
await call('t2_chizma_buyurtmachiga_chiqar_v1', 11, 1, r1.id, [AP], null, AB);
ok((await kut(31, 3)).map((x) => x.revizya).join() === '1', 'yangi so`rov ko`rinadi');
await call('t2_tomon_qaror_v1', 21, 2, await taqdimId(r1.id, AB), 'qabul', null);
ok((await kut(31, 3)).length === 0 && (await royxat(31, 3))[0].revizyalar[0].id === r1.id && (await fayl(31, r1.doc)).ok === true, 'tasdiqdan keyin: ro`yxatda o`zi, fayl ochiq, «kutilmoqda» bo`sh');

// Avval chiqarilgan revizya yangi so'rov paytida ishlayveradi.
const r2 = await revizya('2-tahrir');
await call('t2_chizma_buyurtmachiga_chiqar_v1', 11, 1, r2.id, [AP, AQ], null, AB);
ok((await kut(31, 3))[0].revizya === 2 && (await fayl(31, r1.doc)).ok === true
  && (await call('t2_chizma_boglash_v1', 31, 3, toplam, 1, 500, null, 7, 'qosh')).ok === true, 'oldin chiqarilgan rev.1: fayl ham, АОСР asosi ham ochiq qoladi');
await yopiq(r2, 'kutilayotgan rev.2 yopiq');
const yk = (await kut(41, 5))[0];
ok(yk.revizya === 2 && yk.obyekt_id === null && yk.obyekt_nom === null && (await kut(41, 5, 500)).length === 0, 'obyekti hali ochilmagan pudratchiga obyekt nomi berilmaydi (filtr ham sezdirmaydi)');
const r3 = await revizya('3-tahrir');
await call('t2_chizma_togridan_chiqar_v1', 11, 1, r3.id, [AP], null);
ok((await kut(31, 3)).length === 0, 'undan yuqori revizya yetgan bo`lsa eski so`rov ko`rsatilmaydi');
await db.exec(`update t2_tomon_aloqa set holat = 'yopilgan' where id = ${AQ}`);
ok((await kut(41, 5)).length === 0, 'aloqa faol bo`lmasa ko`rinmaydi');

// ───── 2. Varaq belgisi ─────
await db.exec(`
  insert into t2_qator(id, kompaniya_id, obyekt_id, tartib, kod, nom, birlik, tur, ota_id, versiya_holat) values
    (1,3,500,1,null,'Poydevor (KJ-1)','','rz',null,'faol'), (2,3,500,2,'E6-1','Sinov betonlash','m3','bl',1,'faol'), (3,3,500,3,null,'Ichki bolim','','rz',1,'faol'),
    (4,3,500,4,'E6-2','Sinov armatura','t','bl',3,'faol'), (5,3,500,5,null,'Tom','','rz',null,'faol'), (6,3,500,6,'E12-1','Sinov tom','m2','bl',5,'faol'),
    (7,3,500,7,'E15-1','Sinov suvoq','m2','bl',null,'faol'), (8,3,500,8,null,'Eski (KJ-1)','','rz',null,'almashtirilgan'), (9,3,500,9,'E6-1','Eski ish','m3','bl',8,'almashtirilgan'),
    (10,3,501,1,null,'Boshqa obyekt (KJ-1)','','rz',null,'faol'), (11,3,501,2,'E6-9','Boshqa obyekt ishi','m3','bl',10,'faol');
  insert into t2_qator_holat(qator_id, obyekt_id, fakt_hajm) values (2,500,12.5),(4,500,0),(6,500,3),(7,500,4);
`);
let b1 = await belgi(31, 3, r3.id);
ok(b1.jami === 2 && b1.qatorlar.map((x) => x.qator_id).join() === '2,4' && Number(b1.qatorlar[0].fakt_hajm) === 12.5 && b1.qatorlar[1].bolim === 'Ichki bolim'
  && b1.qatorlar.every((x) => x.manba === 'belgi') && b1.oz_obyekt === true, 'ishlar: belgi serverda topildi (KJ-1 = КЖ-1), bo`lim ichi bilan; eski versiya va boshqa obyekt o`tmaydi');
ok(b1.bolimlar.length === 0, 'topilgan bo`lsa bo`limlar ro`yxati berilmaydi');
await db.exec(`update t2_qator set nom = 'Poydevor' where id = 1`);
const b0 = await belgi(31, 3, r3.id);
ok(b0.jami === 0 && b0.bolimlar.map((x) => x.id).join() === '1,3,5', 'belgi topilmadi: 0 va obyekt egasiga bog`lash uchun faqat faol bo`limlar');
const Lb = await belgi(11, 1, r3.id);
ok(Lb.ok && Lb.yopiq === false && Lb.jami === 0 && Lb.bolimlar.length === 0 && Lb.qatorlar.length === 0 && !JSON.stringify(Lb).match(/Poydevor|Tom|Sinov/), 'loyihachi: mos bo`lim yo`q - birorta bo`lim yoki ish nomi berilmaydi');
await db.exec(`
  insert into t2_loyiha_varaq_xarita(kompaniya_id, obyekt_id, varaq, bolim_qator_id, actor_id) values (3,500,'kj-1',5,31), (3,500,'KJ-10',1,31), (9,500,'KJ-1',1,91), (3,500,'КЖ-100',1,31);
  insert into t2_loyiha_miqdor(kompaniya_id, obyekt_id, varaq, nom, birlik, miqdor, holat, kalit, yaratdi_actor_id) values (3,500,'KJ-1','a','m2',1,'tasdiqlangan','a',31), (3,500,'KJ-1','b','m2',1,'taklif','b',31);
  insert into t2_loyiha_moslik(kompaniya_id, miqdor_id, qator_id, actor_id) values (3,1,7,31),(3,2,4,31);
`);
b1 = await belgi(31, 3, r3.id);
ok(b1.qatorlar.map((x) => `${x.qator_id}:${x.manba}`).join() === '6:xarita,7:miqdor', 'xarita (registr farqsiz, aniq belgi) va tasdiqlangan miqdor; KJ-10, begona kompaniya va taklif hisobga olinmaydi');
ok(!JSON.stringify(b1).match(/narx|summa/), 'javobda pul yo`q');

await db.exec(`update t2_qator set nom = 'Poydevor (KJ-1)' where id = 1`);
const L = await belgi(11, 1, r3.id);
ok(L.ok && L.oz_obyekt === false && L.jami === 4 && L.fakt_ochiq === false && L.qatorlar.every((x) => x.fakt_hajm === null), 'loyihachi (obyekt ochilgan): ishlar bor, fakt ruxsatsiz NULL (0 emas)');
await db.exec(`insert into t2_tomon_grant(aloqa_id, beruvchi_kompaniya_id, oluvchi_kompaniya_id, resurs, amallar, obyekt_id, berdi_actor_id) values (${AP},3,1,'fakt','{korish}',500,31)`);
await db.exec(`update t2_tomon_resurs set faol = true where kalit = 'fakt'`);
const L2 = await belgi(11, 1, r3.id);
ok(L2.fakt_ochiq === true && Number(L2.qatorlar[0].fakt_hajm) === 12.5, 'fakt ruxsati berilgach hajm ko`rinadi');
await db.exec(`update t2_tomon_grant set holat = 'bekor' where resurs = 'obyekt_holat' and oluvchi_kompaniya_id = 1`);
const L3 = await belgi(11, 1, r3.id);
ok(L3.yopiq === true && L3.jami === null && L3.qatorlar.length === 0 && L3.bolimlar.length === 0, 'obyekt yopilsa: yopiq, jami noma`lum');
ok((await belgi(91, 9, r3.id)).code === 'TOPILMADI' && (await belgi(41, 5, r3.id)).code === 'TOPILMADI', 'begona va olmagan pudratchiga yopiq');
await db.exec(`update t2_chizma_toplam set varaq = '1-5' where id = ${toplam}`);
ok((await belgi(31, 3, r3.id)).code === 'BELGI', 'varaq raqami oraliq - taxmin qilinmaydi');
await db.exec(`update t2_chizma_toplam set varaq = '1' where id = ${toplam}`);

// Belgi qoidasi: JS egizagi (lib/loyihachi/varaq-mos.ts) bilan bir xil namunalar.
const N = JSON.parse(readFileSync(new URL('./varaq-belgi-namunalar.json', import.meta.url), 'utf8'));
for (const [m, v, kutilgan] of N.varaq) assert.equal(await V('select public._t2_chizma_varaq_belgi_v1($1, $2)', [m, v]), kutilgan, `${m} + ${v}`);
for (const [nom, b, kutilgan] of N.nom) assert.equal(await V('select public._t2_chizma_nomda_belgi_v1($1, $2)', [nom, b]), kutilgan, `${nom} ~ ${b}`);
ok(true, `belgi qoidasi: ${N.varaq.length + N.nom.length} namuna JS bilan bir xil`);

// Ko'p revizyali bitta obyekt boshqasini siqib chiqarmaydi: 205 ta 500-obyektda, 1 ta 501-obyektda (id si eng katta).
await db.exec(`
  insert into t2_chizma_toplam(kompaniya_id, obyekt_id, aloqa_id, bosqich, marka, varaq, yaratdi_actor_id) select 1, case when g <= 205 then 500 else 501 end, ${AP}, 'RD', 'АР', (1000 + g)::text, 11 from generate_series(1, 206) g;
  insert into t2_chizma_revizya(toplam_id, revizya, holat, ruxsat_vaqti, buyurtmachi_aloqa_id, kutilgan_aloqalar, yaratdi_actor_id)
    select id, 0, 'ruxsat', now(), ${AB}, array[${AP}]::bigint[], 11 from t2_chizma_toplam where marka = 'АР' order by id;`);
await db.exec(`insert into t2_tomon_taqdim(aloqa_id, taqdim_etuvchi_kompaniya_id, qabul_qiluvchi_kompaniya_id, resurs, manba_jadval, manba_id, nom, holat, taqdim_actor_id)
  select ${AB}, 1, 2, (select resurs from t2_tomon_taqdim where manba_jadval = 't2_chizma_revizya' limit 1), 't2_chizma_revizya', r.id, 'АР', 'yuborilgan', 11
    from t2_chizma_revizya r join t2_chizma_toplam t on t.id = r.toplam_id where t.marka = 'АР'`);
const kop = async (o) => call('t2_chizma_kutilmoqda_v1', 31, 3, o);
const [k500, k501, kHamma] = [await kop(500), await kop(501), await kop(null)];
ok(k501.kutilmoqda.length === 1 && k501.jami === 1, 'boshqa obyektda 205 ta bo`lsa ham bu obyektniki ko`rinadi');
ok(k500.kutilmoqda.length === 200 && k500.jami === 205 && kHamma.kutilmoqda.length === 200 && kHamma.jami === 206, '200 tadan ko`pi jim qirqilmaydi: jami beriladi');
console.log(`chizma-kutilmoqda-pglite: ${n} tekshiruv OK`);
