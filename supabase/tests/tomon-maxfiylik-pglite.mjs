// 20270227100000_t2_tomon_maxfiylik_v1 — tomonlar maxfiyligi: har qoida ijobiy va salbiy. Sintetik pglite (real ma'lumot yo'q, bazaga ulanmaydi).
// HAQIQIY: migratsiya .sql/.rollback/.acceptance, tomon o'qish funksiyalari va pul yadrosi migratsiya fayllaridan. STUB: asosiy jadvallar, grafik json, ustama keshi.
//   PGLITE_DIR=<.../@electric-sql/pglite> node supabase/tests/tomon-maxfiylik-pglite.mjs
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { songiTarif, jadvalDDL, iboralar, oqi } from './lib/migratsiya-yuklash.mjs';
import { auditFkSql } from './lib/audit-fk.mjs';
const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const NOM = '20270227100000_t2_tomon_maxfiylik_v1';
const G = { gacha: NOM };
const db = new PGlite();
const q = async (s, p = []) => (await db.query(s, p)).rows;
const V = async (s, p = []) => Object.values((await q(s, p))[0])[0];
const call = (fn, ...a) => V(`select public.${fn}(${a.map((_, i) => '$' + (i + 1)).join(',')})`, a);
let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };

await db.exec('set check_function_bodies = off');
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table public.t2_foydalanuvchi(id bigint primary key, login text, ism text, holat text not null default 'faol');
  create table public.t2_kompaniya(id bigint primary key, nom text, kod text, faol boolean not null default true, inn text, telefon text, turi text not null default 'tashkilot');
  create table public.t2_azolik(id bigint generated always as identity primary key, foydalanuvchi_id bigint, kompaniya_id bigint, rol text not null, holat text not null default 'faol', ruxsat_versiya bigint not null default 0);
  create table public.t2_azolik_ruxsat_qoshimcha(azolik_id bigint, ruxsat text, berilgan boolean not null default true);
  create table public.t2_obuna(id bigint generated always as identity primary key, kompaniya_id bigint, tarif_kod text, boshlandi date, tugaydi date, kim text);
  create table public.t2_loyiha(id bigint primary key, kompaniya_id bigint, nom text, holat text default 'faol');
  create table public.t2_obyekt(id bigint primary key, nom text, kompaniya_id bigint, loyiha_id bigint, holat text default 'faol');
  create table public.t2_shartnoma(id bigint primary key, kompaniya_id bigint, raqam text, nom text, holat text default 'faol', loyiha_id bigint, asosiy boolean default true, turi text, sana date, summa_bez_nds numeric, jami_nds_bilan numeric);
  create table public.t2_shartnoma_ds(id bigint generated always as identity primary key, shartnoma_id bigint, holat text, sana date, jami_nds_bilan numeric);
  create table public.t2_shartnoma_bog(id bigserial primary key, shartnoma_id bigint, obyekt_id bigint, holat text default 'faol');
  create table public.t2_obyekt_foydalanuvchi_ruxsat(id bigserial primary key, obyekt_id bigint, foydalanuvchi_id bigint, holat text default 'faol');
  create table public.t2_kontragent(id bigint generated always as identity primary key, kompaniya_id bigint not null, nom text, tomon_kompaniya_id bigint, versiya integer not null default 1);
  create table public.t2_document_registry(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, document_type text, original_filename text, mime_type text, size_bytes bigint,
    sha256 text, revision_seq int, canonical_storage_status text, status text, finalized_at timestamptz, r2_key text, blob_key text);
  create table public.t2_aosr(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, holat text, ish_nomi text, raqam text, tur text, sana date, boshlanish_sana date, tugash_sana date, loyiha_hujjati text);
  create table public.t2_smeta_versiya(id bigint primary key); create table public.t2_smeta_revision(id bigint primary key, obyekt_id bigint, seq int);
  create table public.t2_qator(id bigint primary key, obyekt_id bigint not null, kompaniya_id bigint, ota_id bigint, tartib int, daraja smallint, tur text, raqam text, kod text, nom text, birlik text, birlik_key text,
    hajm numeric, narx numeric, kat text, summa numeric, norma numeric, qoshimcha boolean default false, zamena boolean default false, change_type text, replaces_line_id bigint, almashtirish_hajm numeric,
    versiya_holat text not null default 'faol', almashtirgan_versiya_id bigint, transport_usul text, versiya int default 1);
  create table public.t2_tekshiruv(id bigint primary key);
  create table public.t2_qator_holat(qator_id bigint, obyekt_id bigint, fakt_summa numeric, fakt_hajm numeric, f2_summa numeric, f2_hajm numeric, smeta_hajm numeric, smeta_narx numeric);
  create table public.t2_xarajat(id bigint generated always as identity primary key, kompaniya_id bigint, sana date, turi text, summa numeric, izoh text, holat text, operation_id uuid, kim text, obyekt_id bigint, shartnoma_id bigint);
  create table public.t2_forma3(id bigint generated always as identity primary key, kompaniya_id bigint, obyekt_id bigint, shartnoma_id bigint, manba text, holat text, sotuv_summa numeric, sotuv_sana date);
  create table public.t2_akt(id bigint primary key, obyekt_id bigint, kompaniya_id bigint, tur text, raqam text, oy date, sana date, hujjat_jami numeric, holat text, lifecycle_status text, shartnoma_id bigint,
    forma3_id bigint, correction_of_akt_id bigint, versiya int default 1, kim text, izoh text, davr_muhr boolean default false, revision_id bigint);
  create table public.t2_akt_qator(id bigserial primary key, akt_id bigint not null, qator_id bigint not null, obyekt_id bigint, kompaniya_id bigint, hajm numeric, narx numeric, summa numeric, certified_quantity numeric,
    certified_unit_price numeric, certified_amount numeric, baseline_narx numeric, baseline_summa numeric, actual_narx numeric, narx_manba text, narx_manba_id bigint, raw_snapshot jsonb, variance_summa numeric, izoh text);
  create table public.t2_tolov(id bigint generated always as identity primary key, kompaniya_id bigint, shartnoma_id bigint, obyekt_id bigint, sana date, summa numeric, tur text, izoh text, holat text default 'faol', hujjat_raqam text, manba text, kim text);
  create table public.t2_hujjat_zanjir(id bigint generated always as identity primary key, kompaniya_id bigint, obyekt_id bigint, sarlavha text, holat text, yaratildi timestamptz default now());
  create table public.t2_hujjat_zanjir_qadam(id bigint generated always as identity primary key, zanjir_id bigint, kompaniya_id bigint, holat text, muddat date);
  create table public.t2_xat(id bigint generated always as identity primary key, kompaniya_id bigint, qabul_kompaniya_id bigint, obyekt_id bigint, mavzu text, javob_muddati date, holat text, yaratildi timestamptz default now());
  create table public.t2_topshiriq(id bigint generated always as identity primary key, kompaniya_id bigint, ijrochi_kompaniya_id bigint, ijrochi_foydalanuvchi_id bigint, obyekt_id bigint, sarlavha text, muddat date, holat text, yaratildi timestamptz default now(), yangilandi timestamptz default now());
  ${auditFkSql()}
  create function public._t2_stir_tekshir_v1(a bigint, b text, c numeric) returns jsonb language sql as $$ select null::jsonb $$;
  create function public._t2_tolov_ogoh_v1(a bigint) returns jsonb language sql as $$ select null::jsonb $$;
  create function public._t2_hujjat_yangila_belgila_v1(a bigint, b text, c bigint, d bigint) returns void language sql as $$ select $$;
  create function public._t2_tomon_aosr_xesh(a bigint) returns text language sql stable as $$ select 'aosr-' || a $$;
  create table public.t2_aosr_bog(aosr_id bigint); create table public.t2_lab_protokol(id bigint primary key, holat text, raqam text, sana date, sinov_turi text, natija text); create table public.t2_lab_protokol_bog(aosr_id bigint, protokol_id bigint);
`);
const jadval = async (...nomlar) => { for (const j of nomlar) for (const d of jadvalDDL(j, G)) { try { await db.exec(d.sql); } catch (e) { if (!/already exists/.test(e.message)) throw new Error(`${j} (${d.fayl}): ${e.message}`); } } };
const f = async (nom, k) => { const t = songiTarif(nom, k, G); try { await db.exec(t.sql); } catch (e) { throw new Error(`${nom} (${t.fayl}): ${e.message}`); } };
const fayl = async (nom) => { for (const s of iboralar(nom)) if (!/^(begin|commit)/i.test(s)) { try { await db.exec(s); } catch (e) { throw new Error(`${nom}: ${e.message}\n${s.slice(0, 200)}`); } } };
await jadval('t2_onboarding_command_log', 't2_shartnoma_tomon', 't2_outbox', 't2_outbox_kursor', 't2_bildirishnoma', 't2_outbox_mavzu_ruxsat', 't2_yonalish', 't2_tomon_resurs', 't2_tomon_aloqa', 't2_tomon_grant',
  't2_tomon_taqdim', 't2_tomon_murojaat_turi', 't2_tomon_murojaat', 't2_tomon_hodisa', 't2_tomon_tolov', 't2_tomon_grant_shablon', 't2_izoh',
  't2_nakrutka_koef', 't2_nakrutka_podval', 't2_svod_yaxlit', 't2_akt_podval', 't2_forma3_akt', 't2_f2_reestr_jami', 't2_akt_correction_link');
const T1 = '20261106200000_t2_tomon_aloqa_v1.sql';
for (const s of iboralar(T1)) if (/^create (unique )?index/i.test(s) || /^insert into public\.t2_tomon_resurs/i.test(s)) await db.exec(s);
for (const [fl, re] of [['20261108000000_t2_ekotizim_f1_yadro_v1.sql', /^insert into public\.(t2_tomon_resurs|t2_yonalish|t2_tomon_grant_shablon)\b/i], ['20270208000400_t2_tomon_bolim_v1.sql', /^(insert into|update) public\.t2_yonalish\b/i]])
  for (const s of iboralar(fl)) if (re.test(s)) await db.exec(s);
// Pul yadrosi (haqiqiy)
for (const [nom, k] of [['t2_nakrutka_default_v1', null], ['_t2_r2_v1', null], ['_t2_nakrutka_kaskad_v1', null], ['t2_nakrutka_hisobla_v1', null], ['t2_nakrutka_koef_jadval_v1', 1], ['_t2_kaskad_yakun_v1', null],
  ['_t2_summa_paket_hisob_v1', 2], ['_t2_summa_paket_jam_v1', 1], ['_t2_obyekt_nk_v1', 1], ['t2_nakrutka_podval_smeta_nk_v1', null], ['t2_qator_asl_v1', null], ['_t2_smeta_qatlam_qator_v1', null],
  ['_t2_f2_qoralama_qator_v1', null], ['_t2_summa_agg_v1', 8], ['_t2_summa_agg_v1', 7], ['_t2_summa_agg_v1', 5], ['_t2_summa_paket_tashqari_v1', null], ['_t2_summa_paket_v1', 6], ['_t2_summa_paket_v1', 5], ['_t2_f2_ustamali', 3]]) await f(nom, k);
for (const [nom, k] of [['t2_permission_catalog_v2', 0], ['t2_role_permissions_v2', 1], ['t2_platforma_superadmin', 1], ['t2_azolik_permissions_v2', 1], ['t2_permission_allowed_v2', 3], ['t2_require_permission_v2', 3],
  ['t2_actor_kompaniya_azo_tekshir', 2], ['_t2_obyekt_doira_ok', 3], ['_t2_tomon_rol_ok', 2], ['_t2_tomon_azo', 3], ['_t2_tomon_hodisa_yoz', 7], ['_t2_tomon_qarshi', 2], ['t2_outbox_yoz', 11], ['_t2_tomon_hodisa_outbox', 0],
  ['_t2_tomon_hodisa_ozgarmas', 0], ['_t2_tomon_f2_xesh', 1], ['_t2_yonalish_munosabat_kalit_v1', 1], ['t2_tomon_taqdim_yarat_v1', 7], ['t2_tomon_taqdimlar_v1', 6], ['t2_tomon_taqdim_tafsilot_v1', 3]]) await f(nom, k);
await fayl('20261218300000_t2_nazorat_uch_tur_v1.sql');
await db.exec(oqi('20261214200000_t2_loyihachi_chizma_v1.sql'));
await db.exec(oqi('20270212010900_t2_chizma_olchov_v1.sql'));
await db.exec(oqi('20270221100000_t2_chizma_ishga_ruxsat_v1.sql'));
await db.exec(oqi('20270219130000_t2_tomon_doira_navbat_v1.sql'));
await db.exec(oqi('20261216300000_t2_subpudratchi_v1.sql'));
await db.exec(`
  create function public._t2_obyekt_ustama_oqi_v1(p bigint) returns table(royxat jsonb, jami jsonb) language sql as $$ select null::jsonb, null::jsonb where false $$;
  create function public._t2_summa_paket_kesh_v1(p bigint[], o text) returns table(obyekt_id bigint, paket jsonb) language sql stable as $$ select * from public._t2_summa_paket_v1(p, o) $$;
  create function public._t2_grafik_json_v1(p bigint) returns jsonb language sql stable as $$ select jsonb_build_object('ok', true,
    'razdellar', jsonb_build_array(jsonb_build_object('id', 1, 'nom', 'R', 'summa', 111111, 'fakt_summa', 222222)),
    'paket_smeta', jsonb_build_object('ustamali', 5, 'ustamasiz', 333333), 'paket_fakt', null,
    'f2_oylik', jsonb_build_array(jsonb_build_object('oy', '2026-11-01', 'qqs_bilan', 444444)),
    'tolov_oylik', jsonb_build_array(jsonb_build_object('oy', '2026-11-01', 'summa', 555555)), 'sozlama', '[]'::jsonb) $$;`);
for (const [nom, k] of [['_t2_zakazchik_paket_v1', 5], ['t2_zakazchik_obyektlar_v1', 2], ['t2_zakazchik_obyektlar_v2', 4], ['t2_zakazchik_bugun_v1', 2], ['t2_tomon_grafik_v1', 4], ['t2_tomon_grant_saqla_v1', 4], ['t2_tomon_ruxsat_bor', 5]]) await f(nom, k);
await db.exec(`update public.t2_tomon_resurs set faol = true where kalit in ('obyekt_holat','shartnoma_xulosa','f2','fakt','tolov_holati','aosr','sub_ish','grafik','chizma','sub_akt');
  update public.t2_tomon_resurs set taqdim_mumkin = true where kalit in ('f2','chizma');`);
await db.exec('set check_function_bodies = on');

// ───── Fixture: G bosh pudratchi(1), Z buyurtmachi(2), S subpudratchi(3), T texnadzor(4), L loyihachi(5), X begona(9) ─────
await db.exec(`
  insert into t2_foydalanuvchi(id, login, ism) values (11,'g','G'),(21,'z','Z'),(31,'s','S'),(41,'t','T'),(51,'l','L'),(91,'x','X');
  insert into t2_kompaniya(id, nom) values (1,'Sinov Qurilish'),(2,'Sinov Buyurtmachi'),(3,'Sinov Sub'),(4,'Sinov Nazorat'),(5,'Sinov Loyiha'),(9,'Begona');
  insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol) values (11,1,'boss'),(21,2,'boss'),(31,3,'boss'),(41,4,'boss'),(51,5,'boss'),(91,9,'boss');
  insert into t2_loyiha(id, kompaniya_id, nom) values (1,1,'Loyiha');
  insert into t2_obyekt(id, nom, kompaniya_id, loyiha_id, holat) values (101,'Obyekt A',1,1,'faol');
  insert into t2_shartnoma(id, kompaniya_id, raqam, nom, turi, asosiy, summa_bez_nds, jami_nds_bilan) values
    (201,1,'SH-ASOSIY','Asosiy','bosh_pudrat',true,900000,1008000),(202,1,'SH-SUB','Sub','subpudrat',false,50000,56000);
  insert into t2_shartnoma_bog(shartnoma_id, obyekt_id) values (201,101);
  insert into t2_tomon_aloqa(id, taklif_kompaniya_id, qabul_kompaniya_id, taklif_rol, qabul_rol, holat, taklif_actor_id) overriding system value values
    (1,1,2,'bosh_pudratchi','buyurtmachi','faol',11),(2,1,3,'bosh_pudratchi','subpudratchi','faol',11),(3,1,4,'bosh_pudratchi','texnadzor','faol',11),
    (4,5,1,'loyihachi','bosh_pudratchi','faol',51),(5,5,9,'loyihachi','buyurtmachi','faol',51),(6,5,2,'loyihachi','buyurtmachi','faol',51);
  insert into t2_qator(id, obyekt_id, kompaniya_id, tartib, tur, kat, kod, nom, birlik, hajm, narx, summa) values
    (1,101,1,1,'rs','ЧЕЛ','1','Mehnat','ch',100,10,1000),(2,101,1,2,'mat','МАТ','2','Material','t',100,33.33,3333),(3,101,1,3,'rs','МАШ','3','Mashina','m',100,7.77,777);
  insert into t2_akt(id, obyekt_id, kompaniya_id, tur, raqam, oy, hujjat_jami, holat, lifecycle_status, shartnoma_id) values
    (301,101,1,'f2','1','2026-10-01',1000.01,'tasdiqlangan','approved',201),(302,101,1,'f2','2','2026-11-01',777777,'tasdiqlangan','approved',201),
    (303,101,1,'f2','3','2026-12-01',666.66,'tasdiqlangan','approved',201);
  insert into t2_akt_qator(akt_id, qator_id, obyekt_id, kompaniya_id, hajm, narx, summa, certified_quantity, certified_amount) values
    (301,1,101,1,10,10,100.01,10,100.01),(301,2,101,1,20,33.33,666.67,20,666.67),(301,3,101,1,30,7.77,233.33,30,233.33),
    (302,1,101,1,50,10,777777,50,777777),
    (303,1,101,1,5,10,50.55,5,50.55),(303,2,101,1,7,33.33,233.31,7,233.31),(303,3,101,1,3,7.77,23.31,3,23.31);
  insert into t2_tomon_grant(aloqa_id, beruvchi_kompaniya_id, oluvchi_kompaniya_id, resurs, amallar, obyekt_id, berdi_actor_id)
    select a, 1, k, r, case r when 'f2' then array['korish','tafsilot'] else array['korish'] end, 101, 11
      from (values (1,2,'obyekt_holat'),(1,2,'shartnoma_xulosa'),(1,2,'f2'),(1,2,'fakt'),(1,2,'tolov_holati'),(1,2,'grafik'),
                   (2,3,'shartnoma_xulosa'),(2,3,'f2'),(2,3,'sub_ish'),(2,3,'tolov_holati'),(2,3,'grafik'),
                   (3,4,'obyekt_holat'),(3,4,'f2'),(3,4,'fakt')) v(a,k,r);
  insert into t2_sub_topshiriq(kompaniya_id, sub_kompaniya_id, aloqa_id, obyekt_id, qator_id, shartnoma_id, hajm, narx, qqs_foiz, kim_actor) values (1,3,2,101,1,202,10,5,12,11),(1,3,2,101,2,201,10,5,12,11);
  insert into t2_sub_akt(id, kompaniya_id, sub_kompaniya_id, aloqa_id, obyekt_id, oy, holat, kim_actor) overriding system value values (1,1,3,2,101,'2026-10-01','qabul',31),(2,1,3,2,101,'2026-11-01','qabul',31);
  insert into t2_sub_akt_qator(sub_akt_id, topshiriq_id, hajm, narx) select 1, id, 2, 5 from t2_sub_topshiriq where qator_id = 1;
  insert into t2_sub_akt_qator(sub_akt_id, topshiriq_id, hajm, narx) select 2, id, 2, 5 from t2_sub_topshiriq where qator_id = 2;
  insert into t2_tolov(kompaniya_id, shartnoma_id, obyekt_id, sana, summa, tur) values (1,201,101,'2026-11-05',424242,'bank'),(1,202,null,'2026-11-06',100,'bank');
`);
const taqdim = async (aloqa, akt) => call('t2_tomon_taqdim_yarat_v1', 11, 1, aloqa, 'f2', akt, null, randomUUID());
const t1 = await taqdim(1, 301); assert.equal(t1.ok, true, JSON.stringify(t1));
const t3 = await taqdim(1, 303); assert.equal(t3.ok, true, JSON.stringify(t3));
await db.exec(`insert into t2_izoh(kompaniya_id, aloqa_id, manba_jadval, manba_id, akt_id, egasi_kompaniya_id, matn, operation_id, yaratdi_actor_id)
  select 2, 1, 't2_akt_qator', id, 303, 1, 'Hajmni tekshiring', gen_random_uuid(), 21 from t2_akt_qator where akt_id = 303 and qator_id = 1`);

// O'z kompaniyasi ko'rinishi (bosh pudratchi) - migratsiyadan oldin.
const ozKorinish = async () => ({
  taqdimlar: await call('t2_tomon_taqdimlar_v1', 11, 1, 'yuborilgan', null, null, 50),
  tafsilot: await call('t2_tomon_taqdim_tafsilot_v1', 11, 1, t1.id),
  kutilmoqda: await call('t2_kutilmoqda_v1', 1, 11, 50, 0, null),
  obyektlar: await call('t2_zakazchik_obyektlar_v2', 11, 1, null, true),
});
const ozOldin = await ozKorinish();
// Xato holat (migratsiyadan oldin): subpudratchi shartnoma summasi va F-2 ni ko'radi, buyurtmachi yuborilmagan aktni ko'radi.
assert.equal(await call('t2_tomon_ruxsat_bor', 3, 1, 'f2', 'korish', 101), true);
assert.ok(JSON.stringify(await call('t2_zakazchik_obyektlar_v2', 21, 2, null, false)).includes('777777'));
ok('oldin: sizish takrorlandi (subpudratchida f2 ruxsati, buyurtmachida yuborilmagan akt)');

const tarif = async () => q(`select p.oid::regprocedure::text as imzo, md5(replace(pg_get_functiondef(p.oid), chr(13), '')) as xesh from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname='public' and p.prokind='f' order by 1`);
const oldin = await tarif();
const qosh = (tur) => readFileSync(new URL(`../migrations/${NOM}.${tur}.sql`, import.meta.url), 'utf8');
const mig = oqi(NOM + '.sql');
await db.exec(mig); await db.exec(mig);
ok('migratsiya qo\'llandi va takror qo\'llash xavfsiz');
await db.exec(qosh('rollback'));
assert.deepEqual(await tarif(), oldin);
ok('rollback funksiyalarni aynan avvalgi ta\'rifga qaytaradi');
await db.exec(mig);
for (const x of await q(qosh('acceptance'))) assert.equal(x.ok, true, x.nom);
ok('acceptance');
assert.deepEqual(await ozKorinish(), ozOldin);
ok('o\'z kompaniyasi (bosh pudratchi) ko\'rinishi aynan o\'zgarmagan');

const obyektlar = (actor, komp, ustama = false) => call('t2_zakazchik_obyektlar_v2', actor, komp, null, ustama);
const bugun = async (actor, komp) => (await call('t2_zakazchik_bugun_v1', actor, komp)).obyektlar;
const bor = (ol, res) => call('t2_tomon_ruxsat_bor', ol, 1, res, 'korish', 101);
const MAXFIY = /424242|900000|1008000|777777|1000\.01|666\.66/;

// ───── Qoida 1: subpudratchi ─────
assert.equal(await bor(3, 'f2'), false); assert.equal(await bor(3, 'shartnoma_xulosa'), false); assert.equal(await bor(3, 'tolov_holati'), true);
assert.equal(await bor(2, 'f2'), true); assert.equal(await bor(2, 'shartnoma_xulosa'), true);
ok('1: mavjud f2/shartnoma ruxsati subpudratchi uchun hisobga olinmaydi, buyurtmachiniki o\'z holicha');
let r = await call('t2_tomon_grant_saqla_v1', 11, 1, 2, JSON.stringify([{ resurs: 'f2', amallar: ['korish'], obyekt_id: 101 }]));
assert.equal(r.code, 'SUB_PUL_TAQIQ');
r = await call('t2_tomon_grant_saqla_v1', 11, 1, 2, JSON.stringify([{ resurs: 'aosr', amallar: ['korish'], obyekt_id: 101 }]));
assert.equal(r.ok, true, JSON.stringify(r));
const soni = async () => Number(await V(`select count(*) from t2_tomon_grant where aloqa_id = 2 and resurs in ('f2','shartnoma_xulosa')`));
const g0 = await soni();
await db.exec(`insert into t2_tomon_grant(aloqa_id, beruvchi_kompaniya_id, oluvchi_kompaniya_id, resurs, amallar, shartnoma_id, berdi_actor_id) values (2,1,3,'f2','{korish}',201,11)`);
assert.equal(await soni(), g0);
await assert.rejects(q(`insert into t2_tomon_taqdim(aloqa_id, taqdim_etuvchi_kompaniya_id, qabul_qiluvchi_kompaniya_id, resurs, manba_jadval, manba_id, obyekt_id, nom, snapshot, taqdim_actor_id) values (2,1,3,'f2','t2_akt',302,101,'x','{}',11)`), /SUB_PUL_TAQIQ/);
ok('1: yangi ruxsat rad (boshqarish), avtomatik yo\'lda yozilmaydi, F-2 yuborib bo\'lmaydi; boshqa resurs ishlaydi');

// ───── Qoida 5 + 1: obyekt ko'rinadi, pulsiz ─────
let sv = await obyektlar(31, 3, true);
assert.equal(sv.length, 1); assert.equal(sv[0].obyekt_id, 101); assert.equal(sv[0].shartnoma, null); assert.equal(sv[0].f2, null);
let sb = await bugun(31, 3);
assert.equal(sb.length, 1);
for (const k of ['shartnoma_id', 'shartnoma_summa', 'smeta', 'fakt', 'f2', 'f3', 'tolangan', 'qarz']) assert.equal(sb[0][k], null, k);
assert.ok(!MAXFIY.test(JSON.stringify([sv, sb])));
assert.deepEqual(await obyektlar(91, 9), []); assert.deepEqual(await bugun(91, 9), []);
ok('5: ish topshirilgan subpudratchi obyektni ko\'radi (summasiz); begona hech narsa ko\'rmaydi');
await db.exec(`update t2_tomon_grant set holat = 'bekor' where aloqa_id = 2 and resurs = 'sub_ish'`);
assert.deepEqual(await obyektlar(31, 3), []); assert.deepEqual(await bugun(31, 3), []);
await db.exec(`update t2_tomon_grant set holat = 'faol' where aloqa_id = 2 and resurs = 'sub_ish'`);
ok('5: sub_ish ruxsati bekor qilinsa obyekt yo\'qoladi');

const tolov = (await call('t2_sub_tolov_holati_v1', 31, 3)).aktlar;
const akt = (id) => tolov.find((x) => x.akt_id === id);
assert.equal(Number(akt(1).tolangan), 100); assert.equal(akt(2).tolangan, null); assert.ok(!MAXFIY.test(JSON.stringify(tolov)));
ok('1: to\'lov holati faqat subpudrat shartnomasi bo\'yicha; asosiy shartnoma tanlangan bo\'lsa noma\'lum');

const sg = await call('t2_tomon_grafik_v1', 31, 3, 1, 101);
assert.deepEqual(sg.f2_oylik, []); assert.deepEqual(sg.tolov_oylik, []); assert.equal(sg.razdellar[0].summa, null); assert.equal(sg.paket_smeta, null);
ok('1: subpudratchi grafigida F-2, to\'lov va tannarx summasi yo\'q');

// ───── Qoida 2 va 3: buyurtmachi va texnik nazorat ─────
for (const [actor, komp, kim] of [[21, 2, 'buyurtmachi'], [41, 4, 'texnadzor']]) {
  const [o] = await obyektlar(actor, komp, true);
  assert.deepEqual(o.f2.royxat.map((x) => x.akt_id), [303, 301], kim); assert.equal(o.f2.soni, 2); assert.equal(o.f2.oxirgi_oy, '2026-12-01');
  assert.equal(o.f2.jami, null); assert.ok(o.f2.royxat.every((x) => x.jami === null && !('pryamye' in x.ustama) && x.ustama.podval.vsego != null));
  assert.ok(!('pryamye' in o.f2.ustama_jami)); assert.ok(o.f2.ustama_jami.podval.vsego != null);
  const [b] = await bugun(actor, komp);
  assert.equal(b.f2.soni, 2); assert.equal(Number(b.f2.ustamali), Number(o.f2.ustama_jami.ustamali));
  assert.ok(!JSON.stringify([o, b]).includes('ustamasiz'), kim);
  assert.ok(!/777777|1000\.01|666\.66/.test(JSON.stringify([o, b])), kim);
}
ok('2+3: yuborilmagan akt va ustamasiz summa buyurtmachi/texnadzorga berilmaydi; yuborilgan akt podvali qoladi');
assert.equal((await obyektlar(21, 2))[0].shartnoma.summa_bez_nds, 900000);
ok('buyurtmachi shartnoma summasini avvalgidek ko\'radi');
const zg = await call('t2_tomon_grafik_v1', 21, 2, 1, 101);
assert.deepEqual(zg.f2_oylik, []); assert.equal(zg.razdellar[0].summa, null); assert.ok(!('ustamasiz' in zg.paket_smeta)); assert.equal(zg.tolov_oylik.length, 1);
ok('3: buyurtmachi grafigida F-2 reestri va tannarx yo\'q, o\'z to\'lovlari bor');
const list = await call('t2_tomon_taqdimlar_v1', 21, 2, 'kelgan', null, null, 50);
assert.equal(list.length, 2); assert.ok(list.every((x) => x.summa === null));
const kut = await call('t2_kutilmoqda_v1', 2, 21, 50, 0, null);
const kutF2 = kut.qatorlar.filter((x) => x.manba_jadval === 't2_tomon_taqdim');
assert.equal(kutF2.length, 2); assert.ok(kutF2.every((x) => x.summa === null));
ok('3: taqdimlar va «Mendan nima kutilyapti» da F-2 ustamasiz summasi yo\'q');

// ───── Qoida 4: qator ko'rinishi ─────
for (const [tq, aktId] of [[t1.id, 301], [t3.id, 303]]) {
  const d = await call('t2_tomon_taqdim_tafsilot_v1', 21, 2, tq);
  assert.equal(d.ok, true); assert.equal(d.taqdim.summa, null); assert.ok(!('hujjat_jami' in d.taqdim.snapshot));
  assert.ok(d.qatorlar.every((x) => x.narx === null && x.summa === null));
  const akt_ = await call('_t2_f2_ustamali', 1, null, [aktId]);
  const tiyin = (v) => Math.round(Number(v) * 100);
  assert.equal(d.qatorlar.reduce((s, x) => s + tiyin(x.summa_mijoz), 0), tiyin(akt_.ustamali), 'qatorlar yig\'indisi = akt jami');
  assert.equal(tiyin(d.mijoz_jami.ustamali), tiyin(akt_.ustamali));
  const [o] = await obyektlar(21, 2, true);
  assert.equal(tiyin(o.f2.royxat.find((x) => x.akt_id === aktId).ustama.ustamali), tiyin(akt_.ustamali));
  assert.ok(tiyin(akt_.ustamali) > tiyin(akt_.pryamye), 'ustama bilan');
}
ok('4: qator summalari yig\'indisi buyurtmachi ko\'radigan akt jamiga tiyinigacha teng');
const d3 = await call('t2_tomon_taqdim_tafsilot_v1', 21, 2, t3.id);
const q1 = d3.qatorlar.find((x) => x.qator_id === 1);
assert.deepEqual([q1.smeta_hajm, q1.oldingi_hajm, q1.joriy_hajm, q1.qoldiq_hajm].map(Number), [100, 10, 5, 85]);
assert.equal(q1.izoh_soni, 1); assert.equal(q1.izoh_ochiq, 1);
ok('4: smeta/oldingi (faqat yuborilgan aktlar)/joriy/qoldiq hajm va izohlar soni');
await db.exec(`update t2_tomon_taqdim set holat = 'qaytarilgan' where id = ${t3.id}`);
assert.deepEqual((await obyektlar(21, 2))[0].f2.royxat.map((x) => x.akt_id), [301]);
assert.deepEqual((await call('t2_tomon_taqdim_tafsilot_v1', 21, 2, t3.id)).qatorlar, []);
ok('2: qaytarib olingan F-2 yo\'qoladi');
assert.equal((await call('t2_tomon_taqdim_tafsilot_v1', 91, 9, t1.id)).ok, false);
ok('begona kompaniya tafsilotni ochmaydi');

// ───── Qoida 6: chizma ─────
await db.exec(`
  insert into t2_document_registry(id, kompaniya_id, obyekt_id, original_filename, sha256, canonical_storage_status) values (1,5,101,'a.pdf','abc','stored');
  insert into t2_chizma_toplam(id, kompaniya_id, aloqa_id, obyekt_id, bosqich, marka, varaq, yaratdi_actor_id, operation_id) overriding system value values (1,5,4,101,'RD','AR','1',51,gen_random_uuid());
  insert into t2_chizma_revizya(id, toplam_id, revizya, document_id, yaratdi_actor_id, operation_id) overriding system value values (1,1,0,1,51,gen_random_uuid());`);
const bm = await call('t2_chizma_buyurtmachi_v1', 51, 5, 1);
assert.deepEqual(bm.ishtirokchilar.map(Number), [4, 6]);
for (const fn of ['t2_chizma_chiqar_v1', 't2_chizma_togridan_chiqar_v1']) assert.equal((await call(fn, 51, 5, 1, [4, 5], null)).code, 'ALOQA_OBYEKTDA_EMAS', fn);
assert.equal((await call('t2_chizma_buyurtmachiga_chiqar_v1', 51, 5, 1, [4], null, 5)).code, 'ALOQA_OBYEKTDA_EMAS');
assert.equal(Number(await V(`select count(*) from t2_tomon_taqdim where resurs = 'chizma'`)), 0);
r = await call('t2_chizma_togridan_chiqar_v1', 51, 5, 1, [4, 6], null); assert.equal(r.ok, true, JSON.stringify(r));
ok('6: chizma faqat obyekt ishtirokchilariga; begona aloqa rad etiladi, ishtirokchilarga chiqadi');
console.log(`PASS ${n} guruh`);
await db.close();
