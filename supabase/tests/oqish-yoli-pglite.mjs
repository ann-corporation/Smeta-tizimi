// 20270303210990_t2_oqish_yoli_v1 — buxgalter obyektlar daraxtini, kadrlar xodimi brigada tarkibini ko'radi; qolgan hamma avvalgidek (sintetik pglite, HAMMA haqiqiy migratsiya; prodga TEGMAYDI).
//   PGLITE_DIR=<...>/node_modules/@electric-sql/pglite node supabase/tests/oqish-yoli-pglite.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ptoDunyo, migratsiya } from './lib/pto-oylik.mjs';

const { db, S, sql, one } = await ptoDunyo();
const M = '20270303210990_t2_oqish_yoli_v1', fayl = (s) => readFileSync(migratsiya(M + s), 'utf8');
let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };
const ins = async (t, o) => { const k = Object.keys(o); return Number((await one(`insert into public.${t}(${k.join(',')}) values (${k.map((_, i) => '$' + (i + 1)).join(',')}) returning id`, Object.values(o))).id); };
const K = Number(S.k), O = Number(S.o), KUN = '2026-12-01';
await db.exec('set session_replication_role = replica'); // faqat sinov qatorlari
const B = Number((await one(`insert into t2_kompaniya(nom, toliq_nom, kod, faol) values ('Begona', 'Begona', 'BGNA', true) returning id`)).id);
const odam = async (k, rol, x = rol) => { const u = await ins('t2_foydalanuvchi', { login: `y_${k}_${x}`, ism: x, holat: 'faol' }); return { u, az: await ins('t2_azolik', { foydalanuvchi_id: u, kompaniya_id: k, rol, holat: 'faol' }) }; };
const ROLLAR = ['boss', 'admin', 'rahbar', 'bugalter', 'pto', 'prorab', 'buyurtmachi', 'pudratchi', 'kuzatuvchi', 'omborchi', 'mexanik', 'kadr', 'taminotchi', 'usta', 'brigadir', 'haydovchi', 'inspektor', 'loyihachi', 'sotuvchi',
  'laborant', 'sifat', 'mehnat_muhofaza', 'dispetcher', 'qorovul', 'ishchi', 'yurist', 'tender', 'ekspert', 'bosh_muhandis', 'smetachi', 'kassir', 'geodezist'];
const U = {}; for (const r of ROLLAR) U[r] = (await odam(K, r)).u;
const yopiq = async (rol, x, ...ruxsat) => { const o = await odam(K, rol, x); for (const r of ruxsat) await db.query('insert into t2_azolik_ruxsat_qoshimcha(azolik_id, ruxsat, berilgan) values ($1, $2, false)', [o.az, r]); return o.u; };
const BUX_OBYOPIQ = await yopiq('bugalter', 'bux_ob', 'object.read'), BUX_LOYOPIQ = await yopiq('bugalter', 'bux_loy', 'project.read'), BUX_PULSIZ = await yopiq('bugalter', 'bux_pul', 'financial.read'), BEGONA = (await odam(B, 'bugalter', 'begona')).u;
await db.query('update t2_obyekt set loyiha_id = $1 where id = $2', [Number(S.loyiha), O]);
const kd = await ins('t2_kadr_mustaqil', { kompaniya_id: K, ism_sharif: 'Sinov Ishchi', lavozim: 'usta', holat: 'faol' });
const br = await ins('t2_maydon_brigada', { kompaniya_id: K, nom: 'Sinov brigada', brigadir_kadr_id: kd, holat: 'faol', yaratdi_actor_id: U.boss });
await db.exec('set session_replication_role = origin');

const chaqir = async (q, a) => { try { return (await one(q, a)).r; } catch (e) { if (!/42501|PERMISSION_DENIED|a.zosi emas|AZO_EMAS/.test(e.message + e.code)) throw e; return 'rad'; } };
const daraxt = (u, k = K) => chaqir('select public.t2_kesh_iyerarxiya_v1($1, $2) r', [k, u]);
const maydon = (u, bolim, f = {}) => chaqir('select public.t2_maydon_ol_v1($1, $2, $3, $4::jsonb) r', [u, K, bolim, JSON.stringify(f)]);
const DAVR = { obyekt_id: O, dan: KUN, gacha: KUN }, BOLIM = { brigadalar: {}, davomat: DAVR, prostoy: DAVR, material: DAVR, hisobotlar: DAVR, ishlar: { obyekt_id: O }, naryad_imzo: { obyekt_id: O } };
const kor = async (u) => { const x = { daraxt: await daraxt(u) }; for (const [b, f] of Object.entries(BOLIM)) x[b] = await maydon(u, b, f); return x; };
const hammasi = async () => Object.fromEntries(await Promise.all(Object.entries(U).map(async ([r, u]) => [r, await kor(u)])));

await db.exec(fayl('.rollback.sql')); const eski = await hammasi(), tarif = async () => JSON.stringify(await sql(`select proname, md5(replace(prosrc, E'\\r', '')) m from pg_proc where proname in ('t2_kesh_iyerarxiya_v1', 't2_maydon_ol_v1') order by 1`)), asl = await tarif();
assert.equal(eski.bugalter.daraxt, 'rad'); assert.equal(eski.kadr.brigadalar, 'rad');
ok('topilma takrorlandi: buxgalterga daraxt, kadrlar xodimiga brigada tarkibi rad etilardi');
await db.exec(fayl('.sql')); await db.exec(fayl('.sql')); for (const q of await sql(fayl('.acceptance.sql'))) assert.equal(q.ok, true, q.nom);
const yangi = await hammasi();

const b = yangi.bugalter.daraxt, boss = yangi.boss.daraxt;
assert.deepEqual(b.obyektlar.map((x) => [x.id, x.loyiha_id]), boss.obyektlar.map((x) => [x.id, x.loyiha_id])); assert.ok(b.obyektlar.some((x) => Number(x.id) === O)); assert.deepEqual(b.loyihalar, boss.loyihalar); assert.equal(b.korinadi.loyiha, true);
assert.equal(b.korinadi.razdel, (await one(`select public.t2_permission_allowed_v2($1, $2, 'smeta.read') r`, [K, U.bugalter])).r, 'razdel qavati smeta.read da qoladi');
assert.doesNotMatch(JSON.stringify(b), /summa|jami|narx|nds/i, 'daraxtda pul yo\'q');
ok(`buxgalter: ${b.obyektlar.length} obyekt va loyiha nomi rahbar ko'radigan bilan bir xil, summa yo'q`);
assert.equal(await daraxt(BUX_OBYOPIQ), 'rad', 'shaxsan yopilgan object.read ustun'); const ly = await daraxt(BUX_LOYOPIQ); assert.deepEqual([ly.korinadi.loyiha, ly.loyihalar.length], [false, 0]); assert.ok(ly.obyektlar.length > 0 && ly.obyektlar.every((x) => x.loyiha_id == null));
assert.equal(await daraxt(BUX_PULSIZ), 'rad', 'moliya huquqi olingan'); assert.equal(await daraxt(BEGONA), 'rad', 'begona kompaniya');
ok('rad: obyekt yoki loyiha shaxsan yopilgan, moliya huquqi olingan va begona kompaniya buxgalteri');

assert.deepEqual(yangi.kadr.brigadalar.brigadalar.map((x) => [Number(x.id), x.nom, x.brigadir]), [[br, 'Sinov brigada', 'Sinov Ishchi']]); assert.doesNotMatch(JSON.stringify(yangi.kadr.brigadalar), /maosh|oylik|summa|telefon|pasport|jshshir/i);
for (const x of Object.keys(BOLIM)) if (x !== 'brigadalar') assert.equal(yangi.kadr[x], 'rad', 'kadr: ' + x);
ok('kadrlar xodimi: brigada tarkibi ochiq (ism va lavozim), davomat, prostoy, material, ishlar, naryad va hisobotlar yopiq qoldi');

const ochildi = [];
for (const r of Object.keys(U)) for (const x of Object.keys(yangi[r])) { if (eski[r][x] === 'rad' && yangi[r][x] !== 'rad') ochildi.push(`${r}:${x}`); else if (x !== 'daraxt' || !['bugalter'].includes(r)) assert.deepEqual(yangi[r][x], eski[r][x], `${r} ${x}`); }
assert.deepEqual(ochildi.sort(), ['bugalter:daraxt', 'kadr:brigadalar'], 'boshqa hech kimga hech narsa ochilmagan');
ok(`${Object.keys(U).length} rol, ${Object.keys(BOLIM).length + 1} o'qish: faqat shu ikkitasi o'zgardi`);
await db.exec(fayl('.rollback.sql')); assert.equal(await tarif(), asl); assert.deepEqual(await hammasi(), eski);
ok('rollback ta\'riflarni aynan qaytaradi');
console.log(`OK oqish-yoli: ${n} guruh`);
