// 20270304160000_t2_zanjir_taminot_v1 uchun lokal sintetik test (real ma'lumot yo'q, hech qaysi bazaga ulanmaydi).
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/zanjir-taminot-pglite.mjs
// Qo'lda hisoblangan qiymatlar: 10 × 125 000,50 = 1 250 005,00; 4 × 30 000 = 120 000,00; 2,5 × 1 000 = 2 500,00.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const runtime = process.env.PGLITE_DIR;
const { PGlite } = await import(runtime ? pathToFileURL(resolve(runtime, 'dist/index.js')).href : '@electric-sql/pglite');
const db = new PGlite();
const nom = '20270304160000_t2_zanjir_taminot_v1';
const sql = await readFile(new URL(`../migrations/${nom}.sql`, import.meta.url), 'utf8');
const rollback = await readFile(new URL(`../migrations/${nom}.rollback.sql`, import.meta.url), 'utf8');
const acceptance = await readFile(new URL(`../migrations/${nom}.acceptance.sql`, import.meta.url), 'utf8');
const holatlar = JSON.parse(await readFile(new URL('./zanjir-kalit-holatlar.json', import.meta.url), 'utf8'));
let checks = 0;
const rpc = async (fn, ...a) => (await db.query(`select ${fn}(${a.map((_, i) => `$${i + 1}`).join(',')}) r`, a)).rows[0].r;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const n = (v) => (v == null ? null : Number(v));

await db.exec(`
  do $r$ declare x text; begin foreach x in array array['anon','authenticated','service_role'] loop
    if not exists (select 1 from pg_roles where rolname = x) then execute 'create role ' || x; end if; end loop; end $r$;
  create table t2_kompaniya(id bigint primary key);
  create table t2_obyekt(id bigint primary key, kompaniya_id bigint, nom text);
  create table t2_kontragent(id bigint primary key, kompaniya_id bigint, nom text, inn text);
  create table t2_sklad_bog(id bigint generated always as identity primary key, sklad_id bigint, obyekt_id bigint, holat text);
  create table t2_sklad_harakat(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, operatsiya text, sana date, nomi text, birligi text, obyomi numeric,
    postavshik text, holat text, manba text, narx numeric, c11_sf_tasdiq text, c11_kontragent_id bigint, c11_hedef_obyekt_id bigint, c11_sklad_id bigint, c11_storno_of_id bigint);
  create table t2_faktura(id bigint primary key, kompaniya_id bigint, raqam text, sana date, kontragent text, inn text, summa numeric, holat text);
  create table t2_shartnoma(id bigint primary key, kompaniya_id bigint, raqam text, nom text, taraf text, summa_bez_nds numeric, holat text, asosiy boolean);
  create table t2_tolov(id bigint primary key, kompaniya_id bigint, shartnoma_id bigint, sana date, summa numeric, tur text, holat text);
  create table t2_qarz_asos(id bigint primary key, kompaniya_id bigint, shartnoma_id bigint, tur text, sklad_harakat_id bigint, tolov_id bigint, holat text);
  create table t2_akt(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, raqam text, oy date, holat text);
  create table t2_qator(id bigint primary key, kod text, nom text, birlik text, kat text);
  create table t2_akt_qator(id bigint primary key, akt_id bigint, qator_id bigint, kompaniya_id bigint, hajm numeric, narx numeric, summa numeric);
  create table azo(actor bigint, komp bigint, huquq text[]);
  create table audit(k bigint, amal text);
  -- obyekt doirasi: yozuvi bor aktor faqat o'sha obyektlarni ko'radi (20261108000000 dagi ofis roli qoidasi)
  create table doira(actor bigint, obyekt bigint);
  create function _t2_obyekt_doira_ok(a bigint, k bigint, o bigint) returns boolean language sql stable as $$
    select exists (select 1 from azo where actor = a and komp = k) and (o is null or (exists (select 1 from t2_obyekt x where x.id = o and x.kompaniya_id = k)
      and (not exists (select 1 from doira d where d.actor = a) or exists (select 1 from doira d where d.actor = a and d.obyekt = o)))) $$;
  create function t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) returns void language plpgsql as $$ begin
    if not exists (select 1 from azo where actor = a and komp = k) then raise exception 'AZO_EMAS' using errcode = '42501'; end if; end $$;
  create function t2_permission_allowed_v2(k bigint, a bigint, p text) returns boolean language sql as $$
    select exists (select 1 from azo where actor = a and komp = k and p = any(huquq)) $$;
  create function t2_require_permission_v2(k bigint, a bigint, p text) returns void language plpgsql as $$ begin
    if not t2_permission_allowed_v2(k, a, p) then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if; end $$;
  create function t2_audit_yoz(k bigint, amal text, t text, id bigint, m text, kim text, x text) returns void language sql as $$ insert into audit values (k, amal) $$;
  -- yadro (20270204001200 dan aynan nusxa)
  create function _t2_sklad_summa_v1(p_obyomi numeric, p_narx numeric) returns numeric language sql immutable as $$
    select case when p_obyomi is null or p_narx is null then null else round(p_obyomi * p_narx, 2) end $$;

  insert into t2_kompaniya values (1), (2);
  insert into t2_obyekt values (10, 1, 'Obyekt A'), (11, 1, 'Obyekt B'), (20, 2, 'Begona');
  insert into t2_kontragent values (500, 1, 'ООО «Синтетик»', '123456789');
  insert into t2_sklad_bog(sklad_id, obyekt_id, holat) values (7, 10, 'faol'), (8, 10, 'faol'), (8, 11, 'faol');
  -- kirimlar: 101 (raqam «06», sklad 7 -> obyekt 10), 102 (raqamsiz, narxli), 103 (raqamsiz, narxsiz), 104 (storno qilingan), 105 (o'sha faktura «№ 6», sklad 8 -> aralash)
  insert into t2_sklad_harakat values
    (101, 1, null, 'prixod', '2026-11-02', 'Бетон В25', 'м3', 10, null, 'faol', 'ombor_prixod_v1', 125000.50, '06', 500, null, 7, null),
    (102, 1, null, 'prixod', '2026-11-03', 'Бетон В25', 'м3', 4, 'Boshqa yetkazuvchi', 'faol', 'c11_import', 30000, null, null, null, 7, null),
    (103, 1, null, 'prixod', '2026-11-04', 'Арматура', 'т', 2, 'Boshqa yetkazuvchi', 'faol', 'c11_import', null, ' ', null, null, 7, null),
    (104, 1, null, 'prixod', '2026-11-05', 'Бетон В25', 'м3', 1, 'X', 'faol', 'c11_import', 5, null, null, null, 7, null),
    (199, 1, null, 'rasxod', '2026-11-05', 'Бетон В25', 'м3', 1, null, 'faol', 'c11_import', null, null, null, null, 7, 104),
    (105, 1, null, 'prixod', '2026-11-06', 'Песок', 'м3', 2.5, 'синтетик', 'faol', 'ombor_prixod_v1', 1000, '№ 6', null, null, 8, null),
    (201, 2, 20, 'prixod', '2026-11-06', 'Бетон В25', 'м3', 9, 'Z', 'faol', 'x', 1, null, null, null, null, null);
  insert into t2_faktura values (300, 1, '6', '2026-11-01', 'Синтетик', '123456789', 1402805.60, 'faol'), (301, 1, '006', '2026-11-01', 'ООО Синтетик', null, 1402805.60, 'faol');
  insert into t2_shartnoma values (400, 1, 'SH-1', 'Yetkazish', 'Синтетик', 5000000, 'faol', false), (401, 1, 'SH-2', 'Bosh', 'Buyurtmachi', 9, 'faol', true);
  insert into t2_tolov values (600, 1, 400, '2026-11-10', 700000, 'chiqim', 'faol'), (601, 1, 400, '2026-11-11', 1, 'chiqim', 'bekor'), (602, 1, 401, '2026-11-12', 5, 'kirim', 'faol');
  insert into t2_akt values (900, 1, 10, '3', '2026-11-01', 'tasdiqlangan'), (901, 2, 20, '1', '2026-11-01', 'qoralama');
  insert into t2_qator values (800, 'С101', 'Бетон  В25', 'м3', 'МАТ');
  insert into t2_akt_qator values (950, 900, 800, 1, 12, 140000, 1680000), (951, 901, 800, 2, 1, 1, 1);
  insert into doira values (14, 11);
  insert into azo values (11, 1, array['f2.read','warehouse.read','financial.read','warehouse.write','narx.read']), (12, 1, array['f2.read']), (13, 1, array['warehouse.read']),
    (14, 1, array['f2.read','warehouse.read','warehouse.write','narx.read']), (15, 1, array['f2.read','warehouse.read','procurement.write']), (21, 2, array['f2.read','warehouse.read']);
`);
await db.exec(sql);

// ── normallashtirish: frontend bilan paritet ──
for (const [kir, kut] of holatlar.raqam) eq((await rpc('_t2_zanjir_raqam_norm', kir)), kut, `raqam_norm(${JSON.stringify(kir)})`);
for (const [kir, kut] of holatlar.nom) eq((await rpc('_t2_zanjir_nom_kalit', kir)), kut, `nom_kalit(${JSON.stringify(kir)})`);
for (const [[k, r], kut] of holatlar.kalit) eq((await rpc('_t2_zanjir_faktura_kalit', k, r)), kut, `faktura_kalit(${k}, ${r})`);

// ── F-2 qatori zanjiri ──
let z = await rpc('t2_zanjir_qator_v1', 11, 1, 950);
ok(z.ok === true && z.qator.akt_qator_id === 950 && n(z.qator.hajm) === 12 && z.qator.nom === 'Бетон  В25', 'qator ma’lumoti');
ok(Array.isArray(z.kirimlar) && z.kirimlar.length === 0, 'qo‘lda bog‘ hali yo‘q');
const nomz = z.nomzodlar.map((x) => x.kirim_id).sort();
eq(nomz, [101, 102], 'nomzod: shu obyekt, shu material, faol prixod; storno/begona/rasxod yo‘q');
const k101 = z.nomzodlar.find((x) => x.kirim_id === 101);
ok(n(k101.summa) === 1250005 && k101.raqam === '06' && k101.raqam_manba === 'kirim', 'kirim summasi yadrodan: 10 × 125000,50');
ok(k101.faktura_kalit === 'nom:синтетик#6' && k101.faktura.id === 300 && k101.faktura.manba === 'raqam' && k101.faktura.takror_soni === 1, 'faktura raqam bo‘yicha (06 = 6), takror yozuv soni 1');
ok(k101.shartnoma_id === 400 && k101.shartnoma_manba === 'taraf_nomi', 'shartnoma: tarafi kontragentga teng yagona yetkazuvchi shartnomasi');
ok(k101.obyekt_id === 10 && k101.obyekt_manba === 'ombor' && k101.postavshik === 'ООО «Синтетик»', 'obyekt sklad bog‘idan; kontragent nomi');
ok(z.ruxsat.ombor === true && z.ruxsat.moliya === true && z.shartnomalar.length === 0 && z.tolovlar.length === 0, 'bog‘siz shartnoma/to‘lov yo‘q');

// ── yozish: bog' (idempotent), qayta bog' ──
const op1 = '00000000-0000-4000-8000-000000000001';
let w = await rpc('t2_zanjir_yoz_v1', 11, 1, op1, 'bog', JSON.stringify({ chap_tur: 'akt_qator', chap_id: 950, ong_tur: 'kirim', ong_id: 101, hajm: 10, summa: 1250005 }));
ok(w.ok === true && w.takror === false && w.bog_id > 0, 'bog‘ yozildi');
const bogId = w.bog_id;
w = await rpc('t2_zanjir_yoz_v1', 11, 1, op1, 'bog', JSON.stringify({ chap_tur: 'akt_qator', chap_id: 950, ong_tur: 'kirim', ong_id: 101 }));
ok(w.ok === true && w.takror === true && w.bog_id === bogId, 'shu operation_id — ikkinchi yozuv yo‘q');
w = await rpc('t2_zanjir_yoz_v1', 11, 1, '00000000-0000-4000-8000-000000000002', 'bog', JSON.stringify({ chap_tur: 'akt_qator', chap_id: 950, ong_tur: 'kirim', ong_id: 101 }));
ok(w.ok === true && w.bor_edi === true && w.bog_id === bogId, 'boshqa operation_id, lekin bog‘ bor — yangisi yaratilmaydi');
w = await rpc('t2_zanjir_yoz_v1', 11, 1, '00000000-0000-4000-8000-000000000003', 'bog', JSON.stringify({ chap_tur: 'kirim', chap_id: 101, ong_tur: 'akt_qator', ong_id: 950 }));
ok(w.ok === false && w.code === 'TUR_NOTOGRI', 'teskari tartib rad');
w = await rpc('t2_zanjir_yoz_v1', 11, 1, '00000000-0000-4000-8000-000000000004', 'bog', JSON.stringify({ chap_tur: 'akt_qator', chap_id: 950, ong_tur: 'kirim', ong_id: 201 }));
ok(w.ok === false && w.code === 'TOPILMADI', 'begona kompaniya kirimi bog‘lanmaydi');
w = await rpc('t2_zanjir_yoz_v1', 11, 1, '00000000-0000-4000-8000-000000000005', 'bog', JSON.stringify({ chap_tur: 'akt_qator', chap_id: 950, ong_tur: 'kirim', ong_id: 102, hajm: -1 }));
ok(w.ok === false && w.code === 'QIYMAT_NOTOGRI', 'manfiy hajm rad');
w = await rpc('t2_zanjir_yoz_v1', 11, 1, '00000000-0000-4000-8000-000000000006', 'bog', JSON.stringify({ chap_tur: 'kirim', chap_id: 101, ong_tur: 'shartnoma', ong_id: 400 }));
ok(w.ok === true, 'kirim -> shartnoma qo‘lda');

z = await rpc('t2_zanjir_qator_v1', 11, 1, 950);
ok(z.kirimlar.length === 1 && z.kirimlar[0].kirim_id === 101 && z.kirimlar[0].bog_id === bogId && n(z.kirimlar[0].bog_hajm) === 10, 'bog‘langan kirim hajmi bilan');
ok(z.kirimlar[0].shartnoma_manba === 'qolda', 'qo‘lda bog‘ ustun');
ok(!z.nomzodlar.some((x) => x.kirim_id === 101), 'bog‘langani nomzodda yo‘q');
ok(z.shartnomalar.length === 1 && z.shartnomalar[0].id === 400, 'shartnoma zanjirda');
eq(z.tolovlar.map((x) => [x.id, n(x.summa), x.manba]), [[600, 700000, 'shartnoma']], 'to‘lov shartnoma bo‘yicha; bekor to‘lov yo‘q; boshqa shartnoma to‘lovi yo‘q');

// ruxsatlar: f2.read bor, ombor/moliya yo'q → bo'limlar «ko'rinmaydi» (null)
z = await rpc('t2_zanjir_qator_v1', 12, 1, 950);
ok(z.ok === true && z.kirimlar === null && z.nomzodlar === null && z.shartnomalar === null && z.tolovlar === null && z.ruxsat.ombor === false, 'ruxsatsiz bo‘limlar null');
await assert.rejects(rpc('t2_zanjir_qator_v1', 13, 1, 950), /PERMISSION_DENIED/); checks++;
z = await rpc('t2_zanjir_qator_v1', 11, 1, 951);
ok(z.ok === false && z.code === 'TOPILMADI', 'begona kompaniya F-2 qatori ko‘rinmaydi');
await assert.rejects(rpc('t2_zanjir_qator_v1', 21, 1, 950), /AZO_EMAS/); checks++;

// ── raqamsiz navbat ──
let q = await rpc('t2_zanjir_navbat_v1', 11, 1, null, 100);
eq(q.qatorlar.map((x) => x.kirim_id), [102, 103], 'navbat: raqamsiz faol prixodlar (storno va bo‘sh raqam hisobga olingan), summa bo‘yicha');
ok(q.jami.soni === 2 && n(q.jami.summa) === 120000 && q.jami.narxsiz_soni === 1, 'navbat summasi: 4 × 30000; narxsiz summaga qo‘shilmaydi');
ok(q.manbalar.length === 1 && q.manbalar[0].manba === 'c11_import' && q.manbalar[0].soni === 2, 'manba bo‘yicha');
q = await rpc('t2_zanjir_navbat_v1', 11, 1, 11, 100);
ok(q.jami.soni === 0 && q.jami.summa === null, 'boshqa obyekt: bo‘sh, summa NULL (0 emas)');
q = await rpc('t2_zanjir_navbat_v1', 11, 1, 20, 100);
ok(q.ok === false && q.code === 'OBYEKT_YOQ', 'begona obyekt');
// raqam to'ldirish → navbatdan chiqadi
w = await rpc('t2_zanjir_yoz_v1', 11, 1, '00000000-0000-4000-8000-000000000010', 'raqam', JSON.stringify({ kirim_id: 102, raqam: ' 012 ' }));
ok(w.ok === true && w.raqam_norm === '12', 'raqam to‘ldirildi');
w = await rpc('t2_zanjir_yoz_v1', 11, 1, '00000000-0000-4000-8000-000000000011', 'raqam', JSON.stringify({ kirim_id: 103, raqam: '  ' }));
ok(w.ok === false && w.code === 'RAQAM_NOTOGRI', 'bo‘sh raqam rad');
q = await rpc('t2_zanjir_navbat_v1', 11, 1, null, 100);
ok(q.jami.soni === 1 && q.jami.summa === null && q.jami.narxsiz_soni === 1, 'to‘ldirilgan kirim navbatdan chiqdi; qolgani narxsiz — summa NULL');
await assert.rejects(rpc('t2_zanjir_navbat_v1', 12, 1, null, 100), /PERMISSION_DENIED/); checks++;

// ── fakturalar: bitta faktura = bitta yozuv; belgisiz jamiga kirmaydi ──
let f = await rpc('t2_zanjir_fakturalar_v1', 11, 1, null, 200);
const sin = f.fakturalar.find((x) => x.kalit === 'nom:синтетик#6');
ok(sin && sin.kirim_soni === 2 && n(sin.kirim_summa) === 1252505 && sin.yozuv_soni === 2 && sin.faktura_id === 300, '«06», «№ 6», «6», «006» — bitta faktura; 1250005 + 2500');
eq([...sin.variantlar].sort(), ['006', '06', '6', '№ 6'], 'raqam variantlari ko‘rinadi');
ok(sin.obyekt_id === null && sin.obyekt_manba === 'belgisiz', 'kirim 105 skladi ikki obyektda — faktura belgisiz');
const b12 = f.fakturalar.find((x) => x.kalit === 'nom:boshqa yetkazuvchi#12');
ok(b12 && b12.obyekt_id === 10 && b12.obyekt_manba === 'ombor' && n(b12.kirim_summa) === 120000, 'to‘ldirilgan raqamli faktura — sklad obyekti');
ok(n(f.jami.summa) === 120000 && f.jami.belgisiz_soni === 1 && n(f.jami.belgisiz_summa) === 1252505 && f.jami.takror_yozuv_soni === 1, 'belgisiz faktura jamiga kirmaydi, alohida');
f = await rpc('t2_zanjir_fakturalar_v1', 11, 1, 10, 200);
ok(n(f.jami.summa) === 120000 && f.fakturalar.some((x) => x.obyekt_manba === 'belgisiz'), 'obyekt bo‘yicha: belgisizi ro‘yxatda, jamida yo‘q');
// teg: fakturani 10-obyektga belgilash
w = await rpc('t2_zanjir_yoz_v1', 11, 1, '00000000-0000-4000-8000-000000000020', 'teg', JSON.stringify({ kalit: 'nom:синтетик#6', obyekt_id: 10, tegishli: true }));
ok(w.ok === true && w.teg_id > 0, 'teg yozildi');
w = await rpc('t2_zanjir_yoz_v1', 11, 1, '00000000-0000-4000-8000-000000000021', 'teg', JSON.stringify({ kalit: 'nom:синтетик#6', obyekt_id: 20, tegishli: true }));
ok(w.ok === false && w.code === 'OBYEKT_YOQ', 'begona obyektga teg rad');
w = await rpc('t2_zanjir_yoz_v1', 11, 1, '00000000-0000-4000-8000-000000000022', 'teg', JSON.stringify({ kalit: 'yomon', obyekt_id: 10 }));
ok(w.ok === false && w.code === 'KALIT_NOTOGRI', 'noto‘g‘ri kalit rad');
f = await rpc('t2_zanjir_fakturalar_v1', 11, 1, 10, 200);
ok(n(f.jami.summa) === 1372505 && f.jami.belgisiz_soni === 0, 'teg qo‘yilgach obyekt jamiga kirdi: 120000 + 1252505');
const tg = f.fakturalar.find((x) => x.kalit === 'nom:синтетик#6');
ok(tg.obyekt_manba === 'teg' && tg.teg.actor_id === 11, 'kim belgilagani ko‘rinadi');
// «tegishli emas» → obyekt ro'yxatidan chiqadi
w = await rpc('t2_zanjir_yoz_v1', 11, 1, '00000000-0000-4000-8000-000000000023', 'teg', JSON.stringify({ kalit: 'nom:синтетик#6', tegishli: false }));
ok(w.ok === true, 'tegishli emas');
f = await rpc('t2_zanjir_fakturalar_v1', 11, 1, null, 200);
ok(f.jami.tegishli_emas_soni === 1 && n(f.jami.summa) === 120000 && f.jami.belgisiz_soni === 0, 'tegishli emas — jamida ham, belgisizda ham yo‘q');
// teg kirim zanjirida ham ko'rinadi
z = await rpc('t2_zanjir_qator_v1', 11, 1, 950);
ok(z.kirimlar[0].obyekt_manba === 'tegishli_emas' && z.kirimlar[0].obyekt_id === null, 'faktura tegi kirim obyektini belgilaydi');

// ── obyekt doirasi: 14 faqat 11-obyektga biriktirilgan, 950-qator 10-obyektniki ──
const uuid = (n) => `00000000-0000-4000-8000-0000000001${String(n).padStart(2, '0')}`;
z = await rpc('t2_zanjir_qator_v1', 14, 1, 950);
ok(z.ok === false && z.code === 'TOPILMADI', 'doiradan tashqari obyekt F-2 qatori ko‘rinmaydi');
q = await rpc('t2_zanjir_navbat_v1', 14, 1, 10, 100);
ok(q.ok === false && q.code === 'OBYEKT_YOQ', 'doiradan tashqari obyekt navbati yopiq');
q = await rpc('t2_zanjir_navbat_v1', 14, 1, null, 100);
ok(q.ok === true && !q.qatorlar.some((x) => x.kirim_id === 103), 'obyektsiz so‘rovda begona obyekt kirimi yo‘q');
f = await rpc('t2_zanjir_fakturalar_v1', 14, 1, null, 200);
ok(!f.fakturalar.some((x) => x.obyekt_id === 10) && f.jami.summa === null, 'begona obyekt fakturasi va summasi yo‘q');
for (const [i, [amal, yuk]] of [['bog', { chap_tur: 'akt_qator', chap_id: 950, ong_tur: 'kirim', ong_id: 105 }], ['bog_bekor', { bog_id: bogId }],
  ['raqam', { kirim_id: 103, raqam: '77' }], ['teg', { kalit: 'kirim:103', obyekt_id: 11 }]].entries()) {
  w = await rpc('t2_zanjir_yoz_v1', 14, 1, uuid(i), amal, JSON.stringify(yuk));
  ok(w.ok === false && w.code === 'TOPILMADI', `doiradan tashqari yozuv rad: ${amal}`);
}
w = await rpc('t2_zanjir_yoz_v1', 14, 1, uuid(9), 'teg', JSON.stringify({ kalit: 'nom:x#1', obyekt_id: 10 }));
ok(w.ok === false && w.code === 'OBYEKT_YOQ', 'doiradan tashqari obyektga belgilab bo‘lmaydi');
// ── narx va moliya ruxsati: 15 da narx.read va financial.read yo'q ──
z = await rpc('t2_zanjir_qator_v1', 15, 1, 950);
ok(z.ruxsat.narx === false && z.kirimlar.length === 1 && z.kirimlar[0].narx === null && z.kirimlar[0].summa === null && z.kirimlar[0].faktura.summa === null, 'narx.read yo‘q: kirim narxi va faktura summasi chiqmaydi');
ok(n(z.kirimlar[0].obyomi) === 10 && z.shartnomalar === null, 'miqdor ko‘rinadi, shartnoma yashirin');
f = await rpc('t2_zanjir_fakturalar_v1', 15, 1, null, 200);
ok(f.ruxsat.narx === false && f.fakturalar.length > 0 && f.fakturalar.every((x) => x.kirim_summa === null && x.hujjat_summa === null), 'fakturalar summasiz');
q = await rpc('t2_zanjir_navbat_v1', 15, 1, null, 100);
ok(q.ruxsat.narx === false && q.jami.summa === null, 'navbat summasiz');
w = await rpc('t2_zanjir_yoz_v1', 15, 1, uuid(20), 'bog', JSON.stringify({ chap_tur: 'kirim', chap_id: 103, ong_tur: 'shartnoma', ong_id: 400 }));
ok(w.ok === false && w.code === 'TOPILMADI', 'shartnomani ko‘rmaydigan odam unga bog‘ qo‘ymaydi');
w = await rpc('t2_zanjir_yoz_v1', 11, 1, uuid(21), 'bog', JSON.stringify({ chap_tur: 'akt_qator', chap_id: 950, ong_tur: 'kirim', ong_id: 104 }));
ok(w.ok === false && w.code === 'TOPILMADI', 'bekor qilingan (storno) kirim bog‘lanmaydi');
// ── nomzod: boshqa obyektga kirgan 80 ta yangiroq kirim shu obyekt kirimini siqib chiqarmaydi ──
await db.exec(`insert into t2_sklad_harakat select 1000 + i, 1, 11, 'prixod', '2026-12-01', 'Бетон В25', 'м3', 1, 'Y', 'faol', 'x', 1, null, null, null, null, null from generate_series(1, 80) i`);
z = await rpc('t2_zanjir_qator_v1', 11, 1, 950);
eq(z.nomzodlar.map((x) => x.kirim_id), [102], 'nomzod: obyekt filtri cheklovdan oldin');

// bog' bekor
w = await rpc('t2_zanjir_yoz_v1', 11, 1, '00000000-0000-4000-8000-000000000030', 'bog_bekor', JSON.stringify({ bog_id: bogId }));
ok(w.ok === true && w.takror === false, 'bog‘ bekor');
w = await rpc('t2_zanjir_yoz_v1', 11, 1, '00000000-0000-4000-8000-000000000031', 'bog_bekor', JSON.stringify({ bog_id: bogId }));
ok(w.ok === true && w.takror === true, 'qayta bekor — takror');
z = await rpc('t2_zanjir_qator_v1', 11, 1, 950);
ok(z.kirimlar.length === 0, 'bekor bog‘ zanjirda yo‘q');
// yozish ruxsati
await assert.rejects(rpc('t2_zanjir_yoz_v1', 13, 1, '00000000-0000-4000-8000-000000000040', 'raqam', JSON.stringify({ kirim_id: 103, raqam: '1' })), /PERMISSION_DENIED/); checks++;
w = await rpc('t2_zanjir_yoz_v1', 11, 1, null, 'raqam', JSON.stringify({ kirim_id: 103, raqam: '1' }));
ok(w.ok === false && w.code === 'OPERATION_ID_KERAK', 'operation_id majburiy');
w = await rpc('t2_zanjir_yoz_v1', 11, 1, '00000000-0000-4000-8000-000000000041', 'boshqa', JSON.stringify({}));
ok(w.ok === false && w.code === 'AMAL_NOMALUM', 'noma’lum amal');
ok((await db.query(`select count(*)::int c from audit where amal like 'zanjir_%'`)).rows[0].c >= 6, 'audit yozildi');

// huquqlar
const p = (await db.query(`select has_function_privilege('authenticated','public.t2_zanjir_yoz_v1(bigint,bigint,uuid,text,jsonb)','execute') a,
  has_function_privilege('service_role','public.t2_zanjir_yoz_v1(bigint,bigint,uuid,text,jsonb)','execute') s`)).rows[0];
ok(p.a === false && p.s === true, 'faqat service_role');
const acc = await db.query(acceptance);
ok(acc.rows.length >= 12 && acc.rows.every((x) => x.ok === true), 'acceptance: hammasi true ' + JSON.stringify(acc.rows.filter((x) => x.ok !== true)));
await db.exec(rollback);
ok((await db.query(`select to_regclass('public.t2_zanjir_bog') t`)).rows[0].t === null, 'rollback jadvalni olib tashlaydi');
await db.exec(sql); ok(true, 'qayta qo‘llash (idempotent)');
await db.exec(sql); ok(true, 'ikkinchi marta qo‘llash');
console.log(`zanjir-taminot-pglite: ${checks} tekshiruv OK`);
