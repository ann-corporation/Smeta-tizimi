// 20270302230000_t2_yet_ish_joyi_v1 — prays-list, rekvizit, qabul qarzi. Sintetik ma'lumot; bazaga ulanmaydi.
//   PGLITE_DIR=<.../@electric-sql/pglite> node supabase/tests/yet-ish-joyi-pglite.mjs
// HAQIQIY: migratsiya .sql/.rollback/.acceptance. STUB: jadvallar va _t2_yet_azo.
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
  create role anon; create role authenticated; create role service_role;
  create table public.t2_kompaniya(id bigint primary key, nom text, toliq_nom text, inn text, manzil text);
  create table public.t2_birja_rfq(id bigint primary key, tolov_sharti text);
  create table public.t2_birja_taklif(id bigint primary key, tolov_sharti text);
  create table public.t2_buyurtma(id bigint primary key, kompaniya_id bigint, ijrochi_kompaniya_id bigint, rfq_id bigint, taklif_id bigint,
    holat text, qqs_foiz numeric(5,2), yaratildi timestamptz default now());
  create table public.t2_buyurtma_qator(id bigint primary key, buyurtma_id bigint, miqdor numeric, narx numeric(20,2), qabul_miqdor numeric, qabul_holat text);
  create function public._t2_yet_azo(a bigint, k bigint, amal text) returns void language plpgsql stable as
    $$ begin if a <> k * 10 + 1 then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if; end $$;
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
  insert into t2_buyurtma_qator values (1,49,180,985000,172,'kam'),(2,49,10,1000,10,'shikast'),(3,50,1,1,null,null),(4,51,2,null,2,'butun');
`);
const saqla = (op, qatorlar, actor = 71, k = 7) => V('select public.t2_yet_prays_saqla_v1($1,$2,$3,$4::jsonb)', [actor, k, op, JSON.stringify(qatorlar)]);
const OP = '11111111-1111-4111-8111-111111111111';
eq(await saqla(OP, [{ nom: 'Sement M400', birlik: 'т', narx: 1000000, qqs_foiz: 12, zaxira: 40 }, { nom: 'Qum', birlik: 'м3', narx: '' }]), { ok: true, soni: 2 }, 'ikki qator saqlandi');
eq(await saqla(OP, [{ nom: 'Boshqa', birlik: 'т' }]), { ok: true, soni: 2 }, 'takror operation_id — birinchi natija, yangi yozuv yo\'q');
eq((await saqla('22222222-2222-4222-8222-222222222222', [{ nom: ' sement m400 ', birlik: 'Т', narx: 1100000 }])).soni, 1, 'nom+birlik bo\'yicha yangilanadi');
const prays = (await V('select public.t2_yet_prays_v1(71,7)')).qatorlar;
eq(prays.map((x) => [x.nom, x.narx, x.zaxira]), [['Qum', null, null], ['Sement M400', 1100000, null]], 'ro\'yxat: noma\'lum narx null, 0 emas');
await assert.rejects(saqla('33333333-3333-4333-8333-333333333333', [{ nom: 'Yaxshi', birlik: 'т' }, { nom: 'Yomon', birlik: 'т', narx: -1 }]), /check constraint/);
eq((await V('select public.t2_yet_prays_v1(71,7)')).qatorlar.length, 2, 'xato qator bo\'lsa hech biri yozilmaydi');
await assert.rejects(V('select public.t2_yet_prays_v1(91,7)'), /PERMISSION_DENIED/);
n++; console.log('  ok begona o\'qiy olmaydi');

const r = await V('select public.t2_yet_rekvizit_v1(71,7,49)');
eq([r.xaridor.inn, r.tolov_sharti], ['222222222', '50% oldindan'], 'xaridor STIR va to\'lov sharti');
eq((await V('select public.t2_yet_rekvizit_v1(91,9,49)')).code, 'TOPILMADI', 'begona buyurtma rekvizitini ololmaydi');
const qarz = (await V('select public.t2_yet_qarz_v1(71,7)')).qatorlar;
eq(qarz.map((x) => [x.buyurtma_id, x.qabul]), [[51, [{ miqdor: 2, narx: null }]], [49, [{ miqdor: 172, narx: 985000 }]]], 'qabul qatorlari: shikast kirmaydi; narxsiz — null; qabulsiz buyurtma yo\'q');
console.log(`yet-ish-joyi: ${n} tekshiruv o'tdi`);
