// M-29 qo'shimcha manbalari (20270303160000): sabablar, obyektlararo ko'chirish, tasdiqlangan nomlar, davrlar holati; qabul qilingan
// spisaniya qatorlari. FAQAT sintetik pglite; prod DB ga tegilmaydi.
// Ishga tushirish: PGLITE_DIR=<...>/@electric-sql/pglite node supabase/tests/m29-manba-pglite.mjs
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const sql = (f) => readFile(new URL(`../migrations/${f}.sql`, import.meta.url), 'utf8');
const MIG = '20270303160000_t2_m29_manba_v1';

const db = new PGlite();
await db.exec(`
create role anon; create role authenticated; create role service_role;
create table public.t2_kompaniya(id bigint primary key, nom text);
create table public.t2_obyekt(id bigint primary key, nom text, kompaniya_id bigint not null);
create table public.t2_foydalanuvchi(id bigint primary key, ism text);
create table public.t2_qator(id bigint generated always as identity primary key, obyekt_id bigint, kompaniya_id bigint, ota_id bigint, tur text, kod text, nom text, birlik text, hajm numeric, norma numeric, versiya_holat text default 'faol');
create table public.t2_akt_qator(id bigint generated always as identity primary key);
create table public.t2_buyurtma_qator(id bigint primary key, zayavka_id bigint);
create table public.t2_erp_taminot(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, status text, requested_qty numeric, delivered_qty numeric, version int default 1);
create table public.t2_procurement_request_operation(kompaniya_id bigint, operation_id uuid, request_id bigint, action text, result_version int, primary key (kompaniya_id, operation_id));
create table public.t2_sklad_harakat(id bigint generated always as identity primary key, kompaniya_id bigint not null, obyekt_id bigint, operatsiya text not null, turi text default 'mat',
  sana date not null, nomi text not null, birligi text, obyomi numeric not null, izoh text, manba text, holat text default 'faol', kim text, postavshik text, buyurtma_id bigint, buyurtma_qator_id bigint,
  c11_sklad_id bigint, c11_juft_id bigint, c11_kontragent_id bigint, c11_storno_of_id bigint);
create table public.t2_sklad_qoldiq(id bigint generated always as identity primary key, kompaniya_id bigint, obyekt_id bigint, turi text, nomi text, birligi text, qoldiq numeric default 0,
  versiya int default 0, oxirgi_harakat timestamptz, unique (obyekt_id, nomi));
create table public.t2_material_alias(id bigint generated always as identity primary key, alias_nom text not null, kanonik_nom_key text not null, kanonik_birlik_key text, kompaniya_id bigint, holat text not null default 'faol');
create table public.ruxsat(kompaniya_id bigint, actor_id bigint, perm text);
create function public.t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) returns text language plpgsql as $f$
begin if not exists (select 1 from public.ruxsat where kompaniya_id = k and actor_id = a) then raise exception 'NOT_MEMBER' using errcode = '42501'; end if; return 'azo'; end $f$;
create function public.t2_permission_allowed_v2(k bigint, a bigint, p text) returns boolean language sql stable as $f$ select exists (select 1 from public.ruxsat where kompaniya_id = k and actor_id = a and perm = p) $f$;
create function public.t2_require_permission_v2(k bigint, a bigint, p text) returns void language plpgsql as $f$
begin if not public.t2_permission_allowed_v2(k, a, p) then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if; end $f$;
create function public.t2_audit_yoz(k bigint, a text, b text, c bigint, d text, e text, f text) returns void language sql as $f$ select $f$;
create function public.t2_ombor_kirish_v1(a bigint, k bigint, s bigint, yoz boolean) returns text language sql as $f$ select 'OK' $f$;
insert into public.t2_kompaniya values (1, 'A'), (2, 'B');
-- Doira (haqiqiy _t2_obyekt_doira_ok 20270220100000): 30 - brigadir, faqat 1-obyektga biriktirilgan.
create table public.doira(actor bigint, obyekt bigint); insert into public.doira values (30, 1);
create function public._t2_obyekt_doira_ok(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint) returns boolean language sql stable as
  $$ select not exists (select 1 from public.doira d where d.actor = p_actor_id) or exists (select 1 from public.doira d where d.actor = p_actor_id and d.obyekt = p_obyekt_id) $$;
insert into public.t2_obyekt values (1, 'O1', 1), (2, 'O2', 1), (3, 'OB', 2);
insert into public.t2_foydalanuvchi values (10, 'Prorab'), (11, 'PTO'), (12, 'Omborchi'), (13, 'Bugalter'), (15, 'Mehmon'), (20, 'B'), (30, 'Brigadir');
insert into public.ruxsat values (1, 10, 'fakt.write'), (1, 10, 'fakt.read'), (1, 11, 'f2.approve'), (1, 11, 'fakt.read'), (1, 12, 'warehouse.receive'), (1, 12, 'warehouse.read'),
  (1, 13, 'accounting.approve'), (1, 13, 'warehouse.read'), (1, 15, 'financial.read'), (2, 20, 'fakt.read'), (1, 30, 'fakt.read');
insert into public.t2_qator(obyekt_id, kompaniya_id, tur, kod, nom, birlik) values (1, 1, 'mat', 'C1', 'SEMENT', 'т');
insert into public.t2_sklad_qoldiq(kompaniya_id, obyekt_id, turi, nomi, birligi, qoldiq) values (1, 1, 'mat', 'Sement', 'т', 1000);
`);
await db.exec(await sql('20261106680000_t2_m29_chiqim_v1'));
await db.exec(await sql('20270212009100_t2_m29_chiqim_qator_v1'));
await db.exec(await sql('20270212009200_t2_sklad_mjsh_spisaniya_v1'));
await assert.rejects(db.exec(await sql(MIG)), /avval/); // talab qilingan migratsiyalarsiz qo'llanmaydi
await db.exec('rollback');
await db.exec(await sql('20270117000004_t2_ombor_lugat_v1'));
await db.exec(await sql('20270301170000_t2_ombor_qayd_v1'));
// Ko'chirish jadvallari haqiqiy migratsiyadan (qolgan qismi buxgalteriyaga bog'liq — kerak emas).
const bk = await sql('20270218140000_t2_bux_kuchli_v1');
const i0 = bk.indexOf('create table if not exists public.t2_sklad_kochirish ('), i1 = bk.indexOf('alter table public.t2_sklad_kochirish enable row level security');
assert.ok(i0 > 0 && i1 > i0);
await db.exec(bk.slice(i0, i1));
// Markaziy ombor ustunlarisiz (20261211110000) ham qo'llanmaydi — chala javob o'rniga aniq xato.
await assert.rejects(db.exec(await sql(MIG)), /20261211110000/); await db.exec('rollback');
await db.exec('alter table public.t2_sklad_harakat add column c11_hedef_obyekt_id bigint');
await db.exec(await sql(MIG));
await db.exec(await sql(MIG)); // qayta qo'llash xavfsiz
const q = async (s, p) => (await db.query(s, p)).rows;
const r1 = async (s, p) => Object.values((await q(s, p))[0])[0];
for (const r of await q(await sql(`${MIG}.acceptance`))) assert.equal(r.ok, true, r.tekshiruv);

const manba = (actor, obyekt = 1, kompaniya = 1) => r1('select public.t2_m29_manba_v1($1, $2, $3) r', [actor, kompaniya, obyekt]);
const holat = () => r1('select public.t2_sklad_mjsh_holat_v1(10, 1, 1) r');

// Ruxsat va doira.
assert.deepEqual(await manba(10), { ok: true, obyekt_id: 1, sabablar: [], kochirish: [], togridan: [], nomlar: [], nomlar_kesildi: false, davrlar: [] });
assert.equal((await manba(12)).ok, true); // warehouse.read ham yetadi
await assert.rejects(manba(15), /PERMISSION_DENIED/);
await assert.rejects(manba(20), /NOT_MEMBER/);
assert.equal((await manba(10, 3)).code, 'OBYEKT_BEGONA');
assert.deepEqual([(await manba(30, 1)).ok, await manba(30, 2)], [true, { ok: false, code: 'OBYEKT_BEGONA' }]); // brigadir: faqat o'z obyekti

// Spisaniya: PTO sababi bilan -> MJSh -> bugalter.
const t0 = await r1(`select public.t2_sklad_mjsh_tayinla_v1(13, 1, 1, 12, 'buyruq', $1::uuid) r`, [randomUUID()]);
await r1(`select public.t2_sklad_mjsh_qabul_v1(12, 1, $1, '[]'::jsonb, $2::uuid) r`, [t0.akt_id, randomUUID()]);
const yarat = (davr, miqdor, norma) => r1(`select public.t2_m29_tasdiq_yarat_v1(10, 1, 1, $1, $2::jsonb, $3::uuid) r`, [davr, [{ nomi: 'Sement', birligi: 'т', miqdor, norma, qatorlar: [{ qator_id: 1 }] }], randomUUID()]);
const pto = (id, qaror, sabablar, izoh = null) => r1(`select public.t2_m29_tasdiq_pto_v1(11, 1, $1, $2, $3::jsonb, $4, $5::uuid) r`, [id, qaror, sabablar, izoh, randomUUID()]);
const mjsh = (id, qaror, izoh = null) => r1(`select public.t2_m29_tasdiq_mjsh_v1(12, 1, $1, $2, $3, $4::uuid) r`, [id, qaror, izoh, randomUUID()]);
const bug = (id, qaror, izoh = null) => r1(`select public.t2_m29_tasdiq_bugalter_v1(13, 1, $1, $2, $3, $4::uuid) r`, [id, qaror, izoh, randomUUID()]);
const sabab = (matn) => [{ nomi: 'Sement', birligi: 'т', sabab: matn }];

const a = await yarat('2026-08', 12, 10);
assert.deepEqual((await manba(10)).davrlar, [{ davr: '2026-08', spisaniya: 'pto_kutmoqda', bajarildi: false }]);
assert.equal((await pto(a.tasdiq_id, 'tasdiq', sabab('Qayta quyildi'))).ok, true);
assert.equal((await mjsh(a.tasdiq_id, 'tasdiq')).ok, true);
assert.equal((await bug(a.tasdiq_id, 'qabul')).ok, true);
// Qabul qilingan spisaniya: qatorlar endi qaytadi (avval null — chop etiladigan akt bo'sh edi).
const h1 = (await holat()).spisaniyalar[0];
assert.equal(h1.holat, 'qabul_qilindi'); assert.equal(h1.qatorlar.length, 1); assert.equal(Number(h1.qatorlar[0].miqdor), 12);
let m = await manba(10);
assert.deepEqual(m.davrlar, [{ davr: '2026-08', spisaniya: 'qabul_qilindi', bajarildi: true }]);
assert.equal(m.sabablar.length, 1);
assert.deepEqual([m.sabablar[0].manba, m.sabablar[0].davr, m.sabablar[0].nomi, m.sabablar[0].birligi, m.sabablar[0].sabab], ['pto', '2026-08', 'Sement', 'т', 'Qayta quyildi']);
// PTO tasdiqlab, MJSh rad etgan spisaniya: sababi hisobotga chiqmaydi, qatorlari null.
const b = await yarat('2026-09', 20, 10);
await pto(b.tasdiq_id, 'tasdiq', sabab('Bekor bo‘ladi'));
await mjsh(b.tasdiq_id, 'rad', 'Miqdor noto‘g‘ri');
m = await manba(10);
assert.deepEqual(m.sabablar.map((s) => s.sabab), ['Qayta quyildi']);
assert.deepEqual(m.davrlar[1], { davr: '2026-09', spisaniya: 'rad_etildi', bajarildi: false });
assert.equal((await holat()).spisaniyalar.find((s) => s.davr === '2026-09').qatorlar, null);

// Omborchi: har oyning oxirgi yozuvi; bo'sh izoh tashlanadi; boshqa obyekt aralashmaydi.
const qayd = (obyekt, sana, qatorlar) => r1(`select public.t2_ombor_qayd_yoz_v1(12, 1, 5, 'perasxod', $1, $2::date, $3::jsonb, $4::uuid) r`, [obyekt, sana, { izoh: {}, qatorlar }, randomUUID()]);
await qayd(1, '2026-10-05', [{ nom: 'Sement', birlik: 'т', izoh: 'eski sabab' }]);
await qayd(1, '2026-10-20', [{ nom: 'Sement', birlik: 'т', izoh: ' Yomg‘irda buzildi ' }, { nom: 'Qum', birlik: 'м3', izoh: '' }]);
await qayd(2, '2026-10-21', [{ nom: 'Sement', birlik: 'т', izoh: 'boshqa obyekt' }]);
m = await manba(10);
assert.deepEqual(m.sabablar.filter((s) => s.manba === 'omborchi'), [{ manba: 'omborchi', davr: '2026-10', sana: '2026-10-20', nomi: 'Sement', birligi: 'т', sabab: 'Yomg‘irda buzildi', davr_manba: 'sana' }]);
// Yangi yozuv oyini o'zi aytadi (malumot.davr): oktabr sababi dekabrda saqlansa ham oktabrniki; o'sha oyning oxirgi yozuvi kuchda.
const qayd2 = (sana, davr, qatorlar) => r1(`select public.t2_ombor_qayd_yoz_v1(12, 1, 5, 'perasxod', 1, $1::date, $2::jsonb, $3::uuid) r`, [sana, { davr, izoh: {}, qatorlar }, randomUUID()]);
await qayd2('2026-12-02', '2026-10', [{ nom: 'Sement', birlik: 'т', izoh: 'birinchi matn' }]);
await qayd2('2026-12-03', '2026-10', [{ nom: 'Sement', birlik: 'т', izoh: 'oktabrda qolip qiyshaygan' }]);
await qayd2('2026-12-04', 'buzuq', [{ nom: 'Sement', birlik: 'т', izoh: 'oyi noto‘g‘ri yozilgan' }]);
m = await manba(10);
assert.deepEqual(m.sabablar.filter((s) => s.manba === 'omborchi').map((s) => [s.davr, s.davr_manba, s.sana, s.sabab]), [
  ['2026-10', 'sana', '2026-10-20', 'Yomg‘irda buzildi'], ['2026-10', 'tanlangan', '2026-12-03', 'oktabrda qolip qiyshaygan'], ['2026-12', 'sana', '2026-12-04', 'oyi noto‘g‘ri yozilgan']]);
assert.equal(m.sabablar.find((s) => s.manba === 'pto').davr_manba, 'tanlangan');

// Ko'chirish: har obyekt o'z tomonini ko'radi; bekor qilingani kirmaydi.
await db.exec(`insert into public.t2_sklad_kochirish(kompaniya_id, raqam, sana, beruvchi_obyekt_id, qabul_obyekt_id, sabab, sorov, operation_id, yozdi) values
  (1, 1, '2026-10-10', 1, 2, 'kerak', '{}', gen_random_uuid(), 12), (1, 2, '2026-10-11', 1, 2, 'xato', '{}', gen_random_uuid(), 12);
  update public.t2_sklad_kochirish set holat = 'bekor', bekor_qildi = 12, bekor_vaqt = now(), bekor_sabab = 'xato' where raqam = 2;
  insert into public.t2_sklad_kochirish_harakat(kochirish_id, qator_no, tomon, obyekt_id, nomi, birligi, miqdor)
  select k.id, 1, t.tomon, case t.tomon when 'chiqim' then 1 else 2 end, 'Sement', 'т', 7.5 from public.t2_sklad_kochirish k cross join (values ('chiqim'), ('kirim')) t(tomon);`);
assert.deepEqual((await manba(10)).kochirish, [{ sana: '2026-10-10', tomon: 'chiqim', nomi: 'Sement', birligi: 'т', miqdor: 7.5, raqam: 1 }]);
assert.deepEqual((await manba(10, 2)).kochirish.map((k) => [k.tomon, k.miqdor]), [['kirim', 7.5]]);

// Eski to'g'ridan chiqimlar: markazdan obyekt nomiga yozilgan, obyekt skladiga ham, M-29 ga ham tushmagan (obyekt_id null, hedef = obyekt).
await db.exec(`insert into public.t2_sklad_harakat(id, kompaniya_id, obyekt_id, operatsiya, sana, nomi, birligi, obyomi, manba, holat, c11_hedef_obyekt_id, c11_storno_of_id, c11_juft_id) overriding system value values
  (901, 1, null, 'rasxod', '2026-08-05', 'Sement', 'т', 6, 'ombor_chiqim_v1', 'faol', 1, null, null),
  (902, 1, null, 'rasxod', '2026-08-25', 'Sement', 'т', 2.5, 'ombor_chiqim_v1', 'faol', 1, null, null),
  (903, 1, null, 'rasxod', '2026-08-06', 'Sement', 'т', 100, 'ombor_chiqim_v1', 'faol', 1, null, null),       -- to'liq bekor (tuzatish teskarisi)
  (904, 1, null, 'prixod', '2026-08-06', 'Sement', 'т', 100, 'ombor_tuzat_storno_v1', 'faol', null, null, 903),
  (905, 1, null, 'rasxod', '2026-08-07', 'Sement', 'т', 200, 'ombor_chiqim_v1', 'faol', 1, null, null),       -- to'liq bekor (c11 storno)
  (906, 1, null, 'prixod', '2026-09-01', 'Sement', 'т', 200, 'c11_warehouse_storno_v1', 'faol', null, 905, null),
  (907, 1, null, 'prixod', '2026-09-03', 'Sement', 'т', 1.5, 'ombor_chiqim_qaytarish_v1', 'faol', null, null, 901), -- qisman qaytgan, keyingi oyda
  (908, 1, null, 'prixod', '2026-09-03', 'Sement', 'т', 4, 'ombor_chiqim_qaytarish_v1', 'bekor', null, null, 901),   -- bekor qilingan qaytarish
  (909, 1, null, 'rasxod', '2026-08-08', 'Sement', 'т', 300, 'ombor_chiqim_v1', 'bekor', 1, null, null),
  (910, 1, null, 'rasxod', '2026-08-08', 'Sement', 'т', 400, 'ombor_chiqim_v1', 'faol', 2, null, null),       -- boshqa obyekt
  (911, 1, null, 'rasxod', '2026-08-08', 'Sement', 'т', 500, 'ombor_chiqim_v1', 'faol', null, null, null),    -- obyekti ko'rsatilmagan
  (912, 1, 1, 'prixod', '2026-11-08', 'Sement', 'т', 7, 'c11_berdim_obyekt_v1', 'faol', null, null, null),     -- yangi yo'l: ko'chirish jufti (kirim), to'g'ridan emas
  (913, 1, null, 'rasxod', '2026-11-08', 'Sement', 'т', 7, 'c11_warehouse_berdim_v1', 'faol', 1, null, 912),
  (914, 1, null, 'rasxod', '2026-08-09', 'Qum', 'м3', 9, 'ombor_chiqim_v1', 'faol', 1, null, null),
  (915, 2, null, 'rasxod', '2026-08-09', 'Qum', 'м3', 999, 'ombor_chiqim_v1', 'faol', 3, null, null),
  (916, 1, null, 'rasxod', '2026-08-10', 'Gips', 'кг', 80, 'ombor_chiqim_v1', 'faol', 1, null, null),         -- tuzatilgan: 80 o'rniga 30
  (917, 1, null, 'prixod', '2026-08-10', 'Gips', 'кг', 80, 'ombor_tuzat_storno_v1', 'faol', null, null, 916),
  (918, 1, null, 'rasxod', '2026-08-10', 'Gips', 'кг', 30, 'ombor_chiqim_v1', 'faol', 1, null, 916),
  -- avval qisman qaytgan (1,5), keyin ikki marta tuzatilgan: 6 -> 5 -> 5,5
  (919, 1, null, 'rasxod', '2026-08-11', 'Ohak', 'т', 6, 'ombor_chiqim_v1', 'faol', 1, null, null),
  (920, 1, null, 'prixod', '2026-08-12', 'Ohak', 'т', 1.5, 'ombor_chiqim_qaytarish_v1', 'faol', null, null, 919),
  (921, 1, null, 'prixod', '2026-08-11', 'Ohak', 'т', 6, 'ombor_tuzat_storno_v1', 'faol', null, null, 919),
  (922, 1, null, 'rasxod', '2026-08-11', 'Ohak', 'т', 5, 'ombor_chiqim_v1', 'faol', 1, null, 919),
  (923, 1, null, 'prixod', '2026-08-11', 'Ohak', 'т', 5, 'ombor_tuzat_storno_v1', 'faol', null, null, 922),
  (924, 1, null, 'rasxod', '2026-08-11', 'Ohak', 'т', 5.5, 'ombor_chiqim_v1', 'faol', 1, null, 922)`);
assert.deepEqual((await manba(10)).togridan, [
  { davr: '2026-08', nomi: 'Gips', birligi: 'кг', berildi: 30, qaytdi: 0, soni: 1 }, // asl (80) emas, ikkalasi (110) ham emas
  { davr: '2026-08', nomi: 'Ohak', birligi: 'т', berildi: 5.5, qaytdi: 1.5, soni: 1 }, // qaytarish tuzatishdan keyin ham saqlanadi, bir marta
  { davr: '2026-08', nomi: 'Qum', birligi: 'м3', berildi: 9, qaytdi: 0, soni: 1 },
  { davr: '2026-08', nomi: 'Sement', birligi: 'т', berildi: 8.5, qaytdi: 0, soni: 2 }, // 6 + 2,5; bekorlari yo'q
  { davr: '2026-09', nomi: 'Sement', birligi: 'т', berildi: 0, qaytdi: 1.5, soni: 0 },
]);
assert.deepEqual((await manba(10, 2)).togridan.map((x) => x.berildi), [400]);
assert.deepEqual((await manba(20, 3, 2)).togridan.map((x) => x.berildi), [999]);
assert.equal((await manba(30, 2)).togridan, undefined); // doiradan tashqari obyekt: hech narsa qaytmaydi

// Nomlar: kompaniyaniki va umumiysi; begona kompaniyaniki va o'chirilgani yo'q; kontragent lug'ati kirmaydi.
await db.exec(`insert into public.t2_material_alias(alias_nom, kanonik_nom_key, kompaniya_id, holat) values ('ПЦ400', 'ЦЕМЕНТ', null, 'faol'), ('Sement', 'ЦЕМЕНТ', 1, 'faol'), ('X', 'Y', 2, 'faol'), ('Z', 'W', 1, 'ochirilgan');
  insert into public.t2_ombor_lugat(kompaniya_id, tur, ibora, ibora_kalit, kanonik, birlik) values (1, 'material', 'semen', 'semen', 'Sement', 'т'), (1, 'kontragent', 'Akfa', 'akfa', 'Akfa MChJ', null), (2, 'material', 'q', 'q', 'w', null);`);
assert.deepEqual((await manba(10)).nomlar, [{ alias: 'Sement', kanonik: 'ЦЕМЕНТ', birlik: null }, { alias: 'semen', kanonik: 'Sement', birlik: 'т' }, { alias: 'ПЦ400', kanonik: 'ЦЕМЕНТ', birlik: null }]);

// Yetkazuvchiga qaytarilgan mol (minus kirim yozuvi, 20270303132000) moddiy javobgarga «tasdiqlanmagan kirim» bo'lib chiqmaydi.
const kirim = async () => { const h = await holat(); return [Number(h.tasdiqlanmagan_kirim), h.kirimlar.filter((x) => Number(x.miqdor) <= 0).length]; };
const [bor] = await kirim(); await q(`insert into public.t2_sklad_harakat(kompaniya_id, obyekt_id, operatsiya, sana, nomi, birligi, obyomi, manba) values (1, 1, 'prixod', '2026-09-02', 'Sinov sement', 'kg', 10, 'x'), (1, 1, 'prixod', '2026-09-03', 'Sinov sement', 'kg', -4, 'yetkazuvchiga_qaytarish')`);
assert.deepEqual(await kirim(), [bor + 1, 0]);

// Rollback: funksiya o'chadi, holat funksiyasi eski xulqiga qaytadi, ma'lumot qoladi.
await db.exec(await sql(`${MIG}.rollback`));
assert.equal(Number((await q(`select count(*) n from pg_proc where proname = 't2_m29_manba_v1'`))[0].n), 0);
assert.equal((await holat()).spisaniyalar.find((s) => s.davr === '2026-08').qatorlar, null);
assert.equal(Number((await q('select count(*) n from public.t2_m29_tasdiq'))[0].n), 2);
assert.deepEqual(await kirim(), [bor + 2, 1]); // 20270303132000 yo'q: ta'rif aynan eskisi
await db.exec('create table public.t2_yetkazuvchi_qaytarish(id bigint)'); await db.exec(await sql(MIG)); await db.exec(await sql(`${MIG}.rollback`)); assert.deepEqual(await kirim(), [bor + 1, 0]); // qo'llangan: sharti rollback da ham qoladi
await db.close();
console.log('m29-manba-pglite: OK');
