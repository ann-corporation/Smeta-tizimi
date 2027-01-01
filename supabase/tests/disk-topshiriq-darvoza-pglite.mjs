// 20270303210600_t2_disk_topshiriq_darvoza_v1 — kompaniya diski va topshiriqlar ruxsat bo'yicha (sintetik pglite; prodga TEGMAYDI).
// Jadval DDL va funksiyalar HAQIQIY migratsiyalardan (shu migratsiyadan oldingi eng oxirgi ta'rif); chet domen jadvallari stub.
// Har rol uchun OLDIN va KEYIN bir xil savollar beriladi: nima qoldi, nima yopildi. MATRITSA=1 - rol kesimidagi jadvalni chiqaradi.
// Ishga tushirish: PGLITE_DIR=<...>/node_modules/@electric-sql/pglite node supabase/tests/disk-topshiriq-darvoza-pglite.mjs
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { MIG_DIR, songiTarif, jadvalDDL, faylIboralari } from './lib/migratsiya-yuklash.mjs';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const M = '20270303210600_t2_disk_topshiriq_darvoza_v1', G = { gacha: M };
const fayl = (s) => readFileSync(MIG_DIR + M + s, 'utf8');
const q = async (t, p = []) => (await db.query(t, p)).rows;
const v = async (t, p = []) => Object.values((await q(t, p))[0])[0];
const fn = (nom, ...a) => v(`select public.${nom}(${a.map((_, i) => '$' + (i + 1)).join(',')})`, a);
const sha = (n) => String(n).padStart(64, '0');
let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };

// ───── sxema ─────
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table public.t2_kompaniya(id bigint primary key, nom text, faol boolean default true, turi text default 'tashkilot');
  create table public.t2_foydalanuvchi(id bigint primary key, login text, ism text, username text, holat text default 'faol');
  create table public.t2_azolik(id bigint primary key, kompaniya_id bigint, foydalanuvchi_id bigint, rol text, holat text default 'faol');
  create table public.t2_azolik_ruxsat_qoshimcha(azolik_id bigint, ruxsat text, berilgan boolean not null default true);
  create table public.t2_loyiha(id bigint primary key, nom text, kompaniya_id bigint);
  create table public.t2_obyekt(id bigint primary key, nom text, kompaniya_id bigint, loyiha_id bigint, holat text default 'faol');
  create table public.t2_obyekt_foydalanuvchi_ruxsat(id bigserial primary key, obyekt_id bigint, foydalanuvchi_id bigint, holat text default 'faol');
  create table public.t2_tomon_aloqa(id bigint primary key, taklif_kompaniya_id bigint, qabul_kompaniya_id bigint, taklif_rol text, qabul_rol text, turi text, holat text default 'faol');
  create table public.t2_token_sozlama(id int primary key, disk_bepul_kompaniya_bayt bigint default 1073741824, disk_bepul_shaxsiy_bayt bigint default 209715200);
  insert into public.t2_token_sozlama(id) values (1);
  create table public.t2_document_registry(id bigint primary key, kompaniya_id bigint, loyiha_id bigint, obyekt_id bigint, document_type text, original_filename text, revision text, revision_seq int default 1, mime_type text, size_bytes bigint default 10,
    expected_size_bytes bigint, sha256 text, sha256_verified boolean default true, r2_bucket text default 'canonical', r2_key text, blob_key text, canonical_storage_status text default 'stored', status text default 'active', versiya int default 1, created_by text, actor_id bigint,
    source_slot_key text, reserved_at timestamptz, finalized_at timestamptz default now(), created_at timestamptz default now(), updated_at timestamptz default now(), sheets_sync_status text, sheets_entity_id text, sheets_last_sync_at timestamptz);
  create table public.t2_nashr(id bigint primary key, kompaniya_id bigint, turi text, hujjat_id bigint);
  create table public.t2_nashr_manba(id bigint primary key, nashr_id bigint, manba_jadval text, manba_id bigint);
  create table public.t2_forma3(id bigint primary key, kompaniya_id bigint, shartnoma_id bigint);
  create table public.t2_shartnoma(id bigint primary key, kompaniya_id bigint, raqam text, nom text);
  create table public.t2_shartnoma_bog(shartnoma_id bigint, obyekt_id bigint, holat text default 'faol');
  create table public.t2_fayl_joy(document_id bigint primary key, kompaniya_id bigint, papka_id bigint, nom text, savatda timestamptz, yangiladi bigint, yangilandi timestamptz);
  create table public.t2_outbox(id bigint generated always as identity primary key, kompaniya_id bigint, mavzu text, entity_jadval text, entity_id bigint, foydalanuvchi_idlar bigint[], payload jsonb, actor_id bigint, operation_id uuid);
  create table public.t2_bildirishnoma(id bigint generated always as identity primary key, foydalanuvchi_id bigint, kompaniya_id bigint, outbox_id bigint, oqildi timestamptz);
  create table public.t2_hujjat_zanjir(id bigint, kompaniya_id bigint, obyekt_id bigint, sarlavha text, holat text, yaratildi timestamptz);
  create table public.t2_hujjat_zanjir_qadam(id bigint, zanjir_id bigint, kompaniya_id bigint, holat text, muddat date);
  create table public.t2_tomon_taqdim(id bigint, taqdim_etuvchi_kompaniya_id bigint, qabul_qiluvchi_kompaniya_id bigint, obyekt_id bigint, resurs text, nom text, summa numeric, holat text, taqdim_vaqti timestamptz, qaror_vaqti timestamptz, yangilandi timestamptz);
  create table public.t2_tomon_murojaat(id bigint, beruvchi_kompaniya_id bigint, ijrochi_kompaniya_id bigint, obyekt_id bigint, sarlavha text, muddat date, holat text, yaratildi timestamptz);
  create table public.t2_xat(id bigint, kompaniya_id bigint, qabul_kompaniya_id bigint, obyekt_id bigint, mavzu text, javob_muddati date, holat text, yaratildi timestamptz);
  create table public.t2_izoh(id bigint, kompaniya_id bigint, egasi_kompaniya_id bigint, aloqa_id bigint, matn text, holat text, yaratildi timestamptz);
  create function public.t2_audit_yoz(bigint, text, text, bigint, text, text, text) returns void language sql as 'select';
  -- Kvota va trafik bu testning mavzusi emas (STUB).
  create function public._t2_hm_kvota_v1(bigint, bigint) returns jsonb language sql stable as $$ select '{"ishlatilgan":0,"limit":1000000000,"chegara":1000000000}'::jsonb $$;
  create function public._t2_hm_trafik_v1(bigint, bigint, bigint, bigint) returns void language sql as 'select';
  create function public._t2_tomon_qarshi(a public.t2_tomon_aloqa, k bigint) returns bigint language sql stable as $$ select case when a.taklif_kompaniya_id = k then a.qabul_kompaniya_id else a.taklif_kompaniya_id end $$;
  create function public._t2_tomon_hodisa_yoz(bigint, bigint, bigint, bigint, text, text, jsonb) returns void language sql as 'select';
  create function public._t2_tomon_sub_mi(bigint, bigint) returns boolean language sql stable as 'select false';
  create function public._t2_tomon_mijoz_mi(bigint, bigint) returns boolean language sql stable as 'select false';
  create function public._t2_tomon_navbat_v1(bigint, k bigint, bigint) returns jsonb language sql stable as $$ select jsonb_build_object('kutilmoqda_kompaniya_id', k, 'amal', 'yakuniy') $$;
  create table public.t2_tomon_vakolat(id bigint, aloqa_id bigint, beruvchi_kompaniya_id bigint, vakil_kompaniya_id bigint, obyekt_id bigint, resurslar text[], holat text);
  create table public.t2_tomon_tolov(id bigint, obyekt_id bigint, hujjat_raqam text, summa numeric, yaratildi timestamptz, sana date, tolovchi_kompaniya_id bigint, oluvchi_kompaniya_id bigint, holat text);
`);
const JADVAL = (x) => /^(create table|alter table|create (unique )?index)/i.test(x);
const jadval = async (nom) => { for (const { sql } of jadvalDDL(nom, G)) await db.exec(sql); };
await jadval('t2_fayl_papka');
await db.exec('alter table public.t2_fayl_papka alter column kompaniya_id drop not null');
for (const s of faylIboralari('20270113200000_t2_disk_daraxt_a1_v1.sql', (x) => JADVAL(x) && /t2_fayl_papka/.test(x))) await db.exec(s).catch(() => {});
for (const t of ['t2_hm_fayl', 't2_hm_versiya', 't2_hm_ulashish', 't2_hm_izoh', 't2_hm_faoliyat', 't2_hm_sozlama', 't2_hm_matn', 't2_hm_taqdim', 't2_hm_taqdim_el', 't2_kompaniya_bolim', 't2_kompaniya_bolim_azo', 't2_topshiriq', 't2_topshiriq_otish']) await jadval(t);
const TANA = [['t2_hm_royxat_v1', 4], ['t2_hm_qidir_v1', 4], ['t2_hm_faoliyat_v1', 4], ['t2_hm_tizim_hujjat_v1', 3], ['t2_disk_yetim_royxat_v1', 3], ['t2_hm_yuklash_reserve_v1', 9], ['t2_hm_taqdim_yarat_v1', 6], ['t2_disk_tizim_yoz_v1', 8],
  ['t2_document_canonical_get_v1', 2], ['t2_document_registry_v1', 5], ['t2_boss_documents_v1', 7], ['t2_fayl_explorer_v1', 2], ['t2_fayl_amal_v1', 7], ['t2_topshiriqlar_v1', 7], ['t2_topshiriqlar_bolim_v1', 9], ['t2_ochiq_savollar_v1', 4], ['t2_topshiriq_otish_v1', 8], ['_t2_hm_daraja_v1', 5]];
const YORDAM = [['t2_permission_catalog_v2', 0], ['t2_role_permissions_v2', 1], ['t2_platforma_superadmin', 1], ['t2_azolik_permissions_v2', 1], ['t2_permission_allowed_v2', 3], ['t2_require_permission_v2', 3], ['t2_actor_kompaniya_azo_tekshir', 2], ['_t2_obyekt_doira_ok', 3], ['_t2_tomon_rol_ok', 2], ['_t2_tomon_pul_korinadi', 2],
  ['_t2_hm_fayl_daraja_v1', 2], ['_t2_hm_log_v1', 6], ['_t2_hm_nom_v1', 1], ['_t2_hm_bildir_v1', 6], ['_t2_hm_pinli_fayl_v1', 1], ['_t2_hm_pinli_versiya_v1', 1], ['_t2_hm_taqdim_rol_v1', 3], ['_t2_hm_taqdim_yig_v1', 2], ['t2_hm_yuklash_tasdiq_v1', 2], ['t2_hm_yuklab_v1', 3], ['t2_hm_versiyalar_v1', 2],
  ['t2_hm_fayl_amal_v1', 6], ['t2_hm_papka_amal_v1', 6], ['t2_hm_izoh_v1', 4], ['t2_hm_ulash_v1', 11], ['t2_hm_bosh_ol_v1', 3], ['t2_hm_registry_joy_v1', 2], ['t2_hm_matn_yoz_v1', 5], ['t2_hm_tozala_ol_v1', 3],
  ['_t2_disk_yetim_papka_v1', 1], ['_t2_disk_shartnoma_v1', 2], ['_t2_disk_tur_nom_v1', 1], ['_t2_disk_papka_v1', 5], ['_t2_disk_yol_v1', 8], ['_t2_disk_oy_v1', 1], ['_t2_disk_raqam_v1', 1], ['_t2_disk_kalit_v1', 7], ['_t2_disk_vaqtincha_kalit_v1', 5], ['_t2_disk_f2_akt_v1', 4], ['_t2_disk_f3_v1', 3], ['_t2_disk_manba_v1', 2], ['_t2_disk_nom_v1', 3], ['_t2_disk_tizim_yoz_ich_v1', 8],
  ['_t2_topshiriq_hodisa', 6], ['_t2_topshiriq_doira', 3], ['t2_topshiriq_ber_v1', 13], ['t2_topshiriq_bolimga_ber_v1', 10], ['t2_topshiriq_belgi_v1', 8]];
await db.exec('set check_function_bodies = off');
for (const [f, a] of [...YORDAM, ...TANA]) {
  await db.exec(songiTarif(f, a, G).sql);
  await db.exec(`do $x$ declare o oid; begin for o in select oid from pg_proc where proname = '${f}' and pronamespace = 'public'::regnamespace loop execute 'revoke all on function ' || o::regprocedure || ' from public'; execute 'grant execute on function ' || o::regprocedure || ' to service_role'; end loop; end $x$`);
}
// Navbat: 20270219130000 tanasi 20270227100000 da _t2_kutilmoqda_asos deb qayta nomlangan, 20270303210000 kassir o'ramini qo'ygan.
await db.exec(songiTarif('t2_kutilmoqda_v1', 5, { gacha: '20270227100000' }).sql);
await db.exec('alter function public.t2_kutilmoqda_v1(bigint, bigint, integer, integer, bigint) rename to _t2_kutilmoqda_asos; revoke all on function public._t2_kutilmoqda_asos(bigint, bigint, integer, integer, bigint) from public');
await db.exec(songiTarif('t2_kutilmoqda_v1', 5, G).sql);
await db.exec('set check_function_bodies = on');

// ───── odamlar: har rol bitta a'zo; 2-kompaniya begona ─────
const ROLLAR = ['boss', 'admin', 'superadmin', 'rahbar', 'pto', 'prorab', 'usta', 'brigadir', 'omborchi', 'bugalter', 'kadr', 'taminotchi', 'haydovchi', 'mexanik', 'inspektor', 'loyihachi', 'laborant', 'sifat', 'mehnat_muhofaza', 'dispetcher', 'qorovul', 'ishchi',
  'bosh_muhandis', 'smetachi', 'kassir', 'geodezist', 'yurist', 'tender', 'ekspert', 'sotuvchi', 'buyurtmachi', 'pudratchi', 'kuzatuvchi'];
const K = Object.fromEntries(ROLLAR.map((r, i) => [r, i + 1])); const BEGONA = 90, BEGONA_USTA = 91, EGA = 99;
await db.exec(`insert into public.t2_kompaniya(id, nom) values (1,'Sinov A'),(2,'Sinov B');
  insert into public.t2_foydalanuvchi(id, login, ism) values ${[...Object.entries(K).map(([r, i]) => `(${i},'u_${r}','${r}')`), "(90,'begona','begona')", "(91,'begona2','begona2')", "(99,'ega','ega')"].join(',')};
  insert into public.t2_azolik(id, kompaniya_id, foydalanuvchi_id, rol) values ${Object.entries(K).map(([r, i]) => `(${i},1,${i},'${r}')`).join(',')}, (90,2,90,'boss'), (91,2,91,'usta'), (99,1,99,'boss');
  insert into public.t2_loyiha values (1,'Loyiha',1); insert into public.t2_obyekt(id, nom, kompaniya_id, loyiha_id) values (101,'Obyekt',1,1);
  insert into public.t2_obyekt_foydalanuvchi_ruxsat(obyekt_id, foydalanuvchi_id) values (101,${K.usta}),(101,${K.brigadir}),(101,${K.haydovchi}),(101,${K.inspektor}),(101,${K.qorovul}),(101,${K.ishchi});
  insert into public.t2_tomon_aloqa(id, taklif_kompaniya_id, qabul_kompaniya_id, turi) values (1,1,2,'subpudrat')`);

// ───── disk mazmuni ─────
const reg = (id, tur, nom, ob = null) => db.query(`insert into public.t2_document_registry(id, kompaniya_id, loyiha_id, obyekt_id, document_type, original_filename, revision, mime_type, sha256, r2_key, actor_id) values ($1,1,$2,$3,$4,$5,'2026-10','application/x',$6,$7,99)`, [id, ob ? 1 : null, ob, tur, nom, sha(id), 'docs/1/' + id]);
await reg(1, 'aosr', 'aosr_1.xlsx', 101); await reg(2, 'kompaniya_ish_haqi', 'ВЕДОМОСТЬ_ЗП_2026-10.xlsx'); await reg(3, 'kompaniya_kassa_order', 'Sinov_ПКО_2026_5.xlsx');
await reg(4, 'kompaniya_bux_hisobot', 'Sinov_ФОРМА_1_БАЛАНС_2026.xlsx'); await reg(5, 'kompaniya_rahbar_panel', 'Panel_rukovoditelya_A_20261001.xlsx');
await reg(6, 'nashr', 'ВЕДОМОСТЬ_ЗП_2026-10.xlsx'); await reg(7, 'nashr', 'Karimov_ПРИКАЗ_О_ПРИЁМЕ_2026-10-01.xlsx'); await reg(8, 'nashr', 'Karimov_ТРУДОВОЙ_ДОГОВОР_2026.xlsx'); await reg(9, 'nashr', 'Obyekt_АОСР_1.xlsx'); await reg(10, 'nashr', 'kadr-nomsiz.xlsx');
// Smeta, F-2, shartnoma va yuk xati: fayl nomi ko'rinishi mumkin, qiymatini faqat ruxsati bor odam ochadi
const QIYMATLI = ['smeta', 'narx_dalil', 'f2', 'nakopitelniy', 'faktura', 'shartnoma', 'nakladnoy'];
for (const [i, t] of QIYMATLI.entries()) await reg(11 + i, t, `Sinov_${t}.xlsx`, 101);
await db.exec(`insert into public.t2_nashr values (1,1,'hujjat',6),(2,1,'kadr_hujjati',7),(3,1,'kadr_hujjati',8),(4,1,'aosr',9),(5,1,'kadr_hujjati',10);
  insert into public.t2_nashr_manba values (1,2,'hr_qabul',1),(2,3,'hr_shartnoma',1),(3,5,'hr_shartnoma',2)`);
for (let i = 1; i <= 10 + QIYMATLI.length; i++) assert.equal((await fn('t2_disk_tizim_yoz_v1', EGA, 1, i, null, null, null, null, null)).ok, true, 'tizim hujjati ' + i);
const F = Object.fromEntries((await q('select v.registry_id r, v.fayl_id f, f.papka_id p from public.t2_hm_versiya v join public.t2_hm_fayl f on f.id = v.fayl_id')).map((x) => [x.r, { f: Number(x.f), p: Number(x.p) }]));
const KOMP = Number(await v(`select id from public.t2_fayl_papka where tizim_kalit = 'kompaniya'`)); const HAQI = Number(await v(`select id from public.t2_fayl_papka where tizim_kalit = 'kompaniya/tur:kompaniya_ish_haqi'`));
let sn = 1000;
const yukla = async (a, nom, papka = null, k = 1) => {
  const r = await fn('t2_hm_yuklash_reserve_v1', a, k, papka, nom, 'application/pdf', 10, sha(++sn), randomUUID(), null);
  if (r.ok) assert.equal((await fn('t2_hm_yuklash_tasdiq_v1', a, r.versiya_id)).ok, true);
  return r;
};
const PAPKA = (await fn('t2_hm_papka_amal_v1', EGA, 1, 'yarat', null, 'Umumiy hujjatlar', null)).papka_id;
const UMUMIY = (await yukla(EGA, 'umumiy.pdf', PAPKA)).fayl_id, SAVATDA = (await yukla(EGA, 'eski.pdf')).fayl_id; await fn('t2_hm_fayl_amal_v1', EGA, SAVATDA, 'savat', null, null, null);

// ───── topshiriqlar ─────
await db.exec(`insert into public.t2_kompaniya_bolim(kompaniya_id, nom) values (1,'Ombor bo''limi'); insert into public.t2_kompaniya_bolim_azo(bolim_id, azolik_id, kompaniya_id) values (1,${K.omborchi},1),(1,${K.usta},1)`);
const ber = async (kim, sarlavha, ijrochi = null, k = 1, aloqa = null, bk = 1) => (await fn('t2_topshiriq_ber_v1', kim, bk, randomUUID(), 'ish', k, ijrochi, aloqa, null, sarlavha, null, null, null, null)).id;
const T = { pto: await ber(EGA, 'PTO ishi', K.pto), umumiy: await ber(EGA, 'Manzilsiz'), bugalter: await ber(EGA, 'Buxgalter ishi', K.bugalter) };
T.bolim = (await fn('t2_topshiriq_bolimga_ber_v1', EGA, 1, randomUUID(), 'ish', null, null, 'Ombor ishi', null, null, 1)).id;
T.savol = await ber(EGA, 'Savol: kim javob beradi'); assert.equal((await fn('t2_topshiriq_belgi_v1', EGA, 1, randomUUID(), T.savol, 1, true, K.kadr, null)).ok, true);
T.tashqi = await ber(EGA, 'Subga ish', null, 2, 1); T.begona = await ber(BEGONA, 'Bizga kelgan ish', null, 1, 1, 2);

// ───── bir xil savollar: OLDIN va KEYIN ─────
const kod = async (p) => { try { const r = await p(); return r === null ? null : r.ok === false ? r.code : 'ok'; } catch (e) { return /42501|PERMISSION_DENIED|faol a.zosi emas/.test(String(e.message) + e.code) ? 'RAD' : 'XATO ' + e.message; } };
const orqaga = async (p) => { await db.exec('begin'); try { return await p(); } finally { await db.exec('rollback'); } };
const nomlar = (r, k = 'fayllar') => (r.ok ? r[k].map((x) => x.nom).sort() : r.code);
const rad = (e) => { if (!/faol a.zosi emas|PERMISSION_DENIED/.test(e.message)) throw e; return 'RAD'; };
const sar = (r) => (r.ok ? r.qatorlar.map((x) => x.sarlavha).sort() : r.code);
async function surat(a, k = 1) {
  const s = {};
  s.daraja = await fn('_t2_hm_daraja_v1', a, k, null, null, null);
  s.papkada = nomlar(await fn('t2_hm_royxat_v1', a, k, PAPKA, false)); s.savat = nomlar(await fn('t2_hm_royxat_v1', a, k, null, true));
  s.haqiPapka = await kod(() => fn('t2_hm_royxat_v1', a, k, HAQI, false));
  s.kompPapkalar = nomlar(await fn('t2_hm_royxat_v1', a, k, KOMP, false), 'papkalar');
  s.qidirHaqi = nomlar(await fn('t2_hm_qidir_v1', a, k, 'ВЕДОМОСТЬ', null), 'royxat');
  const j = await fn('t2_hm_faoliyat_v1', a, k, null, 200); s.jurnalHaqi = j.ok ? j.royxat.some((x) => /ВЕДОМОСТЬ_ЗП/.test(x.tafsilot)) : j.code;
  s.tizim = nomlar(await fn('t2_hm_tizim_hujjat_v1', a, k, 200), 'royxat');
  s.markaz = await fn('t2_document_registry_v1', a, k, null, null, 500).then((r) => r.documents.length, rad);
  for (const [nom, i] of [['aosr', 1], ['haqi', 2], ['kassa', 3], ['balans', 4], ['panel', 5], ['nashrHaqi', 6], ['nashrBuyruq', 7], ['nashrShartnoma', 8], ['nashrAosr', 9], ['nashrNomsiz', 10], ...QIYMATLI.map((t, i) => [t, 11 + i])]) {
    s['ol_' + nom] = await kod(() => fn('t2_hm_yuklab_v1', a, F[i].f, null)); s['kanon_' + nom] = await kod(() => fn('t2_document_canonical_get_v1', a, i));
  }
  s.ol_umumiy = await kod(() => fn('t2_hm_yuklab_v1', a, UMUMIY, null));
  s.savatga = await orqaga(() => kod(() => fn('t2_hm_fayl_amal_v1', a, UMUMIY, 'savat', null, null, null))); s.tizimSavat = await orqaga(() => kod(() => fn('t2_hm_fayl_amal_v1', a, F[1].f, 'savat', null, null, null)));
  s.papkaYarat = await orqaga(() => kod(() => fn('t2_hm_papka_amal_v1', a, k, 'yarat', null, 'Yangi', null))); s.papkaNomla = await orqaga(() => kod(() => fn('t2_hm_papka_amal_v1', a, k, 'nomla', PAPKA, 'Boshqa', null)));
  s.yukla = await orqaga(() => kod(() => yukla(a, 'yangi ' + a + '.pdf', PAPKA, k))); s.ustiga = await orqaga(() => kod(() => yukla(a, 'umumiy.pdf', PAPKA, k)));
  s.oziniSavat = await orqaga(async () => { const r = await yukla(a, 'ozim.pdf', PAPKA, k); return r.ok ? kod(() => fn('t2_hm_fayl_amal_v1', a, r.fayl_id, 'savat', null, null, null)) : r.code; });
  s.izoh = await orqaga(() => kod(() => fn('t2_hm_izoh_v1', a, UMUMIY, 'izoh', '{}'))); s.ulash = await orqaga(() => kod(() => fn('t2_hm_ulash_v1', a, 'bering', 'fayl', UMUMIY, 'foydalanuvchi', EGA === a ? 1 : EGA, null, 'korish', null, null, null)));
  s.bosh = await kod(() => fn('t2_hm_bosh_ol_v1', a, k, 'savat'));
  s.menga = await fn('t2_topshiriqlar_v1', a, k, 'menga', null, null, 100, null).then(sar, rad); s.mendan = await fn('t2_topshiriqlar_v1', a, k, 'mendan', null, null, 100, null).then(sar, rad);
  s.bmenga = await fn('t2_topshiriqlar_bolim_v1', a, k, 'menga', null, null, null, false, 100, null).then(sar, rad); s.bmendan = await fn('t2_topshiriqlar_bolim_v1', a, k, 'mendan', null, null, null, false, 100, null).then(sar, rad);
  s.savollar = await fn('t2_ochiq_savollar_v1', a, k, null, 100).then(sar, rad);
  s.navbat = await fn('t2_kutilmoqda_v1', k, a, 100, 0, null).then((r) => r.qatorlar.map((x) => x.sarlavha).sort(), rad);
  const otish = (t, h) => orqaga(() => kod(() => fn('t2_topshiriq_otish_v1', a, k, randomUUID(), T[t], t === 'savol' ? 2 : 1, h, null, null)));
  for (const t of ['pto', 'bugalter', 'bolim', 'umumiy', 'begona']) s['qabul_' + t] = await otish(t, 'qabul_qilindi');
  s.bekor = await otish('pto', 'bekor');
  return s;
}
const hammasi = async () => { const o = {}; for (const r of ROLLAR) o[r] = await surat(K[r]); o.begona = await surat(BEGONA); return o; };
const tana = async () => Object.fromEntries(await Promise.all([...TANA.map(([f]) => f), '_t2_kutilmoqda_asos', 't2_kutilmoqda_v1'].map(async (f) => [f, await v(`select string_agg(pg_get_functiondef(oid) || coalesce(proacl::text, ''), '|' order by oid) from pg_proc where proname = $1 and pronamespace = 'public'::regnamespace`, [f])])));
const proc = async () => (await q(`select oid::regprocedure::text x from pg_proc where pronamespace = 'public'::regnamespace order by 1`)).map((x) => x.x);
const OLD = await hammasi(), OLDT = await tana(), OLDP = await proc();
assert.deepEqual([OLD.kassir.daraja, OLD.kassir.savatga, OLD.qorovul.qidirHaqi.length > 0, OLD.kassir.ol_haqi, OLD.omborchi.kanon_haqi, OLD.kassir.qabul_pto, OLD.ishchi.mendan.length > 3, OLD.kadr.navbat.includes('PTO ishi')], [3, 'ok', true, 'ok', 'ok', 'ok', true, true]);
ok('topilma takrorlandi: kassir F-2 papkasini tahrirlaydi, qorovul ish haqi nomini ko\'radi, kassir PTO topshirig\'ini qabul qiladi');

await db.exec(fayl('.sql'));
const T1 = await tana(); await db.exec(fayl('.sql')); assert.deepEqual(await tana(), T1, 'qayta qo\'llash o\'zgartirmaydi');
await db.exec(fayl('.acceptance.sql'));
const NEW = await hammasi();
if (process.env.MATRITSA) for (const r of [...ROLLAR, 'begona']) { const f = Object.keys(NEW[r]).filter((x) => JSON.stringify(NEW[r][x]) !== JSON.stringify(OLD[r][x])); console.log(`\n## ${r}`); for (const x of f) console.log(`${x}: ${JSON.stringify(OLD[r][x])} -> ${JSON.stringify(NEW[r][x])}`); }

// ───── rol jadvali: disk ─────
const RAHBARIYAT = ['boss', 'admin', 'superadmin', 'rahbar'];
const YOZUVCHI = ['pto', 'prorab', 'loyihachi', 'laborant', 'mehnat_muhofaza', 'bosh_muhandis', 'smetachi', 'yurist', 'ekspert'];
const ICHKI = ['usta', 'brigadir', 'omborchi', 'bugalter', 'kadr', 'taminotchi', 'mexanik', 'inspektor', 'sifat', 'dispetcher', 'tender'];
const TASHQI = ['buyurtmachi', 'pudratchi', 'kuzatuvchi'];
const HUJJATSIZ = ['haydovchi', 'qorovul', 'ishchi', 'kassir', 'geodezist', 'sotuvchi'];
assert.deepEqual([...RAHBARIYAT, ...YOZUVCHI, ...ICHKI, ...TASHQI, ...HUJJATSIZ].sort(), [...ROLLAR].sort(), 'har rol jadvalda');
for (const r of RAHBARIYAT) assert.deepEqual(NEW[r], OLD[r], 'rahbariyat aynan avvalgidek: ' + r);
const DISK = ['savatga', 'tizimSavat', 'papkaYarat', 'papkaNomla', 'yukla', 'ustiga', 'oziniSavat', 'izoh', 'ulash', 'bosh', 'ol_aosr'];
const kut = (royxat, daraja, javob) => { for (const r of royxat) { assert.equal(NEW[r].daraja, daraja, r); assert.deepEqual(Object.fromEntries(DISK.map((x) => [x, NEW[r][x]])), Object.fromEntries(DISK.map((x, i) => [x, javob[i]])), r); } };
const Y = 'RUXSAT_YOQ';
kut(YOZUVCHI, 3, ['ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok', Y, Y, 'ok']);
for (const r of YOZUVCHI) assert.deepEqual([NEW[r].papkada, NEW[r].savat], [OLD[r].papkada, OLD[r].savat], r);
kut(ICHKI, 1, [Y, Y, Y, Y, 'ok', 'NOM_BAND', 'ok', Y, Y, Y, 'ok']);
kut(TASHQI, 1, [Y, Y, Y, Y, Y, Y, Y, Y, Y, Y, 'ok']);
kut([...HUJJATSIZ, 'begona'], 0, DISK.map(() => Y));
// Qo'lda qo'yilgan faylning turi yozilmagan: uni hujjat yozadigan yoki f2.read lavozim ko'radi, qolgan ichki xodimga faqat o'ziniki va ulashilgani.
const TURSIZ_OCHIQ = [...RAHBARIYAT, ...YOZUVCHI, ...TASHQI, 'bugalter'];
for (const r of [...ICHKI, ...TASHQI]) assert.deepEqual([NEW[r].papkada, NEW[r].savat], [TURSIZ_OCHIQ.includes(r) ? ['umumiy.pdf'] : [], []], 'savatda boshqaning fayli yo\'q: ' + r);
for (const r of ROLLAR) assert.equal(NEW[r].ol_umumiy, TURSIZ_OCHIQ.includes(r) ? 'ok' : Y, 'turi yozilmagan fayl: ' + r);
for (const r of ['usta', 'brigadir', 'mexanik', 'omborchi']) assert.equal(OLD[r].ol_umumiy, 'ok', 'eski: ' + r);
for (const r of [...HUJJATSIZ, 'begona']) for (const x of ['papkada', 'savat', 'haqiPapka', 'kompPapkalar', 'qidirHaqi', 'jurnalHaqi', 'tizim']) assert.equal(NEW[r][x], Y, `${r} ${x}: bo'sh ro'yxat emas, aniq rad`);
ok(`disk: ${YOZUVCHI.length} yozuvchi, ${ICHKI.length} ichki (faqat o'z fayli), ${TASHQI.length} tashqi, ${HUJJATSIZ.length} hujjatsiz rol; boshqa kompaniya yopiq`);

// ───── rol jadvali: maxfiy hujjatlar (Disk + kanonik eshik + ro'yxat + qidiruv + jurnal) ─────
const KORADI = { haqi: ['bugalter'], nashrHaqi: ['bugalter'], kassa: ['bugalter', 'buyurtmachi'], balans: ['bugalter', 'buyurtmachi'], panel: ['bugalter', 'buyurtmachi'], nashrBuyruq: ['bugalter', 'pto', 'prorab', 'kadr'], nashrShartnoma: ['bugalter', 'kadr'], nashrNomsiz: ['bugalter', 'kadr'] };
for (const r of ROLLAR) for (const [x, kim] of Object.entries(KORADI)) {
  const ochiq = RAHBARIYAT.includes(r) || kim.includes(r);
  assert.equal(NEW[r]['ol_' + x], ochiq ? 'ok' : Y, `Disk ${x}: ${r}`);
  assert.equal(NEW[r]['kanon_' + x], ochiq || (x === 'kassa' && r === 'kassir') ? 'ok' : 'DOCUMENT_FORBIDDEN', `hujjat-ol ${x}: ${r}`);
}
for (const r of [...YOZUVCHI, ...ICHKI, ...TASHQI].filter((x) => x !== 'bugalter')) {
  assert.deepEqual([NEW[r].qidirHaqi, NEW[r].jurnalHaqi, NEW[r].haqiPapka], [[], false, Y], 'ish haqi izi qolmaydi: ' + r);
  assert.ok(!JSON.stringify([NEW[r].tizim, NEW[r].kompPapkalar]).match(/ВЕДОМОСТЬ_ЗП|Ish haqi/), r);
}
for (const r of ['usta', 'kassir', 'pto', 'kadr']) for (const [f, a] of [['t2_boss_documents_v1', [1, K[r], null, null, false, null, 100]], ['t2_fayl_explorer_v1', [K[r], 1]], ['t2_document_registry_v1', [K[r], 1, null, null, 500]]])
  assert.ok(!JSON.stringify(await fn(f, ...a)).includes('ВЕДОМОСТЬ_ЗП'), `${f} ${r}`);
assert.ok(JSON.stringify(await fn('t2_fayl_explorer_v1', K.bugalter, 1)).includes('ВЕДОМОСТЬ_ЗП'));
assert.equal((await fn('t2_fayl_amal_v1', K.pto, 1, 'savat', 2, null, null, null)).code, Y); assert.equal((await fn('t2_document_canonical_get_v1', K.pto, 2)).message, 'Bu hujjatni ko‘rish uchun ruxsatingiz yo‘q.');
// Kutilgan ro'yxat rol ruxsatidan emas, qo'lda yozilgan: usta, brigadir, mexanik, omborchi, laborant pul bor faylni ochmaydi; ish uchun kerak rollar yo'qotmaydi.
const SM = ['pto', 'prorab', 'bosh_muhandis', 'smetachi', 'bugalter', 'buyurtmachi', 'pudratchi', 'kuzatuvchi', 'tender', 'ekspert'], F2KIM = ['pto', 'prorab', 'bosh_muhandis', 'smetachi', 'bugalter', 'buyurtmachi', 'pudratchi', 'kuzatuvchi'];
const QKORADI = { smeta: SM, narx_dalil: SM, f2: F2KIM, nakopitelniy: F2KIM, faktura: F2KIM, shartnoma: [...F2KIM, 'yurist', 'tender', 'ekspert'], nakladnoy: ['pto', 'prorab', 'bosh_muhandis', 'smetachi', 'bugalter', 'buyurtmachi', 'pudratchi', 'tender', 'ekspert', 'omborchi', 'taminotchi'] };
if (process.env.QIYMAT) for (const t of QIYMATLI) console.log(t, ROLLAR.filter((r) => NEW[r]['ol_' + t] === 'ok').join(' '), '| OLDIN', ROLLAR.filter((r) => OLD[r]['ol_' + t] === 'ok').length);
for (const [t, kim] of Object.entries(QKORADI)) for (const r of ROLLAR) {
  const ochiq = RAHBARIYAT.includes(r) || kim.includes(r);
  assert.equal(NEW[r]['ol_' + t], ochiq ? 'ok' : Y, `Disk ${t}: ${r}`); // sotuvchi: shartnoma turini baza ochadi (project.read), lekin document.read yo'q - /api/hujjat-ol shlyuzi yopadi
  assert.equal(NEW[r]['kanon_' + t], ochiq || (t === 'shartnoma' && r === 'sotuvchi') ? 'ok' : 'DOCUMENT_FORBIDDEN', `hujjat-ol ${t}: ${r}`);
}
for (const r of ['usta', 'brigadir', 'mexanik', 'omborchi', 'laborant']) for (const t of ['smeta', 'f2', 'nakopitelniy']) assert.equal(OLD[r]['ol_' + t], 'ok', `eski: ${r} ${t} faylini ochardi`);
// Katalogga keyin qo'shilgan uch tur (texnologik karta, nuqsonlar vedomosti, TO grafigi) o'z migratsiyasi bilan keladi: u ham prodda 210600 dan keyin yuradi.
await db.exec(readFileSync(MIG_DIR + '20270303210995_t2_fayl_tur_texnika_v1.sql', 'utf8'));
// ───── HAR TUR: hujjat katalogidagi hamma tur, eski yuklash turlari, prodda uchragan va noma'lum turlar. Kutilma toifadan olinadi, SQL ro'yxatidan emas ─────
{
  const L = (f) => readFileSync(new URL('../../frontend/src/lib/' + f, import.meta.url), 'utf8');
  const KAT = [...L('hujjat-katalog/turlar.ts').matchAll(/^\s*y\('([a-z0-9_]+)', '([a-z_]+)'/gm)].map((m) => [m[1], m[2]]); assert.ok(KAT.length > 200, 'katalog o\'qildi: ' + KAT.length);
  const PULLI_ISTISNO = new Set(['smeta', 'smeta_lrv', 'smeta_res', 'smeta_lokal', 'smeta_obyekt', 'smeta_yigma', 'smeta_ekspertiza', 'resurs_vedomost', 'lrv_sverka', 'narx_asoslash', 'narx_protokol', 'kommersiya_taklifi', 'loyiha_smeta_fakt',
    'smeta_dava', 'obosnovanie', 'ozgarish_dalili', 'studio_hujjat', 'zamena_akti', 'bajarilmadi', 'bajarilmadi_akti', 'texnadzor_solishtir', 'sotuv_akt', 'texnika_ijara_akti', 'tashkilot_rekvizit', 'ishonchnoma', 'xavf_tibbiy_korik', 'xavf_baxtsiz_hodisa',
    // Nomi summasiz, lekin ichida narx yoki summa bor (hujjat generatorlari o'qib chiqilgan)
    'ijro_paket', 'esm7', 'gsm', 'texnika_tamir']);
  const SUMMASIZ_TOIFA = new Set(['ruxsat', 'loyiha', 'ijro', 'sifat', 'xavfsizlik', 'topshirish', 'texnika']), OCHIQ_BOSHQA = new Set(['zayavka', 'limit_zabor_karta', 'lavozim_yoriqnoma', 'foto_dalil', 'taminot_sertifikat_toplam', 'kalendar_reja', 'kunlik_hisobot']);
  const dvig = L('hujjat-dvigatel/turlar.ts'); const DV = [...dvig.slice(dvig.indexOf('export type HujjatKalit'), dvig.indexOf('/** Tomon rollari')).matchAll(/'([a-z0-9_]+)'/g)].map((m) => m[1]);
  const asl = [...L('../api/t2-asl-fayl.ts').match(/export type AslFaylTuri = ([^;]+);/)[1].matchAll(/'([a-z0-9_]+)'/g)].map((m) => m[1]); assert.ok(asl.length >= 7);
  const YANA_YOPIQ = [...asl, 'f2_hujjat', 'f2_akt', 'f3', 'kompaniya_ish_haqi', 'kompaniya_bux_hisobot', 'kompaniya_boshqaruv_hisobot', 'shartnoma_oylik_paket', 'sverka', 'sverka_lrv_res', 'warehouse_receipt', 'hujjat', 'boshqa', 'zanjir_hujjat', 'fikr_skrin', 'yangi_nomalum_tur', 'yangi_tur_x', 'договор', 'свод'];
  const YANA_OCHIQ = ['aosr', 'chizma', 'lab_protokol', 'tekshiruv_foto', 'murojaat_dalil', 'hse_jurnal', 'ish_jurnali', 'jurnal_beton_parvarish', 'yuk_putevoy'];
  const kutilma = new Map([...KAT.map(([k, g]) => [k, (SUMMASIZ_TOIFA.has(g) && !PULLI_ISTISNO.has(k)) || OCHIQ_BOSHQA.has(k)]), ...YANA_YOPIQ.map((k) => [k, false]), ...YANA_OCHIQ.map((k) => [k, true])]);
  const rux = Object.fromEntries(await Promise.all(ROLLAR.map(async (r) => [r, await fn('t2_role_permissions_v2', r)]))); let soni = 0;
  const yopiqmi = async (r) => { const x = await q(`select t.tur, public._t2_hm_tur_yopiq_v1(t.tur, public._t2_hm_maxfiy_turlar_v1($1)) y from unnest($2::text[]) t(tur)`, [rux[r], [...kutilma.keys(), ...DV]]); return Object.fromEntries(x.map((z) => [z.tur, z.y])); };
  for (const r of ['usta', 'mexanik', 'sifat', 'dispetcher']) { const y = await yopiqmi(r); for (const [t, ochiq] of kutilma) { if (r !== 'usta' && /^(yuk_|xavf_tibbiy|xavf_baxtsiz|texnadzor_solishtir|gsm$|texnika_tamir$)/.test(t)) continue; if (r === 'sifat' && ['xat', 'soprovod_xat', 'talabnoma', 'ogohlantirish', 'javob_xati', 'kiruvchi_xat', 'chiquvchi_xat', 'ariza', 'pretenziya', 'bildirishnoma', 'muddat_uzaytirish_xat', 'majlis_bayonnoma', 'buyruq_farmoyish', 'telefonogramma', 'ishonchnoma'].includes(t)) continue; assert.equal(y[t], !ochiq, `${r}: ${t}`); soni++; } }
  const PULLI_TURLAR = ['asl_f2', 'asl_smeta', 'asl_qarzdorlik', 'smeta_lokal', 'bank_vypiska', 'mehnat_shartnoma', 'ish_haqi_vedomost', 'tolov_topshiriqnoma', 'schet', 'akt_sverka', 'f2', 'f2_hujjat', 'forma3', 'nakopitelniy', 'm29', 'ijro_paket', 'esm7'];
  for (const r of ['brigadir', 'omborchi', 'laborant', 'kadr', 'inspektor', 'loyihachi', 'taminotchi', 'mehnat_muhofaza', 'yurist', 'geodezist', 'kassir', 'ishchi', 'qorovul', 'haydovchi']) { const y = await yopiqmi(r); for (const t of PULLI_TURLAR) { if (r === 'kadr' && t === 'mehnat_shartnoma') continue; assert.equal(y[t], true, `${r}: ${t}`); soni++; } }
  for (const r of ['boss', 'admin', 'rahbar', 'bugalter']) { const y = await yopiqmi(r); for (const [t, v] of Object.entries(y)) if (v) assert.ok(r === 'rahbar' || r === 'bugalter', `${r}: ${t}`); }
  for (const r of ['pto', 'prorab']) { const y = await yopiqmi(r); const yop = Object.keys(y).filter((t) => y[t]).sort(); for (const t of ['f2', 'asl_f2', 'smeta', 'shartnoma_ds', 'nakladnoy', 'yangi_nomalum_tur']) assert.ok(!yop.includes(t), `${r} yo'qotmaydi: ${t}`); for (const t of ['ish_haqi_vedomost', 'mehnat_shartnoma', 'bank_vypiska', 'kompaniya_ish_haqi']) assert.ok(yop.includes(t), `${r}: ${t} yopiq`); }
  if (process.env.QIYMAT) for (const r of ['pto', 'rahbar', 'bugalter', 'omborchi', 'laborant', 'yurist']) { const y = await yopiqmi(r); console.log(r, 'yopiq:', Object.keys(y).filter((t) => y[t]).join(' ')); }
  for (const t of DV) assert.ok(kutilma.has(t) || ['yuk_ttn', 'buyurtma', 'm4', 'm11', 'm15', 'kirish_nazorat_jurnal', 'ish_jurnali', 'jurnal_qoziq'].includes(t), 'hujjat dvigatelidagi yangi tur qaror kutadi: ' + t);
  // o'zi yuklagan noma'lum turdagi hujjat o'ziga ochiq, hamkasbiga yopiq; aniq yopiq tur o'zinikida ham yopiq; tursiz QR nusxa yopiq
  await db.query(`insert into public.t2_document_registry(id, kompaniya_id, document_type, original_filename, mime_type, sha256, r2_key, actor_id, canonical_storage_status) values (901,1,'hujjat','x.pdf','a/b',$1,'k901',$4,'stored'),(902,1,'asl_f2','y.xlsx','a/b',$2,'k902',$4,'stored'),(903,1,'nashr','z.xlsx','a/b',$3,'k903',99,'stored')`, [sha(901), sha(902), sha(903), K.usta]);
  const ol = async (kim, id) => (await fn('t2_document_canonical_get_v1', kim, id)).code ?? 'ok';
  assert.deepEqual([await ol(K.usta, 901), await ol(K.mexanik, 901), await ol(K.usta, 902), await ol(K.mexanik, 902), await ol(K.usta, 903), await ol(K.pto, 903), await ol(K.pto, 902)], ['ok', 'DOCUMENT_FORBIDDEN', 'DOCUMENT_FORBIDDEN', 'DOCUMENT_FORBIDDEN', 'DOCUMENT_FORBIDDEN', 'ok', 'ok']);
  await db.query('delete from public.t2_document_registry where id in (901,902,903)');
  ok(`har hujjat turi: ${kutilma.size} tur, ${soni} tekshiruv; ro'yxatda yo'q yoki yangi tur tor lavozimga ochilmaydi`);
}
ok('smeta, narx dalili, F-2, faktura, nakopitelniy, shartnoma, yuk xati: dala, ombor va laboratoriya ochmaydi; PTO, prorab, smetachi, buxgalter, nazorat avvalgidek');
ok('ish haqi, kadr, kassa, balans, rahbar paneli: nomi ham, fayli ham faqat ruxsat egasiga (Disk, registry, eski menejer, qidiruv, jurnal, QR nusxa)');

// ───── yopiq faylning ustiga yozish, papka bilan birga chiqarib yuborish ─────
assert.equal((await fn('t2_disk_tizim_yoz_v1', K.pto, 1, 1, 'ish_haqi', null, 'kompaniya_ish_haqi:k1:2026-10', null, null)).code, Y);
assert.equal((await yukla(K.pto, 'mening.pdf', HAQI)).code, Y); assert.equal((await yukla(K.omborchi, 'mening.pdf', HAQI)).code, Y);
await db.query(`update public.t2_hm_fayl set papka_id = $1 where id = $2`, [PAPKA, F[6].f]);
assert.equal((await yukla(K.pto, 'ВЕДОМОСТЬ_ЗП_2026-10.xlsx', PAPKA)).code, 'NOM_BAND', 'ko\'rinmaydigan fayl ustiga versiya yozilmaydi');
assert.deepEqual(nomlar(await fn('t2_hm_royxat_v1', K.pto, 1, PAPKA, false)), ['umumiy.pdf']);
const taqdim = (a) => fn('t2_hm_taqdim_yarat_v1', a, 'papka', PAPKA, 1, null, randomUUID());
assert.equal((await taqdim(K.pto)).code, 'TAQDIM_MAXFIY'); assert.equal((await orqaga(() => taqdim(EGA))).ok, true);
await db.query(`update public.t2_hm_fayl set papka_id = $1 where id = $2`, [F[6].p, F[6].f]); assert.equal((await orqaga(() => taqdim(K.pto))).ok, true, 'oddiy papkani PTO avvalgidek taqdim qiladi');
ok('PTO: ish haqi papkasiga yuklay olmaydi, ustiga yozolmaydi, ichida yopiq hujjat bor papkani tashqariga chiqarmaydi');

// ───── o'z fayli ─────
const men = await yukla(K.omborchi, 'nakladnoy.pdf', PAPKA), biz = (await yukla(K.usta, 'surat.pdf', PAPKA)).fayl_id; assert.equal(men.ok, true);
const rx = await fn('t2_hm_royxat_v1', K.omborchi, 1, PAPKA, false);
assert.deepEqual([rx.daraja, rx.yuklay_oladi, Object.fromEntries(rx.fayllar.map((x) => [x.nom, x.daraja]))], [1, true, { 'nakladnoy.pdf': 3 }]);
assert.deepEqual([(await fn('t2_hm_yuklab_v1', K.usta, men.fayl_id, null)).code, (await fn('t2_hm_yuklab_v1', K.omborchi, men.fayl_id, null)).ok, (await fn('t2_hm_yuklab_v1', K.prorab, men.fayl_id, null)).ok], [Y, true, true], 'turi yozilmagan fayl: hamkasb usta ochmaydi, egasi va prorab ochadi');
assert.deepEqual([(await fn('t2_hm_royxat_v1', K.kuzatuvchi, 1, PAPKA, false)).yuklay_oladi, (await fn('t2_hm_royxat_v1', K.pto, 1, PAPKA, false)).yuklay_oladi], [false, true]);
// ro'yxat to'liq emasligi aytiladi (bo'sh papka deb ko'rsatilmaydi); rahbarda va shaxsiy diskda cheklov yo'q
assert.deepEqual(await Promise.all([[K.pto, 1], [K.boss, 1], [K.usta, null]].map(async ([a, k]) => (await fn('t2_hm_royxat_v1', a, k, null, false)).cheklangan)), [true, false, false]);
const amal = (a, f, op, p = null, nom = null) => fn('t2_hm_fayl_amal_v1', a, f, op, p, nom, null);
assert.equal((await amal(K.omborchi, men.fayl_id, 'nomla', null, 'nakladnoy 7.pdf')).ok, true); assert.equal((await yukla(K.omborchi, 'nakladnoy 7.pdf', PAPKA)).raqam, 2, 'o\'z fayliga yangi versiya');
assert.equal((await fn('t2_hm_matn_yoz_v1', K.omborchi, men.versiya_id, 'matn', 4, 'x')).code, 'VERSIYA_ESKIRGAN', 'indekslash eshigi ochiq');
assert.equal((await amal(K.omborchi, biz, 'savat')).code, Y); assert.equal((await amal(K.pto, men.fayl_id, 'savat')).ok, true, 'PTO avvalgidek tartibga soladi');
assert.deepEqual(nomlar(await fn('t2_hm_royxat_v1', K.omborchi, 1, null, true)), ['nakladnoy 7.pdf'], 'savatda faqat o\'ziniki'); assert.equal((await amal(K.omborchi, men.fayl_id, 'tikla')).ok, true);
assert.equal((await fn('t2_hm_tozala_ol_v1', K.usta, SAVATDA, 1)).code, Y, 'boshqaning faylini butunlay o\'chirolmaydi');
assert.equal((await fn('t2_hm_yuklash_reserve_v1', K.kassir, null, null, 'shaxsiy.pdf', 'application/pdf', 10, sha(7), randomUUID(), null)).ok, true, 'shaxsiy disk hammaga ochiq (suhbat rasmi ham shunga tushadi)');
ok('ichki xodim: yangi fayl qo\'shadi, o\'zinikini boshqaradi; boshqanikiga tegmaydi; shaxsiy disk ochiq');

// ───── ulashish ─────
const ulash = (turi, id, subyekt, sid, rol, daraja) => fn('t2_hm_ulash_v1', EGA, 'bering', turi, id, subyekt, sid, rol, daraja, null, null, null);
await orqaga(async () => {
  await ulash('papka', PAPKA, 'rol', 1, 'kassir', 'tahrir'); assert.equal((await yukla(K.kassir, 'order.pdf', PAPKA)).ok, true, 'papka rolga ulashilsa kassir ham ishlaydi');
  await ulash('papka', KOMP, 'foydalanuvchi', K.usta, null, 'korish'); assert.equal((await fn('t2_hm_yuklab_v1', K.usta, F[2].f, null)).code, Y, 'ustki papkani ulashish ish haqini ochmaydi');
  await ulash('papka', HAQI, 'foydalanuvchi', K.kadr, null, 'korish'); assert.equal((await fn('t2_hm_yuklab_v1', K.kadr, F[2].f, null)).ok, true, 'ish haqi papkasining o\'zi nomma-nom ulashilsa ochiladi');
  const h = await fn('t2_hm_royxat_v1', K.kadr, 1, HAQI, false); assert.deepEqual([h.daraja, h.papkalar.map((x) => x.nom)], [1, ['2026-10']]);
  await ulash('fayl', F[4].f, 'foydalanuvchi', K.usta, null, 'korish'); assert.equal((await fn('t2_hm_yuklab_v1', K.usta, F[4].f, null)).ok, true);
  await ulash('papka', PAPKA, 'foydalanuvchi', K.usta, null, 'korish'); assert.ok(nomlar(await fn('t2_hm_royxat_v1', K.usta, 1, PAPKA, false)).includes('umumiy.pdf')); assert.equal((await fn('t2_hm_yuklab_v1', K.usta, UMUMIY, null)).ok, true, 'papka ulashilsa ichidagi turi yozilmagan fayl ham ochiladi');
  await ulash('papka', PAPKA, 'kompaniya', 2, null, 'korish'); assert.deepEqual([await fn('_t2_hm_daraja_v1', BEGONA, 1, null, PAPKA, null), (await yukla(BEGONA, 'x.pdf', PAPKA)).code], [1, Y], 'hamkor faqat ko\'radi');
});
ok('ulashish: nomma-nom ochadi, ustki papka orqali maxfiy hujjat ochilmaydi, hamkor kompaniya yozmaydi');

// ───── shaxsiy ruxsat ikkala tomonga ─────
const shaxsan = (r, p, ha, ish) => orqaga(async () => { for (const x of [p].flat()) await db.query('insert into public.t2_azolik_ruxsat_qoshimcha values ($1,$2,$3)', [K[r], x, ha]); await ish(); });
const mengaOl = (r) => fn('t2_topshiriqlar_v1', K[r], 1, 'menga', null, null, 100, null).then(sar);
const dar = (r, papka = null, f = null) => fn('_t2_hm_daraja_v1', K[r], 1, null, papka, f);
await shaxsan('kassir', 'document.read', true, async () => assert.equal(await dar('kassir'), 1));
await shaxsan('omborchi', 'document.write', true, async () => assert.equal(await dar('omborchi'), 3));
await shaxsan('kuzatuvchi', 'document.write', true, async () => assert.equal(await dar('kuzatuvchi'), 3));
await shaxsan('pto', 'document.write', false, async () => { assert.equal(await dar('pto'), 1); assert.equal((await yukla(K.pto, 'yoq.pdf', PAPKA)).code, Y, 'shaxsan yopilgan odam qo\'shmaydi ham'); });
await shaxsan('pto', 'document.read', false, async () => assert.equal(await dar('pto'), 0));
await shaxsan('rahbar', 'document.write', false, async () => assert.equal(await dar('rahbar'), 1));
await shaxsan('rahbar', 'payroll.read', false, async () => { assert.equal(await dar('rahbar'), 4); assert.equal(await dar('rahbar', HAQI), 0); });
await shaxsan('kadr', 'payroll.read', true, async () => { assert.equal(await dar('kadr', HAQI), 1); assert.equal((await fn('t2_document_canonical_get_v1', K.kadr, 2)).ok, true); });
await shaxsan('bugalter', 'control.company.read', true, async () => assert.ok((await mengaOl('bugalter')).includes('PTO ishi')));
await shaxsan('pto', ['fakt.write', 'f2.approve'], false, async () => {
  assert.deepEqual(await mengaOl('pto'), ['PTO ishi']); assert.equal((await fn('t2_topshiriq_otish_v1', K.pto, 1, randomUUID(), T.bugalter, 1, 'qabul_qilindi', null, null)).code, 'IJROCHI_EMAS');
  assert.equal((await fn('t2_topshiriq_otish_v1', K.pto, 1, randomUUID(), T.pto, 1, 'qabul_qilindi', null, null)).ok, true);
});
assert.deepEqual(NEW.superadmin, OLD.superadmin); assert.equal(await fn('_t2_topshiriq_hammasi_v1', K.superadmin, 2), true, 'platforma superadmini boshqa kompaniyada ham');
ok('shaxsiy ruxsat: berilsa ochiladi, olinsa yopiladi (disk, ish haqi, topshiriq); superadmin avvalgidek');

// ───── topshiriq ─────
const HAMMA = [...RAHBARIYAT, 'pto', 'prorab', 'bosh_muhandis'];
const TOP = ['menga', 'mendan', 'bmenga', 'bmendan', 'savollar', 'navbat', 'qabul_pto', 'qabul_bugalter', 'qabul_bolim', 'qabul_umumiy', 'qabul_begona', 'bekor'];
for (const r of HAMMA) for (const x of TOP) assert.deepEqual(NEW[r][x], OLD[r][x], `topshiriq rahbarligi avvalgidek: ${r} ${x}`);
const OZI = { bugalter: ['Buxgalter ishi'], omborchi: ['Ombor ishi'], usta: ['Ombor ishi'], kadr: ['Savol: kim javob beradi'] };
for (const r of ROLLAR.filter((x) => !HAMMA.includes(x))) {
  const oz = OZI[r] ?? [];
  for (const x of ['menga', 'mendan', 'bmenga', 'bmendan', 'savollar', 'navbat']) for (const s of NEW[r][x]) assert.ok(oz.includes(s), `${r} ${x} da begona topshiriq: ${s}`);
  assert.deepEqual([NEW[r].qabul_pto, NEW[r].qabul_umumiy, NEW[r].qabul_begona].filter((x) => x === 'ok'), [], r + ' boshqaning topshirig\'ini o\'tkazmaydi');
  assert.equal(NEW[r].qabul_bugalter === 'ok', r === 'bugalter', r); assert.equal(NEW[r].qabul_bolim === 'ok', ['omborchi', 'usta'].includes(r), r); assert.equal(NEW[r].bekor, 'RAD', r);
}
assert.deepEqual([NEW.bugalter.menga, NEW.omborchi.bmenga, NEW.usta.bmenga, NEW.omborchi.navbat, NEW.bugalter.navbat, NEW.kadr.savollar], [['Buxgalter ishi'], ['Ombor ishi'], ['Ombor ishi'], ['Ombor ishi'], ['Buxgalter ishi'], ['Savol: kim javob beradi']]);
assert.deepEqual(['menga', 'mendan', 'savollar', 'navbat', 'qabul_pto', 'qabul_begona'].map((x) => NEW.begona[x]), Array(6).fill('RAD'), 'boshqa kompaniya a\'zosi bizning topshiriqqa kirmaydi');
const b2 = (a, y) => fn('t2_topshiriqlar_v1', a, 2, y, null, null, 100, null).then(sar);
assert.deepEqual([await b2(BEGONA, 'menga'), await b2(BEGONA, 'mendan'), await b2(BEGONA_USTA, 'mendan')], [['Subga ish'], ['Bizga kelgan ish'], []]);
assert.equal((await fn('t2_topshiriq_otish_v1', BEGONA, 2, randomUUID(), T.pto, 1, 'qabul_qilindi', null, null)).code, 'TOPILMADI');
// hayot sikli: ijrochi -> bajarildi -> beruvchi tasdig'i; «tasdiq kutilmoqda» kartasi faqat rahbarlikka
const ot = (a, id, ver, h, izoh = null) => fn('t2_topshiriq_otish_v1', a, 1, randomUUID(), id, ver, h, izoh, null);
for (const [i, h] of ['qabul_qilindi', 'bajarilmoqda', 'bajarildi'].entries()) assert.equal((await ot(K.bugalter, T.bugalter, i + 1, h)).ok, true);
const kart = async (r) => (await fn('t2_kutilmoqda_v1', 1, K[r], 100, 0, null)).qatorlar.filter((x) => x.sarlavha === 'Buxgalter ishi').length;
assert.deepEqual([await kart('pto'), await kart('boss'), await kart('omborchi'), await kart('kadr'), await kart('bugalter')], [1, 1, 0, 0, 0]);
await assert.rejects(() => ot(K.bugalter, T.bugalter, 4, 'tasdiqlandi'), /PERMISSION_DENIED/); assert.equal((await ot(K.pto, T.bugalter, 4, 'tasdiqlandi')).ok, true);
ok('topshiriq: rahbarlik hammasini avvalgidek; qolganlar faqat o\'ziniki, bo\'liminiki va javob kutayotgani; o\'tkazish faqat ijrochi yoki rahbarlik');

// ───── og'irlik: 5000 hujjat, ruxsatsiz rol ─────
await db.exec(`insert into public.t2_document_registry(id, kompaniya_id, document_type, original_filename, sha256, r2_key) select 100000 + x, 1, case when x % 5 = 0 then 'nashr' else 'aosr' end, 'Obyekt_АОСР_' || x || '.xlsx', md5(x::text) || md5(x::text), 'k' || x from generate_series(1, 5000) x`);
const vaqt = async (f) => { const t0 = performance.now(); await f(); return Math.round(performance.now() - t0); };
const ms = [await vaqt(() => fn('t2_document_registry_v1', K.boss, 1, null, null, 200)), await vaqt(() => fn('t2_document_registry_v1', K.usta, 1, null, null, 200))];
assert.ok(ms[1] < 3000, 'registry sekin: ' + ms); await db.exec('delete from public.t2_document_registry where id > 100000');
ok(`5000 hujjatli registry: boss ${ms[0]} ms, usta ${ms[1]} ms`);

// ───── rollback ─────
await db.exec(fayl('.rollback.sql'));
const RT = await tana(); for (const f of Object.keys(OLDT)) assert.equal(RT[f], OLDT[f], 'rollback tanasi: ' + f);
assert.deepEqual(await proc(), OLDP); assert.equal(await v(`select to_regclass('public.t2_nashr_hujjat_ix')::text`), null);
await db.exec(fayl('.rollback.sql')); await db.exec(fayl('.sql')); assert.deepEqual(await tana(), T1, 'qaytarib yana qo\'llash bir xil');
ok('rollback: 19 funksiya tanasi va huquqi aynan oldingisi, yordamchilar yo\'q; ikki marta ham, qayta qo\'llash ham bir xil');
console.log(`OK disk-topshiriq-darvoza: ${n} guruh`);
