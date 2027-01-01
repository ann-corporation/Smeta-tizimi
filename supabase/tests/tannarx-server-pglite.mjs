// 20270219180000 — «Narx va tannarx»: yopilgan qatorlar (F-2, M-29) va yetkazib beruvchi dalili serverda. Sintetik pglite (haqiqiy bazaga tegilmaydi).
// 1) docs/REAL_TANNARX.md §1 misolidagi qo'lda hisoblangan raqamlar (ilgari real-tannarx.test.ts da brauzer hisobi uchun turgan, o'zgarmagan);
// 2) tasodifiy kompaniyalarda ilgarigi brauzer hisobi (taminot-nazorat/etalon.ts) = server; 3) ruxsat, begona kompaniya va obyekt, kesh, rollback.
// Ishga tushirish (Node 22.18+): PGLITE_DIR=<.../@electric-sql/pglite> node supabase/tests/tannarx-server-pglite.mjs
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { auditFkSql } from './lib/audit-fk.mjs';
registerHooks({ resolve(nom, ctx, keyin) {
  if (nom.startsWith('.') && ctx.parentURL?.startsWith('file:') && !/\.\w+$/.test(nom)) for (const q of ['.ts', '/index.ts']) { const u = new URL(nom + q, ctx.parentURL); if (existsSync(fileURLToPath(u))) return keyin(u.href, ctx); }
  return keyin(nom, ctx);
} });
const fe = (f) => import(new URL('../../frontend/src/lib/' + f + '.ts', import.meta.url).href);
const E = await fe('taminot-nazorat/etalon'), H = await fe('taminot-nazorat/hisob'), KZ = await fe('taminot-nazorat/kuzatuv'), ST = await fe('taminot-nazorat/statistika'), BC = await fe('taminot-nazorat/bir-c'), { lugatKalit } = await fe('ombor-moslash/lugat');
const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const sql = (f) => readFile(new URL('../migrations/' + f + '.sql', import.meta.url), 'utf8');
const NOM = '20270219180000_t2_tannarx_server_v1';
const db = new PGlite();
const q = async (s, p = []) => (await db.query(s, p)).rows;
const chaqir = async (f, ...a) => (await q(`select public.${f}(${a.map((_, i) => '$' + (i + 1)).join(',')}) r`, a))[0].r;
let ok = 0; const tek = (nom, f) => { try { f(); ok += 1; } catch (e) { console.error('XATO: ' + nom); throw e; } };
const jadval = (src, nom) => { const i = src.indexOf(`create table if not exists public.${nom}`); assert.ok(i >= 0, nom); return src.slice(i, src.indexOf('\n);', i) + 3); };
const funksiya = (src, nom) => {
  const m = new RegExp(`create or replace function public\\.${nom}\\(`, 'i').exec(src); assert.ok(m, nom);
  const rest = src.slice(m.index), d = /\$[a-z]*\$/.exec(rest), oxir = rest.indexOf(d[0], d.index + d[0].length); return rest.slice(0, rest.indexOf(';', oxir) + 1);
};
const BUGUN = (await q(`select to_char(now() at time zone 'Asia/Tashkent', 'YYYY-MM-DD') d`))[0].d;

await db.exec(`
  create role anon; create role authenticated; create role service_role; set check_function_bodies = off;
  create table public.t2_kompaniya(id bigint primary key, nom text);
  create table public.t2_obyekt(id bigint primary key, kompaniya_id bigint, nom text, holat text default 'faol', versiya int, loyiha_id bigint, yangilandi timestamptz, namuna boolean not null default false);
  create table public.t2_akt(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, tur text, holat text, oy date, sana date, raqam text);
  create table public.t2_akt_qator(id bigint generated always as identity primary key, kompaniya_id bigint, akt_id bigint, qator_id bigint, hajm numeric, narx numeric, certified_quantity numeric, certified_unit_price numeric);
  create table public.t2_qator(id bigint primary key, obyekt_id bigint, kompaniya_id bigint default 1, ota_id bigint, tur text, nom text, birlik text, kat text, hajm numeric, narx numeric, summa numeric, nom_key text, birlik_key text, versiya_holat text default 'faol');
  create table public.t2_sklad_harakat(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, operatsiya text, sana date, nomi text, birligi text, obyomi numeric, narx numeric, postavshik text, holat text default 'faol', manba text,
    c11_hedef_obyekt_id bigint, c11_storno_of_id bigint, c11_juft_id bigint, c11_sf_tasdiq text);
  create table public.t2_ombor_narx_keyin(kompaniya_id bigint, harakat_id bigint, narx numeric, primary key (kompaniya_id, harakat_id));
  create table public.t2_ombor_lugat(id bigint generated always as identity primary key, kompaniya_id bigint, tur text, ibora text, ibora_kalit text, kanonik text, birlik text, holat text default 'faol');
  create table public.t2_xarajat(id bigint primary key, kompaniya_id bigint, obyekt_id bigint, sana date, kat text, summa numeric, holat text default 'faol');
  create table public.t2_narx_kuzatuv(id bigint primary key, kompaniya_id bigint, manba_tur text, manba_id bigint, narx numeric, nds_holati text default 'nds_siz', ishonch text default 'kuzatilgan', sana date, nom_key text, birlik_key text,
    manba_snapshot jsonb, holat text default 'faol', versiya int default 1);
  create table public.t2_narx_manba(id bigint primary key, kompaniya_id bigint, tur text, nds_holati text, yil smallint, kvartal smallint, holat text default 'faol', yangilandi timestamptz default now());
  create table public.t2_narx_manba_qator(id bigint primary key, kompaniya_id bigint, manba_id bigint, nom text, birlik text, narx numeric);
  create table public.t2_obyekt_narx_kesh(obyekt_id bigint, hisob_sana date, kompaniya_id bigint, paket jsonb, iflos_versiya bigint default 0, hisoblandi timestamptz default clock_timestamp(), hisob_ms int, primary key (obyekt_id, hisob_sana));
  create table public.t2_obyekt_narx_iflos(obyekt_id bigint primary key, kompaniya_id bigint, versiya bigint default 1);
  create table public.t2_obyekt_jurnal(id bigint generated always as identity primary key, kompaniya_id bigint, obyekt_id bigint);
  create table public.t2_obyekt_jurnal_chegara(id int primary key, pastki bigint);
  create table public._azo(kompaniya_id bigint, actor_id bigint, rol text, ruxsat text[]);
  create function public.t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) returns text language plpgsql stable as $$ declare r text; begin select rol into r from public._azo where kompaniya_id=k and actor_id=a; if r is null then raise exception 'AZO_EMAS' using errcode='42501'; end if; return r; end $$;
  create function public.t2_permission_allowed_v2(k bigint, a bigint, p text) returns boolean language sql stable as $$ select exists (select 1 from public._azo where kompaniya_id=k and actor_id=a and p = any(ruxsat)) $$;
  create function public.t2_require_permission_v2(k bigint, a bigint, p text) returns void language plpgsql stable as $$ begin if not public.t2_permission_allowed_v2(k,a,p) then raise exception 'PERMISSION_DENIED' using errcode='42501'; end if; end $$;
  create function public._t2_narx_kesh_yoz_v1(o bigint, s date default null, b date default null, t integer default 75) returns jsonb language sql volatile as $$ select '{"ok":true}'::jsonb $$;
`);
await db.exec(auditFkSql());
const kl = await sql('20261013090000_t2_resurs_kategoriya_registry_v1'), ombor = await sql('20270101000000_t2_ombor_tayyor_v1'), pul = await sql('20270216120000_t2_pul_va_zarar_v1');
await db.exec(funksiya(kl, 't2_resurs_nom_kalit') + funksiya(kl, 't2_resurs_birlik_kalit') + funksiya(ombor, 't2_ombor_kalit_v1') + funksiya(ombor, 't2_ombor_birlik_v1') + funksiya(await sql('20270204001200_t2_bux_analitika_mat_sverka_v1'), '_t2_sklad_summa_v1')
  + funksiya(await sql('20270204000900_t2_rahbar_pult_pnl_v1'), '_t2_pul_yaxlit_v1') + funksiya(pul, '_t2_pul_nazorat_ruxsat_v1') + funksiya(pul, '_t2_pul_nazorat_obyekt_v1'));
const kesh = await sql('20270212002400_t2_hisob_kesh_v1');
await db.exec(jadval(kesh, 't2_hisob_oqim') + jadval(kesh, 't2_hisob_kesh')); for (const f of ['_t2_hisob_versiya_v1', '_t2_kesh_ol', '_t2_kesh_yoz', '_t2_hisob_oqim_komp_tr']) await db.exec(funksiya(kesh, f));
await db.exec('create trigger t2_hisob_oqim_insert after insert on public.t2_sklad_harakat referencing new table as new_t for each statement execute function public._t2_hisob_oqim_komp_tr()');
await db.exec(await sql('20270219120000_t2_taminot_nazorat_v1')); await db.exec(await sql('20270219170000_t2_real_tannarx_v1'));
await db.exec(await sql(NOM)); await db.exec(await sql(NOM)); await db.exec(await sql(NOM + '.acceptance')); await db.exec(await sql('20270219120000_t2_taminot_nazorat_v1.acceptance'));
tek('1. Migratsiya ikki marta qo\'llanadi, qabul testlari o\'tadi', () => {});

/* ───── ilgarigi brauzer hisobi: lib/real-tannarx/narx.ts dan o'zgartirmay ko'chirilgan, endi faqat shu yerda ───── */
const asosi = (xom) => ({ xom, kuz: KZ.kuzatuvlarga(xom.kuzatuvlar), kalitOl: BC.sinonimXaritasi(xom.lugat.map((x) => ({ ibora_kalit: lugatKalit(x.ibora).slice(0, 200), kanonik: x.kanonik, birlik: x.birlik }))) });
const eskiM29 = (d, a) => E.yopishTahlili(d.chiqim.map((x, i) => ({ ref: i, nomi: x.nomi, birligi: x.birligi, hajm: x.hajm, narx: x.smeta_narx, gacha: `${x.oy}-31`, obyektId: d.obyekt_id, akt: x.oy })), E.realNarxTopuvchi(a.kuz), a.kalitOl);
function eskiYetkazuvchi(a, bugun) {
  const dan = ST.davrBoshi(bugun, '12'), mt = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
  const kir = a.xom.kirimlar.filter((x) => x.sana >= dan).map((x) => ({ id: Number(x.id), sana: x.sana.slice(0, 10), nomi: (x.nomi ?? '').trim(), birligi: (x.birligi ?? '').trim(), miqdor: x.obyomi == null ? null : Number(x.obyomi), narx: null, taminotchi: mt(x.postavshik), obyektId: x.obyekt_id, hujjat: mt(x.hujjat) }));
  const nazorat = E.nazoratHisobla(KZ.bittaNds(KZ.narxBiriktir(kir, a.kuz)).kirimlar, {}, null);
  const dalil = (k) => nazorat.materiallar.flatMap((m) => m.kirimlar.flatMap((x) => (x.narx == null || x.asos == null || H.taminotchiKaliti(x.taminotchi) !== k ? [] : [{ id: x.id, sana: x.sana, nomi: x.nomi, birligi: x.birligi, narx: x.narx, boshqalar: x.asos, foiz: ST.foizFarq(x.narx, x.asos), ortiqcha: x.ortiqcha, hujjat: x.hujjat }])))
    .sort((x, y) => y.foiz - x.foiz || y.sana.localeCompare(x.sana) || y.id - x.id);
  return { nazorat, dan, dalil };
}
const oz = (x) => JSON.parse(JSON.stringify(x));

/* ───── 2. Qo'lda hisoblangan misol ───── */
await db.exec(`
  insert into public._azo values (1,7,'boss','{financial.read,document.read,narx.read,f2.read,smeta.read}'),(1,8,'boss','{financial.read,document.read,f2.read,smeta.read}'),(1,9,'prorab','{financial.read,document.read,narx.read,f2.read,smeta.read}'),(2,20,'boss','{financial.read,document.read,narx.read,f2.read,smeta.read}');
  insert into public.t2_kompaniya values (1,'Biz'),(2,'Begona');
  insert into public.t2_obyekt(id,kompaniya_id,nom) values (1,1,'A'),(2,1,'B bo''sh'),(6,2,'Begona obyekt');
  insert into public.t2_obyekt(id,kompaniya_id,nom,namuna) values (5,1,'Namuna',true);
  insert into public.t2_qator(id,obyekt_id,ota_id,tur,nom,birlik,kat,hajm,narx,summa) values (100,1,null,'rz','Poydevor',null,null,null,null,null),(110,1,100,'bl','Beton ishi','м3',null,100,null,null),(111,1,110,'rs','Beton','м3','МАТ',100,50,5000),
    (200,1,null,'rz','Karkas',null,null,null,null,null),(210,1,200,'bl','Armatura ishi','т',null,10,null,null),(211,1,210,'rs','Armatura','т','МАТ',10,800,8000);
  insert into public.t2_sklad_harakat(id,kompaniya_id,obyekt_id,operatsiya,sana,nomi,birligi,obyomi,postavshik) values
    (1,1,1,'prixod','2024-05-10','Beton','м3',40,'Zavod A'),(2,1,1,'prixod','2025-03-10','Beton','м3',30,'Zavod A'),(3,1,1,'prixod','2025-08-10','Armatura','т',4,'Metall B'),(4,1,1,'prixod','2026-02-10','Beton','м3',10,'Zavod A'),
    (5,1,1,'prixod','2026-02-12','Beton','м3',5,'Zavod C'),(6,1,1,'prixod','2026-02-15','Bo''yoq','кг',4,null),(7,1,1,'prixod','2026-09-10','Armatura','т',2,'Metall B'),(8,2,6,'prixod','2026-02-11','Beton','м3',7,'Begona zavod'),
    (20,1,1,'rasxod','2025-04-20','Beton','м3',60,null),(21,1,1,'rasxod','2026-10-05','Armatura','т',3,null);
  insert into public.t2_akt values (1,1,1,'f2','tasdiqlangan','2024-06-01',null,'1'),(2,1,1,'f2','tasdiqlangan','2025-04-01',null,'2'),(3,1,1,'f2','tasdiqlangan','2026-10-01',null,'3');
  insert into public.t2_akt_qator(kompaniya_id,akt_id,qator_id,hajm,narx,certified_quantity,certified_unit_price) values (1,1,111,10,50,10,55),(1,2,111,50,50,null,null),(1,3,211,3,800,null,null);
  update public.t2_qator set nom_key = public.t2_resurs_nom_kalit(nom), birlik_key = public.t2_resurs_birlik_kalit(birlik);
  insert into public.t2_narx_kuzatuv(id,kompaniya_id,manba_tur,manba_id,narx,sana,nom_key,birlik_key,manba_snapshot)
    select h.id, h.kompaniya_id, 'prixod', h.id, v.narx, h.sana, 'x', 'y', jsonb_build_object('nom', h.nomi, 'birlik', h.birligi, 'postavshik', h.postavshik) from public.t2_sklad_harakat h join (values (1,50),(2,60),(3,900),(4,70),(5,65),(6,10),(8,1)) v(id, narx) on v.id = h.id;
  insert into public.t2_narx_kuzatuv(id,kompaniya_id,manba_tur,narx,sana,nom_key,birlik_key,manba_snapshot) values (50,1,'kp',72,'2026-03-01','БЕТОН','М3','{"nom":"Beton","birlik":"м3"}');
`);
const f2 = await chaqir('t2_kesh_pul_yopilgan_narx_v1', 1, 7, 1), m29 = await chaqir('t2_kesh_pul_chiqim_narx_v1', 1, 7, 1), ob1 = await chaqir('t2_kesh_pul_tannarx_obyekt_v1', 1, 7, 1);
tek('2. F-2: 04.2025 da 500 yo‘qotildi, 06.2024 da 50 yutildi, 10.2026 noma’lum', () => {
  assert.deepEqual(f2.arzon.map((x) => [x.akt, x.zarar]), [['2', 500]]); assert.deepEqual(f2.qimmat.map((x) => [x.akt, x.zarar]), [['1', -50]]);
  assert.deepEqual([f2.zarar, f2.foyda, f2.tekshirildi, f2.nomalum], [500, 50, 2, 1]); assert.equal(ob1.yopilgan.find((x) => x.qator_id === 111).razdel, 'Poydevor');
});
tek('2. M-29: ombordan chiqarilgani alohida', () => { assert.deepEqual([m29.zarar, m29.nomalum], [600, 1]); assert.deepEqual(m29.arzon.map((x) => [x.akt, x.hajm, x.narx, x.real.narx, x.obyektId]), [['2025-04', 60, 50, 60, 1]]); });
{
  // Qo'lda misoldagi «bugun» — 2026-12-23: davr shunga bog'lab beriladi
  const dan = ST.davrBoshi('2026-12-23', '12'), kal = H.taminotchiKaliti('Zavod A');
  const s = (await q(`select public._t2_narx_nazorat_hisob_v1(1, $1, null, true, false, '2026-12-23'::date) r`, [dan]))[0].r, z = s.taminotchilar.find((x) => x.nom === 'Zavod A'), d = await chaqir('_t2_narx_dalil_v1', 1, dan, kal);
  tek('2. yetkazib beruvchi: 70 ga 65 — 7,7% qimmat, lekin bitta solishtirish xulosa uchun kam', () => {
    assert.equal(dan, '2026-01-01'); assert.equal(z.xulosa.kod, 'SOLISHTIRIB_BOLMAYDI'); assert.ok(Math.abs(z.ortachaFarq - 5 / 65 * 100) < 1e-6); assert.equal(z.kalit, kal);
    assert.deepEqual(d.dalil.map((x) => [x.id, x.narx, x.boshqalar, x.ortiqcha]), [[4, 70, 65, 50]]); assert.equal(d.jami, 1);
  });
}

/* ───── 3. Ruxsat, begona kompaniya va obyekt ───── */
const rad = async (nom, f, re) => { let e = null; try { await f(); } catch (x) { e = x; } tek('3. rad: ' + nom, () => assert.match(String(e?.message), re)); };
await rad('M-29: narx.read yo\'q (kesh tayyor bo\'lsa ham)', () => chaqir('t2_kesh_pul_chiqim_narx_v1', 1, 8, 1), /PERMISSION_DENIED/);
await rad('M-29: rol pul nazoratida emas', () => chaqir('t2_kesh_pul_chiqim_narx_v1', 1, 9, 1), /PERMISSION_DENIED/);
await rad('M-29: begona kompaniya', () => chaqir('t2_kesh_pul_chiqim_narx_v1', 1, 20, 1), /AZO_EMAS/);
await rad('dalil: narx.read yo\'q', () => chaqir('t2_kesh_pul_taminotchi_dalil_v1', 1, 8, 'zavod a'), /PERMISSION_DENIED/);
await rad('dalil: begona kompaniya', () => chaqir('t2_kesh_pul_taminotchi_dalil_v1', 1, 20, 'zavod a'), /AZO_EMAS/);
for (const [nom, o] of [['begona', 6], ['namuna', 5], ['yo\'q', 999], ['null', null]]) { const r = await chaqir('t2_kesh_pul_chiqim_narx_v1', 1, 7, o); tek('3. obyekt: ' + nom, () => assert.deepEqual(r, { ok: false, code: 'OBYEKT_NOT_FOUND' })); }
for (const k of [null, '', 'x'.repeat(1001)]) { const r = await chaqir('t2_kesh_pul_taminotchi_dalil_v1', 1, 7, k); tek('3. kalit noto\'g\'ri', () => assert.deepEqual(r, { ok: false, code: 'INVALID_INPUT' })); }
const bosh = await chaqir('t2_kesh_pul_chiqim_narx_v1', 1, 7, 2), bg = await chaqir('t2_kesh_pul_taminotchi_dalil_v1', 1, 7, H.taminotchiKaliti('Begona zavod'));
tek('3. chiqimsiz obyekt: summa null (0 emas); begona yetkazib beruvchi dalili bo\'sh', () => { assert.deepEqual([bosh.ok, bosh.tekshirildi, bosh.zarar, bosh.foyda], [true, 0, null, null]); assert.deepEqual([bg.ok, bg.jami, bg.dalil], [true, 0, []]); });

/* ───── 4. Tasodifiy: ilgarigi hisob = server ───── */
let urug = 20270219; const rnd = () => { urug = (Math.imul(urug, 1103515245) + 12345) & 0x7fffffff; return (urug >>> 8) / 0x800000; };
const tanla = (xs) => xs[Math.floor(rnd() * xs.length)], nx = (x, d) => Math.round(x * 10 ** d) / 10 ** d, kun = (n) => new Date(Date.parse(BUGUN + 'T00:00:00Z') - n * 86_400_000).toISOString().slice(0, 10);
const MAT = [['Sement M400', ['tn', 'т'], 900], ['Песок', ['м3', 'куб'], 80], ['Beton B15', ['м3'], 500], ['Kley', ['кг'], 12], ['Кабель ВВГ 3х2,5', ['м', 'п.м'], 9]], TAM = ['Alfa', 'АЛЬФА', 'Beta', 'Gamma', 'Delta', null];
async function qosh(t, x) { const k = Object.keys(x); await db.query(`insert into public.${t}(${k.join(',')}) values (${k.map((_, i) => '$' + (i + 1)).join(',')})`, k.map((z) => (x[z] && typeof x[z] === 'object' ? JSON.stringify(x[z]) : x[z]))); }
let id = 10000, dalilSoni = 0, m29Soni = 0, juftSoni = 0;
for (const k of [31, 32, 33, 34, 35, 36, 37, 38]) {
  await qosh('_azo', { kompaniya_id: k, actor_id: 7, rol: 'boss', ruxsat: '{financial.read,document.read,narx.read,f2.read,smeta.read}' });
  for (const i of [1, 2]) await qosh('t2_obyekt', { id: k * 10 + i, kompaniya_id: k, nom: 'O' + i });
  await qosh('t2_ombor_lugat', { kompaniya_id: k, tur: 'material', ibora: 'Портландцемент ПЦ400', ibora_kalit: lugatKalit('Портландцемент ПЦ400'), kanonik: 'Sement M400', birlik: null });
  for (const i of [1, 2]) for (const [nom, b, narx] of [...MAT, ['Портландцемент ПЦ400', ['т'], 900]]) if (rnd() < 0.85) { const n = nx(narx * (0.7 + rnd() * 0.5), 2); await qosh('t2_qator', { id: ++id, obyekt_id: k * 10 + i, kompaniya_id: k, tur: 'rs', nom, birlik: b[0], kat: 'МАТ', narx: n, summa: n * 10 }); }
  for (let i = 0; i < 220; i++) { // namuna bugundan orqaga taqsimlanadi: soni har qanday sanada yetarli bo'lsin
    const [nom, b, asl] = tanla(MAT), sana = kun(Math.floor(rnd() * 500)), h = { id: ++id, kompaniya_id: k, obyekt_id: tanla([null, k * 10 + 1, k * 10 + 2]), operatsiya: 'prixod', sana, nomi: nom, birligi: tanla(b), obyomi: rnd() < 0.05 ? null : nx(rnd() * 90, 3), manba: 'ombor_prixod_v1', postavshik: tanla(TAM), c11_sf_tasdiq: rnd() < 0.2 ? 'SF-' + i : null };
    await qosh('t2_sklad_harakat', h);
    if (rnd() < 0.85) await qosh('t2_narx_kuzatuv', { id: ++id, kompaniya_id: k, manba_tur: 'prixod', manba_id: h.id, narx: nx(asl * (0.85 + rnd() * 0.4), 2), nds_holati: tanla(['nds_siz', 'nds_siz', 'nds_bilan', 'nomalum']), sana, nom_key: 'x', birlik_key: 'y', manba_snapshot: { nom, birlik: h.birligi, postavshik: h.postavshik } });
    // Bekor qilingan kirim ikki xil yoziladi: omborda tuzatish — faqat juft, ombor kirimi stornosi — storno_of
    if (rnd() < 0.08) { const juft = rnd() < 0.6; if (juft) juftSoni += 1; await qosh('t2_sklad_harakat', { ...h, id: ++id, operatsiya: 'rasxod', manba: juft ? 'ombor_tuzat_storno_v1' : 'c11_warehouse_storno_v1', c11_juft_id: juft ? h.id : null, c11_storno_of_id: juft ? null : h.id }); }
    if (rnd() < 0.1) await qosh('t2_narx_kuzatuv', { id: ++id, kompaniya_id: k, manba_tur: tanla(['faktura', 'kp']), narx: nx(asl * (0.8 + rnd() * 0.5), 2), nds_holati: 'nds_siz', sana: kun(Math.floor(rnd() * 500)), nom_key: 'x', birlik_key: 'y', manba_snapshot: { nom, birlik: b[0], postavshik: 'Alfa' } });
  }
  for (let i = 0; i < 50; i++) { const [nom, b] = tanla([...MAT, ['Портландцемент ПЦ400', ['т']], ['Nomalum narsa', ['кг']]]); await qosh('t2_sklad_harakat', { id: ++id, kompaniya_id: k, obyekt_id: k * 10 + 1 + (i % 2), operatsiya: 'rasxod', sana: kun(Math.floor(rnd() * 480)), nomi: nom, birligi: tanla(b), obyomi: nx(rnd() * 40, 3), manba: null }); }
  await db.exec('update public.t2_qator set nom_key = public.t2_resurs_nom_kalit(nom), birlik_key = public.t2_resurs_birlik_kalit(birlik) where nom_key is null');
  const a = asosi(await chaqir('t2_pul_narx_tarixi_v1', k, 7)), y = eskiYetkazuvchi(a, BUGUN), tam = await chaqir('t2_kesh_pul_taminot_v1', k, 7, '12', null, null);
  for (const o of [k * 10 + 1, k * 10 + 2]) {
    const { ok: o1, narxBor, ...s } = await chaqir('t2_kesh_pul_chiqim_narx_v1', k, 7, o), e = eskiM29(await chaqir('t2_pul_tannarx_obyekt_v1', k, 7, o), a);
    tek(`4. M-29, obyekt ${o}`, () => { assert.deepEqual([o1, narxBor], [true, true]); assert.deepStrictEqual(s, oz(e)); }); m29Soni += s.arzon.length + s.qimmat.length;
  }
  for (const t of tam.taminotchilar) {
    const d = await chaqir('t2_kesh_pul_taminotchi_dalil_v1', k, 7, t.kalit), e = y.dalil(t.kalit);
    tek(`4. dalil ${k}/${t.kalit}: ilgarigi hisob bilan aynan bir xil`, () => { assert.equal(d.dan, y.dan); assert.equal(d.jami, e.length); assert.deepStrictEqual(d.dalil, oz(e.slice(0, 200))); });
    // Ekrandagi ro'yxat va dalil bir-biriga mos: solishtirilgan soni, qimmati, o'rtacha farqi, ortiqchasi
    tek(`4. dalil ${k}/${t.kalit}: xulosa bilan mos`, () => { assert.equal(d.jami, t.solishtirilgan); assert.equal(d.dalil.filter((x) => x.foiz > 0).length, t.qimmatSoni);
      if (d.jami) assert.ok(Math.abs(d.dalil.reduce((s, x) => s + x.foiz, 0) / d.jami - t.ortachaFarq) < 1e-9); assert.ok(Math.abs(d.dalil.reduce((s, x) => s + (x.ortiqcha ?? 0), 0) - (t.ortiqcha ?? 0)) < 0.005); });
    dalilSoni += d.jami;
  }
}
tek('4. ma\'lumot bo\'sh emas', () => { assert.ok(dalilSoni > 200, String(dalilSoni)); assert.ok(m29Soni > 50, String(m29Soni)); assert.ok(juftSoni > 10, String(juftSoni)); });

/* ───── 5. Kesh ───── */
const vaqt = async (tur) => JSON.stringify(await q('select obyekt_id, kalit, hisoblandi::text h from public.t2_hisob_kesh where tur = $1 and kompaniya_id = 1 order by 1, 2', [tur]));
for (const [tur, f] of [['narx_chiqim', () => chaqir('t2_kesh_pul_chiqim_narx_v1', 1, 7, 1)], ['narx_dalil', () => chaqir('t2_kesh_pul_taminotchi_dalil_v1', 1, 7, 'zavod a')]]) {
  await f(); const a = await vaqt(tur); await f(); const b = await vaqt(tur); await db.exec('update public.t2_narx_kuzatuv set narx = narx + 1 where id = 2'); await f(); const c = await vaqt(tur);
  tek('5. kesh: bir marta hisoblanadi, narx o\'zgarsa yangilanadi: ' + tur, () => { assert.equal(a, b); assert.notEqual(b, c); });
}
await db.exec(`insert into public.t2_sklad_harakat(id,kompaniya_id,obyekt_id,operatsiya,sana,nomi,birligi,obyomi) values (22,1,1,'rasxod','2025-04-21','Beton','м3',10)`);
const m2 = await chaqir('t2_kesh_pul_chiqim_narx_v1', 1, 7, 1); tek('5. yangi chiqim yozilsa M-29 yangilanadi', () => assert.equal(m2.arzon[0].hajm, 70));

/* ───── 6. Orqaga ───── */
await db.exec(await sql(NOM + '.rollback'));
const qoldi = await q(`select 1 from pg_proc where proname in ('_t2_narx_dalil_v1', 't2_kesh_pul_taminotchi_dalil_v1', 't2_kesh_pul_chiqim_narx_v1')`), kq = await q(`select 1 from public.t2_hisob_kesh where tur in ('narx_chiqim', 'narx_dalil')`);
tek('6. rollback: funksiya va kesh qatori qolmaydi, 20270219120000 joyida', () => assert.deepEqual([qoldi.length, kq.length], [0, 0])); await db.exec(await sql('20270219120000_t2_taminot_nazorat_v1.acceptance'));
console.log(`tannarx-server: ${ok} ta tekshiruv o'tdi`);
await db.close();
