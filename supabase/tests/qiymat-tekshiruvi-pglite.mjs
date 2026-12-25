// 20270226100000_t2_qiymat_tekshiruvi_v1 uchun lokal sintetik test (real ma'lumot yo'q, hech qaysi bazaga ulanmaydi).
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/qiymat-tekshiruvi-pglite.mjs
// Funksiya ta'riflari REAL migratsiya fayllaridan; qolgani stub. Har yo'l: migratsiyadan OLDIN yaroqsiz qiymat o'tadi, KEYIN rad etiladi,
// yaroqli chaqiruv natijasi o'zgarmaydi. Yana: yetkazuvchi boshqa yetkazuvchining taklifini o'qiy olmaydi.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { songiTarif, jadvalDDL, oqi } from './lib/migratsiya-yuklash.mjs';

const runtime = process.env.PGLITE_DIR;
const { PGlite } = await import(runtime ? pathToFileURL(resolve(runtime, 'dist/index.js')).href : '@electric-sql/pglite');
const NOM = '20270226100000_t2_qiymat_tekshiruvi_v1';
const G = { gacha: NOM };
const mig = (tur = '') => oqi(`${NOM}${tur}.sql`);
const kesim = (t, bosh, oxir) => { const i = t.indexOf(bosh); const j = t.indexOf(oxir, i + 1); assert.ok(i >= 0 && j > i, `kesim: ${bosh}`); return t.slice(i, j); };
let checks = 0;
const ok = (c, msg) => { assert.ok(c, msg); checks++; };
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };
const op = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
let db;
const one = async (sql, p = []) => (await db.query(sql, p)).rows[0];
const rpc = async (fn, ...a) => (await db.query(`select ${fn}(${a.map((_, i) => `$${i + 1}`).join(',')}) r`, a)).rows[0].r;
const J = JSON.stringify;

// ═════════ A. Narx manbasi, tender taklifi, tarif, chizma revizyasi, qo'lda protokol ═════════
db = new PGlite();
await db.exec(`
  set check_function_bodies = off;
  create role anon; create role authenticated; create role service_role;
  create table t2_kompaniya(id bigint primary key, nom text);
  create table t2_foydalanuvchi(id bigint primary key);
  create table t2_obyekt(id bigint primary key, kompaniya_id bigint);
  create table t2_tomon_aloqa(id bigint primary key);
  create table t2_erp_taminot(id bigint primary key);
  create table t2_shartnoma(id bigint primary key);
  create table t2_document_registry(id bigint primary key, kompaniya_id bigint, canonical_storage_status text);
  create table t2_chizma_toplam(id bigint primary key, kompaniya_id bigint);
  create table t2_chizma_revizya(id bigint generated always as identity primary key, toplam_id bigint, revizya int, document_id bigint, ozgarish_izohi text, taasir_izoh text,
    yaratdi_actor_id bigint, operation_id uuid, holat text default 'qoralama');
  create table t2_kontragent(id bigint primary key, kompaniya_id bigint, mavqe text, holat text);
  create function _t2_tomon_azo(a bigint, k bigint, x text) returns void language sql as $$ select null::void $$;
  create function t2_require_permission_v2(k bigint, a bigint, x text) returns void language sql as $$ select null::void $$;
  create function t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) returns text language sql as $$ select 'admin'::text $$;
  create function _t2_narx_manba_yoz(k bigint, m jsonb, q jsonb, r text, i bigint, v integer, o uuid, kim text) returns jsonb language sql as
    $$ select jsonb_build_object('ok', true, 'qator', coalesce(jsonb_array_length(q), 0)) $$;
  create function _t2_tr_takror(k bigint, o uuid, t text) returns jsonb language sql as $$ select null::jsonb $$;
  create function _t2_tr_saqla_op(k bigint, o uuid, t text, r jsonb) returns jsonb language sql as $$ select r $$;
  create function _t2_yet_azo(a bigint, k bigint, x text) returns void language sql as $$ select null::void $$;
  create function _t2_tender_korinadi(r bigint, k bigint) returns boolean language sql as $$ select true $$;
  create function _t2_yet_aloqa_faol(a bigint, b bigint) returns bigint language sql as $$ select 1::bigint $$;
  create function _t2_yet_hodisa(a bigint, b text, c text, d bigint, e jsonb, f bigint, g uuid, h bigint, i bigint, j bigint[]) returns void language sql as $$ select null::void $$;
`);
const jadval = async (nom) => { for (const d of jadvalDDL(nom, G)) { try { await db.exec(d.sql); } catch (e) { if (!/already exists/.test(e.message)) throw new Error(`${nom} (${d.fayl}): ${e.message}`); } } };
await db.exec(oqi('20261108400000_t2_birja_tender_baseline_v1.sql'));
await jadval('t2_birja_rfq');
await jadval('t2_tr_tarif');
await jadval('t2_lab_protokol');
for (const [nom, k] of [['_t2_tr_matn', 3], ['_t2_tr_son', 2], ['t2_tr_tarif_saqla_v1', 4], ['t2_narx_manba_yoz_v1', 8], ['t2_tender_taklif_ber_v1', 7],
  ['t2_tender_tafsilot_v1', 3], ['t2_chizma_revizya_yarat_v1', 7], ['t2_lab_protokol_yoz_v1', 7]]) await db.exec(songiTarif(nom, k, G).sql);

await db.exec(`
  insert into t2_kompaniya values (1,'Xaridor'),(2,'Yetkazuvchi A'),(3,'Yetkazuvchi B'),(4,'Yetkazuvchi C');
  insert into t2_foydalanuvchi values (10),(20),(30),(40);
  insert into t2_obyekt values (100,1);
  insert into t2_document_registry values (7,1,'stored');
  insert into t2_chizma_toplam values (5,1);
  insert into t2_birja_rfq(id,kompaniya_id,nom,holat) overriding system value values (1,1,'Sinov RFQ','elon'),(2,1,'Ikkinchi RFQ','elon');
  insert into t2_birja_rfq_qator(id,kompaniya_id,rfq_id,qator_no,nom,birlik,miqdor) overriding system value values (11,1,1,1,'Qum','m3',10),(21,1,2,1,'Sement','t',5);
`);

const narx = (qatorlar) => rpc('t2_narx_manba_yoz_v1', 1, J({ nom: 'x' }), qatorlar && J(qatorlar), 'almashtir', null, null, op(1), 'sinov');
const taklif = (actor, komp, q, n, shart = null, rfq = 1) => rpc('t2_tender_taklif_ber_v1', actor, komp, op(n), rfq, J(q), null, shart && J(shart));
const tarif = (data) => rpc('t2_tr_tarif_saqla_v1', 1, 10, null, J(data));
const revizya = (doc, n) => rpc('t2_chizma_revizya_yarat_v1', 10, 1, 5, doc, null, null, op(n));
const qolda = (m, n) => rpc('t2_lab_protokol_yoz_v1', 1, 100, J(m), null, null, op(n), 'sinov');
const yaroqliNarx = [{ nom: 'a', narx: '1500.5' }, { nom: 'b', narx: 0 }, { nom: 'c', narx: null }, { nom: 'sarlavha' }, { nom: 'd', narx: 'kelishiladi' }];

// Migratsiyadan OLDIN: yaroqsiz qiymatlar o'tadi (muammo tasdig'i), yaroqlilar natijasi yozib olinadi.
eq((await narx([{ nom: 'a', narx: -950000 }])).ok, true, 'oldin: manfiy narx o‘tadi');
eq((await revizya(null, 50)).ok, true, 'oldin: faylsiz revizya o‘tadi');
eq((await qolda({ raqam: 'E-0', hajm: -5 }, 60)).ok, true, 'oldin: manfiy hajm o‘tadi');
const oldinNarx = await narx(yaroqliNarx);

const ixr = async () => (await db.query(`select p.oid::regprocedure::text i, md5(replace(pg_get_functiondef(p.oid), chr(13), '')) x from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' order by 1`)).rows;
const oldinTarif = await ixr();
await db.exec(mig()); await db.exec(mig()); ok(true, 'migratsiya va takror qo‘llash');
await db.exec(mig('.rollback'));
// rollback: tekshirilgan funksiyalar aynan avvalgi ta'rifga qaytadi (lab natija/tafsilot bu bazada oldin yo'q edi — ular bundan mustasno)
const keyin = new Map((await ixr()).map((r) => [r.i, r.x]));
for (const r of oldinTarif) eq(keyin.get(r.i), r.x, 'rollback: ' + r.i);
eq([...keyin.keys()].filter((i) => /_t2_lab_(sana|olchov)|_t2_birja_taklif_narx/.test(i)), []);
await db.exec(mig());

// Narx manbasi
for (const [v, qator] of [[-950000, 1], ['-0.01', 1], ['1000000000001', 1]]) {
  const r = await narx([{ nom: 'a', narx: v }]); eq([r.ok, r.code, r.maydon, r.qator], [false, 'NARX_NOTOGRI', 'narx', qator], String(v));
}
eq((await narx([{ nom: 'a', narx: 5 }, { nom: 'b', narx: -1 }])).qator, 2);
eq(await narx(yaroqliNarx), oldinNarx, 'yaroqli qatorlar (0, bo‘sh, matn ham) avvalgidek');
eq((await narx(null)).ok, true);

// Tender taklifi
const q = (narxi, qoshimcha = {}) => [{ rfq_qator_id: 11, narx: narxi, ...qoshimcha }];
for (const v of ['-5000', '0', '0.0', '1000000000001', 'x']) eq((await taklif(20, 2, q(v), 100)).code, 'QATOR_NARX', v);
eq((await taklif(20, 2, q('5', { mavjud_miqdor: '1000000000001' }), 100)).code, 'QATOR_MIQDOR');
eq((await taklif(20, 2, q('5', { mavjud_miqdor: '-1' }), 100)).code, 'QATOR_MIQDOR');
eq((await taklif(20, 2, q('5'), 100, { yetkazish_narx: '1000000000001' })).code, 'YETKAZISH_NARX');
eq((await one('select count(*)::int n from t2_birja_taklif')).n, 0, 'rad etilgan taklif yozilmadi');
const a = await taklif(20, 2, q('5000', { mavjud_miqdor: '10' }), 101, { yetkazish_narx: '0' }); eq(a.ok, true, J(a));
const b = await taklif(30, 3, q('4700'), 102); eq(b.ok, true, J(b));

// Yetkazuvchi izolyatsiyasi (o'qish RPC si): A faqat o'zinikini, egasi ikkalasini ko'radi
const tafsilot = async (actor, komp) => (await rpc('t2_tender_tafsilot_v1', actor, komp, 1));
const tA = await tafsilot(20, 2);
eq(tA.takliflar.map((t) => t.id), [a.id]); ok(!J(tA).includes('4700'), 'A yetkazuvchi B narxini ko‘rmaydi');
const tB = await tafsilot(30, 3);
eq(tB.takliflar.map((t) => t.id), [b.id]); ok(!J(tB).includes('5000'), 'B yetkazuvchi A narxini ko‘rmaydi');
eq((await tafsilot(40, 4)).takliflar, []);
eq((await tafsilot(10, 1)).takliflar.map((t) => t.id), [a.id, b.id]);

// Eski yo'l (tanasi migratsiyalarda yo'q): jadval triggeri
for (const v of [-5000, 0, "'NaN'"]) await assert.rejects(db.exec(`insert into t2_birja_taklif(rfq_id,kompaniya_id,narx) values (2,2,${v})`), /NARX_NOTOGRI/), checks++;
await db.exec(`insert into t2_birja_taklif(rfq_id,kompaniya_id,narx) values (2,2,900)`);
await db.exec(`insert into t2_birja_taklif(rfq_id,kompaniya_id,narx) values (2,3,null)`);
await assert.rejects(db.exec(`update t2_birja_taklif set narx = -1 where rfq_id = 2 and kompaniya_id = 2`), /NARX_NOTOGRI/); checks++;
// eski yomon qator: narxi o'zgarmaydigan yangilanish bloklanmaydi
await db.exec(`alter table t2_birja_taklif disable trigger t2_birja_taklif_narx_qorovul; insert into t2_birja_taklif(rfq_id,kompaniya_id,narx) values (2,4,-5);
  alter table t2_birja_taklif enable trigger t2_birja_taklif_narx_qorovul; update t2_birja_taklif set holat = 'bekor', narx = -5 where rfq_id = 2 and kompaniya_id = 4;`);
ok(true, 'eski qator holati o‘zgaradi');

// Tarif
for (const k of ['km_narx', 'tonna_km_narx', 'soat_narx', 'reys_narx', 'minimal_summa']) {
  for (const v of [-500, 999999999999999]) { const r = await tarif({ nom: 'T', [k]: v }); eq([r.code, r.maydon], ['TARIF_SON_NOTOGRI', k]); }
}
eq((await one('select count(*)::int n from t2_tr_tarif')).n, 0);
eq((await tarif({ nom: 'T', km_narx: 1000, reys_narx: 0 })).ok, true);

// Chizma revizyasi
let r = await revizya(null, 70); eq([r.ok, r.code, r.maydon], [false, 'FAYL_KERAK', 'document_id']);
eq((await revizya(null, 50)).qayta, true, 'eski operation_id takrori avvalgidek');
eq((await revizya(999, 71)).code, 'FAYL');
r = await revizya(7, 72); eq([r.ok, r.qayta], [true, false]);

// Qo'lda protokol
for (const [m, code, maydon] of [[{ hajm: -5 }, 'MIQDOR_NOTOGRI', 'hajm'], [{ hajm: 0 }, 'MIQDOR_NOTOGRI', 'hajm'], [{ summa: -1 }, 'NARX_NOTOGRI', 'summa']]) {
  r = await qolda({ raqam: 'E-1', ...m }, 61); eq([r.code, r.maydon], [code, maydon]);
}
eq((await qolda({ raqam: 'E-2', hajm: '2.5', summa: 0 }, 62)).ok, true);
eq((await qolda({ raqam: 'E-3' }, 63)).ok, true);
eq((await qolda({ raqam: 'E-4', hajm: 'abc' }, 64)).error, 'Son noto\'g\'ri (hajm/summa)', 'son bo‘lmagan matn avvalgi javob');
await db.close();

// ═════════ B. Laboratoriya protokoli (haqiqiy so'rov -> natija zanjiri) ═════════
db = new PGlite();
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table t2_kompaniya(id bigint primary key, nom text, inn text);
  create table t2_azolik(foydalanuvchi_id bigint, kompaniya_id bigint, rol text, holat text default 'faol');
  create table t2_obyekt(id bigint primary key, nom text, kompaniya_id bigint, holat text default 'faol', loyiha_id bigint);
  create table t2_qator(id bigint primary key, obyekt_id bigint, ota_id bigint, tur text, kod text, nom text, birlik text);
  create table t2_qator_holat(qator_id bigint primary key, fakt_hajm numeric);
  create table t2_akt(id bigint generated by default as identity primary key, kompaniya_id bigint, obyekt_id bigint, tur text, raqam text, oy date, holat text default 'tasdiqlangan');
  create table t2_akt_qator(id bigint generated by default as identity primary key, akt_id bigint, qator_id bigint, hajm numeric, certified_quantity numeric);
  create table t2_document_registry(id bigint primary key, kompaniya_id bigint, canonical_storage_status text, original_filename text, mime_type text, size_bytes bigint);
  create table t2_kontragent(id bigint generated always as identity primary key, kompaniya_id bigint, nom text, inn text, mavqe text, holat text default 'faol', tomon_kompaniya_id bigint);
  create table t2_lab_protokol_bog(id bigint generated always as identity primary key, kompaniya_id bigint, protokol_id bigint, aosr_id bigint, qator_id bigint);
  create table t2_qarz_asos(id bigint generated always as identity primary key, kompaniya_id bigint, shartnoma_id bigint, tur text, hujjat_raqam text, sana date, nomi text, summa numeric, izoh text, kim text,
    versiya int default 1, yangilandi timestamptz default now());
  create table t2_shartnoma(id bigint primary key, kompaniya_id bigint, asosiy boolean, holat text);
  create table t2_shartnoma_tomon(shartnoma_id bigint, tomon_kompaniya_id bigint, kontragent_id bigint);
  create table t2_shartnoma_bog(obyekt_id bigint, shartnoma_id bigint, holat text);
  create table t2_aosr(id bigint generated by default as identity primary key, kompaniya_id bigint, obyekt_id bigint, holat text not null default 'yangi', tur text default 'aosr', raqam text, sana date,
    ish_nomi text, ish_tavsifi text, boshlanish_sana date, tugash_sana date, blank_varianti text default 'subpudratchisiz', loyiha_tashkiloti text, loyiha_hujjati text, materiallar text,
    chetlanishlar text, keyingi_ishlar text, komissiya jsonb not null default '[]', izoh text, versiya int not null default 1, yangilandi timestamptz default now());
  create table t2_aosr_bog(id bigint generated by default as identity primary key, aosr_id bigint references t2_aosr(id), qator_id bigint, kompaniya_id bigint, hajm numeric);
  create table t2_birja_taklif(id bigint primary key, narx numeric);
  create function t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) returns text language plpgsql as $$declare r text; begin
    select rol into r from t2_azolik z where z.kompaniya_id = k and z.foydalanuvchi_id = a and z.holat = 'faol';
    if r is null then raise exception 'COMPANY_ACCESS_DENIED' using errcode = '42501'; end if; return r; end$$;
  create function t2_yashirin_mi(n text) returns boolean language sql as $$select false$$;
  create function _t2_tomon_f2_xesh(a bigint) returns text language sql as $$select 'x'$$;
`);
const m = async (n) => oqi(n);
const a1 = await m('20261106200000_t2_tomon_aloqa_v1.sql');
await db.exec(kesim(a1, 'create table if not exists public.t2_tomon_resurs', '-- ───────────────────────── 6.'));
await db.exec(kesim(a1, '-- ───────────────────────── 6. Yordamchilar', '-- ───────────────────────── 7.'));
await db.exec(await m('20261214990000_t2_tomon_rol_murojaat_tiklash_v1.sql'));
const mu = await m('20261106240000_t2_tomon_murojaat_v1.sql');
await db.exec(kesim(mu, 'create table if not exists public.t2_tomon_murojaat_turi', '-- Jurnal: murojaat'));
await db.exec(kesim(mu, '-- Jurnal: murojaat', '-- Rol → amal'));
await db.exec(kesim(mu, 'create or replace function public._t2_tomon_murojaat_olish', 'create or replace function public.t2_tomon_murojaat_bekor_v1'));
const bt = await m('20261212500000_t2_buyurtmachi_aosr_taqdim_v1.sql');
await db.exec('alter table t2_aosr add column tasdiq_taqdim_id bigint, add column tasdiq_vaqti timestamptz;');
await db.exec(kesim(bt, 'update public.t2_tomon_resurs', '-- 3. АОСР butunlik'));
await db.exec(kesim(bt, 'create or replace function public._t2_tomon_aosr_xesh', '-- 5. Qaror huquqi'));
await db.exec(kesim(bt, 'create or replace function public.t2_tomon_taqdim_yarat_v1', '-- 9. Taqdim tafsiloti'));
await db.exec(await m('20270203000800_t2_aosr_boglanish_v1.sql'));
const lp = await m('20261105100000_t2_ijro_aosr_lab_logo_v1.sql');
await db.exec(kesim(lp, 'create table if not exists public.t2_lab_protokol (', 'create table if not exists public.t2_lab_protokol_bog'));
const lb = await m('20261214500000_t2_lab_sinov_sorov_v1.sql');
await db.exec(kesim(lb, 'create table if not exists public.t2_lab_sinov_turi', '-- 3. Rol qoidasi'));
await db.exec(kesim(lb, 'create or replace function public._t2_lab_rol_ok', 'create or replace function public._t2_lab_aosr_holat'));
await db.exec(`create or replace function public._t2_lab_aosr_holat(p_aosr_id bigint) returns jsonb language sql as $$select '{"nomos":[],"kutilmoqda":[]}'::jsonb$$;`);
await db.exec(kesim(lb, 'create or replace function public._t2_lab_aosr_qorovul', '-- 5. Katalog o'));
await db.exec(`insert into t2_kompaniya values (1,'Pudratchi','111111111'),(3,'Laboratoriya A','333333333');
  insert into t2_azolik values (10,1,'pto'),(30,3,'inspektor');
  insert into t2_obyekt values (100,'Obyekt A',1,'faol',null);
  insert into t2_document_registry values (1,3,'stored','p1.pdf','application/pdf',100);
  insert into t2_tomon_aloqa(id,taklif_kompaniya_id,qabul_kompaniya_id,holat,taklif_rol,qabul_rol,taklif_actor_id) overriding system value values (2,1,3,'faol','pudratchi','laboratoriya',10);
  insert into t2_tomon_grant(aloqa_id,beruvchi_kompaniya_id,oluvchi_kompaniya_id,resurs,amallar,obyekt_id,berdi_actor_id) values (2,1,3,'obyekt_holat',array['korish'],100,10);`);
await db.exec(await m('20270204000300_t2_lab_stol_v1.sql'));
await db.exec(kesim(lb, 'create or replace function public.t2_lab_sorov_tafsilot_v1', '-- 9. Laboratoriya'));
await db.exec(`insert into t2_tomon_grant(aloqa_id,beruvchi_kompaniya_id,oluvchi_kompaniya_id,resurs,amallar,obyekt_id,berdi_actor_id) values (2,1,3,'lab_protokol',array['taqdim'],100,10)`);

let seq = 200;
const yukla = (natija, maydon, extra = {}, turi = 'beton_kub') => {
  seq++;
  return rpc('t2_lab_protokol_yukla_v1', 30, 3, 2, 100, turi, null, null, 'Kub', natija,
    J({ protokol_raqam: 'P-' + seq, protokol_sana: '2026-01-29', xulosa: 'sinov xulosasi', maydon, ...extra }), [1], null, null, op(seq));
};
const kub = (o = {}) => ({ marka_sinf: 'B25', quyma_sana: '2026-01-01', yosh_kun: '28', olchangan_mpa: '30', talab_mpa: '25', ...o });
const soni = async () => (await one('select count(*)::int n from t2_lab_sinov_sorov')).n;

eq((await yukla('mos', kub({ olchangan_mpa: '20,1' }))).ok, true, 'oldin: 20,1 < 25 «mos» o‘tadi');
eq((await yukla('mos_emas', kub({ talab_mpa: '-25', olchangan_mpa: '99999' }))).ok, true, 'oldin: bema’ni qiymat o‘tadi');
const lOldin = await yukla('mos', kub()); eq(lOldin.ok, true);
const labTarif = async () => (await db.query("select proname, md5(replace(pg_get_functiondef(oid), chr(13), '')) x from pg_proc where proname in ('t2_lab_sorov_natija_v1', 't2_lab_sorov_tafsilot_v1') order by 1")).rows;
const labOldin = await labTarif();
await db.exec('set check_function_bodies = off');
await db.exec(mig());
const n0 = await soni();
const rad = async (p, code, maydon) => { const r = await p; eq([r.ok, r.code, r.maydon], [false, code, maydon], J(r)); };
await rad(yukla('mos', kub({ olchangan_mpa: '20,1' })), 'LAB_NATIJA_ZID', 'olchangan_mpa');
await rad(yukla('mos', kub({ talab_mpa: '-25' })), 'LAB_QIYMAT', 'talab_mpa');
await rad(yukla('mos_emas', kub({ olchangan_mpa: '99999' })), 'LAB_QIYMAT', 'olchangan_mpa');
await rad(yukla('mos', kub({ olchangan_mpa: '0' })), 'LAB_QIYMAT', 'olchangan_mpa');
await rad(yukla('mos', kub({ namuna_soni: '-3' })), 'LAB_QIYMAT', 'namuna_soni');
await rad(yukla('mos', kub({ quyma_sana: '2026-02-05' })), 'LAB_SANA', 'protokol_sana');
await rad(yukla('mos', kub({ quyma_sana: '2026-13-40' })), 'LAB_SANA', 'quyma_sana');
await rad(yukla('mos', kub({ quyma_sana: '2026-01-24' })), 'LAB_YOSH', 'yosh_kun');        // 5 kun o'tgan, «28 kun» bo'lolmaydi
await rad(yukla('mos', kub(), { summa: '-100' }), 'NARX_NOTOGRI', 'summa');
await rad(yukla('mos', { qatlam: 'q1', qalinlik_sm: '20', olchangan_k: '0,90', talab_k: '0,95' }, {}, 'grunt_zichlik'), 'LAB_NATIJA_ZID', 'olchangan_k');
await rad(yukla('mos', { tizim: 't1', sinov_bosimi_mpa: '1', ushlab_turish_min: '10', bosim_pasayishi_mpa: '0,2', ruxsat_pasayish_mpa: '0,1' }, {}, 'gidravlik'), 'LAB_NATIJA_ZID', 'bosim_pasayishi_mpa');
await rad(yukla('mos', { liniya: 'l1', izolyatsiya_mom: '0,4', talab_izolyatsiya_mom: '0,5' }, {}, 'elektr'), 'LAB_NATIJA_ZID', 'izolyatsiya_mom');
eq(await soni(), n0, 'rad etilgan protokol yozuv qoldirmaydi');

// Yaroqli chaqiruvlar avvalgidek
const lKeyin = await yukla('mos', kub());
eq([Object.keys(lKeyin).sort(), lKeyin.natija, lKeyin.holat], [Object.keys(lOldin).sort(), lOldin.natija, lOldin.holat]);
eq((await yukla('mos', kub({ olchangan_mpa: '25' }))).ok, true, 'talabga teng — mos');
eq((await yukla('mos', kub({ quyma_sana: '2025-12-01', yosh_kun: '28' }))).ok, true, 'protokol sinovdan keyinroq bo‘lishi mumkin');
eq((await yukla('mos', kub({ quyma_sana: '' }))).ok, true);
eq((await yukla('mos_emas', kub({ olchangan_mpa: '20' }))).ok, true);
eq((await yukla('nomalum', kub({ olchangan_mpa: '99999' }))).ok, true, 'noma’lumda o‘lchov saqlanmaydi (avvalgidek)');
let l;
l = await yukla('mos', { qatlam: 'q1', qalinlik_sm: '20', olchangan_k: '0,97', talab_k: '0,95' }, {}, 'grunt_zichlik'); eq(l.ok, true, J(l));
l = await yukla('mos', { tizim: 't1', sinov_bosimi_mpa: '1', ushlab_turish_min: '10', bosim_pasayishi_mpa: '0', ruxsat_pasayish_mpa: '0' }, {}, 'gidravlik'); eq(l.ok, true, J(l));
l = await yukla('mos', { tavsif: 'x' }, {}, 'boshqa'); eq(l.ok, true, J(l));

// O'qishda yosh: protokol sanasi - quyma sanasi
const t = await rpc('t2_lab_sorov_tafsilot_v1', 30, 3, lKeyin.id);
eq(t.sorov.yosh_kun_hisob, 28);
await db.query(`update t2_lab_sinov_sorov set maydon = maydon - 'quyma_sana' where murojaat_id = $1`, [lKeyin.id]);
eq((await rpc('t2_lab_sorov_tafsilot_v1', 30, 3, lKeyin.id)).sorov.yosh_kun_hisob, null, 'noma’lum — null, 0 emas');

// Acceptance fayli (faqat o'qiydi)
await db.exec(mig('.acceptance'));
ok(true, 'acceptance');
await db.exec(mig('.rollback'));
eq(await labTarif(), labOldin, 'rollback: lab funksiyalari aynan avvalgi ta’rifda');
console.log(`QIYMAT_TEKSHIRUVI_PGLITE_PASS checks=${checks}`);
