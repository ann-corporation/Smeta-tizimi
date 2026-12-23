// 20270219130000 — doirali taklif, «Mendan nima kutilyapti», hujjat yo'li: butun zanjir va SIZISH testlari (sintetik pglite; prodga tegmaydi).
// Zanjir HAQIQIY funksiyalar bilan: quruvchi buyurtmachini obyektga taklif qiladi → buyurtmachi texnadzorni taklif qiladi (vakolat) → F-2 yuboriladi →
// texnik qaror → yakuniy qabul → to'lov xabari → tasdiq. Asosiy jadvallar stub (baseline migratsiyalarda yo'q), audit FK bilan (lib/audit-fk.mjs).
// Ishga tushirish: PGLITE_DIR=<.../@electric-sql/pglite> node supabase/tests/tomon-doira-navbat-pglite.mjs
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { songiTarif, jadvalDDL, iboralar, oqi } from './lib/migratsiya-yuklash.mjs';
import { auditFkSql } from './lib/audit-fk.mjs';
const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const NOM = '20270219130000_t2_tomon_doira_navbat_v1';
const G = { gacha: NOM };
const db = new PGlite();
const q = async (s, p = []) => (await db.query(s, p)).rows;
const V = async (s, p = []) => Object.values((await q(s, p))[0])[0];
const call = (fn, ...a) => V(`select public.${fn}(${a.map((_, i) => '$' + (i + 1)).join(',')})`, a);
const hash = (s) => createHash('sha256').update(s).digest('hex');
const rad = async (pr, re = /42501|RUXSAT|PERMISSION|rol|azo/i) => { try { await pr; } catch (e) { assert.match(`${e.code} ${e.message}`, re); return; } assert.fail('rad etilishi kerak edi'); };
let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };

// ───── 1. Sxema ─────
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table public.t2_foydalanuvchi(id bigint primary key, login text, ism text, holat text not null default 'faol');
  create table public.t2_kompaniya(id bigint generated always as identity (start with 100) primary key, nom text, kod text, faol boolean not null default true, inn text, telefon text, turi text not null default 'tashkilot');
  create table public.t2_azolik(id bigint generated always as identity primary key, foydalanuvchi_id bigint, kompaniya_id bigint, rol text not null, holat text not null default 'faol', ruxsat_versiya bigint not null default 0);
  create table public.t2_azolik_ruxsat_qoshimcha(azolik_id bigint, ruxsat text, berilgan boolean not null default true);
  create table public.t2_obuna(id bigint generated always as identity primary key, kompaniya_id bigint, tarif_kod text, boshlandi date, tugaydi date, kim text);
  create table public.t2_loyiha(id bigint primary key, kompaniya_id bigint, nom text, holat text default 'faol');
  create table public.t2_obyekt(id bigint primary key, nom text, kompaniya_id bigint, loyiha_id bigint, holat text default 'faol');
  create table public.t2_shartnoma(id bigint primary key, kompaniya_id bigint, raqam text, nom text, holat text default 'faol', loyiha_id bigint);
  create table public.t2_shartnoma_bog(id bigserial primary key, shartnoma_id bigint, obyekt_id bigint, holat text default 'faol');
  create table public.t2_obyekt_foydalanuvchi_ruxsat(id bigserial primary key, obyekt_id bigint, foydalanuvchi_id bigint, holat text default 'faol');
  create table public.t2_kontragent(id bigint generated always as identity primary key, kompaniya_id bigint not null, nom text, tomon_kompaniya_id bigint, versiya integer not null default 1);
  create table public.t2_document_registry(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, document_type text, original_filename text, mime_type text, size_bytes bigint, sha256 text, revision_seq int, canonical_storage_status text, status text, finalized_at timestamptz);
  create table public.t2_aosr(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, holat text, ish_nomi text, raqam text, tur text, sana date, boshlanish_sana date, tugash_sana date);
  create table public.t2_qator(id bigint primary key, obyekt_id bigint, tartib int, kod text, nom text, birlik text, tur text, kat text, versiya_holat text default 'faol');
  create table public.t2_tekshiruv(id bigint primary key);
  create table public.t2_forma3(id bigint primary key, kompaniya_id bigint);
  create table public.t2_forma3_akt(forma3_id bigint, akt_id bigint);
  create table public.t2_akt(id bigint primary key, obyekt_id bigint, kompaniya_id bigint, tur text, raqam text, oy date, sana date, hujjat_jami numeric, holat text, lifecycle_status text, shartnoma_id bigint, forma3_id bigint, versiya int default 1);
  create table public.t2_akt_qator(id bigserial primary key, akt_id bigint, qator_id bigint, hajm numeric, narx numeric, summa numeric, certified_quantity numeric, certified_unit_price numeric, certified_amount numeric, narx_manba text);
  create table public.t2_tolov(id bigint generated always as identity primary key, kompaniya_id bigint, shartnoma_id bigint, obyekt_id bigint, sana date, summa numeric, tur text, izoh text, holat text, hujjat_raqam text, manba text, kim text);
  create table public.t2_hujjat_zanjir(id bigint generated always as identity primary key, kompaniya_id bigint, obyekt_id bigint, sarlavha text, holat text, yaratildi timestamptz default now());
  create table public.t2_hujjat_zanjir_qadam(id bigint generated always as identity primary key, zanjir_id bigint, kompaniya_id bigint, holat text, muddat date);
  create table public.t2_xat(id bigint generated always as identity primary key, kompaniya_id bigint, qabul_kompaniya_id bigint, obyekt_id bigint, mavzu text, javob_muddati date, holat text, yaratildi timestamptz default now());
  create table public.t2_izoh(id bigint generated always as identity primary key, kompaniya_id bigint, egasi_kompaniya_id bigint, aloqa_id bigint, matn text, holat text default 'faol', yaratildi timestamptz default now());
  create table public.t2_topshiriq(id bigint generated always as identity primary key, kompaniya_id bigint, ijrochi_kompaniya_id bigint, ijrochi_foydalanuvchi_id bigint, obyekt_id bigint, sarlavha text, muddat date, holat text, yaratildi timestamptz default now(), yangilandi timestamptz default now());
  ${auditFkSql()}
  -- tashqi chegaralar (bu testning mavzusi emas) — stub:
  create function public._t2_stir_tekshir_v1(a bigint, b text, c numeric) returns jsonb language sql as $$ select null::jsonb $$;
  create function public._t2_tolov_ogoh_v1(a bigint) returns jsonb language sql as $$ select null::jsonb $$;
  create function public._t2_tomon_aosr_xesh(a bigint) returns text language sql stable as $$ select 'aosr-' || a $$;
  create table public.t2_aosr_bog(aosr_id bigint); create table public.t2_lab_protokol(id bigint primary key, holat text, raqam text, sana date, sinov_turi text, natija text); create table public.t2_lab_protokol_bog(aosr_id bigint, protokol_id bigint);
`);
const jadval = async (...nomlar) => { for (const j of nomlar) for (const d of jadvalDDL(j, G)) { try { await db.exec(d.sql); } catch (e) { if (!/already exists/.test(e.message)) throw new Error(`${j} (${d.fayl}): ${e.message}`); } } };
const f = async (nom, k) => { const t = songiTarif(nom, k, G); try { await db.exec(t.sql); } catch (e) { throw new Error(`${nom} (${t.fayl}): ${e.message}`); } };
await jadval('t2_onboarding_command_log', 't2_shartnoma_tomon', 't2_outbox', 't2_outbox_kursor', 't2_bildirishnoma', 't2_outbox_mavzu_ruxsat', 't2_yonalish', 't2_tomon_resurs', 't2_tomon_aloqa', 't2_tomon_grant', 't2_tomon_taqdim', 't2_tomon_murojaat_turi', 't2_tomon_murojaat', 't2_tomon_hodisa', 't2_tomon_tolov', 't2_tomon_grant_shablon');
const T1 = '20261106200000_t2_tomon_aloqa_v1.sql';
const N3 = '20261218300000_t2_nazorat_uch_tur_v1.sql';
for (const s of iboralar(T1)) if (/^create (unique )?index/i.test(s) || /^insert into public\.t2_tomon_resurs/i.test(s)) await db.exec(s);
for (const [fayl, re] of [['20261108000000_t2_ekotizim_f1_yadro_v1.sql', /^insert into public\.(t2_yonalish|t2_tomon_grant_shablon)\b/i], ['20270208000400_t2_tomon_bolim_v1.sql', /^(insert into|update) public\.t2_yonalish\b/i]])
  for (const s of iboralar(fayl)) if (re.test(s)) await db.exec(s);
await db.exec(`update public.t2_tomon_resurs set faol = true, taqdim_mumkin = true where kalit in ('f2','aosr')`); // 20261212500000 dagi holat
// nazorat: butun migratsiya (jadval, trigger, yamoqlar) — funksiyalar tayyor bo'lgandan keyin
for (const [nom, k] of [['t2_permission_catalog_v2', 0], ['t2_role_permissions_v2', 1], ['t2_platforma_superadmin', 1], ['t2_azolik_permissions_v2', 1], ['t2_permission_allowed_v2', 3], ['t2_require_permission_v2', 3],
  ['t2_actor_kompaniya_azo_tekshir', 2], ['_t2_obyekt_doira_ok', 3], ['_t2_tomon_rol_ok', 2], ['_t2_tomon_azo', 3], ['_t2_tomon_hodisa_yoz', 7], ['_t2_tomon_qarshi', 2], ['t2_outbox_yoz', 11], ['_t2_tomon_hodisa_outbox', 0],
  ['_t2_tomon_hodisa_ozgarmas', 0], ['_t2_tomon_f2_xesh', 1], ['_t2_yonalish_munosabat_kalit_v1', 1], ['_t2_tomon_aloqa_rol_tekshir_trg_v1', 0], ['t2_kompaniya_kod_yasa'],
  ['t2_tomon_taqdim_yarat_v1', 7], ['t2_tomon_taqdimlar_v1', 6], ['t2_tomon_taqdim_tafsilot_v1', 3]]) await f(nom, k);
for (const s of iboralar(N3)) if (!/^(begin|commit)/i.test(s)) { try { await db.exec(s); } catch (e) { throw new Error('nazorat: ' + e.message + '\n' + s.slice(0, 200)); } }
await db.exec(`
  create trigger t2_tomon_hodisa_ozgarmas before update or delete on public.t2_tomon_hodisa for each row execute function public._t2_tomon_hodisa_ozgarmas();
  create trigger t2_tomon_hodisa_outbox_trg after insert on public.t2_tomon_hodisa for each row execute function public._t2_tomon_hodisa_outbox();
  create trigger t2_tomon_aloqa_rol_tekshir before insert or update of taklif_rol, qabul_rol on public.t2_tomon_aloqa for each row execute function public._t2_tomon_aloqa_rol_tekshir_trg_v1();`);
await db.exec(oqi('20261020090000_t2_kompaniya_royxat_v1.sql'));
await db.exec(songiTarif('t2_tomon_kod_qabul_v1', 3, { gacha: '20270203000700' }).sql);
await db.exec(oqi('20270203000700_t2_kompaniya_taklif_onboard_v1.sql'));
for (const [nom, k] of [['t2_tomon_tolov_qaror_v1', 5], ['t2_outbox_ishlov_v1', 2], ['t2_kutilmoqda_v1', 5], ['t2_tomon_ruxsat_bor', 5]]) await f(nom, k);
const tarif = async () => q(`select p.oid::regprocedure::text as imzo, md5(pg_get_functiondef(p.oid)) as xesh from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname='public' and p.prokind='f' order by 1`);
const oldin = await tarif();
const shablonOldin = await q('select aloqa_turi, qabul_rol, resurs, amallar from public.t2_tomon_grant_shablon order by 1,2,3');

// ───── 2. Migratsiya: qo'llash → qaytarish → qayta qo'llash ─────
const { readFileSync } = await import('node:fs');
const mig = oqi(NOM + '.sql');
const qosh = (q1) => readFileSync(new URL(`../migrations/${NOM}.${q1}.sql`, import.meta.url), 'utf8');
await db.exec(mig); await db.exec(mig);
ok('migratsiya qo\'llandi va takror qo\'llash xavfsiz');
await db.exec(qosh('rollback'));
assert.deepEqual(await tarif(), oldin, 'qaytarish barcha funksiya ta\'riflarini aynan tiklaydi');
assert.deepEqual(await q('select aloqa_turi, qabul_rol, resurs, amallar from public.t2_tomon_grant_shablon order by 1,2,3'), shablonOldin);
ok('qaytarish: funksiyalar va katalog aynan avvalgi holatda');
await db.exec(mig); await db.exec(qosh('acceptance'));
ok('qabul tekshiruvi (acceptance) o\'tdi');

// ───── 3. Fixture: P quruvchi, Z buyurtmachi (yo'q, taklif bilan keladi), T texnadzor (taklif bilan), X begona ─────
const P = 1, X = 9;
await db.exec(`
  insert into public.t2_kompaniya(id, nom, kod, inn) overriding system value values (1,'Quruvchi P','K-P','100000001'),(9,'Begona X','K-X','900000009');
  insert into public.t2_foydalanuvchi(id, login, ism) values (11,'p-boss','P Rahbar'),(12,'p-pto','P Muhandis'),(13,'p-usta','P Usta'),(21,'z-boss','Z Rahbar'),(22,'z-insp','Z Nazorat'),(31,'t-boss','T Rahbar'),(32,'t-kuz','T Kuzatuvchi'),(33,'t-insp','T Muhandis'),(91,'x-boss','X Rahbar');
  insert into public.t2_azolik(foydalanuvchi_id, kompaniya_id, rol) values (11,1,'boss'),(12,1,'pto'),(13,1,'usta'),(91,9,'boss');
  insert into public.t2_loyiha(id, kompaniya_id, nom) values (1,1,'Loyiha');
  insert into public.t2_obyekt(id, nom, kompaniya_id, loyiha_id, holat) values (101,'Obyekt A',1,1,'faol'),(102,'Obyekt B',1,1,'faol'),(103,'Obyekt C',1,1,'faol'),(109,'Yopiq',1,1,'yopilgan'),(901,'Begona obyekt',9,null,'faol');
  insert into public.t2_shartnoma(id, kompaniya_id, raqam, nom) values (201,1,'SH-1','Bosh'),(902,9,'SH-X','Begona');
  insert into public.t2_shartnoma_bog(shartnoma_id, obyekt_id) values (201,103);
  insert into public.t2_qator(id, obyekt_id, tartib, nom, birlik, tur) values (1,101,1,'Ish','m3','ish'),(2,102,1,'Ish','m3','ish');
  insert into public.t2_akt(id, obyekt_id, kompaniya_id, tur, raqam, oy, hujjat_jami, holat, lifecycle_status, shartnoma_id) values
    (301,101,1,'f2','1','2026-11-01',777000,'tasdiqlangan','approved',201),(302,102,1,'f2','2','2026-11-01',888000,'tasdiqlangan','approved',201);
  insert into public.t2_akt_qator(akt_id, qator_id, hajm, narx, summa) values (301,1,10,77700,777000),(302,2,10,88800,888000);
`);
const yarat = (actor, komp, rol, menim, kod, ob, sh = null, op = randomUUID(), inn = null) =>
  call('t2_kompaniya_taklif_yarat_v2', actor, komp, null, inn, 'Tomon ' + kod, menim, rol, 7, hash(kod), ob, sh, op);
const qabul = (actor, kod, nom, inn) => call('t2_kompaniya_taklif_qabul_v1', actor, hash(kod), 'yangi', null, nom, inn, null, randomUUID());
const taqdim = (aloqa, manba, resurs = 'f2') => call('t2_tomon_taqdim_yarat_v1', 12, P, aloqa, resurs, manba, null, randomUUID());
const kut = async (komp, actor) => (await call('t2_kutilmoqda_v1', komp, actor, 50, 0, null)).qatorlar;
const yol = (actor, komp, id = null) => call('t2_tomon_yol_v1', actor, komp, id);
const bosqich = (y) => Object.fromEntries(y.bosqichlar.map((b) => [b.kalit, b.holat]));

// ───── 4. Taklif doirasi: kengaytirib bo'lmaydi ─────
const var1 = await call('t2_tomon_doira_variant_v1', 11, P, 'Buyurtmachi');
assert.deepEqual(var1.obyektlar.map((o) => o.id).sort(), [101, 102, 103]); assert.ok(var1.resurslar.some((r) => r.kalit === 'f2')); assert.equal(var1.rol, 'zakazchik');
assert.ok(!JSON.stringify(var1).includes('Begona')); ok('tanlov oynasi: faqat o\'z faol obyektlari va shartnomalari');
await rad(call('t2_tomon_doira_variant_v1', 13, P, 'Buyurtmachi')); await rad(call('t2_tomon_doira_variant_v1', 91, P, 'Buyurtmachi'));
ok('usta va begona kompaniya a\'zosi tanlov oynasini ocha olmaydi');
for (const [ob, sh, kod] of [[[901], null, 'DOIRA_BEGONA'], [[101, 901], null, 'DOIRA_BEGONA'], [[109], null, 'DOIRA_BEGONA'], [[999999], null, 'DOIRA_BEGONA'], [null, 902, 'DOIRA_BEGONA'], [null, null, 'DOIRA_KERAK'], [[], null, 'DOIRA_KERAK'], [[101], 201, 'DOIRA_KERAK']])
  assert.equal((await yarat(11, P, 'buyurtmachi', 'pudratchi', 'BAD', ob, sh)).code, kod, JSON.stringify([ob, sh]));
assert.equal((await yarat(11, P, 'yo\'q rol', 'pudratchi', 'BAD', [101])).code, 'ROL_NOMALUM');
assert.equal((await yarat(11, P, 'yetkazuvchi', 'pudratchi', 'BAD', [101])).code, 'ROLGA_DOIRA_YOQ');
assert.equal(Number(await V('select count(*) from public.t2_tomon_aloqa')), 0); ok('begona/yopiq/mavjud bo\'lmagan obyekt va begona shartnoma: bir xil kod, birorta qator yozilmaydi');

const opZ = randomUUID();
let r = await yarat(11, P, 'Buyurtmachi', 'Pudratchi', 'ZKOD', [101], null, opZ); assert.equal(r.ok, true, JSON.stringify(r)); const aloqaZ = r.id;
r = await yarat(11, P, 'Buyurtmachi', 'Pudratchi', 'ZKOD', [101, 102], null, opZ); assert.equal(r.takror, true);
assert.deepEqual([...new Set((await V('select kutilgan_grantlar from public.t2_tomon_aloqa where id=$1', [aloqaZ])).map((e) => e.obyekt_id))], [101]);
ok('takror operation_id: yangi taklif ham, doira kengayishi ham yo\'q');
assert.equal(Number(await V('select count(*) from public.t2_tomon_grant')), 0);
r = await call('t2_kompaniya_taklif_korish_v1', 21, hash('ZKOD'));
assert.deepEqual(r.taklif.doira.obyektlar, ['Obyekt A']); assert.ok(!JSON.stringify(r).includes('Obyekt B')); ok('qabul ekrani: nima ochilishi nomma-nom, qabulgacha ruxsat yo\'q');

r = await qabul(21, 'ZKOD', 'Buyurtmachi Z', '200000002'); assert.equal(r.ok, true, JSON.stringify(r)); const Z = Number(r.kompaniya_id);
await db.exec(`insert into public.t2_azolik(foydalanuvchi_id, kompaniya_id, rol) values (22,${Z},'inspektor')`);
const bor = (ol, res, amal, ob, ber = P) => call('t2_tomon_ruxsat_bor', ol, ber, res, amal, ob);
assert.equal(await bor(Z, 'f2', 'korish', 101), true); assert.equal(await bor(Z, 'f2', 'korish', 102), false); assert.equal(await bor(Z, 'f2', 'korish', 103), false); assert.equal(await bor(X, 'f2', 'korish', 101), false);
assert.ok(Number(await V(`select count(*) from public.t2_tomon_hodisa where aloqa_id=$1 and tur='grant'`, [aloqaZ])) >= 4);
assert.equal(await V('select kutilgan_grantlar from public.t2_tomon_aloqa where id=$1', [aloqaZ]), null);
ok('qabul: buyurtmachi FAQAT taklif qilingan obyektni ko\'radi, har ruxsat izda');

// ───── 5. Buyurtmachi texnadzorni o'ziga ochilgan obyektga taklif qiladi ─────
const var2 = await call('t2_tomon_doira_variant_v1', 21, Z, 'texnadzor');
assert.deepEqual(var2.ochilgan.map((o) => o.nom), ['Obyekt A']); assert.deepEqual(var2.obyektlar, []);
assert.equal((await yarat(21, Z, 'texnadzor', 'buyurtmachi', 'TBAD', [102])).code, 'DOIRA_BEGONA');
assert.equal((await yarat(21, Z, 'subpudratchi', 'buyurtmachi', 'TBAD', [101])).code, 'DOIRA_BEGONA');
ok('buyurtmachi faqat o\'ziga ochilgan obyektga va faqat nazoratchi taklif qiladi');
r = await yarat(21, Z, 'texnadzor', 'buyurtmachi', 'TKOD', [101]); assert.equal(r.ok, true, JSON.stringify(r)); const aloqaT = r.id;
r = await qabul(31, 'TKOD', 'Texnadzor T', '300000003'); assert.equal(r.ok, true, JSON.stringify(r)); const T = Number(r.kompaniya_id);
await db.exec(`insert into public.t2_azolik(foydalanuvchi_id, kompaniya_id, rol) values (32,${T},'kuzatuvchi'),(33,${T},'inspektor')`);
assert.equal(Number(await V(`select count(*) from public.t2_tomon_vakolat where vakil_kompaniya_id=$1 and obyekt_id=101 and holat='faol'`, [T])), 1);
assert.equal(Number(await V(`select count(*) from public.t2_tomon_vakolat where vakil_kompaniya_id=$1`, [T])), 1);
ok('texnadzor vakolati faqat bitta obyektga yozildi');

// ───── 6. F-2: navbat texnadzorda ─────
assert.notEqual((await taqdim(aloqaZ, 901)).ok, true);
r = await taqdim(aloqaZ, 301); assert.equal(r.ok, true, JSON.stringify(r)); const t1 = r.id;
r = await taqdim(aloqaZ, 302); const t2 = r.ok ? r.id : null; // 102-obyekt buyurtmachiga ochilmagan (yuborish o'zi ruxsat etilsa ham vakilga ko'rinmaydi)
const kT = await kut(T, 33); const kart = kT.find((x) => x.manba_id === t1);
assert.equal(kart.navbat.amal, 'texnik'); assert.equal(kart.obyekt_nom, 'Obyekt A'); assert.equal(kart.navbat.nomidan_nom, 'Buyurtmachi Z');
assert.ok(!kT.some((x) => x.manba_id === t2)); ok('texnadzor ro\'yxatida: aynan bitta F-2, texnik qaror kutilyapti; boshqa obyekt F-2 si yo\'q');
assert.equal(kart.summa, null); assert.ok(!JSON.stringify(await kut(T, 33)).includes('777000'));
ok('SUMMA: narx ko\'rish ruxsati yo\'q a\'zoga (inspektor) ro\'yxatda berilmaydi');
const kZ = await kut(Z, 21); assert.ok(!kZ.some((x) => x.manba_id === t1)); ok('buyurtmachiga hali navbati kelmagan hujjat ko\'rsatilmaydi');
assert.equal((await kut(T, 32)).find((x) => x.manba_id === t1).navbat.amal, null);
await rad(call('t2_nazorat_qaror_v1', 32, T, t1, 'qabul', null), /NAZORAT_RUXSAT_YOQ/); ok('TESHIK YOPILDI: texnadzor kompaniyasining kuzatuvchisi texnik qaror chiqara olmaydi');
await rad(kut(T, 91)); await rad(kut(Z, 31)); assert.ok(!(await kut(X, 91)).length); ok('begona kompaniya ro\'yxatini ocholmaydi va hech narsa ko\'rmaydi');

let y = await yol(12, P, t1); assert.deepEqual(bosqich(y), { yuborildi: 'bajarildi', texnik: 'navbatda', yakuniy: 'kutmoqda', tolov: 'kutmoqda' }); assert.equal(y.navbat.kutilmoqda_nom, 'Texnadzor T');
y = await yol(12, P); assert.equal(y.qatorlar.find((x) => x.id === t1).navbat.kutilmoqda_nom, 'Texnadzor T'); ok('quruvchi: hujjat kimda turgani darhol ko\'rinadi');
for (const [a, k] of [[91, X]]) assert.equal((await yol(a, k, t1)).code, 'TOPILMADI');
await rad(yol(91, P, t1)); assert.deepEqual((await yol(91, X)).qatorlar, []); assert.equal((await yol(33, T, t1)).bosqichlar.some((b) => b.kalit === 'tolov'), false);
ok('yo\'l: begona — TOPILMADI, texnadzorga to\'lov bosqichi ko\'rsatilmaydi');
for (const [a, k] of [[33, T], [22, Z]]) {
  const d = await call('t2_tomon_taqdim_tafsilot_v1', a, k, t1); assert.equal(d.ok, true);
  assert.equal(d.taqdim.summa, null); assert.ok(!('hujjat_jami' in d.taqdim.snapshot)); assert.equal(d.qatorlar[0].summa, null); assert.equal(d.qatorlar[0].narx, null); assert.equal(Number(d.qatorlar[0].hajm), 10);
  assert.ok(!/777000|77700/.test(JSON.stringify(d)));
  assert.ok(!/777000/.test(JSON.stringify(await call('t2_tomon_taqdimlar_v1', a, k, 'kelgan', null, null, 50))));
}
assert.equal(Number((await call('t2_tomon_taqdim_tafsilot_v1', 21, Z, t1)).taqdim.summa), 777000); ok('SUMMA: tafsilot, qatorlar va snapshot — ruxsatsiz a\'zoga hajm bor, pul yo\'q; rahbarga bor');

// ───── 7. Texnik kamchilik → tuzatish → qayta yuborish → qabul ─────
r = await call('t2_nazorat_qaror_v1', 33, T, t1, 'tuzatish', 'Hajm qayta o\'lchansin'); assert.equal(r.ok, true);
assert.equal((await kut(T, 33)).filter((x) => x.manba_id === t1).length, 0);
const kz2 = (await kut(Z, 21)).find((x) => x.manba_id === t1); assert.equal(kz2.navbat.amal, 'yakuniy'); assert.equal(kz2.navbat.texnik_qaror, 'tuzatish'); assert.match(kz2.navbat.texnik_izoh, /qayta/); assert.equal(Number(kz2.summa), 777000);
assert.ok(Number(await V(`select count(*) from public.t2_outbox where mavzu='nazorat.texnik_qaror' and $1 = any(qabul_kompaniya_idlar)`, [Z])) === 1); ok('texnik qarordan keyin navbat buyurtmachida, sababi va bildirishnomasi bilan');
assert.equal((await call('t2_tomon_qaror_v1', 21, Z, t1, 'qabul', null)).code, 'TEXNIK_QAROR_KERAK');
assert.equal((await call('t2_tomon_qaror_v1', 21, Z, t1, 'tuzatish', 'Hajm qayta o\'lchansin')).ok, true);
const kp = (await kut(P, 12)).find((x) => x.manba_id === t1); assert.equal(kp.navbat.amal, 'tuzat'); assert.equal(kp.tur, 'javob'); assert.ok(!(await kut(P, 13)).find((x) => x.manba_id === t1)?.navbat.mening_navbatim);
ok('tuzatishga qaytgan hujjat quruvchi ro\'yxatida');
r = await taqdim(aloqaZ, 301); assert.equal(r.ok, true); const t3 = r.id; assert.ok(!(await kut(P, 12)).some((x) => x.manba_id === t1)); assert.ok(!(await yol(12, P)).qatorlar.some((x) => x.id === t1));
assert.equal((await call('t2_nazorat_qaror_v1', 33, T, t3, 'qabul', null)).ok, true); assert.equal((await call('t2_tomon_qaror_v1', 21, Z, t3, 'qabul', null)).ok, true);
assert.ok(![...(await kut(T, 33)), ...(await kut(Z, 21)), ...(await kut(P, 12))].some((x) => x.manba_id === t3)); ok('qayta yuborildi, ikkala qaror qabul — hech kimda osilib qolmadi');
assert.deepEqual(bosqich(await yol(12, P, t3)), { yuborildi: 'bajarildi', texnik: 'bajarildi', yakuniy: 'bajarildi', tolov: 'forma3_kerak' });

// ───── 8. To'lov xabari ─────
await db.exec(`insert into public.t2_forma3 values (401,1); update public.t2_akt set forma3_id = 401 where id = 301;`);
assert.equal(bosqich(await yol(12, P, t3)).tolov, 'tolov_kutilmoqda');
await q(`insert into public.t2_tomon_tolov(aloqa_id, tolovchi_kompaniya_id, oluvchi_kompaniya_id, obyekt_id, shartnoma_id, forma3_id, summa, sana, actor_id) values ($1,$2,1,101,201,401,555000,'2026-12-01',21)`, [aloqaZ, Z]);
let kt = (await kut(P, 11)).find((x) => x.manba_jadval === 't2_tomon_tolov'); assert.equal(kt.navbat.amal, 'tolov'); assert.equal(Number(kt.summa), 555000);
assert.ok(!(await kut(P, 12)).some((x) => x.manba_jadval === 't2_tomon_tolov')); assert.ok(!(await kut(Z, 21)).some((x) => x.manba_jadval === 't2_tomon_tolov')); assert.equal(bosqich(await yol(12, P, t3)).tolov, 'xabar');
assert.equal((await call('t2_tomon_tolov_qaror_v1', 11, P, kt.manba_id, 'tasdiq', null)).ok, true); assert.equal(bosqich(await yol(12, P, t3)).tolov, 'bajarildi');
assert.ok(!(await kut(P, 11)).some((x) => x.manba_jadval === 't2_tomon_tolov')); ok('to\'lov xabari faqat pul oluvchi rahbariga; tasdiqdan keyin zanjir yopildi');

// ───── 9. Mavjud hamkorga yangi obyekt; bekor/to'xtatilgan aloqa; qabul paytida qayta tekshirish ─────
assert.equal((await call('t2_tomon_doira_ber_v1', 91, X, aloqaZ, [901], null, randomUUID())).code, 'TOPILMADI'); assert.equal((await call('t2_tomon_doira_ber_v1', 11, P, aloqaZ, [901], null, randomUUID())).code, 'DOIRA_BEGONA');
await rad(call('t2_tomon_doira_ber_v1', 13, P, aloqaZ, [102], null, randomUUID()));
assert.equal((await call('t2_tomon_doira_ber_v1', 11, P, aloqaZ, null, 201, randomUUID())).ok, true); assert.equal(await bor(Z, 'f2', 'korish', 103), true); assert.equal(await bor(Z, 'f2', 'korish', 102), false);
const g1 = Number(await V('select count(*) from public.t2_tomon_grant')); await call('t2_tomon_doira_ber_v1', 11, P, aloqaZ, null, 201, randomUUID()); assert.equal(Number(await V('select count(*) from public.t2_tomon_grant')), g1);
ok('mavjud hamkorga shartnoma ochildi: shartnomadagi obyekt ko\'rinadi, tashqaridagisi yo\'q; takror yozuv yo\'q');

r = await yarat(11, P, 'texnadzor', 'pudratchi', 'QKOD', [101, 102]); assert.equal(r.ok, true, JSON.stringify(r)); const aloqaQ = r.id;
await db.exec(`update public.t2_obyekt set kompaniya_id = 9 where id = 102`);
r = await qabul(31, 'QKOD', 'Nazorat Q', '400000004'); assert.equal(r.ok, true, JSON.stringify(r)); const Q = Number(r.kompaniya_id);
assert.deepEqual((await q('select distinct obyekt_id from public.t2_tomon_grant where aloqa_id=$1', [aloqaQ])).map((x) => Number(x.obyekt_id)), [101]); assert.equal(await bor(Q, 'aosr', 'korish', 102), false); assert.equal(await bor(Q, 'aosr', 'korish', 102, X), false);
ok('taklif va qabul orasida obyekt boshqaga o\'tgan bo\'lsa — ruxsat berilmaydi'); await db.exec(`update public.t2_obyekt set kompaniya_id = 1 where id = 102`);

await db.exec(`insert into public.t2_akt(id, obyekt_id, kompaniya_id, tur, raqam, oy, hujjat_jami, holat, lifecycle_status, shartnoma_id) values (303,101,1,'f2','3','2026-12-01',999,'tasdiqlangan','approved',201)`);
r = await taqdim(aloqaZ, 303); assert.equal(r.ok, true); const t4 = r.id; assert.ok((await kut(T, 33)).some((x) => x.manba_id === t4));
await q(`update public.t2_tomon_aloqa set holat='yopilgan' where id=$1`, [aloqaT]).catch(async () => q(`update public.t2_tomon_aloqa set holat='toxtatilgan' where id=$1`, [aloqaT]));
assert.ok(!(await kut(T, 33)).some((x) => x.manba_id === t4)); assert.equal((await yol(33, T, t4)).code, 'TOPILMADI'); assert.equal((await call('t2_nazorat_qaror_v1', 31, T, t4, 'qabul', null)).code, 'TOPILMADI');
assert.equal((await kut(Z, 21)).find((x) => x.manba_id === t4).navbat.amal, 'yakuniy'); ok('texnadzor aloqasi to\'xtatilsa: u hech narsa ko\'rmaydi, navbat buyurtmachiga o\'tadi');

for (const [fn, b] of [['t2_kompaniya_taklif_yarat_v2(bigint,bigint,bigint,text,text,text,text,integer,text,bigint[],bigint,uuid)', true], ['t2_tomon_yol_v1(bigint,bigint,bigint)', true], ['t2_tomon_doira_ber_v1(bigint,bigint,bigint,bigint[],bigint,uuid)', true], ['t2_tomon_doira_variant_v1(bigint,bigint,text)', true], ['t2_kutilmoqda_v1(bigint,bigint,integer,integer,bigint)', true], ['_t2_tomon_navbat_v1(bigint,bigint,bigint)', false], ['_t2_tomon_doira_qollash(bigint,bigint,jsonb,bigint)', false]])
  assert.deepEqual((await q(`select has_function_privilege('anon','public.${fn}','execute') a, has_function_privilege('authenticated','public.${fn}','execute') u, has_function_privilege('service_role','public.${fn}','execute') s`))[0], { a: false, u: false, s: b }, fn);
ok('huquqlar: anon/authenticated chaqira olmaydi, ichki yordamchilar yopiq');
console.log(`PASS ${n} guruh`);
await db.close();
