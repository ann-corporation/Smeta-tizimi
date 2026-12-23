// 20270216100000 — «Pul qayerda qotgan» va «Qaysi obyekt zarar»: sintetik pglite (haqiqiy bazaga tegilmaydi).
// Raqamlar docs/PUL_VA_ZARAR.md dagi misol. Haqiqiy matn: foyda funksiyasi, qarz svodi, qarzdorlik ro'yxati, kesh, ombor summasi, kalitlar.
// Stub: smeta/fakt/F-2 paketlari (kaskad o'z testida) va ruxsat funksiyalari.
// Ishga tushirish: PGLITE_DIR=<.../@electric-sql/pglite> node supabase/tests/pul-va-zarar-pglite.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const sql = (f) => readFile(new URL('../migrations/' + f + '.sql', import.meta.url), 'utf8');
const NOM = '20270216100000_t2_pul_va_zarar_v1';
const db = new PGlite();
const q = async (s, p = []) => (await db.query(s, p)).rows;
const chaqir = async (f, k = 1, a = 7) => (await q(`select public.${f}($1,$2) r`, [k, a]))[0].r;
const n = (v) => (v == null ? v : Number(v));

const jadval = (src, nom) => { const i = src.indexOf(`create table if not exists public.${nom}`); assert.ok(i >= 0, nom); return src.slice(i, src.indexOf('\n);', i) + 3); };
const funksiya = (src, nom) => {
  const m = new RegExp(`create or replace function public\\.${nom}\\(`).exec(src); assert.ok(m, nom);
  const rest = src.slice(m.index); const d = /\$[a-z]*\$/.exec(rest);
  const oxir = rest.indexOf(d[0], d.index + d[0].length); return rest.slice(0, rest.indexOf(';', oxir) + 1);
};

await db.exec(`
  create role anon; create role authenticated; create role service_role; set check_function_bodies = off;
  create table public.t2_kompaniya(id bigint primary key, nom text);
  create table public.t2_obyekt(id bigint primary key, kompaniya_id bigint, nom text, hudud text, holat text default 'faol', versiya int, loyiha_id bigint, yangilandi timestamptz, namuna boolean not null default false);
  create table public.t2_akt(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, shartnoma_id bigint, tur text, holat text, oy date, sana date, raqam text, hujjat_jami numeric);
  create table public.t2_shartnoma(id bigint primary key, kompaniya_id bigint, raqam text, nom text, asosiy boolean, holat text default 'faol', turi text, taraf text, predmet text, sana date, izoh text, versiya int default 1,
    jami_nds_bilan numeric, spravka_qarz numeric, spravka_tolangan numeric, spravka_prognoz numeric, spravka_sana date);
  create table public.t2_shartnoma_ds(id bigint primary key, shartnoma_id bigint, jami_nds_bilan numeric, holat text, sana date);
  create table public.t2_shartnoma_tomon(id bigint primary key, shartnoma_id bigint, kontragent_id bigint, nom text, inn text, rol text, tartib int);
  create table public.t2_shartnoma_bog(shartnoma_id bigint, obyekt_id bigint, holat text default 'faol');
  create table public.t2_shartnoma_qoshimcha_bog(shartnoma_id bigint, obyekt_id bigint, holat text default 'faol');
  create table public.t2_forma3(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, shartnoma_id bigint, manba text, holat text, sotuv_summa numeric, sotuv_sana date, nds_foiz numeric, esf_holat text);
  create table public.t2_forma3_akt(forma3_id bigint, akt_id bigint, primary key (forma3_id, akt_id));
  create table public.t2_tolov(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, shartnoma_id bigint, tur text, summa numeric, sana date, holat text default 'faol');
  create table public.t2_qarz_asos(id bigint primary key, kompaniya_id bigint, shartnoma_id bigint, tur text, hujjat_raqam text, sana date, nomi text, birlik text, hajm numeric, narx numeric, summa numeric, izoh text,
    sklad_harakat_id bigint, tolov_id bigint, tartib int default 0, holat text default 'faol', versiya int default 1);
  create table public.t2_sklad_harakat(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, operatsiya text, sana date, nomi text, birligi text, obyomi numeric, narx numeric, holat text default 'faol');
  create table public.t2_ombor_narx_keyin(kompaniya_id bigint, harakat_id bigint, narx numeric, primary key (kompaniya_id, harakat_id));
  create table public.t2_xarajat(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, kat text, summa numeric, sana date, holat text default 'faol');
  create table public.t2_qator(id bigint primary key, obyekt_id bigint, tur text, kat text, hajm numeric, narx numeric, summa numeric, nom_key text, birlik_key text, versiya_holat text default 'faol');
  create table public.t2_narx_manba_qator(id bigint, kompaniya_id bigint, kod_key text, nom_key text, birlik_key text);
  create table public.t2_obyekt_jurnal(id bigint generated always as identity primary key, kompaniya_id bigint, obyekt_id bigint);
  create table public.t2_obyekt_jurnal_chegara(id int primary key, pastki bigint);
  create table public.t2_obyekt_kesh(obyekt_id bigint primary key, kompaniya_id bigint, hisoblandi timestamptz default now());
  create table public.t2_obyekt_kesh_iflos(obyekt_id bigint primary key, kompaniya_id bigint);
  create table public._paket(obyekt_id bigint, olchov text, oy date, paket jsonb);
  create table public._akt_pul(akt_id bigint, u numeric, s numeric);
  create table public._sanoq(nom text);
  create table public._rol(kompaniya_id bigint, actor_id bigint, rol text);
  create function public.t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) returns text language sql stable as 'select rol from public._rol where kompaniya_id=k and actor_id=a';
  create function public.t2_require_permission_v2(k bigint, a bigint, p text) returns void language plpgsql stable as 'begin if a = 8 then raise exception ''PERMISSION_DENIED''; end if; end';
  create function public._t2_obyekt_nk_v1(o bigint) returns jsonb language sql stable as $$ select '{"nk":{},"nk_manba":"stub"}'::jsonb $$;
  create function public._t2_hisob_kod_v1() returns text language sql stable as $$ select 'stub' $$;
  create function public._t2_summa_paket_kesh_v1(ids bigint[], olchov text, dan date default null, gacha date default null) returns table(obyekt_id bigint, paket jsonb) language sql volatile as $$
    insert into public._sanoq values ('paket');
    select p.obyekt_id, p.paket from public._paket p where p.obyekt_id = any(ids) and p.olchov = $2 and p.oy is not distinct from dan $$;
  create function public._t2_summa_paket_v1(ids bigint[], olchov text, akt bigint[] default null, dan date default null, gacha date default null) returns table(obyekt_id bigint, paket jsonb) language sql stable as $$
    select ids[1], jsonb_build_object('ustamali', sum(a.u), 'ustamasiz', sum(a.s)) from public._akt_pul a where a.akt_id = any(akt) having count(*) = cardinality(akt) $$;
`);
const kalit = await sql('20261013090000_t2_resurs_kategoriya_registry_v1');
await db.exec(funksiya(kalit, 't2_resurs_nom_kalit') + funksiya(kalit, 't2_resurs_birlik_kalit'));
await db.exec(funksiya(await sql('20270204001200_t2_bux_analitika_mat_sverka_v1'), '_t2_sklad_summa_v1'));
await db.exec(await sql('20270204000900_t2_rahbar_pult_pnl_v1'));
await db.exec(funksiya(await sql('20261107200000_t2_qarz_svod_v1'), 't2_qarz_svod_v1'));
await db.exec(funksiya(await sql('20261118000100_t2_qarzdorlik_rpc_v1'), 't2_qarzdorlik_royxat_v1'));
const kesh = await sql('20270212002400_t2_hisob_kesh_v1');
await db.exec(jadval(kesh, 't2_hisob_oqim') + jadval(kesh, 't2_hisob_kesh'));
for (const f of ['_t2_hisob_oqim_komp_tr', '_t2_hisob_versiya_v1', '_t2_kesh_ol', '_t2_kesh_yoz']) await db.exec(funksiya(kesh, f));
await db.exec(funksiya(await sql('20270212000600_t2_rahbar_panel_kesh_v2'), '_t2_kesh_panel_holat_v1'));
const yangi = await sql(NOM);
await db.exec(yangi);
await db.exec(yangi); // qayta qo'llash xavfsiz
await db.exec(await sql(NOM + '.acceptance'));

// ── docs/PUL_VA_ZARAR.md misoli. O1 — oldingi oy (3 oy oldin), O2 — o'tgan oy.
const oy = (await q(`select to_char(date_trunc('month', current_date) - interval '3 months','YYYY-MM-DD') a, to_char(date_trunc('month', current_date) - interval '1 month','YYYY-MM-DD') b`))[0];
const kun = (o, k) => o.slice(0, 8) + String(k).padStart(2, '0');
const pk = (u, s, k = {}) => JSON.stringify({ ustamali: u, ustamasiz: s, kesim: { chel: 0, mash: 0, mat: 0, ob: 0, ...k }, narxsiz_soni: 0 });
const paket = (o, olchov, p, m = null) => q('insert into public._paket values ($1,$2,$3,$4)', [o, olchov, m, p]);
await db.exec(`
  insert into public._rol values (1,7,'boss'),(1,8,'boss'),(1,9,'buyurtmachi'),(2,20,'boss');
  insert into public.t2_obyekt(id,kompaniya_id,nom) values (1,1,'A'),(2,1,'B'),(3,1,'C'),(4,1,'Hali boshlanmagan'),(6,2,'Begona');
  insert into public.t2_obyekt(id,kompaniya_id,nom,namuna) values (5,1,'Namuna',true);
  insert into public.t2_akt(id,kompaniya_id,obyekt_id,tur,holat,oy,sana) values
    (90,1,1,'fakt','tasdiqlangan','${oy.a}','${kun(oy.a, 10)}'),(91,1,1,'fakt','tasdiqlangan','${oy.b}','${kun(oy.b, 25)}'),
    (101,1,1,'f2','tasdiqlangan','${oy.a}','${kun(oy.a, 28)}'),(102,1,1,'f2','tasdiqlangan','${oy.b}','${kun(oy.b, 20)}'),
    (201,1,2,'f2','tasdiqlangan','${oy.a}','${kun(oy.a, 28)}'),(92,1,2,'fakt','tasdiqlangan','${oy.a}','${kun(oy.a, 11)}'),
    (501,1,5,'f2','tasdiqlangan','${oy.a}','${kun(oy.a, 28)}');
  insert into public._akt_pul values (101,300,250),(102,120,100),(201,240,200),(501,9999,9999);
  insert into public.t2_shartnoma(id,kompaniya_id,raqam,asosiy,turi) values (11,1,'SH-1',true,'asosiy'),(12,1,'SH-2',true,'asosiy'),(13,1,'SUB-1',false,'subpudrat'),(14,1,'YET-1',false,'postavshik'),(15,1,'SUB-2',false,'subpudrat');
  insert into public.t2_shartnoma_bog values (11,1),(12,2);
  insert into public.t2_shartnoma_tomon values (1,11,1,'Buyurtmachi','','Buyurtmachi',1),(2,13,2,'Subpudratchi','','Subpudratchi',1);
  insert into public.t2_forma3 values (1,1,1,11,'sotuv','imzolangan',336,'${kun(oy.b, 1)}',12,'tayyor'),(2,1,2,12,'sotuv','imzolangan',268.8,'${kun(oy.b, 1)}',12,null);
  insert into public.t2_forma3_akt values (1,101),(2,201);
  insert into public.t2_tolov values (1,1,1,11,'tolov',224,'${kun(oy.b, 15)}'),(2,1,2,12,'tolov',268.8,'${kun(oy.b, 15)}'),
    (3,1,1,13,'avans',56,'${kun(oy.a, 5)}'),(4,1,1,14,'avans',500,'${kun(oy.a, 5)}');
  insert into public.t2_qarz_asos(id,kompaniya_id,shartnoma_id,tur,sana,summa) values (1,1,13,'bajarilgan_ish','${kun(oy.b, 5)}',22.4);
  insert into public.t2_sklad_harakat values
    (1,1,1,'prixod','${kun(oy.a, 5)}','Sement','т',10,25),(2,1,1,'prixod','${kun(oy.b, 6)}','Armatura','т',5,30),(3,1,1,'rasxod','${kun(oy.a, 20)}','Sement','т',7,null),
    (4,1,2,'prixod','${kun(oy.a, 5)}','Qum','м3',14,10),(5,1,2,'rasxod','${kun(oy.a, 9)}','Qum','м3',14,null),
    (6,1,3,'prixod','${kun(oy.b, 5)}','Gips','кг',8,null),(7,1,5,'prixod','${kun(oy.b, 5)}','Sement','т',1000,99);
  insert into public.t2_xarajat values (1,1,1,'ЧЕЛ',70,'${kun(oy.a, 25)}'),(2,1,1,'ЧЕЛ',60,'${kun(oy.b, 25)}'),(3,1,1,'МАШ',45,'${kun(oy.b, 25)}'),
    (4,1,2,'ЧЕЛ',40,'${kun(oy.a, 25)}'),(5,1,2,'МАШ',10,'${kun(oy.a, 25)}');
  insert into public.t2_qator(id,obyekt_id,tur,kat,narx,summa,nom_key,birlik_key,versiya_holat) values
    (1,1,'mat','МАТ',20,1000,public.t2_resurs_nom_kalit('Sement'),public.t2_resurs_birlik_kalit('т'),'faol'),
    (2,1,'mat','МАТ',24,500,public.t2_resurs_nom_kalit('Armatura'),public.t2_resurs_birlik_kalit('т'),'faol'),
    (3,1,'mat','МАТ',1,9000,public.t2_resurs_nom_kalit('Sement'),public.t2_resurs_birlik_kalit('т'),'arxiv');
`);
await paket(1, 'smeta', pk(1200, 1000, { chel: 200, mash: 100, mat: 700 }));
await paket(1, 'fakt', pk(540, 450, { chel: 100, mash: 50, mat: 300 }));
await paket(1, 'f2', pk(420, 350, { chel: 80, mash: 40, mat: 230 }));
await paket(1, 'f2', pk(300, 250), oy.a); await paket(1, 'f2', pk(120, 100), oy.b);
await paket(1, 'f2_qoralama', pk(90, 75));
for (const m of ['smeta', 'fakt', 'f2']) await paket(2, m, pk(240, 200, { chel: 40, mash: 10, mat: 150 }));
await paket(2, 'f2', pk(240, 200), oy.a);
await paket(3, 'smeta', pk(60, 50, { mat: 50 }));

let ok = 0; const tek = (nom, f) => { f(); ok++; console.log('ok', nom); };

const a = await chaqir('t2_pul_qotgan_v1');
tek("1. F-2 siz ish: 540 - 420 = 120, yoshi oxirgi F-2 dan keyingi faktdan, qoralama ko'rinadi", () => {
  assert.equal(n(a.f2siz.ustamali), 120); assert.equal(n(a.f2siz.ustamasiz), 100); assert.equal(a.f2siz.soni, 1); assert.equal(a.f2siz.nomalum_soni, 0);
  assert.deepEqual(a.f2siz.top.map((x) => [x.obyekt_id, n(x.ustamali), n(x.qoralama_ustamali)]), [[1, 120, 90]]); assert.equal(a.f2siz.dan, kun(oy.b, 25));
});
tek('2. F-3 siz F-2: faqat ikkinchi akt; namuna obyekt kirmaydi', () => {
  assert.equal(n(a.f3siz.ustamali), 120); assert.equal(n(a.f3siz.soni), 1); assert.equal(a.f3siz.noaniq_soni, 0); assert.equal(a.f3siz.esf_yuborilmagan_soni, 1);
});
tek("3. To'lanmagan F-3: 336 - 224 = 112 QQS bilan, foiz 12", () => {
  assert.deepEqual(a.tolanmagan.shartnomalar.map((x) => [x.shartnoma_id, n(x.qarz_qqs_bilan), n(x.nds_foiz)]), [[11, 112, 12]]); assert.equal(a.tolanmagan.dan, kun(oy.b, 1));
});
tek('4. Material: 3 x 25 + 5 x 30 = 225; gips narxsiz -> summasi null, 0 emas', () => {
  assert.equal(n(a.material.summa), 225); assert.equal(a.material.soni, 3); assert.equal(a.material.nomalum_soni, 1);
  const g = a.material.top.find((x) => x.nomi === 'Gips'); assert.equal(g.summa, null); assert.equal(g.narxsiz, true); assert.equal(n(a.material.top[0].summa), 150);
  assert.equal(a.material.dan, kun(oy.a, 5)); assert.equal(a.material.top[0].obyekt, 'A');
});
tek('5. Subpudrat avansi: 56 - 22,40 = 33,60; yetkazib beruvchi avansi kirmaydi', () => {
  assert.equal(n(a.avans.summa_qqs_bilan), 33.6); assert.deepEqual(a.avans.top.map((x) => x.shartnoma_id), [13]); assert.equal(a.avans.dan, kun(oy.a, 5));
});

const z = await chaqir('t2_pul_zarar_v1');
const o = (id) => z.obyektlar.find((x) => x.obyekt_id === id);
tek("6. «A» foydasi rahbar paneli funksiyasi bilan bir xil va ko'prik tiyinigacha yopiladi", () => {
  const x = o(1), f = x.fakt, c = x.xarajat.kesim; assert.equal(n(x.foyda.ustamali), -155); assert.equal(n(x.xarajat.jami), 575);
  const ortiq = (n(c['ЧЕЛ']) - f.kesim.chel) + (n(c['МАШ']) - f.kesim.mash) + (n(c['МАТ']) - f.kesim.mat);
  assert.equal(-(f.ustamali - n(x.f2.ustamali)) + (f.ustamali - f.ustamasiz) - ortiq, -155);
});
const pnl = (await q(`select public.t2_rahbar_pult_pnl_v1(1,7,1,'smeta') r`))[0].r;
tek('7. Bitta raqam: foyda va xarajat bloklari aynan teng', () => { assert.deepEqual(o(1).foyda, pnl.foyda); assert.deepEqual(o(1).xarajat, pnl.fakt); });
tek('8. Narx ta\'siri: 10 x 5 + 5 x 6 = 80, faqat faol smeta versiyasi', () => {
  assert.equal(n(o(1).narx_tasiri.summa), 80); assert.deepEqual(o(1).narx_tasiri.top.map((x) => [x.nomi, n(x.summa)]), [['Sement', 50], ['Armatura', 30]]);
});
tek('9. Oylar: 300-320, 120-255; oylar xarajati yig\'indisi = foyda hisobidagi xarajat', () => {
  const m = o(1).oylar; assert.equal(m.length, 6); assert.equal(m.reduce((s, x) => s + n(x.xarajat), 0), 575);
  assert.deepEqual(m.filter((x) => n(x.xarajat) > 0).map((x) => [x.oy, n(x.f2_ustamali), n(x.xarajat)]), [[oy.a, 300, 320], [oy.b, 120, 255]]);
});
tek('10. «B» foydada, «C» noma\'lum (narxsiz kirim), narxsiz oy null', () => {
  assert.equal(n(o(2).foyda.ustamali), 50); assert.equal(o(3).foyda.ustamali, null); assert.equal(o(3).foyda.toliq, false);
  assert.equal(o(3).oylar.find((x) => x.oy === oy.b).xarajat, null); assert.equal(z.boshlanmagan_soni, 1); assert.equal(o(5), undefined);
});

// ── Noma'lum holatlar ──
await db.exec('begin; insert into public.t2_forma3 values (9,1,1,11,\'sotuv\',\'imzolangan\',50,null,15,null);');
const b = await chaqir('t2_pul_qotgan_v1'); await db.exec('rollback');
tek("11. Aktga bog'lanmagan sotuv F-3 -> akt noaniq; ikki xil QQS foizi -> foiz null", () => {
  assert.equal(b.f3siz.noaniq_soni, 1); assert.equal(n(b.f3siz.ustamali), 0); assert.equal(b.tolanmagan.shartnomalar[0].nds_foiz, null);
});
await db.exec(`begin; delete from public._paket where obyekt_id = 1 and olchov = 'fakt'; delete from public._akt_pul where akt_id = 102;`);
const d = await chaqir('t2_pul_qotgan_v1'); await db.exec('rollback');
tek("12. Paket yo'q -> noma'lum sanaladi, nol deb ko'rsatilmaydi", () => {
  assert.equal(d.f2siz.nomalum_soni, 1); assert.equal(n(d.f3siz.nomalum_soni), 1); assert.equal(d.f3siz.top[0].ustamali, null);
});

// ── Ruxsat: keshdan oldin ham ──
const c1 = await chaqir('t2_kesh_pul_qotgan_v1'); const c2 = await chaqir('t2_kesh_pul_zarar_v1');
for (const f of ['t2_pul_qotgan_v1', 't2_pul_zarar_v1', 't2_kesh_pul_qotgan_v1', 't2_kesh_pul_zarar_v1'])
  for (const [k, x] of [[1, 8], [1, 9], [1, 20], [2, 7]]) await assert.rejects(chaqir(f, k, x), /PERMISSION_DENIED/);
tek("13. Ruxsatsiz, buyurtmachi va begona a'zo rad etiladi (kesh to'la bo'lsa ham)", () => {});
const bq = await chaqir('t2_pul_qotgan_v1', 2, 20);
tek("14. Boshqa kompaniya raqam ko'rmaydi", () => { assert.equal(n(bq.f2siz.ustamali), 0); assert.equal(bq.obyekt_soni, 1); assert.equal(n(bq.material.summa), 0); });

// ── Kesh ──
const sanoq = async () => (await q('select count(*)::int c from public._sanoq'))[0].c;
const s0 = await sanoq(); const c1b = await chaqir('t2_kesh_pul_qotgan_v1'); const c2b = await chaqir('t2_kesh_pul_zarar_v1'); const s1 = await sanoq();
tek('15. Ikkinchi o\'qish keshdan: qayta hisoblanmaydi, javob aynan bir xil', () => { assert.equal(s1, s0); assert.deepEqual(c1b, c1); assert.deepEqual(c2b, c2); });
const yangilandimi = async (nom, s) => { const oldin = await sanoq(); await db.exec(s); await chaqir('t2_kesh_pul_qotgan_v1'); const keyin = await sanoq(); tek('16. kesh yangilanadi: ' + nom, () => assert.ok(keyin > oldin)); };
await yangilandimi('keyin qo\'yilgan narx', 'insert into public.t2_ombor_narx_keyin values (1,6,5)');
const e = await chaqir('t2_kesh_pul_qotgan_v1'); const e2 = await chaqir('t2_kesh_pul_zarar_v1');
tek('17. Narx qo\'yilgach: gips 8 x 5 = 40 qo\'shildi', () => { assert.equal(n(e.material.summa), 265); assert.equal(e.material.nomalum_soni, 0); assert.equal(n(e2.obyektlar.find((x) => x.obyekt_id === 3).xarajat.jami), 40); });
await yangilandimi('ombor harakati', `insert into public.t2_sklad_harakat values (20,1,1,'rasxod',current_date,'Armatura','т',5,null)`);
await yangilandimi('qarz asosi', `update public.t2_qarz_asos set summa = 56 where id = 1`);
await yangilandimi("F-3 akt bog'i", 'insert into public.t2_forma3_akt values (1,102)');
const g = await chaqir('t2_kesh_pul_qotgan_v1');
tek("18. Ish bajarilgach joylar bo'shaydi", () => { assert.equal(n(g.f3siz.ustamali), 0); assert.equal(n(g.avans.summa_qqs_bilan), 0); assert.equal(n(g.material.summa), 115); });

await db.exec(await sql(NOM + '.rollback'));
const qoldi = await q(`select proname from pg_proc where proname like '%pul_qotgan%' or proname like '%pul_zarar%' or proname like '%pul_nazorat%'`);
tek('19. Rollback hammasini olib tashlaydi', () => assert.equal(qoldi.length, 0));
console.log(`pul-va-zarar: ${ok} ta tekshiruv o'tdi`);
await db.close();
