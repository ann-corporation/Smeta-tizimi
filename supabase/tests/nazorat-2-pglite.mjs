// 20270217100000 — «Kim kechiktiryapti», «Smeta va haqiqat: material», «Bu oy nima kerak»: sintetik pglite (haqiqiy bazaga tegilmaydi).
// Raqamlar docs/NAZORAT_2.md dagi misollar. Haqiqiy matn: fakt o'lchovi, grafik JSON, ruxsat, obyekt ro'yxati, kesh, ombor summasi, kalitlar, audit FK.
// Stub: qotgan pul (o'z testida), joriy narx (o'z testida), zamena yordamchilari, summa paketi.
// Ishga tushirish: PGLITE_DIR=<.../@electric-sql/pglite> node supabase/tests/nazorat-2-pglite.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { auditFkSql } from './lib/audit-fk.mjs';
const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const sql = (f) => readFile(new URL('../migrations/' + f + '.sql', import.meta.url), 'utf8');
const NOM = '20270217100000_t2_nazorat_2_v1';
const db = new PGlite();
const q = async (s, p = []) => (await db.query(s, p)).rows;
const chaqir = async (f, k = 1, a = 7) => (await q(`select public.${f}($1,$2) r`, [k, a]))[0].r;
const kerak = async (f, ulush, kech = [], k = 1, a = 7) => (await q(`select public.${f}($1,$2,$3::jsonb,$4::bigint[]) r`, [k, a, JSON.stringify(ulush), kech]))[0].r;
const n = (v) => (v == null ? v : Number(v));
const jadval = (src, nom) => { const i = src.indexOf(`create table if not exists public.${nom}`); assert.ok(i >= 0, nom); return src.slice(i, src.indexOf('\n);', i) + 3); };
const funksiya = (src, nom) => {
  const m = new RegExp(`create or replace function public\\.${nom}\\(`, 'i').exec(src); assert.ok(m, nom);
  const rest = src.slice(m.index); const d = /\$[a-z]*\$/.exec(rest);
  const oxir = rest.indexOf(d[0], d.index + d[0].length); return rest.slice(0, rest.indexOf(';', oxir) + 1);
};

await db.exec(`
  create role anon; create role authenticated; create role service_role; set check_function_bodies = off;
  create table public.t2_kompaniya(id bigint primary key, nom text);
  create table public.t2_obyekt(id bigint primary key, kompaniya_id bigint, nom text, holat text default 'faol', versiya int, loyiha_id bigint, yangilandi timestamptz, namuna boolean not null default false);
  create table public.t2_foydalanuvchi(id bigint primary key, ism text);
  create table public.t2_akt(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, tur text, holat text, oy date, sana date, raqam text, lifecycle_status text, lifecycle_submitted_at timestamptz, yangilandi timestamptz);
  create table public.t2_akt_qator(id bigint generated always as identity primary key, akt_id bigint, qator_id bigint, hajm numeric, summa numeric, certified_quantity numeric, certified_amount numeric, narx_manba text, yaratildi timestamptz default now());
  create table public.t2_qator(id bigint primary key, obyekt_id bigint, kompaniya_id bigint, ota_id bigint, daraja int default 0, tartib int default 0, tur text, kod text, nom text, birlik text, kat text, hajm numeric, norma numeric, narx numeric, summa numeric,
    nom_key text, birlik_key text, versiya_holat text default 'faol', change_type text, replaces_line_id bigint, almashtirish_hajm numeric, qoshimcha boolean default false, zamena boolean default false);
  create table public.t2_sklad_harakat(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, operatsiya text, sana date, nomi text, birligi text, obyomi numeric, narx numeric, holat text default 'faol', manba text,
    c11_hedef_obyekt_id bigint, c11_storno_of_id bigint, c11_juft_id bigint);
  create table public.t2_ombor_narx_keyin(kompaniya_id bigint, harakat_id bigint, narx numeric, primary key (kompaniya_id, harakat_id));
  create table public.t2_ombor_lugat(id bigint generated always as identity primary key, kompaniya_id bigint, tur text, ibora text, kanonik text, birlik text, holat text default 'faol');
  create table public.t2_topshiriq(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, ijrochi_kompaniya_id bigint, ijrochi_foydalanuvchi_id bigint, sarlavha text, muddat date, holat text, yaratdi_actor_id bigint, versiya int default 1, yaratildi timestamptz default now(), yangilandi timestamptz default now());
  create table public.t2_tomon_murojaat(id bigint primary key, beruvchi_kompaniya_id bigint, ijrochi_kompaniya_id bigint, obyekt_id bigint, sarlavha text, muddat date, holat text, versiya int default 1, yaratildi timestamptz);
  create table public.t2_hujjat_zanjir(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, sarlavha text, holat text, yaratildi timestamptz);
  create table public.t2_hujjat_zanjir_qadam(id bigint primary key, zanjir_id bigint, tartib int, rol text, kompaniya_id bigint, holat text, muddat date, qaror_vaqti timestamptz);
  create table public.t2_tomon_taqdim(id bigint primary key, taqdim_etuvchi_kompaniya_id bigint, qabul_qiluvchi_kompaniya_id bigint, obyekt_id bigint, nom text, holat text, taqdim_vaqti timestamptz);
  create table public.t2_sklad_mjsh(id bigint primary key, foydalanuvchi_id bigint);
  create table public.t2_m29_tasdiq(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, davr text, holat text, tuzildi timestamptz, pto_vaqt timestamptz, mjsh_vaqt timestamptz, mjsh_id bigint);
  create table public.t2_erp_taminot(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, item_text text, status text, required_date date, created_at timestamptz, updated_at timestamptz);
  create table public.t2_zayavka_xarid(id bigint primary key, kompaniya_id bigint, zayavka_id bigint, obyekt_id bigint, nomi text, birligi text, miqdor numeric, narx numeric, yetkazuvchi text, holat text, tolov_holat text default 'tolanmagan', olindi timestamptz, keldi_miqdor numeric, keldi_vaqt timestamptz);
  create table public.t2_narx_kuzatuv(id bigint primary key, kompaniya_id bigint, versiya int default 1);
  create table public.t2_grafik_sozlama(id bigint generated always as identity primary key, kompaniya_id bigint, obyekt_id bigint, razdel_id bigint default 0, brigada int, smena_soat numeric, boshlanish_sana date, kun int, versiya int default 1);
  create table public.t2_shartnoma(id bigint primary key, sana date);
  create table public.t2_shartnoma_bog(shartnoma_id bigint, obyekt_id bigint, holat text default 'faol');
  create table public.t2_f2_reestr_jami(id bigint, shartnoma_id bigint, akt_id bigint, forma3_id bigint, oy date, qqs_bilan numeric, holat text);
  create table public.t2_tolov(id bigint, obyekt_id bigint, shartnoma_id bigint, tur text, summa numeric, sana date, holat text);
  create table public.t2_forma3(id bigint, kompaniya_id bigint);
  create table public.t2_forma3_akt(forma3_id bigint, akt_id bigint);
  create table public.t2_obyekt_jurnal(id bigint generated always as identity primary key, kompaniya_id bigint, obyekt_id bigint);
  create table public.t2_obyekt_jurnal_chegara(id int primary key, pastki bigint);
  create table public.t2_obyekt_kesh(obyekt_id bigint primary key, kompaniya_id bigint, hisoblandi timestamptz default now());
  create table public.t2_obyekt_kesh_iflos(obyekt_id bigint primary key, kompaniya_id bigint);
  create table public._qotgan(kompaniya_id bigint, j jsonb);
  create table public._narx(nom_key text, j jsonb);
  create table public._sanoq(nom text);
  create table public._rol(kompaniya_id bigint, actor_id bigint, rol text);
  create function public.t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) returns text language sql stable as 'select rol from public._rol where kompaniya_id=k and actor_id=a';
  create function public.t2_require_permission_v2(k bigint, a bigint, p text) returns void language plpgsql stable as 'begin if a = 8 then raise exception ''PERMISSION_DENIED''; end if; end';
  create function public._t2_hisob_kod_v1() returns text language sql stable as $$ select 'stub' $$;
  create function public.t2_zamena_reja_hajm(i bigint) returns numeric language sql stable as 'select null::numeric';
  create function public._t2_f2_narxda_v1(a numeric, b numeric, c numeric) returns numeric language sql immutable as 'select a * c / b';
  create function public._t2_shartnoma_obyektlari_v1(s bigint) returns table(obyekt_id bigint) language sql stable as 'select obyekt_id from public.t2_shartnoma_bog where shartnoma_id = s';
  create function public._t2_summa_paket_v1(ids bigint[], olchov text) returns table(obyekt_id bigint, paket jsonb) language sql volatile as $$ insert into public._sanoq values ('grafik'); select ids[1], '{}'::jsonb $$;
  create function public.t2_pul_qotgan_v1(k bigint, a bigint) returns jsonb language sql volatile as $$ insert into public._sanoq values ('qotgan'); select coalesce((select j from public._qotgan where kompaniya_id = k), '{"f2siz":{"soni":0,"top":[]},"f3siz":{"top":[]},"tolanmagan":{"shartnomalar":[]}}'::jsonb) $$;
  create function public.t2_narx_joriy_v1(p_kompaniya_id bigint, p_kod text, p_nom text, p_birlik text, p_hudud text default null, p_sana date default current_date, p_qator_id bigint default null, p_kat text default null,
    p_baza_narx numeric default null, p_baza_sana date default null, p_xarid_kun integer default null) returns jsonb language sql volatile as $$ insert into public._sanoq values ('narx');
    select coalesce((select j from public._narx where nom_key = public.t2_resurs_nom_kalit(p_nom)), '{"ok":true,"narx":null}'::jsonb) $$;
`);
await db.exec(auditFkSql());
const kalit = await sql('20261013090000_t2_resurs_kategoriya_registry_v1');
await db.exec(funksiya(kalit, 't2_resurs_nom_kalit') + funksiya(kalit, 't2_resurs_birlik_kalit'));
await db.exec(funksiya(await sql('20270204001200_t2_bux_analitika_mat_sverka_v1'), '_t2_sklad_summa_v1'));
await db.exec(funksiya(await sql('20270204000900_t2_rahbar_pult_pnl_v1'), '_t2_pul_yaxlit_v1'));
await db.exec(funksiya(await sql('20261212300000_t2_tezlik_rpc_v1'), 't2_qator_asl_v1'));
await db.exec(funksiya(await sql('20261212900000_t2_tezlik_panel_v1'), '_t2_fakt_olchov_v1'));
await db.exec(funksiya(await sql('20261215500000_t2_grafik_avto_v1'), '_t2_grafik_json_v1'));
const kesh = await sql('20270212002400_t2_hisob_kesh_v1');
await db.exec(jadval(kesh, 't2_hisob_oqim') + jadval(kesh, 't2_hisob_kesh'));
for (const f of ['_t2_hisob_versiya_v1', '_t2_kesh_ol', '_t2_kesh_yoz']) await db.exec(funksiya(kesh, f));
await db.exec(funksiya(await sql('20270212000600_t2_rahbar_panel_kesh_v2'), '_t2_kesh_panel_holat_v1'));
const oldingi = await sql('20270216120000_t2_pul_va_zarar_v1');
for (const f of ['_t2_pul_nazorat_ruxsat_v1', '_t2_pul_nazorat_obyekt_v1', '_t2_pul_nazorat_versiya_v1']) await db.exec(funksiya(oldingi, f));
const yangi = await sql(NOM);
await db.exec(yangi);
await db.exec(yangi); // qayta qo'llash xavfsiz
await db.exec(await sql(NOM + '.acceptance'));

const K = (nom) => `public.t2_resurs_nom_kalit('${nom.replaceAll("'", "''")}')`; const B = (b) => `public.t2_resurs_birlik_kalit('${b}')`;
const T = `(now() at time zone 'Asia/Tashkent')::date`;
await db.exec(`
  insert into public._rol values (1,7,'boss'),(1,8,'boss'),(1,9,'buyurtmachi'),(2,20,'boss');
  insert into public.t2_kompaniya values (1,'Biz'),(2,'Begona'),(3,'Texnadzor idorasi');
  insert into public.t2_obyekt(id,kompaniya_id,nom) values (1,1,'A'),(2,1,'B'),(6,2,'Begona obyekt');
  insert into public.t2_obyekt(id,kompaniya_id,nom,namuna) values (5,1,'Namuna',true);
  insert into public.t2_foydalanuvchi values (7,'Rahbar'),(71,'Karim'),(72,'Omborchi Ali');
  insert into public.t2_topshiriq(id,kompaniya_id,obyekt_id,ijrochi_kompaniya_id,ijrochi_foydalanuvchi_id,sarlavha,muddat,holat,yaratdi_actor_id,yaratildi) values
    (1,1,1,1,71,'Qolip o''rnatish',${T}-10,'bajarilmoqda',7,${T}-20),(2,1,1,1,71,'Sxema chizish',null,'berildi',7,${T}-5),(3,1,1,1,71,'Yopilgan ish',${T}-50,'tasdiqlandi',7,${T}-60),
    (4,1,5,1,71,'Namuna obyekt ishi',${T}-90,'berildi',7,${T}-99),(5,2,6,2,71,'Begona ish',${T}-90,'berildi',20,${T}-99);
  insert into public.t2_erp_taminot values (1,1,1,'Kabel','submitted',null,${T}-6,null),(2,1,1,'Beton','approved',${T}-3,${T}-9,${T}-9);
  insert into public.t2_zayavka_xarid values (1,1,2,1,'Kafel','м2',2,15,'Beton zavodi','olindi','tolanmagan',${T}-8,null,null);
  insert into public._qotgan values (1, jsonb_build_object('f2siz', jsonb_build_object('soni',1,'nomalum_soni',0,'top',jsonb_build_array(jsonb_build_object('obyekt_id',1,'nom','A','ustamali',120,'dan',${T}-40))),
    'f3siz', jsonb_build_object('top','[]'::jsonb),
    'tolanmagan', jsonb_build_object('shartnomalar',jsonb_build_array(jsonb_build_object('shartnoma_id',11,'raqam','SH-1','kontragent','Buyurtmachi','qarz_qqs_bilan',112,'nds_foiz',12,'dan',${T}-45)))));

  -- «A» smetasi: bitta razdel, beton ishi 100 m3 (norma 1,02), bajarilgani 50.
  insert into public.t2_qator(id,obyekt_id,kompaniya_id,ota_id,tartib,tur,nom,birlik,kat,hajm,norma,narx,summa) values
    (100,1,1,null,1,'rz','Poydevor',null,null,null,null,null,null),(110,1,1,100,2,'bl','Beton ishi','м3',null,100,null,null,null),
    (111,1,1,110,3,'rs','Beton','м3','МАТ',102,1.02,50,5100),(112,1,1,110,4,'rs','Ishchi mehnati','ЧЕЛ.-Ч','ЧЕЛ',200,2,2,400),
    (113,1,1,110,5,'rs','Armatura','т','МАТ',10,0.1,800,8000),(120,1,1,100,6,'mat','Gips','кг',null,20,null,3,60),(121,1,1,100,7,'mat','Sement','т',null,5,null,20,100),
    (122,1,1,100,8,'mat','Mix','кг',null,7,null,null,null);
  update public.t2_qator set nom_key = public.t2_resurs_nom_kalit(nom), birlik_key = public.t2_resurs_birlik_kalit(birlik);
  insert into public.t2_akt(id,kompaniya_id,obyekt_id,tur,holat,sana) values (1,1,1,'fakt','tasdiqlangan',${T}-40);
  insert into public.t2_akt_qator(akt_id,qator_id,hajm) values (1,110,50);
  insert into public.t2_shartnoma values (11,${T}-60); insert into public.t2_shartnoma_bog values (11,1);
  insert into public.t2_ombor_lugat(kompaniya_id,tur,ibora,kanonik) values (1,'material','Betonn M300','Beton');
  insert into public.t2_sklad_harakat(id,kompaniya_id,obyekt_id,operatsiya,sana,nomi,birligi,obyomi,narx,manba,c11_hedef_obyekt_id,c11_storno_of_id,c11_juft_id) values
    (1,1,1,'prixod',${T}-30,'Betonn M300','м3',40,54,null,null,null,null),(2,1,1,'prixod',${T}-20,'Beton','м3',20,55,null,null,null,null),(3,1,1,'rasxod',${T}-10,'Beton','м3',56,null,null,null,null,null),
    (4,1,1,'prixod',${T}-30,'Armatura','т',12,900,null,null,null,null),(5,1,1,'rasxod',${T}-10,'Armatura','т',3,null,null,null,null,null),
    (6,1,1,'prixod',${T}-30,'Gips','кг',30,null,null,null,null,null),(7,1,1,'prixod',${T}-30,'Sement','кг',100,1,null,null,null,null),(8,1,1,'prixod',${T}-30,'Bo''yoq','кг',4,10,null,null,null,null),
    (9,1,5,'prixod',${T}-30,'Beton','м3',9999,1,null,null,null,null),
    (20,1,null,'prixod',${T}-30,'Mix','кг',5,2,'ombor_prixod_v1',null,null,null),(21,1,null,'rasxod',${T}-20,'Mix','кг',3,null,'ombor_chiqim_v1',1,null,null),
    (22,1,null,'prixod',${T}-19,'Mix','кг',1,null,'ombor_chiqim_qaytarish_v1',null,null,21),(23,1,null,'prixod',${T}-18,'Mix','кг',50,2,'ombor_prixod_v1',null,null,null),
    (24,1,null,'rasxod',${T}-18,'Mix','кг',50,null,'ombor_tuzat_storno_v1',null,null,23);
  insert into public._narx values (${K('Beton')},'{"ok":true,"narx":55,"manba":"xarid","nds_holati":"nds_siz"}');
`);

let ok = 0; const tek = (nom, f) => { f(); ok++; console.log('ok', nom); };

// ── 1. Kim kechiktiryapti ──
const a = await chaqir('t2_pul_kechikish_v1'); const kim = (x) => a.kimlar.find((y) => y.kim === x);
tek("1. Hujjatdagi misol: 5 tomon, 5 kechikkan ish, eng uzog'i buyurtmachi 15 kun", () => {
  assert.equal(a.jami.kechikkan, 5); assert.equal(a.jami.kim_soni, 5); assert.equal(a.jami.sanasiz, 0); assert.equal(a.jami.ochiq, 6);
  assert.deepEqual(a.kimlar.map((x) => [x.kim, x.eng_kun, x.kechikkan]), [['Buyurtmachi', 15, 1], ['Karim', 10, 1], ['pto', 9, 1], ['zayavka_tasdiqlovchi', 4, 1], ['Beton zavodi', 3, 1]]);
});
tek("2. Karimda ikkita ochiq ish, biri vaqtida; namuna, yopilgan va begona ish kirmaydi", () => {
  assert.equal(kim('Karim').ochiq, 2); assert.deepEqual(kim('Karim').ishlar.map((x) => x.kech), [10, -9]); assert.equal(kim('Karim').kim_tur, 'kishi');
});
tek('3. Summalar qotgan pul hisobidan; buyurtmachi qarzi QQS bilan deb belgilangan', () => {
  assert.equal(n(kim('pto').ishlar[0].summa), 120); assert.equal(n(kim('Buyurtmachi').ishlar[0].summa_qqs_bilan), 112); assert.equal(kim('Buyurtmachi').ishlar[0].summa, null);
  assert.equal(kim('Beton zavodi').ishlar[0].bosqich, 'yetkazish'); assert.equal(n(kim('Beton zavodi').ishlar[0].summa), 30);
});
await db.exec(`begin;
  insert into public.t2_topshiriq(id,kompaniya_id,obyekt_id,ijrochi_kompaniya_id,sarlavha,muddat,holat,yaratdi_actor_id,yangilandi) values (10,1,1,1,'Ijrochisiz',${T}-1,'berildi',7,now()),(11,1,1,1,'Bajarilgan',null,'bajarildi',7,${T}-8);
  insert into public.t2_hujjat_zanjir values (1,1,1,'AOSR 7','jarayonda',${T}-30); insert into public.t2_hujjat_zanjir_qadam values (1,1,1,'pto',1,'tasdiqlandi',null,${T}-9),(2,1,2,'texnadzor',3,'navbat',null,null);
  insert into public.t2_tomon_murojaat values (1,3,1,1,'Predpisaniye 4',null,'ochiq',1,${T}-9);
  insert into public.t2_tomon_taqdim values (1,1,3,1,'F-2 paketi','yuborilgan',${T}-7);
  insert into public.t2_sklad_mjsh values (1,72); insert into public.t2_m29_tasdiq values (1,1,1,'2026-11','mjsh_kutmoqda',${T}-12,${T}-10,null,1);
  insert into public.t2_akt(id,kompaniya_id,obyekt_id,tur,holat,raqam,lifecycle_status,lifecycle_submitted_at) values (50,1,1,'f2','qoralama','12','submitted',${T}-6);
  update public._qotgan set j = jsonb_set(jsonb_set(j,'{f2siz,soni}','7'),'{tolanmagan,shartnomalar,0,dan}','null');`);
const b = await chaqir('t2_pul_kechikish_v1'); await db.exec('rollback');
const kb = (t, x) => b.kimlar.find((y) => y.kim_tur === t && y.kim === x);
tek("4. Javobgar yozilmagan bo'lsa ism to'qilmaydi", () => { const x = kb('noaniq', null); assert.deepEqual(x.ishlar.map((i) => [i.bosqich, i.kech]), [['murojaat', 2], ['topshiriq', 1]]); });
tek('5. Imzo, paket, M-29, F-2 va topshiriq qabuli tegishli odam yoki kompaniyada', () => {
  assert.deepEqual(kb('kompaniya', 'Texnadzor idorasi').ishlar.map((i) => [i.bosqich, i.kech]), [['imzo', 6], ['taqdim', 2]]);
  assert.equal(kb('kishi', 'Omborchi Ali').ishlar[0].kech, 7); assert.equal(kb('rol', 'f2_tekshiruvchi').ishlar[0].kech, 1); assert.equal(kb('kishi', 'Rahbar').ishlar[0].bosqich, 'topshiriq_qabul');
});
tek("6. Sanasi yo'q qarz noma'lum sanaladi, nol kun emas; ko'rsatilmagan F-2 obyektlari soni aytiladi", () => {
  assert.equal(b.jami.sanasiz, 1); assert.equal(kb('kompaniya', 'Buyurtmachi').ishlar[0].kech, null); assert.equal(b.f2_yoq_qolgan, 6);
});

// ── 2. Material ──
const m = await chaqir('t2_pul_material_farq_v1'); const R = (t) => m.royxat[t].top.map((x) => [x.nomi, n(x.farq), n(x.summa)]);
tek('7. Smetadan ko\'p olingan: armatura 2 x 900 = 1800; gips narxsiz -> summasi null', () => {
  assert.deepEqual(R('ortiq_olingan'), [['Armatura', 2, 1800], ['Gips', 10, null]]); assert.equal(n(m.royxat.ortiq_olingan.summa), 1800); assert.equal(m.royxat.ortiq_olingan.narxsiz_soni, 1);
});
tek("8. Normadan ko'p sarf: beton 56 - 51 = 5 x 55 = 275, boshqa yozilgan nom lug'at orqali birlashgan", () => {
  assert.deepEqual(R('ortiq_sarf'), [['Beton', 5, 275]]); assert.equal(n(m.royxat.ortiq_sarf.top[0].asos), 51); assert.equal(n(m.royxat.ortiq_sarf.top[0].haqiqiy), 56);
});
tek('9. Hisobdan chiqarilmagan: armatura 5 - 3 = 2 x 900', () => assert.deepEqual(R('kam_sarf'), [['Armatura', 2, 1800]]));
tek("10. Qamrov: birligi boshqa 1, smetada yo'q 1, narxsiz kirim 1; namuna obyekt kirmaydi", () => {
  assert.equal(m.qamrov.birlik_boshqa_soni, 1); assert.equal(m.qamrov.topilmadi_soni, 1); assert.equal(n(m.qamrov.narxsiz_kirim_soni), 1); assert.equal(m.qamrov.material_soni, 5);
});
const xom = await q(`select * from public._t2_pul_material_v1(1) where nk = ${K('Mix')} order by obyekt_id nulls last`);
tek('11. Ombordan berilgani 3 - 1 qaytgan = 2 obyektda; omborda 3; storno hech qaysiga qo\'shilmaydi', () => {
  assert.equal(n(xom[0].olingan), 2); assert.equal(n(xom[1].olingan) - n(xom[1].chiqarilgan), 3); assert.equal(xom[1].obyekt_id, null);
});
await db.exec(`begin; insert into public.t2_sklad_harakat(id,kompaniya_id,obyekt_id,operatsiya,sana,nomi,birligi,obyomi) values (30,1,1,'rasxod',${T},'Gips','кг',4);`);
const f = await chaqir('t2_pul_material_farq_v1'); await db.exec('rollback');
tek("12. Fakt yozilmagan chiqim «ortiqcha sarf» emas, alohida ro'yxatda", () => { assert.equal(f.royxat.ortiq_sarf.soni, 1); assert.deepEqual(f.royxat.faktsiz.top.map((x) => x.nomi), ['Gips']); assert.equal(f.royxat.faktsiz.summa, null); });

// ── 3. Bu oy ──
const g = await kerak('t2_pul_oy_kerak_v1', { 100: 0.5 }, [100]); const mt = (x) => g.material.top.find((y) => y.nomi === x);
tek('13. Beton: 51 x 0,5 = 25,5; qoldiq 60 - 56 = 4; olish 21,5 x 55 = 1182,50', () => {
  const x = mt('Beton'); assert.deepEqual([n(x.kerak), n(x.qoldiq), n(x.olish), n(x.summa), x.narx_manba, x.kech], [25.5, 4, 21.5, 1182.5, 'xarid', true]);
});
tek("14. Armatura qoldig'i yetadi: 12 - max(3, norma 5) = 7 > 2,5; olinmaydi", () => assert.equal(mt('Armatura'), undefined));
tek("15. Mix narxi noma'lum -> summasi null; sement smeta narxida", () => {
  assert.equal(mt('Mix'), undefined); // kerak 3,5, qoldiq 2 + 3 = 5
  assert.deepEqual([n(mt('Sement').olish), n(mt('Sement').summa), mt('Sement').narx_manba], [2.5, 50, 'smeta']); assert.equal(g.material.smeta_narxli_soni, 1);
});
tek('16. Ish haqi: qolgan 100 x 0,5 x 2 = 100; yetkazuvchiga qarz 2 x 15 = 30', () => { assert.equal(n(g.ish_haqi.summa), 100); assert.equal(n(g.yetkazuvchi_qarz.summa), 30); assert.equal(g.mashina.soni, 0); });
await db.exec(`begin; delete from public.t2_sklad_harakat where id in (20,21,22); insert into public.t2_zayavka_xarid values (2,1,1,1,'Beton','м3',1.5,null,'Zavod','olindi','tolanmagan',now(),null,null);`);
const y = await kerak('t2_pul_oy_kerak_v1', { 100: 0.5 }); await db.exec('rollback');
tek("17. Yo'ldagi xarid ayriladi; narxi yo'q material va qarz «noma'lum» sanaladi", () => {
  assert.equal(n(y.material.top.find((x) => x.nomi === 'Beton').olish), 20); const x = y.material.top.find((z) => z.nomi === 'Mix'); assert.equal(x.summa, null); assert.equal(x.narx, null);
  assert.equal(y.material.narxsiz_soni, 1); assert.equal(y.yetkazuvchi_qarz.narxsiz_soni, 1); assert.equal(n(y.yetkazuvchi_qarz.summa), 30);
});
tek("18. Noto'g'ri ulush rad etiladi", () => {}); for (const u of [{ 100: 1.5 }, { 100: '1' }, { "1 or 1": 0.5 }, []]) await assert.rejects(kerak('t2_pul_oy_kerak_v1', u), /ULUSH_NOTOGRI/);
const bg = await kerak('t2_pul_oy_kerak_v1', { 100: 1 }, [], 2, 20);
tek("19. Begona kompaniya razdel raqamini yuborsa ham hech narsa ko'rmaydi", () => { assert.equal(bg.material.soni, 0); assert.equal(bg.ish_haqi.soni, 0); });

// ── Grafik ──
const sanoq = async () => (await q('select count(*)::int c from public._sanoq'))[0].c;
const gr = await chaqir('t2_kesh_pul_grafik_v1'); const s0 = await sanoq(); const gr2 = await chaqir('t2_kesh_pul_grafik_v1'); const s1 = await sanoq();
tek('20. Grafik: hamma obyekt, sahifadagi bilan bir xil manba, ikkinchi marta keshdan', () => {
  assert.deepEqual(gr.obyektlar.map((x) => x.obyekt.nom), ['A', 'B']); assert.equal(gr.qolgan_soni, 0); assert.equal(n(gr.obyektlar[0].razdellar[0].chel_soat), 200); assert.equal(gr.obyektlar[0].paket_smeta, undefined);
  assert.ok(gr.obyektlar[0].shartnoma_sana); assert.equal(s1, s0); assert.deepEqual(gr2, gr);
});
await db.exec(`insert into public.t2_grafik_sozlama(kompaniya_id,obyekt_id,brigada) values (1,1,5)`); const s2 = await sanoq(); const gr3 = await chaqir('t2_kesh_pul_grafik_v1');
const s3 = await sanoq();
tek("21. Sozlama o'zgarsa faqat o'sha obyekt qayta hisoblanadi", () => { assert.equal(s3 - s2, 2); assert.equal(gr3.obyektlar[0].sozlama[0].brigada, 5); });

// ── Ruxsat va kesh ──
const c1 = await chaqir('t2_kesh_pul_kechikish_v1'); const c2 = await chaqir('t2_kesh_pul_material_farq_v1'); const c3 = await kerak('t2_kesh_pul_oy_kerak_v1', { 100: 0.5 });
for (const [k, x] of [[1, 8], [1, 9], [1, 20], [2, 7]]) {
  for (const w of ['t2_pul_kechikish_v1', 't2_pul_material_farq_v1', 't2_kesh_pul_kechikish_v1', 't2_kesh_pul_material_farq_v1', 't2_kesh_pul_grafik_v1']) await assert.rejects(chaqir(w, k, x), /PERMISSION_DENIED/);
  for (const w of ['t2_pul_oy_kerak_v1', 't2_kesh_pul_oy_kerak_v1']) await assert.rejects(kerak(w, { 100: 0.5 }, [], k, x), /PERMISSION_DENIED/);
}
tek("22. Ruxsatsiz, buyurtmachi va begona a'zo rad etiladi (kesh to'la bo'lsa ham)", () => {});
const s4 = await sanoq(); const d1 = await chaqir('t2_kesh_pul_kechikish_v1'); const d2 = await chaqir('t2_kesh_pul_material_farq_v1'); const d3 = await kerak('t2_kesh_pul_oy_kerak_v1', { 100: 0.5 }); const s5 = await sanoq();
tek("23. Ikkinchi o'qish keshdan, javob aynan bir xil", () => { assert.equal(s5, s4); assert.deepEqual(d1, c1); assert.deepEqual(d2, c2); assert.deepEqual(d3, c3); });
const d4 = await kerak('t2_kesh_pul_oy_kerak_v1', { 100: 0.25 });
tek("24. Ulush o'zgarsa qayta hisoblanadi", () => assert.equal(n(d4.ish_haqi.summa), 50));
await db.exec(`update public.t2_topshiriq set holat = 'tasdiqlandi', versiya = 2 where id = 1`); const e1 = await chaqir('t2_kesh_pul_kechikish_v1');
const s6 = await sanoq(); await chaqir('t2_kesh_pul_grafik_v1'); const s7 = await sanoq();
tek("25. Topshiriq yopilsa kechikish yangilanadi, og'ir grafik keshi buzilmaydi", () => { assert.equal(e1.jami.kechikkan, 4); assert.equal(s7, s6); });
await db.exec(`insert into public.t2_narx_kuzatuv values (1,1,1)`); const s8 = await sanoq(); await kerak('t2_kesh_pul_oy_kerak_v1', { 100: 0.25 }); const s9 = await sanoq();
tek("26. Yangi narx kuzatuvi «bu oy» ni yangilaydi", () => assert.ok(s9 > s8));
const audit = (await q('select count(*)::int c from public.t2_audit_log'))[0].c;
tek("27. Faqat o'qish: audit yozuvi yo'q", () => assert.equal(audit, 0));

await db.exec(await sql(NOM + '.rollback'));
const qoldi = await q(`select proname from pg_proc where proname ~ 'pul_(kechikish|material|oy_kerak|grafik|nazorat2)'`); const kq = (await q(`select count(*)::int c from public.t2_hisob_kesh`))[0].c;
tek('28. Rollback funksiya va kesh qatorlarini olib tashlaydi', () => { assert.equal(qoldi.length, 0); assert.equal(kq, 0); });
console.log(`nazorat-2: ${ok} ta tekshiruv o'tdi`);
await db.close();
