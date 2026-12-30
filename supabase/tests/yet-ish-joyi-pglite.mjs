// 20270302230000_t2_yet_ish_joyi_v1 — prays-list, rekvizit, qabul qarzi. Sintetik ma'lumot; bazaga ulanmaydi.
//   PGLITE_DIR=<.../@electric-sql/pglite> node supabase/tests/yet-ish-joyi-pglite.mjs
// HAQIQIY: migratsiya .sql/.rollback/.acceptance. STUB: jadvallar, _t2_yet_azo, _t2_yet_aloqa_faol. To'liq zanjir haqiqiy funksiyalar bilan — yetkazuvchi-toliq-pglite.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const q = async (s, p = []) => (await db.query(s, p)).rows;
const V = async (s, p = []) => Object.values((await q(s, p))[0])[0];
const NOM = '20270302230000_t2_yet_ish_joyi_v1';
const fayl = (tur) => readFileSync(new URL(`../migrations/${NOM}${tur ? '.' + tur : ''}.sql`, import.meta.url), 'utf8');
let n = 0; const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; console.log('  ok ' + m); };

await db.exec(`
  create table audit_log(kompaniya_id bigint, amal text, t text, kim text);
  create function public.t2_audit_yoz(k bigint, amal text, modul text, o bigint, t text, kim text, ip text) returns void language sql as $$insert into audit_log values (k, amal, t, kim)$$;
  create role anon; create role authenticated; create role service_role;
  create table public.t2_kompaniya(id bigint primary key, nom text, toliq_nom text, inn text, manzil text);
  create table public.t2_birja_rfq(id bigint primary key, tolov_sharti text, valyuta text not null default 'UZS');
  create table public.t2_birja_taklif(id bigint primary key, tolov_sharti text);
  create table public.t2_buyurtma(id bigint primary key, kompaniya_id bigint, ijrochi_kompaniya_id bigint, rfq_id bigint, taklif_id bigint,
    holat text, qqs_foiz numeric(5,2), yetkazish_narx numeric(20,2), yaratildi timestamptz default now());
  create table public.t2_buyurtma_qator(id bigint primary key, qator_no integer generated always as identity, buyurtma_id bigint, miqdor numeric, narx numeric(20,2), qabul_miqdor numeric, qabul_holat text);
  create function public._t2_yet_azo(a bigint, k bigint, amal text) returns void language plpgsql stable as
    $$ begin if a <> k * 10 + 1 then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if; end $$;
  create table public.aloqa(a bigint, b bigint, faol boolean);   -- _t2_yet_aloqa_faol o'rnida
  create function public._t2_yet_aloqa_faol(x bigint, y bigint) returns bigint language sql stable as 'select a from public.aloqa where a = x and b = y and faol';
`);
const funksiyalar = async () => (await q(`select p.proname from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname='public' order by 1`)).map((x) => x.proname);
const oldin = await funksiyalar();
await db.exec(fayl()); await db.exec(fayl());
n++; console.log('  ok qo\'llandi (ikki marta)');
await db.exec(fayl('rollback'));
eq(await funksiyalar(), oldin, 'rollback funksiyalar ro\'yxatini qaytaradi');
await db.exec(fayl());
const acc = await q(fayl('acceptance'));
eq([acc.length, acc.every((x) => x.ok === true)], [3, true], 'acceptance: 3 qator, hammasi ok');

// Yetkazuvchi 7, xaridor 2, begona 9.
await db.exec(`
  insert into t2_kompaniya values (2,'Sinov Xaridor','Sinov Xaridor MChJ','222222222','Navoiy'),(7,'Sinov Yetkazuvchi',null,null,null),(9,'Begona',null,null,null);
  insert into t2_birja_taklif values (5,'50% oldindan');
  insert into t2_buyurtma(id,kompaniya_id,ijrochi_kompaniya_id,taklif_id,holat,qqs_foiz) values (49,2,7,5,'qisman',12),(50,2,7,null,'tayyor',12),(51,2,7,null,'qabul_qilindi_yakuniy',null);
  insert into t2_buyurtma(id,kompaniya_id,ijrochi_kompaniya_id,holat,qqs_foiz) values (52,2,7,'qisman',12),(53,2,7,'qabul_qilindi_yakuniy',12);
  insert into t2_birja_rfq values (8,null,'USD'); update t2_buyurtma set rfq_id = 8, yetkazish_narx = 5 where id = 51;
  insert into t2_buyurtma_qator(id,buyurtma_id,miqdor,narx,qabul_miqdor,qabul_holat) values (1,49,180,985000,172,'kam'),(2,49,10,1000,10,'shikast'),(3,50,1,1,null,null),(4,51,2,null,2,'butun'),
    (5,52,5,100,5,'butun'),(6,52,3,200,null,null),(7,53,4,100,null,null);
  insert into aloqa values (2,7,true);
  insert into t2_buyurtma(id,kompaniya_id,ijrochi_kompaniya_id,holat,qqs_foiz) values (54,2,7,'rad',12);
  insert into t2_buyurtma_qator(id,buyurtma_id,miqdor,narx,qabul_miqdor,qabul_holat) values (8,49,3,null,0,'kam');
`);
const saqla = (op, qatorlar, actor = 71, k = 7) => V('select public.t2_yet_prays_saqla_v1($1,$2,$3,$4::jsonb)', [actor, k, op, JSON.stringify(qatorlar)]);
const OP = '11111111-1111-4111-8111-111111111111';
eq(await saqla(OP, [{ nom: 'Sement M400', birlik: 'т', narx: 1000000, qqs_foiz: 12, zaxira: 40 }, { nom: 'Qum', birlik: 'м3', narx: '' }]), { ok: true, soni: 2, ozgardi: 2 }, 'ikki qator saqlandi');
eq(await saqla(OP, [{ nom: 'Sement M400', birlik: 'т', narx: 1000000, qqs_foiz: 12, zaxira: 40 }, { nom: 'Qum', birlik: 'м3', narx: '' }]), { ok: true, soni: 2, ozgardi: 2 }, 'takror operation_id — birinchi natija, yangi yozuv yo\'q');
eq((await saqla(OP, [{ nom: 'Boshqa', birlik: 'т' }])).code, 'OPERATION_ID', 'shu raqam bilan boshqa ma\'lumot — eski «saqlandi» qaytmaydi');
eq(await V('select count(*)::int from audit_log'), 1, 'audit: bitta saqlash — bitta yozuv, takror yozilmaydi');
eq((await V('select kim from audit_log limit 1')), 'actor:71', 'audit: kim saqlagani');
eq((await saqla('55555555-5555-4555-8555-555555555555', [{ nom: 'Sement M400', birlik: 'т', narx: 1050000 }])).ozgardi, 1, 'faqat narx yuborildi');
eq((await q("select narx::float8, qqs_foiz::float8, zaxira::float8 from t2_yet_prays where nom = 'Sement M400'"))[0], { narx: 1050000, qqs_foiz: 12, zaxira: 40 }, 'yuborilmagan QQS va zaxira o\'chmaydi');
eq((await saqla('66666666-6666-4666-8666-666666666666', [{ nom: 'Sement M400', birlik: 'т', zaxira: null }])).ozgardi, 1, 'bo\'sh yuborilgan zaxira — noma\'lum');
eq((await saqla('22222222-2222-4222-8222-222222222222', [{ nom: ' sement m400 ', birlik: 'Т', narx: 1100000 }])).soni, 1, 'nom+birlik bo\'yicha yangilanadi');
eq(await saqla('44444444-4444-4444-8444-444444444444', [{ nom: 'Sement M400', birlik: 'т', narx: 1100000 }, { nom: 'Qum', birlik: 'м3' }]), { ok: true, soni: 2, ozgardi: 0 }, 'o\'zgarmagan qatorga yozilmaydi');
const prays = (await V('select public.t2_yet_prays_v1(71,7)')).qatorlar;
eq(prays.map((x) => [x.nom, x.narx, x.zaxira]), [['Qum', null, null], ['Sement M400', 1100000, null]], 'ro\'yxat: noma\'lum narx null, 0 emas');
await assert.rejects(saqla('33333333-3333-4333-8333-333333333333', [{ nom: 'Yaxshi', birlik: 'т' }, { nom: 'Yomon', birlik: 'т', narx: -1 }]), /check constraint/);
eq((await V('select public.t2_yet_prays_v1(71,7)')).qatorlar.length, 2, 'xato qator bo\'lsa hech biri yozilmaydi');
await assert.rejects(V('select public.t2_yet_prays_v1(91,7)'), /PERMISSION_DENIED/);
n++; console.log('  ok begona o\'qiy olmaydi');

const r = await V('select public.t2_yet_rekvizit_v1(71,7,49)');
eq([r.xaridor.inn, r.tolov_sharti], ['222222222', '50% oldindan'], 'xaridor STIR va to\'lov sharti');
eq([r.valyuta, (await V('select public.t2_yet_rekvizit_v1(71,7,51)')).valyuta], ['UZS', 'USD'], 'valyuta so\'rovdan; so\'rovsiz — UZS');
eq((await V('select public.t2_yet_rekvizit_v1(71,7,54)')).code, 'TOPILMADI', 'rad etilgan buyurtmada xaridor rekviziti berilmaydi');
await db.exec('update aloqa set faol = false');
eq((await V('select public.t2_yet_rekvizit_v1(71,7,49)')).code, 'TOPILMADI', 'aloqa yopilgach rekvizit berilmaydi (tafsilot bilan bir xil)');
eq((await V('select public.t2_yet_rekvizit_v1(91,9,49)')).code, 'TOPILMADI', 'begona buyurtma rekvizitini ololmaydi');
const qarzJ = await V('select public.t2_yet_qarz_v1(71,7)'); const qarz = qarzJ.qatorlar;
eq(qarz.map((x) => [x.buyurtma_id, x.qabul_yozilgan, x.qabul]), [
  [53, false, []],
  [52, true, [{ miqdor: 5, narx: 100 }]],
  [51, true, [{ miqdor: 2, narx: null }]],
  [49, true, [{ miqdor: 172, narx: 985000 }]],
], 'aloqa yopilgach ham qarz ko\'rinadi; 0 qabul qilingan narxsiz qator buyurtma summasini yo\'qotmaydi; shikast va qabul yozilmagan qator kirmaydi; narxsiz — null; miqdor umuman yozilmagan — noma\'lum belgisi; qabulsiz buyurtma yo\'q');
eq([qarzJ.toliq, qarz[2].valyuta, qarz[2].yetkazish_narx, qarz[3].valyuta, qarz[3].xaridor_kompaniya_id], [true, 'USD', 5, 'UZS', 2], 'valyuta, yetkazish narxi alohida, xaridor');
await db.exec(`insert into t2_buyurtma(id,kompaniya_id,ijrochi_kompaniya_id,holat) select g,2,7,'qisman' from generate_series(100,199) g`);
const kop = await V('select public.t2_yet_qarz_v1(71,7)');
eq([kop.qatorlar.length, kop.toliq], [100, false], '100 tadan ko\'p — oxirgi 100 ta va toliq=false');
console.log(`yet-ish-joyi: ${n} tekshiruv o'tdi`);
