// 20270219170000 — «Narx va tannarx»: sintetik pglite (haqiqiy bazaga tegilmaydi). Raqamlar docs/REAL_TANNARX.md §1 dagi misol.
// Haqiqiy matn: ruxsat, obyekt ro'yxati, kirim ta'rifi, zaxira, kesh, kalitlar, audit FK. Stub: narx dinamikasi hisobi (o'z testida).
// Ishga tushirish: PGLITE_DIR=<.../@electric-sql/pglite> node supabase/tests/real-tannarx-pglite.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { auditFkSql } from './lib/audit-fk.mjs';
const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const sql = (f) => readFile(new URL('../migrations/' + f + '.sql', import.meta.url), 'utf8');
const NOM = '20270219170000_t2_real_tannarx_v1';
const db = new PGlite();
const q = async (s, p = []) => (await db.query(s, p)).rows;
const chaqir = async (f, ...a) => (await q(`select public.${f}(${a.map((_, i) => '$' + (i + 1)).join(',')}) r`, a))[0].r;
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
  create table public.t2_akt(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, tur text, holat text, oy date, sana date, raqam text);
  create table public.t2_akt_qator(id bigint generated always as identity primary key, akt_id bigint, qator_id bigint, hajm numeric, narx numeric, certified_quantity numeric, certified_unit_price numeric);
  create table public.t2_qator(id bigint primary key, obyekt_id bigint, ota_id bigint, tur text, nom text, birlik text, kat text, hajm numeric, narx numeric, summa numeric, nom_key text, birlik_key text, versiya_holat text default 'faol');
  create table public.t2_sklad_harakat(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, operatsiya text, sana date, nomi text, birligi text, obyomi numeric, narx numeric, postavshik text, holat text default 'faol', manba text,
    c11_hedef_obyekt_id bigint, c11_storno_of_id bigint, c11_juft_id bigint, c11_sf_tasdiq text);
  create table public.t2_ombor_narx_keyin(kompaniya_id bigint, harakat_id bigint, narx numeric, primary key (kompaniya_id, harakat_id));
  create table public.t2_ombor_lugat(id bigint generated always as identity primary key, kompaniya_id bigint, tur text, ibora text, kanonik text, birlik text, holat text default 'faol');
  create table public.t2_xarajat(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, sana date, kat text, summa numeric, holat text default 'faol');
  create table public.t2_sklad_kochirish(id bigint primary key, kompaniya_id bigint, holat text);
  create table public.t2_sklad_kochirish_harakat(kochirish_id bigint, obyekt_id bigint, tomon text, nomi text, birligi text, miqdor numeric);
  create table public.t2_narx_kuzatuv(id bigint primary key, kompaniya_id bigint, manba_tur text, manba_id bigint, narx numeric, nds_holati text default 'nds_siz', ishonch text default 'kuzatilgan', sana date, nom_key text, birlik_key text,
    manba_snapshot jsonb, holat text default 'faol', versiya int default 1);
  create table public.t2_obyekt_narx_kesh(obyekt_id bigint, hisob_sana date, kompaniya_id bigint, paket jsonb, iflos_versiya bigint default 0, hisoblandi timestamptz default clock_timestamp(), hisob_ms int, primary key (obyekt_id, hisob_sana));
  create table public.t2_obyekt_narx_iflos(obyekt_id bigint primary key, kompaniya_id bigint, versiya bigint default 1);
  create table public.t2_obyekt_jurnal(id bigint generated always as identity primary key, kompaniya_id bigint, obyekt_id bigint);
  create table public.t2_obyekt_jurnal_chegara(id int primary key, pastki bigint);
  create table public._sanoq(nom text);
  create table public._rol(kompaniya_id bigint, actor_id bigint, rol text);
  create function public.t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) returns text language sql stable as 'select rol from public._rol where kompaniya_id=k and actor_id=a';
  create function public.t2_require_permission_v2(k bigint, a bigint, p text) returns void language plpgsql stable as 'begin if a = 8 then raise exception ''PERMISSION_DENIED''; end if; end';
  create function public._t2_narx_kesh_yoz_v1(o bigint, s date default null, b date default null, t integer default 75) returns jsonb language plpgsql volatile as $$ begin
    insert into public._sanoq values ('qoldiq');
    insert into public.t2_obyekt_narx_kesh(obyekt_id, hisob_sana, kompaniya_id, paket, iflos_versiya)
    values (o, (now() at time zone 'Asia/Tashkent')::date, 1, '{"qoldiq":{"baza":7600,"malum":{"baza":2000,"joriy":2800,"farq":800},"nomalum":{"baza":5600}},"resurslar":[],"nomalum_resurslar":[]}',
      coalesce((select versiya from public.t2_obyekt_narx_iflos where obyekt_id = o), 0))
    on conflict (obyekt_id, hisob_sana) do update set iflos_versiya = excluded.iflos_versiya, hisoblandi = clock_timestamp();
    return '{"ok":true}'; end $$;
`);
await db.exec(auditFkSql());
const kalit = await sql('20261013090000_t2_resurs_kategoriya_registry_v1');
await db.exec(funksiya(kalit, 't2_resurs_nom_kalit') + funksiya(kalit, 't2_resurs_birlik_kalit'));
await db.exec(funksiya(await sql('20270204001200_t2_bux_analitika_mat_sverka_v1'), '_t2_sklad_summa_v1'));
const pnl = await sql('20270204000900_t2_rahbar_pult_pnl_v1');
await db.exec(funksiya(pnl, '_t2_pul_yaxlit_v1') + funksiya(pnl, '_t2_pul_farq_v1'));
const kesh = await sql('20270212002400_t2_hisob_kesh_v1');
await db.exec(jadval(kesh, 't2_hisob_oqim') + jadval(kesh, 't2_hisob_kesh'));
for (const f of ['_t2_hisob_versiya_v1', '_t2_kesh_ol', '_t2_kesh_yoz', '_t2_hisob_oqim_komp_tr', '_t2_hisob_oqim_obyekt_tr']) await db.exec(funksiya(kesh, f));
for (const [t, fn] of [['t2_sklad_harakat', 'komp'], ['t2_ombor_narx_keyin', 'komp'], ['t2_xarajat', 'obyekt']]) await db.exec(`
  create trigger t2_hisob_oqim_insert after insert on public.${t} referencing new table as new_t for each statement execute function public._t2_hisob_oqim_${fn}_tr();`);
const oldingi = await sql('20270216120000_t2_pul_va_zarar_v1');
for (const f of ['_t2_pul_nazorat_ruxsat_v1', '_t2_pul_nazorat_obyekt_v1']) await db.exec(funksiya(oldingi, f));
await db.exec(funksiya(await sql('20270218140000_t2_bux_kuchli_v1'), '_t2_sklad_obyekt_zaxira_v1'));
const yangi = await sql(NOM);
await db.exec(yangi); await db.exec(yangi); // qayta qo'llash xavfsiz
await db.exec(await sql(NOM + '.acceptance'));

await db.exec(`
  insert into public._rol values (1,7,'boss'),(1,8,'boss'),(1,9,'buyurtmachi'),(2,20,'boss');
  insert into public.t2_kompaniya values (1,'Biz'),(2,'Begona');
  insert into public.t2_obyekt(id,kompaniya_id,nom) values (1,1,'A'),(2,1,'B bo''sh'),(3,1,'C buxgalteriya'),(6,2,'Begona obyekt');
  insert into public.t2_obyekt(id,kompaniya_id,nom,namuna) values (5,1,'Namuna',true);
  insert into public.t2_qator(id,obyekt_id,ota_id,tur,nom,birlik,kat,hajm,narx,summa) values
    (100,1,null,'rz','Poydevor',null,null,null,null,null),(110,1,100,'bl','Beton ishi','м3',null,100,null,null),(111,1,110,'rs','Beton','м3','МАТ',100,50,5000),
    (200,1,null,'rz','Karkas',null,null,null,null,null),(210,1,200,'bl','Armatura ishi','т',null,10,null,null),(211,1,210,'rs','Armatura','т','МАТ',10,800,8000),
    (212,1,210,'rs','Ishchi mehnati','ЧЕЛ.-Ч','ЧЕЛ',200,2,400);
  update public.t2_qator set nom_key = public.t2_resurs_nom_kalit(nom), birlik_key = public.t2_resurs_birlik_kalit(birlik);
  insert into public.t2_sklad_harakat(id,kompaniya_id,obyekt_id,operatsiya,sana,nomi,birligi,obyomi,narx,postavshik) values
    (1,1,1,'prixod','2024-05-10','Beton','м3',40,50,'Zavod A'),(2,1,1,'prixod','2025-03-10','Beton','м3',30,60,'Zavod A'),(3,1,1,'prixod','2025-08-10','Armatura','т',4,900,'Metall B'),
    (4,1,1,'prixod','2026-02-10','Beton','м3',10,null,'Zavod A'),(5,1,1,'prixod','2026-02-12','Beton','м3',5,65,'Zavod C'),(6,1,1,'prixod','2026-02-15','Bo''yoq','кг',4,10,null),
    (7,1,1,'prixod','2026-09-10','Armatura','т',2,null,'Metall B'),(9,1,5,'prixod','2026-02-10','Beton','м3',9999,1,null),(10,2,6,'prixod','2026-02-10','Beton','м3',7,1,'Begona zavod'),
    (11,1,3,'prixod','2026-01-10','Beton','м3',10,70,'Zavod A');
  insert into public.t2_ombor_narx_keyin values (1,4,70);   -- narx keyin qo'yilgan
  insert into public.t2_sklad_harakat(id,kompaniya_id,obyekt_id,operatsiya,sana,nomi,birligi,obyomi) values (20,1,1,'rasxod','2025-04-20','Beton','м3',60),(21,1,1,'rasxod','2026-10-05','Armatura','т',3);
  insert into public.t2_sklad_harakat(id,kompaniya_id,obyekt_id,operatsiya,sana,nomi,birligi,obyomi,manba,c11_hedef_obyekt_id) values (22,1,null,'rasxod','2025-05-20','Gips','кг',6,'ombor_chiqim_v1',1);
  insert into public.t2_xarajat values (1,1,1,'2025-06-15','ЧЕЛ',500,'faol'),(2,1,1,'2025-06-16','ЧЕЛ',99999,'bekor'),(3,1,3,'2026-01-31','МАТ',640,'faol');
  insert into public.t2_akt values (1,1,1,'f2','tasdiqlangan','2024-06-01',null,'1'),(2,1,1,'f2','tasdiqlangan','2025-04-01',null,'2'),(3,1,1,'f2','tasdiqlangan','2026-10-01',null,'3'),(4,1,1,'f2','qoralama','2026-11-01',null,'4');
  insert into public.t2_akt_qator(akt_id,qator_id,hajm,narx,certified_quantity,certified_unit_price) values (1,111,10,50,10,55),(2,111,50,50,null,null),(3,211,3,800,null,null),(3,212,60,2,null,null),(4,111,9,50,null,null);
  insert into public.t2_narx_kuzatuv(id,kompaniya_id,manba_tur,manba_id,narx,sana,nom_key,birlik_key,manba_snapshot) select h.id, h.kompaniya_id, 'prixod', h.id, coalesce(h.narx, k.narx), h.sana, public.t2_resurs_nom_kalit(h.nomi), public.t2_resurs_birlik_kalit(h.birligi),
      jsonb_build_object('nom', h.nomi, 'birlik', h.birligi, 'postavshik', h.postavshik, 'ichki', 'x')
    from public.t2_sklad_harakat h left join public.t2_ombor_narx_keyin k on k.harakat_id = h.id where h.operatsiya = 'prixod' and coalesce(h.narx, k.narx) is not null;
  insert into public.t2_narx_kuzatuv(id,kompaniya_id,manba_tur,manba_id,narx,sana,nom_key,birlik_key,manba_snapshot) values (50,1,'kp',900,72,'2026-03-01','БЕТОН','М3','{"nom":"Beton","birlik":"м3"}');
`);

let ok = 0; const tek = (nom, f) => { f(); ok++; console.log('ok', nom); };
const yigindi = (o, yil, k) => o.oylar.filter((x) => x.oy.startsWith(yil)).reduce((s, x) => s + (n(x[k]) ?? 0), 0);

const a = await chaqir('t2_pul_tannarx_v1', 1, 7); const A = a.obyektlar.find((x) => x.nom === 'A'), C = a.obyektlar.find((x) => x.nom.startsWith('C'));
tek('1. Yillar: 2024 2000, 2025 5900 (ish haqi bilan), 2026 1065 va bitta narxsiz kirim', () => {
  assert.equal(yigindi(A, '2024', 'material'), 2000); assert.equal(yigindi(A, '2025', 'material') + yigindi(A, '2025', 'boshqa'), 5900);
  assert.equal(yigindi(A, '2026', 'material'), 1065); assert.equal(yigindi(A, '2026', 'narxsiz_soni'), 1); assert.equal(A.oylar.find((x) => x.oy === '2026-09').material, null);
});
tek('2. Smeta narxi bilan farq: 0, 700, 275; smetada yo‘q bo‘yoq solishtirilmaydi, soni aytiladi', () => {
  assert.deepEqual(['2024', '2025', '2026'].map((y) => yigindi(A, y, 'solish_haqiqiy') - yigindi(A, y, 'solish_smeta')), [0, 700, 275]);
  assert.equal(yigindi(A, '2026', 'smetasiz_soni'), 1); assert.equal(yigindi(A, '2026', 'smetasiz_summa'), 40);
});
tek('3. Namuna va begona obyekt yo‘q, boshlanmagani sanaladi; buxgalteriyada material yozilgan bo‘lsa kirim ustiga qo‘shilmaydi', () => {
  assert.deepEqual(a.obyektlar.map((x) => x.obyekt_id), [1, 3]); assert.equal(a.boshlanmagan_soni, 1);
  assert.equal(C.mat_manba, 'bux'); assert.equal(n(C.oylar[0].material), 640); assert.equal(C.oylar[0].kirim_soni, 1);
});
tek('4. Omborda turgani alohida, markaziy ombordan berilgani soni bilan, ish haqi kesimi', () => {
  // beton 85 - 60 = 25: 5x65 + 10x70 + 10x60 = 1625; armatura 6 - 3 = 3: 2 tasi narxsiz, 1x900; bo'yoq 40
  assert.equal(n(A.omborda.summa), 1625 + 900 + 40); assert.equal(A.omborda.narxsiz_soni, 1); assert.equal(A.markaziydan_soni, 1); assert.equal(n(A.xarajat_kesim['ЧЕЛ']), 500);
  assert.equal(A.qoldiq, null); assert.equal(A.bekor_qilingan.soni, 0);
});
const jamiMaterial = (await q(`select sum(public._t2_sklad_summa_v1(h.obyomi, coalesce(nullif(h.narx, 0), k.narx))) s from public.t2_sklad_harakat h left join public.t2_ombor_narx_keyin k on k.harakat_id = h.id where h.obyekt_id = 1 and h.operatsiya = 'prixod'`))[0].s;
tek('5. Material jami «Real foyda» ta‘rifi bilan teng', () => assert.equal(A.oylar.reduce((s, x) => s + (n(x.material) ?? 0), 0), n(jamiMaterial)));

const d = await chaqir('t2_kesh_pul_tannarx_obyekt_v1', 1, 7, 1); const mat = (x) => d.materiallar.find((m) => m.nomi === x);
tek('6. Obyekt: material razdeli, smeta narxi va oylari', () => {
  assert.deepEqual(mat('Beton').razdellar, ['Poydevor']); assert.deepEqual(mat('Armatura').razdellar, ['Karkas']); assert.deepEqual(mat("Bo'yoq").razdellar, []);
  assert.equal(n(mat('Beton').smeta_narx), 50); assert.equal(mat("Bo'yoq").smeta_narx, null);
  assert.deepEqual(mat('Beton').oylar.map((x) => [x.oy, n(x.hajm), n(x.summa)]), [['2024-05', 40, 2000], ['2025-03', 30, 1800], ['2026-02', 15, 1025]]);
  assert.deepEqual(mat('Armatura').oylar.map((x) => [x.oy, n(x.summa), x.narxsiz_soni]), [['2025-08', 3600, 0], ['2026-09', null, 1]]);
});
tek('7. Yopilgan qatorlar: faqat tasdiqlangan F-2 materiali, tasdiqlangan narx ustun, razdeli bilan', () => {
  assert.deepEqual(d.yopilgan.map((x) => [x.oy, x.nomi, n(x.hajm), n(x.narx), x.razdel, x.akt]), [['2024-06', 'Beton', 10, 55, 'Poydevor', '1'], ['2025-04', 'Beton', 50, 50, 'Poydevor', '2'], ['2026-10', 'Armatura', 3, 800, 'Karkas', '3']]);
});
tek('8. Ombordan chiqarilgani (M-29) smeta narxi bilan', () => assert.deepEqual(d.chiqim.map((x) => [x.oy, x.nomi, n(x.hajm), n(x.smeta_narx)]), [['2025-04', 'Beton', 60, 50], ['2026-10', 'Armatura', 3, 800]]));
tek('9. Qolgan ish paketi obyekt ochilganda bir marta hisoblanadi', () => { assert.equal(d.qoldiq.paket.qoldiq.malum.farq, 800); assert.equal(d.qoldiq.eskirgan, false); });
const sanoq = async () => (await q('select count(*)::int c from public._sanoq'))[0].c;
const d2 = await chaqir('t2_kesh_pul_tannarx_obyekt_v1', 1, 7, 1); const s1 = await sanoq();
await db.exec(`insert into public.t2_obyekt_narx_iflos values (1,1,1)`);
const d3 = await chaqir('t2_kesh_pul_tannarx_obyekt_v1', 1, 7, 1); const s2 = await sanoq();
tek('10. Ikkinchi ochilish keshdan; smeta yoki narx o‘zgarsa (iflos) bir marta yangilanadi', () => { assert.equal(d2.generated_at, d.generated_at); assert.equal(s1, 1); assert.equal(s2, 2); assert.notEqual(d3.generated_at, d.generated_at); });
await assert.rejects(chaqir('t2_kesh_pul_tannarx_obyekt_v1', 1, 9, 1), /PERMISSION_DENIED/);
assert.equal((await chaqir('t2_kesh_pul_tannarx_obyekt_v1', 1, 7, 6)).code, 'OBYEKT_NOT_FOUND'); assert.equal((await chaqir('t2_pul_tannarx_obyekt_v1', 1, 7, null)).code, 'OBYEKT_NOT_FOUND');
tek('11. Begona obyekt va ruxsatsiz rol yo‘li yopiq', () => {});

const k1 = await chaqir('t2_kesh_pul_tannarx_v1', 1, 7), k2 = await chaqir('t2_kesh_pul_tannarx_v1', 1, 7);
await db.exec(`insert into public.t2_ombor_narx_keyin values (1,7,950)`);
const k3 = await chaqir('t2_kesh_pul_tannarx_v1', 1, 7); const A3 = k3.obyektlar[0];
tek('12. Kompaniya: keshdan; narxsiz kirimga narx qo‘yilsa qayta hisoblanadi, qolgan ish ham bor', () => {
  assert.equal(k1.generated_at, k2.generated_at); assert.equal(yigindi(A3, '2026', 'material'), 1065 + 1900); assert.equal(yigindi(A3, '2026', 'narxsiz_soni'), 0);
  assert.equal(n(A3.qoldiq.malum_farq), 800); assert.equal(n(A3.qoldiq.nomalum_baza), 5600);
});
const t = await chaqir('t2_kesh_pul_narx_tarixi_v1', 1, 7), t2 = await chaqir('t2_kesh_pul_narx_tarixi_v1', 1, 7);
tek('13. Narx tarixi: manbalar, yetkazib beruvchi, faqat kerakli snapshot maydonlari; begona kompaniya yo‘q', () => {
  assert.equal(t.generated_at, t2.generated_at); assert.ok(t.kuzatuvlar.some((x) => x.manba_tur === 'kp')); assert.ok(t.kuzatuvlar.every((x) => !('ichki' in x.manba_snapshot)));
  assert.ok(!t.kirimlar.some((x) => x.postavshik === 'Begona zavod')); assert.deepEqual(t.kirimlar.find((x) => x.id === 5).postavshik, 'Zavod C'); assert.equal(t.kuzatuv_jami, t.kuzatuvlar.length);
  assert.deepEqual(t.smeta.map((x) => [x.nomi, n(x.narx)]).sort(), [['Armatura', 800], ['Beton', 50]]);
});
await db.exec(`insert into public.t2_sklad_harakat(id,kompaniya_id,obyekt_id,operatsiya,sana,nomi,birligi,obyomi,manba,c11_storno_of_id) values (30,1,1,'rasxod','2026-02-20','Beton','м3',5,'ombor_tuzat_storno_v1',5)`);
const b = (await chaqir('t2_kesh_pul_tannarx_v1', 1, 7)).obyektlar[0], bt = await chaqir('t2_kesh_pul_narx_tarixi_v1', 1, 7);
tek('14. Bekor qilingan kirim: jami mavjud ta‘rif bo‘yicha qoladi, lekin ochiq aytiladi; narx tarixida va yetkazib beruvchida yo‘q', () => {
  assert.equal(b.bekor_qilingan.soni, 1); assert.equal(n(b.bekor_qilingan.summa), 325); assert.ok(!bt.kuzatuvlar.some((x) => x.manba_id === 5)); assert.ok(!bt.kirimlar.some((x) => x.id === 5));
});
for (const [f, ar] of [['t2_kesh_pul_tannarx_v1', [1, 9]], ['t2_kesh_pul_tannarx_v1', [1, 8]], ['t2_kesh_pul_narx_tarixi_v1', [1, 20]], ['t2_pul_tannarx_v1', [2, 7]]]) await assert.rejects(chaqir(f, ...ar), /PERMISSION_DENIED/);
tek('15. Kesh tayyor bo‘lsa ham ruxsat tekshiriladi', () => {});
await db.exec(await sql(NOM + '.rollback'));
const qoldi = await q("select proname from pg_proc where proname ~ '(tannarx|_t2_pul_kirim_v1|narx_tarixi)'"), kq = await q("select 1 from public.t2_hisob_kesh where tur ~ 'tannarx|narx_tarixi'");
tek('16. Rollback: funksiya va kesh qatori qolmaydi', () => { assert.equal(qoldi.length, 0); assert.equal(kq.length, 0); });
console.log(`REAL_TANNARX_PASS ${ok}`);
await db.close();
