// YETKAZUVCHI — BUTUN ZANJIR (sintetik ma'lumot, hech qaysi bazaga ulanmaydi):
//   prays -> so'rov (tender) -> taklif -> g'olib/buyurtma -> qabul -> bajarilmoqda -> tayyor -> topshirildi (yuk xati izohda)
//   -> xaridor KAM qabul qiladi -> yakunlash (sklad + qarz asosi) -> rekvizit -> qarz -> to'lov holati. Har qadamda begona kompaniya rad etiladi.
//   PGLITE_DIR=<.../@electric-sql/pglite> node supabase/tests/yetkazuvchi-toliq-pglite.mjs
// HAQIQIY: F1 outbox/primitivlar, 20261108400000, ..410000, ..420000, 20261122000200, ..000300, 20261214600100, ..600300, 20270302230000 va ular
//   chaqiradigan t2_tomon_ruxsat_bor, t2_role_permissions_v2, t2_tender_taklif_ber_v1 ning migratsiyalardagi ENG OXIRGI ta'riflari.
// STUB: tashqi chegara — asos jadvallar, a'zolik tekshiruvi (rol -> t2_role_permissions_v2), t2_skladga_yozish, t2_narx_manba_yoz_v1, t2_audit_yoz.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { faylIboralari, jadvalDDL, oqi, songiTarif } from './lib/migratsiya-yuklash.mjs';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const G = { gacha: '20270302230000_z' }; // 10-bo'lim 20270303134000 ni ustiga qo'llaydi
const J = JSON.stringify;
const q = async (s, p = []) => (await db.query(s, p)).rows;
const rpc = async (fn, ...a) => (await q(`select public.${fn}(${a.map((_, i) => `$${i + 1}`).join(',')}) r`, a))[0].r;
let opN = 0; const op = () => `00000000-0000-4000-8000-${String(++opN).padStart(12, '0')}`;
let n = 0; const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; console.log('  ok ' + m); };
/** Begona aktor (kompaniya a'zosi emas) — 42501; begona kompaniya o'z nomidan — TOPILMADI. */
const rad = async (p, m) => { await assert.rejects(p, (e) => e.code === '42501', m); n++; console.log('  ok ' + m); };
const yukla = async (iboralar) => { for (const s of iboralar) await db.exec(s); };

await db.exec(`
  set check_function_bodies = off;
  create role anon; create role authenticated; create role service_role;
  create table public.t2_kompaniya(id bigint primary key, nom text, toliq_nom text, inn text, manzil text, faol boolean not null default true);
  create table public.t2_foydalanuvchi(id bigint primary key, ism text, holat text not null default 'faol');
  create table public.t2_azolik(foydalanuvchi_id bigint, kompaniya_id bigint, rol text, holat text not null default 'faol');
  create table public.t2_obyekt(id bigint primary key, nom text, kompaniya_id bigint, loyiha_id bigint, holat text not null default 'faol');
  create table public.t2_erp_taminot(id bigint primary key, kompaniya_id bigint);
  create table public.t2_shartnoma(id bigint primary key, kompaniya_id bigint, taraf text, asosiy boolean not null default false, holat text not null default 'faol');
  create table public.t2_shartnoma_bog(obyekt_id bigint, shartnoma_id bigint, holat text default 'faol');
  create table public.t2_document_registry(id bigint primary key, kompaniya_id bigint, document_type text);
  create table public.t2_tolov(id bigint primary key, kompaniya_id bigint, shartnoma_id bigint, tur text, summa numeric, holat text not null default 'faol');
  create table public.t2_sklad_harakat(id bigint generated always as identity primary key, kompaniya_id bigint, obyekt_id bigint, nomi text, miqdor numeric, holat text not null default 'faol', operation_id uuid,
    narx numeric, buyurtma_id bigint, buyurtma_qator_id bigint);
  create table public.t2_tomon_resurs(kalit text primary key, amallar text[], faol boolean default true);
  insert into public.t2_tomon_resurs values ('tolov_holati', '{korish}', true);
  create table public.t2_tomon_grant(id bigint generated always as identity primary key, aloqa_id bigint, beruvchi_kompaniya_id bigint, oluvchi_kompaniya_id bigint, resurs text,
    amallar text[] default '{korish}', loyiha_id bigint, obyekt_id bigint, shartnoma_id bigint, holat text default 'faol');
  create table public.t2_tomon_vakolat(id bigint, aloqa_id bigint, vakil_kompaniya_id bigint, beruvchi_kompaniya_id bigint, obyekt_id bigint, resurslar text[], amallar text[], holat text default 'faol');
  create function public.t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) returns text language plpgsql stable as $$
    declare v text; begin
      select rol into v from public.t2_azolik where kompaniya_id = k and foydalanuvchi_id = a and holat = 'faol';
      if v is null then raise exception 'faol a''zosi emas' using errcode = '42501'; end if; return v; end $$;
  create function public.t2_permission_allowed_v2(k bigint, a bigint, p text) returns boolean language sql stable as $$
    select exists (select 1 from public.t2_azolik z where z.kompaniya_id = k and z.foydalanuvchi_id = a and z.holat = 'faol' and p = any (public.t2_role_permissions_v2(z.rol))) $$;
  create function public.t2_require_permission_v2(k bigint, a bigint, p text) returns void language plpgsql stable as $$
    begin if not public.t2_permission_allowed_v2(k, a, p) then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if; end $$;
  create function public.t2_platforma_superadmin(a bigint) returns boolean language sql stable as 'select false';
  create table public.t2_obyekt_foydalanuvchi_ruxsat(obyekt_id bigint, foydalanuvchi_id bigint, holat text default 'faol');
  create function public.t2_audit_yoz(a bigint, b text, c text, d bigint, e text, f text, g text) returns void language sql as 'select null::void';
  create function public.t2_narx_manba_yoz_v1(a bigint, m jsonb, r jsonb, x text, i bigint, v integer, o uuid, k text) returns jsonb language sql as $$ select '{"ok":true,"id":1}'::jsonb $$;
  create function public.t2_skladga_yozish(k bigint, t text, o bigint, kat text, s date, nom text, b text, m numeric, y text, u1 text, u2 text, izoh text, op uuid, manba text, kim text) returns jsonb
    language plpgsql as $$ declare v bigint; begin
      insert into public.t2_sklad_harakat(kompaniya_id, obyekt_id, nomi, miqdor, operation_id) values (k, o, nom, m, op) returning id into v;
      return jsonb_build_object('ok', true, 'harakat_id', v); end $$;
`);
const F1 = '20261108000000_t2_ekotizim_f1_yadro_v1.sql';
await yukla(faylIboralari(F1, (s) => /(table if not exists|insert into) public\.(t2_outbox|t2_primitiv_tur|t2_primitiv_dalil|t2_bosqich_katalog|t2_baho) ?\(/.test(s) || /function public\.(t2_outbox_yoz|_t2_obyekt_doira_ok)\(/.test(s) && /^create/i.test(s)));
for (const [nom, k] of [['t2_permission_catalog_v2', 0], ['t2_role_permissions_v2', 1]]) await db.exec(songiTarif(nom, k, G).sql);
await db.exec(jadvalDDL('t2_tomon_aloqa', G)[0].sql);
for (const [nom, k] of [['_t2_tomon_ruxsat_togri', 5], ['t2_tomon_ruxsat_bor', 5]]) await db.exec(songiTarif(nom, k, G).sql);
for (const d of jadvalDDL('t2_qarz_asos', G)) await db.exec(d.sql.replace(/references public\.t2_buyurtma_qator\(id\) on delete set null/, ''));
for (const f of ['20261108400000_t2_birja_tender_baseline_v1', '20261108410000_t2_buyurtma_p3_v1', '20261108420000_t2_tender_rpc_p2_v1', '20261122000200_t2_tender_protsess_v1',
  '20261122000300_t2_buyurtma_searchpath_v1', '20261214600100_t2_yet_qabul_qqs_narx_manba_v1', '20261214600300_t2_yet_tolov_holati_v1', '20270302230000_t2_yet_ish_joyi_v1']) await db.exec(oqi(f + '.sql'));
await db.exec(songiTarif('t2_tender_taklif_ber_v1', 7, G).sql);
await db.exec('set check_function_bodies = on');
console.log('  ok haqiqiy migratsiyalar yuklandi'); n++;

// Xaridor 1 (boss 10), yetkazuvchi 7 (taminotchi 70), begona 9 (boss 90). Aloqa 1–7 faol; begonaning aloqasi yo'q.
await db.exec(`
  insert into t2_kompaniya(id, nom, toliq_nom, inn, manzil) values (1,'Sinov Xaridor','Sinov Xaridor MChJ','222222222','Sinov shahri'),(7,'Sinov Yetkazuvchi',null,null,null),(9,'Begona',null,null,null);
  insert into t2_foydalanuvchi(id) values (10),(70),(90);
  insert into t2_azolik values (10,1,'boss'),(70,7,'taminotchi'),(90,9,'boss');
  insert into t2_obyekt values (100,'Sinov obyekt',1);
  insert into t2_tomon_aloqa(taklif_kompaniya_id, qabul_kompaniya_id, taklif_rol, qabul_rol, holat, taklif_actor_id) values (1,7,'pudratchi','taminotchi','faol',10);
  insert into t2_shartnoma(id, kompaniya_id, taraf) values (5,1,'Sinov Yetkazuvchi');
`);
const X = [10, 1], Y = [70, 7], B = [90, 9];

/* 1. Prays-list */
eq((await rpc('t2_yet_prays_saqla_v1', ...Y, op(), J([{ nom: 'Beton M300', birlik: 'м3', narx: 985000, qqs_foiz: 12 }, { nom: 'Qum', birlik: 'м3' }]))).soni, 2, 'prays-list saqlandi');
await rad(rpc('t2_yet_prays_v1', 90, 7), 'begona aktor prays-listni o\'qiy olmaydi');
eq((await rpc('t2_yet_prays_v1', ...B)).qatorlar, [], 'begona o\'z prays-listida yetkazuvchi qatorini ko\'rmaydi');
const pr = (await rpc('t2_yet_prays_v1', ...Y)).qatorlar;
eq(pr.map((x) => x.narx), [985000, null], 'narxi yozilmagan mahsulot null');

/* 2. So'rov: qoralama -> tasdiq -> e'lon (faqat 7 ga) */
let r = await rpc('t2_tender_saqla_v1', ...X, op(), null, null, 'material', 'taklif', [7], 100, new Date(Date.now() + 86400000).toISOString(),
  J({ sarlavha: 'Beton yetkazish', qqs_foiz: 12, tolov_sharti: '50% oldindan' }), J([{ nom: 'Beton M300', birlik: 'м3', miqdor: 180, yetkazish_joyi: 'Sinov obyekt' }, { nom: 'Qum', birlik: 'м3', miqdor: 20 }]));
assert.equal(r.ok, true, J(r)); const RFQ = r.id;
eq((await rpc('t2_tender_royxat_v1', ...Y, 'menga', null, null, 100, null)).qatorlar.length, 0, 'qoralama yetkazuvchiga ko\'rinmaydi');
for (const ga of ['tasdiqlashda', 'elon']) { r = await rpc('t2_tender_otish_v1', ...X, op(), RFQ, r.versiya, ga); assert.equal(r.ok, true, J(r)); }
eq((await rpc('t2_tender_royxat_v1', ...Y, 'menga', null, null, 100, null)).qatorlar.map((x) => [x.id, x.egasi_nom, x.mening_taklifim]), [[RFQ, 'Sinov Xaridor', null]], 'so\'rov yetkazuvchiga keldi');
eq([(await rpc('t2_tender_royxat_v1', ...B, 'menga', null, null, 100, null)).qatorlar.length, (await rpc('t2_tender_tafsilot_v2', ...B, RFQ)).code], [0, 'TOPILMADI'], 'begona so\'rovni ko\'rmaydi');

/* 3. Taklif: narxi noma'lum qator YUBORILMAYDI (0 emas) */
const t = await rpc('t2_tender_tafsilot_v2', ...Y, RFQ);
const beton = t.qatorlar[0].id;
eq((await rpc('t2_tender_taklif_v2', ...B, op(), RFQ, J([{ rfq_qator_id: beton, narx: 1 }]), null, null)).code, 'TOPILMADI', 'begona taklif bera olmaydi');
eq((await rpc('t2_tender_taklif_v2', ...Y, op(), RFQ, J([{ rfq_qator_id: beton, narx: pr[0].narx, muddat_kun: 3 }]), null, J({ yetkazish_narx: 1500000 }))).ok, true, 'taklif prays narxi bilan berildi');

/* 4. G'olib -> buyurtma (faqat narxlangan qator) */
await db.exec(`update t2_birja_rfq set muddat = now() - interval '1 minute' where id = ${RFQ}`);
const v = (await q('select versiya from t2_birja_rfq where id = $1', [RFQ]))[0].versiya;
r = await rpc('t2_tender_otish_v1', ...X, op(), RFQ, v, 'baholash'); assert.equal(r.ok, true, J(r));
const taklif = (await rpc('t2_tender_tafsilot_v2', ...X, RFQ)).takliflar[0].id;
r = await rpc('t2_tender_golib_v2', ...X, op(), RFQ, r.versiya, J([{ taklif_id: taklif }]), 'Yagona va mos taklif', true, J({ manzil: 'Sinov obyekt, 1-darvoza' }));
assert.equal(r.ok, true, J(r)); const BID = r.buyurtma_idlar[0];
const tafsil = (k) => rpc('t2_buyurtma_tafsilot_v1', ...k, BID);
let d = await tafsil(Y);
eq([d.tomon, d.buyurtma.holat, d.buyurtma.qqs_foiz, d.buyurtma.shart.manzil, d.buyurtma.obyekt_id, d.qatorlar.map((x) => [x.nom, x.miqdor, x.narx])],
  ['ijrochi', 'yuborildi', 12, 'Sinov obyekt, 1-darvoza', null, [['Beton M300', 180, 985000]]], 'g\'olib taklifdan buyurtma; obyekt yashirin, manzil bor');
eq([(await tafsil(B)).code, (await rpc('t2_buyurtmalar_v1', ...B, 'menga', null, null, 100, null)).qatorlar.length], ['TOPILMADI', 0], 'begona buyurtmani ko\'rmaydi');
eq((await rpc('t2_yet_qarz_v1', ...Y)).qatorlar, [], 'qabulgacha qarz yo\'q');

/* 5. Bosqichlar: qabul -> bajarilmoqda -> (olish joyi) -> tayyor -> topshirildi */
const otish = (k, holat, izoh = null, ver = d.buyurtma.versiya) => rpc('t2_buyurtma_otish_v1', ...k, op(), BID, ver, holat, null, izoh, null);
const YUK = 'Yuk xati № 15 · 28.12.2026 · 1) Beton M300: 175 м3 · Transport: 01 A 123 BC · Haydovchi: Sinov Haydovchi';
eq((await otish(B, 'qabul_qilindi')).code, 'TOPILMADI', 'begona bosqichni o\'tkaza olmaydi');
eq((await otish(X, 'qabul_qilindi')).code, 'OTISH_TAQIQ', 'xaridor yetkazuvchi o\'rniga qabul qila olmaydi');
for (const h of ['qabul_qilindi', 'bajarilmoqda']) { assert.equal((await otish(Y, h)).ok, true); d = await tafsil(Y); }
eq((await otish(Y, 'tayyor')).code, 'OLISH_KERAK', '«Tayyor» olib ketish joyini talab qiladi');
eq((await rpc('t2_buyurtma_olish_yoz_v1', ...B, op(), BID, d.buyurtma.versiya, J({ manzil: 'x' }))).code, 'TOPILMADI', 'begona olish joyini yoza olmaydi');
assert.equal((await rpc('t2_buyurtma_olish_yoz_v1', ...Y, op(), BID, d.buyurtma.versiya, J({ manzil: 'Zavod omborxonasi' }))).ok, true); d = await tafsil(Y);
assert.equal((await otish(Y, 'tayyor')).ok, true); d = await tafsil(Y);
eq((await otish(Y, 'topshirildi', YUK, 1)).code, 'VERSIYA_ESKI', 'eski versiya bilan jo\'natib bo\'lmaydi');
assert.equal((await otish(Y, 'topshirildi', YUK)).ok, true); d = await tafsil(Y);
eq([d.buyurtma.holat, d.buyurtma.izoh], ['topshirildi', YUK], 'yuk xati (transport, haydovchi, miqdor) buyurtmada saqlandi');

/* 6. Xaridor kam qabul qiladi: 172 / 180 */
const qabul = (k, m) => rpc('t2_buyurtma_qabul_v1', ...k, op(), BID, d.buyurtma.versiya, J([{ buyurtma_qator_id: d.qatorlar[0].id, qabul_miqdor: m }]), null, null);
eq((await qabul(B, 172)).code, 'TOPILMADI', 'begona qabul qila olmaydi');
eq((await qabul(Y, 180)).code, 'TOPILMADI', 'yetkazuvchi o\'z yukini o\'zi qabul qila olmaydi');
eq((await qabul(X, 172)).holat, 'qisman', 'kam qabul — qisman');
d = await tafsil(Y);
eq([d.qatorlar[0].miqdor, d.qatorlar[0].qabul_miqdor, d.qatorlar[0].qabul_holat, d.buyurtma.izoh], [180, 172, 'kam', YUK], 'yetkazuvchi qabul miqdorini ko\'radi, yuk xati yo\'qolmadi');
eq([(await otish(Y, 'topshirildi')).code, (await qabul(X, 8)).code], ['OTISH_TAQIQ', 'HOLAT'], 'qoldiq shu buyurtmada qayta jo\'natilmaydi (yangi buyurtma kerak)');
assert.equal((await rpc('t2_buyurtma_qabul_yakunla_v1', ...X, op(), BID)).qarz_soni, 1);

/* 7. Hisob uchun rekvizit va qarz */
eq(await rpc('t2_yet_rekvizit_v1', ...Y, BID), { ok: true, xaridor: { nom: 'Sinov Xaridor', toliq_nom: 'Sinov Xaridor MChJ', inn: '222222222', manzil: 'Sinov shahri' }, tolov_sharti: '50% oldindan', valyuta: 'UZS' }, 'hisob uchun xaridor rekviziti va to\'lov sharti');
eq((await rpc('t2_yet_rekvizit_v1', ...B, BID)).code, 'TOPILMADI', 'begona rekvizitni ololmaydi');
await rad(rpc('t2_yet_rekvizit_v1', 90, 7, BID), 'begona aktor yetkazuvchi nomidan ham ololmaydi');
const z = (await rpc('t2_yet_qarz_v1', ...Y)).qatorlar;
eq(z.map((x) => [x.buyurtma_id, x.xaridor_nom, x.holat, x.qqs_foiz, x.yetkazish_narx, x.tolov_sharti, x.qabul_yozilgan, x.qabul]),
  [[BID, 'Sinov Xaridor', 'qisman', 12, 1500000, '50% oldindan', true, [{ miqdor: 172, narx: 985000 }]]], 'qarz: qabul qilingan 172, buyurtmadagi 180 emas');
eq((await rpc('t2_yet_qarz_v1', ...B)).qatorlar, [], 'begona qarzni ko\'rmaydi');
await rad(rpc('t2_yet_qarz_v1', 90, 7), 'begona aktor qarzni o\'qiy olmaydi');

/* 8. To'lov holati: xaridor ochmaguncha noma'lum (null), ochgach — qabul, to'langan, qarz */
r = (await rpc('t2_yet_tolov_holati_v1', ...Y)).qatorlar[0];
eq([r.ruxsat, r.tolangan_qqs_bilan, r.qarz_qqs_bilan, r.tolov_holati], [false, null, null, null], 'xaridor ochmagan — null, 0 emas');
await db.exec(`insert into t2_tomon_grant(aloqa_id, beruvchi_kompaniya_id, oluvchi_kompaniya_id, resurs, obyekt_id) values (1,1,7,'tolov_holati',100);
  insert into t2_tolov values (1,1,5,'tolov',100000000)`);
r = (await rpc('t2_yet_tolov_holati_v1', ...Y)).qatorlar[0];
eq([r.ruxsat, r.qabul_qqs_bilan, r.tolangan_qqs_bilan, r.qarz_qqs_bilan, r.tolov_holati], [true, 189750400, 100000000, 89750400, 'qisman'], 'ochilgach: 172 x 985 000 + QQS 12% = 189 750 400; to\'langan va qarz');
eq((await rpc('t2_yet_tolov_holati_v1', ...B)).qatorlar, [], 'begona to\'lov holatini ko\'rmaydi');

/* 9. Aloqa yopilsa: buyurtma va rekvizit yopiladi, yetkazuvchining o'z qarzi ko'rinib turadi */
await db.exec("update t2_tomon_aloqa set holat = 'yopilgan'");
eq([(await tafsil(Y)).code, (await rpc('t2_yet_rekvizit_v1', ...Y, BID)).code, (await rpc('t2_yet_qarz_v1', ...Y)).qatorlar.length], ['TOPILMADI', 'TOPILMADI', 1], 'aloqa yopilgach rekvizit yopiq, qarz yo\'qolmaydi');

/* 10. QQS bilan kelishilgan narx (20270303134000): hisob, qarz va to'lov holati bitta summa; eski yozuvlar qayta hisoblanmaydi */
await db.exec("update t2_tomon_aloqa set holat = 'faol'");
const M = '20270303134000_t2_qqs_bilan_narx_v1';
const YAMA = ['t2_tender_taklif_ber_v1', 't2_tender_golib_v1', 't2_tender_golib_v2', 't2_tender_tafsilot_v2', '_t2_buyurtma_yarat_ichki', 't2_buyurtma_tafsilot_v1', 't2_buyurtma_qabul_yakunla_v1', 't2_yet_qarz_v1'];
const tariflar = () => q('select proname, pg_get_functiondef(oid) d from pg_proc where proname = any ($1) order by 1', [YAMA]);
const oldingi = await tariflar(); const eskiQarz = J(await q('select * from t2_qarz_asos order by id'));
await db.exec(songiTarif('_t2_pul_yaxlit_v1', 1, G).sql);
await db.exec(`do $$ declare f record; begin for f in select oid::regprocedure x from pg_proc where proname = any ('{${YAMA}}') loop execute format('revoke all on function %s from public, anon, authenticated', f.x); end loop; end $$`);
await db.exec(oqi(M + '.sql')); await db.exec(oqi(M + '.sql')); await db.exec(oqi(M + '.acceptance.sql'));
eq(J((await q('select * from t2_qarz_asos order by id')).map(({ ...x }) => x)), eskiQarz, 'migratsiya mavjud qarz yozuviga tegmaydi (ikki marta qo\'llansa ham)');

const elon = async (tur, qatorlar) => {
  let x = await rpc('t2_tender_saqla_v1', ...X, op(), null, null, tur, 'taklif', [7], 100, new Date(Date.now() + 86400000).toISOString(), J({ sarlavha: 'Sinov', qqs_foiz: 12 }), J(qatorlar));
  const id = x.id; for (const ga of ['tasdiqlashda', 'elon']) { x = await rpc('t2_tender_otish_v1', ...X, op(), id, x.versiya, ga); assert.equal(x.ok, true, J(x)); }
  return [id, (await rpc('t2_tender_tafsilot_v2', ...Y, id))];
};
/** Taklif -> g'olib -> buyurtma -> topshirildi -> qabul -> yakunlash. Qaytadi: [buyurtma id, yakunlash javobi]. */
const zanjir = async (id, qat, foiz, qabullar) => {
  let x = await rpc('t2_tender_taklif_v2', ...Y, op(), id, J(qat), null, J({ qqs_foiz: foiz })); assert.equal(x.ok, true, J(x));
  await db.exec(`update t2_birja_rfq set muddat = now() - interval '1 minute' where id = ${id}`);
  x = await rpc('t2_tender_otish_v1', ...X, op(), id, (await q('select versiya from t2_birja_rfq where id = $1', [id]))[0].versiya, 'baholash'); assert.equal(x.ok, true, J(x));
  const tk = (await rpc('t2_tender_tafsilot_v2', ...X, id)).takliflar.find((y) => y.holat === 'berildi').id;
  x = await rpc('t2_tender_golib_v2', ...X, op(), id, x.versiya, J([{ taklif_id: tk }]), 'Yagona va mos taklif', true, null); assert.equal(x.ok, true, J(x));
  const b = x.buyurtma_idlar[0]; const taf = () => rpc('t2_buyurtma_tafsilot_v1', ...Y, b); let y = await taf();
  const ot = async (h) => { const w = await rpc('t2_buyurtma_otish_v1', ...Y, op(), b, y.buyurtma.versiya, h, null, null, null); assert.equal(w.ok, true, J(w)); y = await taf(); };
  await ot('qabul_qilindi'); await ot('bajarilmoqda');
  assert.equal((await rpc('t2_buyurtma_olish_yoz_v1', ...Y, op(), b, y.buyurtma.versiya, J({ manzil: 'Ombor' }))).ok, true); y = await taf(); await ot('tayyor'); await ot('topshirildi');
  x = await rpc('t2_buyurtma_qabul_v1', ...X, op(), b, y.buyurtma.versiya, J(y.qatorlar.map((w, i) => ({ buyurtma_qator_id: w.id, qabul_miqdor: qabullar[i] }))), null, null); assert.equal(x.ok, true, J(x));
  return [b, await rpc('t2_buyurtma_qabul_yakunla_v1', ...X, op(), b)];
};
const qarzi = async (b) => (await q('select a.hajm::float8 h, a.narx::float8 n, a.summa::float8 s from t2_qarz_asos a join t2_buyurtma_qator x on x.id = a.buyurtma_qator_id where x.buyurtma_id = $1 order by x.qator_no', [b])).map((x) => [x.h, x.n, x.s]);
const holatida = async (b) => (await rpc('t2_yet_tolov_holati_v1', ...Y)).qatorlar.find((x) => x.buyurtma_id === b).qabul_qqs_bilan;
const N12 = (x) => Math.round((x * 100) / 112 * 100) / 100;

let [e1, t1] = await elon('material', [{ nom: 'Sement', birlik: 'т', miqdor: 25 }, { nom: 'Qum', birlik: 'м3', miqdor: 7.5 }]);
eq(t1.rfq.qqs_bilan_narx, true, 'material so\'rovida narxni QQS bilan yozish mumkin');
const [s1, s2] = t1.qatorlar.map((x) => x.id);
const kod = async (id, qat, foiz) => { const x = await rpc('t2_tender_taklif_v2', ...Y, op(), id, J(qat), null, J({ qqs_foiz: foiz })); return [x.code, x.maydon]; };
const YOMON = ['QATOR_NARX', 'narx_qqs_bilan'];
eq(await kod(e1, [{ rfq_qator_id: s1, narx: 1000000, narx_qqs_bilan: 1150000 }], 12), YOMON, 'QQSsiz narx QQS bilan narxdan chiqmagan bo\'lsa rad');
eq(await kod(e1, [{ rfq_qator_id: s1, narx: N12(1150000), narx_qqs_bilan: 1150000 }, { rfq_qator_id: s2, narx: 80000 }], 12), YOMON, 'bitta taklifda ikki usul aralashmaydi');
eq(await kod(e1, [{ rfq_qator_id: s1, narx: 1, narx_qqs_bilan: 1.125 }], 12), YOMON, 'tiyindan mayda narx rad');
const [b1, y1] = await zanjir(e1, [{ rfq_qator_id: s1, narx: N12(1150000), narx_qqs_bilan: 1150000 }, { rfq_qator_id: s2, narx: N12(89999.99), narx_qqs_bilan: 89999.99 }], 12, [25, 7.3333]);
eq([y1.qarz_soni, await qarzi(b1)], [2, [[25, 1150000, 28750000], [7.3333, 89999.99, 659996.93]]], 'qarz: 25 x 1 150 000 = 28 750 000,00; qisman qabul 7,3333 x 89 999,99');
eq(await holatida(b1), 29409996.93, 'to\'lov holati shu summani ko\'rsatadi');
const o1 = (await rpc('t2_yet_qarz_v1', ...Y)).qatorlar.find((x) => x.buyurtma_id === b1);
eq(o1.qabul.map((x) => [x.miqdor, x.narx_qqs_bilan]), [[25, 1150000], [7.3333, 89999.99]], 'yetkazuvchi ekrani ham shu narxni oladi');
eq((await rpc('t2_buyurtma_tafsilot_v1', ...Y, b1)).buyurtma.summa_nds_siz, N12(28750000 + 674999.93), 'buyurtmaning QQSsiz jami umumiy summadan ajratilgan');
eq([(await rpc('t2_buyurtma_qabul_yakunla_v1', ...X, op(), b1)).takror, (await qarzi(b1)).length], [true, 2], 'qayta yakunlash qarzni takrorlamaydi va o\'zgartirmaydi');

let [e2, t2] = await elon('material', [{ nom: 'Sement', birlik: 'т', miqdor: 25 }]);
const [b2] = await zanjir(e2, [{ rfq_qator_id: t2.qatorlar[0].id, narx: 1026785.71 }], 12, [25]);
eq([await qarzi(b2), (await rpc('t2_buyurtma_tafsilot_v1', ...Y, b2)).qatorlar[0].narx_qqs_bilan], [[[25, 1150000, 28749999.88]], null], 'narx QQSsiz kelishilgan bo\'lsa hisob avvalgidek');
let [e3, t3] = await elon('xizmat', [{ nom: 'Yuklash', birlik: 'т', miqdor: 5 }]);
eq([t3.rfq.qqs_bilan_narx, await kod(e3, [{ rfq_qator_id: t3.qatorlar[0].id, narx: 100, narx_qqs_bilan: 112 }], 12)], [false, YOMON], 'materialdan boshqa so\'rovda bu usul yo\'q');

await db.exec(oqi(M + '.rollback.sql'));
eq(await tariflar(), oldingi, 'rollback: sakkiz funksiya aynan avvalgisi');
eq([(await qarzi(b1))[0][2], (await q("select count(*)::int c from information_schema.columns where column_name = 'narx_qqs_bilan'"))[0].c], [28750000, 2], 'rollback yozilgan narx va qarzni o\'chirmaydi');
console.log(`yetkazuvchi-toliq: ${n} tekshiruv o'tdi`);
