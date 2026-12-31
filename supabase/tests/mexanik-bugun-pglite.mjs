// 20270303210400_t2_mexanik_bugun_v1 — mexanik ish joyi (sintetik pglite; prodga TEGMAYDI, real ma'lumot yo'q).
// Transport va texnika ijarasi HAQIQIY migratsiyalardan; ruxsat yadrosi ham (oxirgi ta'rif); qolgan jadvallar stub.
// Ishga tushirish: PGLITE_DIR=<...>/node_modules/@electric-sql/pglite node supabase/tests/mexanik-bugun-pglite.mjs
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { MIG_DIR, songiTarif, faylIboralari, jadvalDDL } from './lib/migratsiya-yuklash.mjs';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const M = '20270303210400_t2_mexanik_bugun_v1', G = { gacha: M };
const fayl = (s) => readFileSync(MIG_DIR + M + s, 'utf8');
const q = async (t, p = []) => (await db.query(t, p)).rows;
const v = async (t, p = []) => Object.values((await q(t, p))[0])[0];
const rad = async (fn, re) => { try { await fn(); } catch (e) { assert.match(String(e.message), re); return; } assert.fail('rad etilishi kerak edi: ' + re); };
let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table public.t2_kompaniya(id bigint primary key, nom text, faol boolean default true);
  create table public.t2_foydalanuvchi(id bigint primary key, login text, holat text default 'faol');
  create table public.t2_azolik(id bigint primary key, kompaniya_id bigint, foydalanuvchi_id bigint, rol text, holat text default 'faol', ruxsat_versiya bigint not null default 0);
  create table public.t2_azolik_ruxsat_qoshimcha(azolik_id bigint, ruxsat text, berilgan boolean not null default true);
  create table public.t2_obyekt(id bigint primary key, nom text, kompaniya_id bigint, lat numeric, lng numeric);
  create table public.t2_obyekt_foydalanuvchi_ruxsat(id bigserial primary key, obyekt_id bigint, foydalanuvchi_id bigint, holat text default 'faol');
  create table public.t2_texnika_mustaqil(id bigint primary key, kompaniya_id bigint);
  create table public.t2_kadr_mustaqil(id bigint primary key, kompaniya_id bigint);
  create table public.t2_kontragent(id bigint primary key, kompaniya_id bigint);
  create table public.t2_tomon_aloqa(id bigint primary key, taklif_kompaniya_id bigint, qabul_kompaniya_id bigint, taklif_rol text, qabul_rol text, holat text);
  create table public.sinov_audit(k bigint, amal text, tur text, ob bigint, izoh text, kim text);
  create function public.t2_audit_yoz(k bigint, amal text, tur text, ob bigint, izoh text, kim text, x text) returns void language sql as 'insert into public.sinov_audit values (k, amal, tur, ob, izoh, kim)';
`);
for (const [f, a] of [['t2_permission_catalog_v2', 0], ['t2_role_permissions_v2', 1], ['t2_platforma_superadmin', 1], ['t2_azolik_permissions_v2', 1], ['t2_permission_allowed_v2', 3], ['t2_require_permission_v2', 3],
  ['t2_actor_kompaniya_azo_tekshir', 2], ['_t2_obyekt_doira_ok', 3], ['_t2_pul_yaxlit_v1', 1]]) await db.exec(songiTarif(f, a, G).sql);
for (const s of faylIboralari('20261123000000_t2_transport_v1.sql')) await db.exec(s);
for (const t of ['t2_texnika_ijara', 't2_texnika_ijara_kun', 't2_texnika_ijara_akt']) for (const { sql } of jadvalDDL(t, G)) await db.exec(sql);
const IJ = [['_t2_texnika_ijara_rol_ok', 2], ['_t2_texnika_ijara_azo', 3], ['_t2_texnika_ijara_hisob', 2], ['_t2_texnika_ijara_aloqa_ok', 3], ['t2_texnika_ijara_yarat_v1', 15], ['t2_texnika_ijara_royxat_v1', 3],
  ['t2_texnika_kun_yoz_v1', 8], ['t2_texnika_kun_imzo_v1', 4], ['t2_texnika_akt_yoz_v1', 4]];
for (const [f, a] of IJ) await db.exec(songiTarif(f, a, G).sql);

const A = { boss: 1, pto: 4, prorab: 5, mexanik: 6, haydovchi: 7, dispetcher: 8, bosh_muhandis: 9, usta: 10, kassir: 11 };
await db.exec(`insert into public.t2_kompaniya values (1,'Sinov A'),(2,'Sinov B');
  insert into public.t2_foydalanuvchi(id, login) select x, 'u' || x from generate_series(1, 20) x;
  insert into public.t2_azolik(id, kompaniya_id, foydalanuvchi_id, rol) values ${Object.entries(A).map(([r, i]) => `(${i},1,${i},'${r}')`).join(',')}, (20,2,20,'mexanik');
  insert into public.t2_obyekt(id, nom, kompaniya_id) values (101,'Obyekt 1',1),(201,'Begona obyekt',2)`);
const rpc = (f, k, a, d, op = randomUUID()) => v(`select public.${f}($1,$2,$3,$4)`, [k, a, op, JSON.stringify(d)]);
const ol = (a, bolim, f = {}, k = 1) => v('select public.t2_transport_ol_v1($1,$2,$3,$4)', [k, a, bolim, JSON.stringify(f)]);
const royxat = (a, id = null, k = 1) => v('select public.t2_texnika_ijara_royxat_v1($1,$2,$3)', [a, k, id]);
const kunYoz = (a, ij, soat, k = 1) => v(`select public.t2_texnika_kun_yoz_v1($1,$2,$3,(now() at time zone 'Asia/Tashkent')::date,$4,null,$5,false)`, [a, k, ij, soat, randomUUID()]);
const bugun = await v(`select (now() at time zone 'Asia/Tashkent')::date::text`);
const kun = (d) => v(`select ($1::date + $2::int)::text`, [bugun, d]);

// ───── Oldingi holat: pul ko'rinadi, soat rad (nuqson isboti) ─────
const hay = (await rpc('t2_tr_haydovchi_saqla_v1', 1, 1, { ism: 'Sinov Haydovchi', tolov_turi: 'soat', tolov_stavka: 25000 })).id;
const mash = async (d) => (await rpc('t2_tr_mashina_saqla_v1', 1, 1, d)).id;
const m1 = await mash({ nomi: 'Ekskavator 1', davlat_raqami: '01 001 AAA', turi: 'ekskavator', haydovchi_id: hay, motosoat: 100, amort_soat: 5000, ijara_soat: 9000 });
const m2 = await mash({ nomi: 'Kran 2', turi: 'kran', haydovchi_id: hay });
const m3 = await mash({ nomi: 'Samosval 3', turi: 'samosval', motosoat: 10, odometr_km: 5000 });
const m4 = await mash({ nomi: 'Eski 4', turi: 'boshqa', holat: 'nofaol' });
const begona = (await v(`select public.t2_tr_mashina_saqla_v1(2,20,gen_random_uuid(),'{"nomi":"Begona mashina"}')`)).id;
const ijara = (await v(`select public.t2_texnika_ijara_yarat_v1(4,1,101,1,null,null,'Ijara buldozer','X1','soat',400000,8,12,$1::date - 3,null,gen_random_uuid())`, [bugun])).id;
const ijPark = (await v(`select public.t2_texnika_ijara_yarat_v1(4,1,101,1,null,$2,'Kran 2',null,'soat',300000,8,12,$1::date - 3,null,gen_random_uuid())`, [bugun, m2])).id;
await rad(() => kunYoz(A.mexanik, ijara, 8), /TOMON_ROL_YETARLI_EMAS/);
const narxli = await rpc('t2_tr_reys_saqla_v1', 1, A.dispetcher, { mashina_id: m1, haydovchi_id: hay, narx_qqs_siz: 700000, bekatlar: [{ nom: 'Baza', turi: 'yuklash' }, { nom: 'Obyekt 1', obyekt_id: 101 }], yuklar: [{ nom: 'Qum', ogirlik_t: 10, obyekt_id: 101 }] });
assert.equal(narxli.ok, true); assert.equal(Number((await ol(A.mexanik, 'reyslar')).reyslar[0].narx_qqs_siz), 700000);
assert.equal((await ol(A.mexanik, 'park')).haydovchilar[0].tolov_stavka, 25000);
assert.equal((await royxat(A.mexanik)).ijaralar[0].narx, 300000);
ok('oldin: mexanik soat yoza olmasdi, haydovchi haqi, reys narxi va ijara stavkasini esa ko\'rardi');
const surat = async () => { const o = {}; for (const r of ['boss', 'pto', 'prorab', 'dispetcher']) o[r] = [await ol(A[r], 'park'), await ol(A[r], 'reyslar'), await ol(A[r], 'sozlama'), await ol(A[r], 'kpi'), await royxat(A[r]), await royxat(A[r], ijara)]; return o; };
const ESKI = await surat();
const TANA = ['t2_transport_ol_v1', '_t2_texnika_ijara_rol_ok', 't2_texnika_ijara_royxat_v1', 't2_tr_mashina_saqla_v1', 't2_tr_haydovchi_saqla_v1'];
const tana = async () => Object.fromEntries(await Promise.all(TANA.map(async (f) => [f, await v(`select pg_get_functiondef(oid) from pg_proc where proname = $1 and pronamespace = 'public'::regnamespace`, [f])])));
const T0 = await tana();

// ───── Migratsiya ikki marta + qabul ─────
await db.exec(fayl('.sql')); const T1 = await tana(); await db.exec(fayl('.sql'));
assert.deepEqual(await tana(), T1);
for (const r of await q(fayl('.acceptance.sql'))) assert.equal(r.ok, true, r.tekshiruv);
assert.deepEqual(await surat(), ESKI, 'boshqa rollar javobi o\'zgardi');
ok('ikki marta qo\'llandi, acceptance yashil, boss/pto/prorab/dispetcher javobi aynan avvalgidek');

// ───── Pul mexanikka chiqmaydi ─────
const PUL = /narx|stavka|tannarx|ijara_km|ijara_soat|ijara_kun|amort|tolov|summa|ijtimoiy|qqs/;
const kalitlar = (x) => (x && typeof x === 'object' ? (Array.isArray(x) ? x.flatMap(kalitlar) : Object.entries(x).flatMap(([k, y]) => [k, ...kalitlar(y)])) : []);
for (const r of ['mexanik', 'bosh_muhandis']) {
  for (const b of ['park', 'reyslar']) assert.deepEqual(kalitlar(await ol(A[r], b)).filter((k) => PUL.test(k)), [], `${r}/${b}`);
  for (const b of ['sozlama', 'kpi']) await rad(() => ol(A[r], b), /PERMISSION_DENIED/);
}
assert.equal((await ol(A.mexanik, 'park')).haydovchilar[0].ism, 'Sinov Haydovchi');
const ro = await royxat(A.mexanik); assert.ok(ro.ijaralar.every((x) => x.narx === null)); assert.equal((await royxat(A.mexanik, ijara)).ijara.narx, null);
assert.ok((await royxat(A.bosh_muhandis)).ijaralar.every((x) => x.narx === null), 'bosh muhandisga ham stavka yo\'q');
assert.equal((await royxat(A.usta)).ijaralar[0].narx, 300000, 'usta avvalgidek');
ok('mexanik va bosh muhandis: park va reyslar pulsiz, tarif va KPI rad; ijara stavkasi mexanikka null');

// ───── «Bugun»: hamma sabab ma'lumotdan ─────
const bug = async (a = A.mexanik, k = 1) => v('select public.t2_transport_mexanik_v1($1,$2)', [k, a]);
let b = await bug(); const bir = (id) => b.mashinalar.find((x) => x.id === id);
assert.deepEqual(kalitlar(b).filter((k) => PUL.test(k)), []);
assert.equal(b.mashinalar.length, 3); assert.equal(b.mashinalar.some((x) => x.id === m4 || x.id === begona), false);
assert.equal(bir(m3).haydovchi_id, null); assert.equal(bir(m1).tamir, null); assert.equal(bir(m1).oxirgi, null); assert.deepEqual(bir(m1).bugun, { yozuv: 0, soat: null }, 'noma\'lum soat 0 emas');
assert.equal(bir(m2).ijara.id, ijPark); assert.equal(bir(m2).ijara.bugun_soat, null);
assert.deepEqual(b.ijaralar.map((x) => x.id), [ijara], 'parkda yo\'q ijara mashinasi alohida; parkdagisi takrorlanmaydi');
ok('ro\'yxat: nofaol va begona mashina yo\'q, haydovchisizlik va ijara ko\'rinadi, noma\'lum soat null');

// ───── Holat jurnali ─────
const H = 't2_tr_mashina_holat_v1', V = 't2_tr_varaq_v1', X = A.mexanik;
assert.equal((await rpc(H, 1, X, { mashina_id: m1, holat: 'remontda' })).code, 'SABAB_KERAK');
assert.equal((await rpc(H, 1, X, { mashina_id: m1, holat: 'remontda', sabab: 'boshqa' })).code, 'IZOH_KERAK');
assert.equal((await rpc(H, 1, X, { mashina_id: m1, holat: 'remontda', sabab: 'buzildi', sana: await kun(1) })).code, 'SANA_NOTOGRI');
assert.equal((await rpc(H, 1, X, { mashina_id: m1, holat: 'remontda', sabab: 'buzildi' }, null)).code, 'OPERATION_ID_REQUIRED');
const op = randomUUID(); const uch = await kun(-3);
const h1 = await rpc(H, 1, X, { mashina_id: m1, holat: 'remontda', sabab: 'ehtiyot_qism', izoh: 'Gidronasos kutilmoqda', sana: uch }, op); assert.equal(h1.ok, true);
assert.equal((await rpc(H, 1, X, { mashina_id: m1, holat: 'remontda', sabab: 'ehtiyot_qism' }, op)).takror, true);
assert.equal(await v('select count(*)::int from public.t2_tr_mashina_holat'), 1);
assert.equal((await rpc(H, 1, X, { mashina_id: m1, holat: 'remontda', sabab: 'buzildi' })).code, 'HOLAT_OZGARMADI');
b = await bug(); assert.deepEqual(bir(m1).tamir, { sabab: 'ehtiyot_qism', izoh: 'Gidronasos kutilmoqda', sana: uch });
assert.deepEqual((await q('select amort_soat::int a, ijara_soat::int i from public.t2_tr_mashina where id = $1', [m1]))[0], { a: 5000, i: 9000 });
// Jurnalsiz ta'mir (eski yozuv): sabab ham, sana ham taxmin qilinmaydi.
const eskiT = await mash({ nomi: 'Yuklagich 5', turi: 'yuklagich', holat: 'remontda' }); b = await bug();
assert.equal(bir(eskiT).holat, 'remontda'); assert.equal(bir(eskiT).tamir, null);
ok('ta\'mir: sabab majburiy, takror yozilmaydi, stavkalar o\'chmaydi, jurnalsiz ta\'mirning sababi bo\'sh');
assert.equal((await rpc(V, 1, X, { harakat: 'och', mashina_id: m1, obyekt_id: 101 })).code, 'MASHINA_TAMIRDA');
assert.equal((await rpc(H, 1, X, { mashina_id: m1, holat: 'faol' })).ok, true); b = await bug(); assert.equal(bir(m1).tamir, null);

// ───── Yo'l varag'i ─────
assert.equal((await rpc(V, 1, X, { harakat: 'och', mashina_id: m3, obyekt_id: 101 })).code, 'HAYDOVCHI_YOQ');
assert.equal((await rpc(V, 1, X, { harakat: 'och', mashina_id: m3, haydovchi_id: hay })).code, 'OBYEKT_KERAK');
assert.equal((await rpc(V, 1, X, { harakat: 'och', mashina_id: m3, haydovchi_id: hay, obyekt_id: 201 })).code, 'OBYEKT_SCOPE_MISMATCH');
assert.equal((await rpc(V, 1, X, { harakat: 'och', mashina_id: begona, haydovchi_id: hay, obyekt_id: 101 })).code, 'NOT_FOUND');
const vo = await rpc(V, 1, X, { harakat: 'och', mashina_id: m3, haydovchi_id: hay, obyekt_id: 101, ish_turi: 'Tuproq tashish', narx_qqs_siz: 999 });
assert.equal(vo.ok, true); assert.match(vo.raqam, /^R-\d{4}-\d{5}$/);
assert.equal((await rpc(V, 1, X, { harakat: 'och', mashina_id: m3, obyekt_id: 101 })).code, 'VARAQ_OCHIQ');
b = await bug(); assert.equal(bir(m3).varaq.obyekt, 'Obyekt 1'); assert.equal(bir(m3).haydovchi, 'Sinov Haydovchi', 'haydovchi biriktirildi');
assert.equal((await rpc(V, 1, X, { harakat: 'yop', id: vo.id, versiya: vo.versiya })).code, 'OLCHOV_KERAK');
assert.equal((await rpc(V, 1, X, { harakat: 'yop', id: vo.id, versiya: vo.versiya, moto: 5 })).code, 'MOTO_KICHIK');
assert.equal((await rpc(V, 1, X, { harakat: 'yop', id: vo.id, versiya: vo.versiya, moto: 500 })).code, 'SOAT_NOTOGRI', '490 soat bir kunda');
assert.equal((await rpc(V, 1, X, { harakat: 'yop', id: vo.id, versiya: 9, soat: 8 })).code, 'VERSION_CONFLICT');
const vy = await rpc(V, 1, X, { harakat: 'yop', id: vo.id, versiya: vo.versiya, moto: 18, km: 5120, yoqilgi_quyildi_l: 60, yoqilgi_sarfi_l: 45 }); assert.equal(vy.ok, true); assert.equal(vy.soat, 8);
b = await bug(); assert.deepEqual(bir(m3).bugun, { yozuv: 1, soat: 8 }); assert.equal(bir(m3).motosoat, 18); assert.equal(bir(m3).odometr_km, 5120); assert.equal(bir(m3).varaq, null);
const ry = (await q('select holat, narx_qqs_siz, tannarx, buyurtmachi_turi from public.t2_tr_reys where id = $1', [vo.id]))[0]; assert.deepEqual(ry, { holat: 'yetkazildi', narx_qqs_siz: null, tannarx: null, buyurtmachi_turi: 'ichki' });
ok('varaq: ochildi, hisoblagich bilan yopildi, narx qabul qilinmadi, begona obyekt/mashina rad');
const yopildi = await rpc('t2_tr_reys_yop_v1', 1, A.dispetcher, { id: vo.id, versiya: vy.versiya }); assert.equal(yopildi.ok, true); assert.equal(yopildi.taqsimot, 'teng');
ok('dispetcher shu varaqni mavjud «yopish» bilan yopadi, xarajat obyektga taqsimlanadi');

// ───── Bitta yozuvda soat ─────
assert.equal((await rpc(V, 1, X, { harakat: 'soat', mashina_id: m1, obyekt_id: 101, soat: 25 })).code, 'SOAT_NOTOGRI');
assert.equal((await rpc(V, 1, X, { harakat: 'soat', mashina_id: m1, obyekt_id: 101, soat: 7.5, sana: await kun(-1) })).ok, true);
b = await bug(); assert.equal(bir(m1).bugun.soat, null, 'kechagi soat bugunga o\'tmaydi'); assert.equal(bir(m1).oxirgi.sana, await kun(-1)); assert.equal(bir(m1).oxirgi.obyekt, 'Obyekt 1');
assert.equal((await rpc(V, 1, X, { harakat: 'soat', mashina_id: m1, obyekt_id: 101, soat: 6 })).ok, true);
const bor = await rpc(V, 1, X, { harakat: 'soat', mashina_id: m1, obyekt_id: 101, soat: 6 }); assert.equal(bor.code, 'SOAT_BOR'); assert.equal(Number(bor.bor), 6);
assert.equal((await rpc(V, 1, X, { harakat: 'soat', mashina_id: m1, obyekt_id: 101, soat: 19, qoshimcha: true })).code, 'SOAT_24');
assert.equal((await rpc(V, 1, X, { harakat: 'soat', mashina_id: m1, obyekt_id: 101, soat: 2, qoshimcha: true })).ok, true); b = await bug(); assert.equal(bir(m1).bugun.soat, 8);
const reys = (await ol(X, 'reyslar', { dan: bugun, gacha: bugun })).reyslar; assert.ok(reys.length >= 3 && kalitlar(reys).every((k) => !PUL.test(k)) && reys.some((r) => r.holat === 'yopildi' && r.taqsimot.length === 1), 'yopilgan reysda ham summa yo\'q');
assert.ok((await ol(A.dispetcher, 'reyslar', { dan: bugun, gacha: bugun })).reyslar.some((r) => r.tannarx && r.taqsimot[0]?.summa_qqs_siz != null), 'dispetcher avvalgidek ko\'radi');
ok('soat: 24 dan oshmaydi, takroriy kun ogohlantiradi, reyslar hujjat uchun pulsiz o\'qiladi');
const vb = await rpc(V, 1, X, { harakat: 'och', mashina_id: m2, obyekt_id: 101 });
assert.equal((await rpc(V, 1, A.boss, { harakat: 'bekor', id: vb.id, versiya: vb.versiya, sabab: 'xato' })).code, 'BOSHQA_ODAM_VARAGI');
assert.equal((await rpc(V, 1, X, { harakat: 'bekor', id: vb.id, versiya: vb.versiya })).code, 'SABAB_KERAK');
assert.equal((await rpc(V, 1, X, { harakat: 'bekor', id: vb.id, versiya: vb.versiya, sabab: 'Mashina adashgan' })).ok, true);
ok('o\'zi ochgan varaqni sabab bilan bekor qiladi, birovnikini emas');

// ───── Nazorat topgan holatlar: stavka, hisoblagich, dispetcher reysi, kunlik 24 soat ─────
const satr = async (j, id) => (await q(`select to_jsonb(x) j from public.${j} x where id = $1`, [id]))[0].j;
const STAVKA = ['ijara_km', 'ijara_soat', 'ijara_kun', 'amort_km', 'amort_soat', 'kutish_soat_narx'], HAQ = ['tolov_turi', 'tolov_stavka', 'ijtimoiy_foiz', 'kadr_id', 'foydalanuvchi_id'];
const tan = (o, k) => k.map((x) => o[x]);
const mOld = await satr('t2_tr_mashina', m1), hOld = await satr('t2_tr_haydovchi', hay);
assert.equal((await rpc('t2_tr_mashina_saqla_v1', 1, X, { id: m1, versiya: mOld.versiya, nomi: 'Mashina 1 yangi', turi: mOld.turi, amort_soat: 1, ijara_soat: null })).ok, true);
assert.equal((await rpc('t2_tr_haydovchi_saqla_v1', 1, X, { id: hay, versiya: hOld.versiya, ism: hOld.ism, tolov_stavka: 1 })).ok, true);
const mNew = await satr('t2_tr_mashina', m1), hNew = await satr('t2_tr_haydovchi', hay);
assert.equal(mNew.nomi, 'Mashina 1 yangi'); assert.deepEqual(tan(mNew, STAVKA), tan(mOld, STAVKA)); assert.deepEqual(tan(hNew, HAQ), tan(hOld, HAQ));
assert.equal((await rpc('t2_tr_mashina_saqla_v1', 1, A.boss, { ...mNew, amort_soat: 5500 })).ok, true); assert.equal(Number((await satr('t2_tr_mashina', m1)).amort_soat), 5500, 'direktor stavkani avvalgidek o\'zgartiradi');
ok('mexanik mashina va haydovchini saqlasa stavka va haq joyida qoladi');
const m6 = await mash({ nomi: 'Ekskavator 6', turi: 'ekskavator', haydovchi_id: hay, motosoat: 100, odometr_km: 900 });
const moto = async () => tan(await satr('t2_tr_mashina', m6), ['motosoat', 'odometr_km']).map(Number);
const xs = await rpc(V, 1, X, { harakat: 'soat', mashina_id: m6, obyekt_id: 101, soat: 5, moto: 99999, km: 1000 }); assert.equal(xs.ok, true); assert.deepEqual(await moto(), [99999, 1000]);
assert.equal((await rpc(V, 1, X, { harakat: 'bekor', id: xs.id, versiya: xs.versiya, sabab: 'Hisoblagich xato' })).ok, true); assert.deepEqual(await moto(), [100, 900], 'xato ko\'rsatkich qaytdi');
const xo = await rpc(V, 1, X, { harakat: 'och', mashina_id: m6, obyekt_id: 101, moto: 5000 }); assert.deepEqual((await moto())[0], 5000);
const xy = await rpc(V, 1, X, { harakat: 'yop', id: xo.id, versiya: xo.versiya, moto: 5006 }); assert.equal(xy.soat, 6);
assert.equal((await rpc(V, 1, X, { harakat: 'bekor', id: xo.id, versiya: xy.versiya, sabab: 'xato' })).ok, true); assert.deepEqual(await moto(), [100, 900], 'ochilishdagi xato ham qaytdi');
const xa = await rpc(V, 1, X, { harakat: 'och', mashina_id: m6, obyekt_id: 101, moto: 7000 }); assert.equal((await rpc(V, 1, X, { harakat: 'bekor', id: xa.id, versiya: xa.versiya, sabab: 'xato' })).ok, true); assert.deepEqual(await moto(), [100, 900]);
ok('xato hisoblagich bekor qilinganda oldingisiga qaytadi (soat, yopilgan va ochiq varaq)');
const dr = await rpc('t2_tr_reys_saqla_v1', 1, A.dispetcher, { mashina_id: m6, haydovchi_id: hay, bekatlar: [{ nom: 'Baza', turi: 'yuklash' }, { nom: 'Obyekt 1', obyekt_id: 101 }], yuklar: [] }); assert.equal(dr.ok, true, dr.code);
await db.query(`update public.t2_tr_reys set holat = 'yolda' where id = $1`, [dr.id]); const drv = (await satr('t2_tr_reys', dr.id)).versiya;
b = await bug(); assert.equal(bir(m6).varaq.dispetcher, true);
assert.equal((await rpc(V, 1, X, { harakat: 'yop', id: dr.id, versiya: drv, soat: 3 })).code, 'DISPETCHER_REYSI'); assert.equal((await satr('t2_tr_reys', dr.id)).holat, 'yolda');
await db.query(`update public.t2_tr_reys set holat = 'bekor' where id = $1`, [dr.id]);
const s1 = await rpc(V, 1, X, { harakat: 'och', mashina_id: m6, obyekt_id: 101 }); b = await bug(); assert.equal(bir(m6).varaq.dispetcher, false);
const s2 = await rpc(V, 1, X, { harakat: 'yop', id: s1.id, versiya: s1.versiya, soat: 20 }); assert.equal(s2.ok, true);
const s3 = await rpc(V, 1, X, { harakat: 'och', mashina_id: m6, obyekt_id: 101 });
assert.equal((await rpc(V, 1, X, { harakat: 'yop', id: s3.id, versiya: s3.versiya, soat: 5 })).code, 'SOAT_24', 'ikki varaq birga 24 dan oshmaydi'); assert.equal((await rpc(V, 1, X, { harakat: 'yop', id: s3.id, versiya: s3.versiya, soat: 4 })).ok, true);
ok('dispetcher reysini mexanik yopolmaydi; kunlik 24 soat hamma varaqqa birga');

// ───── Ijara soati ─────
assert.equal((await kunYoz(X, ijara, 8)).ok, true); assert.equal((await kunYoz(X, ijPark, 5)).ok, true); b = await bug();
assert.equal(b.ijaralar[0].bugun_soat, 8); assert.equal(bir(m2).ijara.bugun_soat, 5);
await rad(() => v('select public.t2_texnika_kun_imzo_v1($1,1,$2,null)', [X, ijara]), /TOMON_ROL_YETARLI_EMAS/);
await rad(() => v('select public.t2_texnika_akt_yoz_v1($1,1,$2,$3::date)', [X, ijara, bugun]), /TOMON_ROL_YETARLI_EMAS/);
await rad(() => v(`select public.t2_texnika_ijara_yarat_v1($1,1,101,1,null,null,'Y','Z','soat',1,8,12,$2::date,null,gen_random_uuid())`, [X, bugun]), /TOMON_ROL_YETARLI_EMAS/);
ok('ijara mashinasi soatini yozadi; imzo, akt va buyurtma ochish rad');

// ───── Muddatlar ─────
const D = (d, egasi = 'mashina', id = m1) => rpc('t2_tr_hujjat_saqla_v1', 1, X, { egasi_turi: egasi, egasi_id: id, ...d });
await D({ turi: 'sugurta', muddat: await kun(-400) }); await D({ turi: 'texkoruv', muddat: await kun(-2) }); await D({ turi: 'guvohnoma', muddat: await kun(10) }, 'haydovchi', hay); await D({ turi: 'ruxsatnoma', muddat: await kun(90) });
b = await bug(); assert.deepEqual(b.muddatlar.map((x) => [x.turi, x.qolgan_kun]), [['sugurta', -400], ['texkoruv', -2], ['guvohnoma', 10]]);
await D({ turi: 'sugurta', muddat: await kun(200) }); b = await bug(); assert.deepEqual(b.muddatlar.map((x) => x.turi), ['texkoruv', 'guvohnoma'], 'yangi sug\'urta eskisini yopdi'); assert.deepEqual(b.muddat_yozilgan, [m1]);
ok('muddat: o\'tgan va 30 kunlik; yangilangan hujjat eskisini yopadi; yozilmagan mashina alohida bilinadi');

// ───── Rad: rol va kompaniya ─────
for (const r of ['haydovchi', 'usta', 'kassir']) await rad(() => bug(A[r]), /PERMISSION_DENIED/);
for (const r of ['haydovchi', 'usta', 'prorab', 'pto', 'dispetcher', 'bosh_muhandis']) for (const f of [H, V]) await rad(() => rpc(f, 1, A[r], { mashina_id: m1, holat: 'faol', harakat: 'och' }), /PERMISSION_DENIED/);
await rad(() => bug(20, 1), /azosi emas|a'zosi emas/); await rad(() => rpc(V, 1, 20, { harakat: 'och' }), /a'zosi emas/);
assert.deepEqual((await bug(20, 2)).mashinalar.map((x) => x.nomi), ['Begona mashina']);
assert.equal((await rpc(H, 2, 20, { mashina_id: m1, holat: 'remontda', sabab: 'buzildi' })).code, 'NOT_FOUND');
for (const p of ['financial.read', 'accounting.read', 'payroll.read', 'hr.read', 'hr.pii.read', 'narx.read', 'smeta.read', 'f2.read', 'logistics.dispatch', 'company.member.manage']) assert.equal(await v('select public.t2_permission_allowed_v2(1,$1,$2)', [X, p]), false, p);
for (const f of ['t2_tr_tarif_saqla_v1', 't2_tr_yoqilgi_narx_saqla_v1', 't2_tr_reys_yop_v1', 't2_tr_reys_saqla_v1', 't2_tr_xarajat_otkaz_v1']) await rad(() => rpc(f, 1, X, {}), /PERMISSION_DENIED/);
ok('rad: boshqa rol, boshqa kompaniya; mexanikka tarif, yoqilg\'i narxi, reys narxi va xarajat yopiq');
assert.ok((await v('select count(*)::int from public.sinov_audit where kim = $1', ['actor:6'])) >= 8);

// ───── Rollback aynan, qayta qo'llash ─────
await db.exec(fayl('.rollback.sql')); assert.deepEqual(await tana(), T0);
assert.equal(await v(`select to_regclass('public.t2_tr_mashina_holat') is null and to_regprocedure('public.t2_transport_mexanik_v1(bigint,bigint)') is null`), true);
await db.exec(fayl('.sql')); assert.deepEqual(await tana(), T1);
ok('rollback eski funksiyalarni aynan qaytardi, qayta qo\'llash ishladi');
console.log(`mexanik-bugun: ${n} tekshiruv o'tdi`);
