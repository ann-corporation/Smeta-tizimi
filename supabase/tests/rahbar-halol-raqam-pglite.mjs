// Local synthetic-only test: 20270304110400_t2_rahbar_halol_raqam_v1. HAMMA haqiqiy migratsiya (lib/pto-oylik.mjs), prodga ulanmaydi.
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/rahbar-halol-raqam-pglite.mjs
// 1) «Rentabellik»: bitta xarajat yozuvi bor, olingan material yozilmagan - tannarx «to'liq emas», eski raqamlar o'zgarmaydi.
// 2) «Pul qayerda qotgan»: F-3 siz F-2 ga kelgan to'lov alohida chiqadi; QQS stavkasi F-2 ning o'zidan.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ptoDunyo, migratsiya } from './lib/pto-oylik.mjs';

const { db, S, sql, one, rpc, ok: chaqir, op } = await ptoDunyo();
let soni = 0; const ok = (m) => { soni++; console.log('ok', m); };
const NOM = '20270304110400_t2_rahbar_halol_raqam_v1', fayl = (q) => readFile(migratsiya(`${NOM}${q}.sql`), 'utf8');
const A = { p_kompaniya_id: S.k, p_actor_id: S.u.boss };
const panel = async (qosh = {}) => { const v = await rpc('t2_rahbar_panel_v1', { ...A, ...qosh }); assert.equal(v.ok, true, JSON.stringify(v)); return v.kartalar.rentabellik; };
const qotgan = async () => { const v = await rpc('t2_pul_qotgan_v1', A); assert.equal(v.ok, true, JSON.stringify(v)); return v; };
const tarif = async () => JSON.stringify(await sql(`select proname, prosrc from pg_proc where pronamespace = 'public'::regnamespace and proname in ('t2_rahbar_panel_v1', 't2_pul_qotgan_v1') order by 1`));
const tash = ({ toliqlik, ...x }) => x;
const n = Number, tiyin = (x) => Math.round(n(x) * 100);

const yangiTarif = await tarif();
await db.exec(await fayl('')); await db.exec(await fayl('.acceptance')); assert.equal(await tarif(), yangiTarif); ok('qayta qo‘llash ta’rifni o‘zgartirmaydi, acceptance o‘tadi');

// Resurslari narxlangan F-2 (ptoDunyo dagi F-2 faqat ish qatori bilan, uning paketi 0): alohida obyekt va shartnoma.
const P = { p_actor_id: S.u.pto, p_kompaniya_id: S.k };
S.o = (await chaqir('t2_obyekt_yarat_v1', { ...P, p_loyiha_id: S.loyiha, p_nom: 'Narxli obyekt', p_operation_id: op() })).obyekt_id;
S.sh = (await chaqir('t2_shartnoma_saqla_v2', { ...P, p_id: null, p_kutilgan_versiya: null, p_malumot: { j: { raqam: 'SINOV-2', nom: 'Narxli shartnoma', loyiha_id: S.loyiha, summa_bez_nds: 1000000, asosiy: true } },
  p_tomonlar: { j: [{ rol: 'zakazchik', nom: 'Sinov Buyurtmachi', inn: '111111111' }] }, p_obyektlar: { j: [S.o] }, p_operation_id: op() })).id;
const bolim = (await chaqir('t2_smeta_bolim_yarat_v1', { ...P, p_obyekt_id: S.o, p_nom: 'Poydevor', p_ota_qator_id: null, p_keyin_qator_id: null, p_sabab: 'sinov', p_operation_id: op() })).qator_id;
const ish = (await chaqir('t2_ish_abc_saqla_v1', { ...P, p_obyekt_id: S.o, p_command: 'additional', p_ota_qator_id: bolim, p_almashtirilayotgan_qator_id: null, p_ish: { j: { nom: 'Qolip', birlik: 'm2', hajm: 20, kod: 'S-C' } },
  p_resurslar: { j: [{ nom: 'Taxta', birlik: 'm3', norma: 0.5, kat: 'МАТ', narx: 2000 }, { nom: 'Mehnat', birlik: 'чел.-ч', norma: 1, kat: 'ЧЕЛ', narx: 1500 }] }, p_fakt_hajm: null, p_sana: null, p_sabab: 'sinov', p_operation_id: op(),
  p_kutilgan_versiya: (await one('select versiya from t2_qator where id = $1', [bolim])).versiya })).qator_id;
await chaqir('t2_fakt_yoz_v2', { p_obyekt_id: S.o, p_sana: '2026-11-10', p_qatorlar: { j: [{ qator_id: ish, hajm: 12 }] }, p_actor_id: S.u.prorab, p_operation_id: op(), p_izoh: null, p_raqam: null, p_actor_label: null });
const res = Object.fromEntries((await sql('select id, kat from t2_qator where ota_id = $1', [ish])).map((x) => [x.kat, x.id]));
S.f2 = (await chaqir('t2_akt_yarat_v2', { p_obyekt_id: S.o, p_oy: '2026-11-01', p_qatorlar: { j: [{ qator_id: ish, certified_quantity: 12, price_intentionally_absent: true },
  { qator_id: res['МАТ'], certified_quantity: 6, certified_unit_price: 2000, certified_amount: 12000 }, { qator_id: res['ЧЕЛ'], certified_quantity: 12, certified_unit_price: 1500, certified_amount: 18000 }] },
  p_actor_id: S.u.pto, p_raqam: 'F2-N', p_operation_id: op(), p_manba: 'sinov' })).akt_id;
for (const [to, kim] of [['submitted', 'pto'], ['checked', 'boss'], ['approved', 'boss']])
  await chaqir('t2_akt_lifecycle_transition_v1', { p_kompaniya_id: S.k, p_akt_id: S.f2, p_to_status: to, p_actor_id: S.u[kim], p_expected_version: (await one('select versiya from t2_akt where id = $1', [S.f2])).versiya, p_operation_id: op(), p_reason: null });

// ── 1. Rentabellik ──
let r = await panel(); assert.equal(r.tannarx, null); assert.ok(r.manbalar_yoq.length > 0); assert.equal(r.toliqlik.toliq, false); assert.deepEqual(r.toliqlik.yetishmaydi, ['МАТ', 'ЧЕЛ']);
ok('xarajat yozilmagan: tannarx noma’lum (avvalgidek), yetishmaydigan tur aytiladi');
await sql(`insert into t2_xarajat(kompaniya_id, obyekt_id, kat, summa, sana, holat) values ($1, $2, 'ЧЕЛ', 2000, '2026-11-12', 'faol')`, [S.k, S.o]);
const kirim = (nomi, m, narx, sana = '2026-11-05') => one(`insert into t2_sklad_harakat(kompaniya_id, obyekt_id, operatsiya, turi, sana, nomi, birligi, obyomi, narx, holat, manba) values ($1, $2, 'prixod', 'mat', $3, $4, 'm3', $5, $6, 'faol', 'sinov') returning id`, [S.k, S.o, sana, nomi, m, narx]);
await kirim('Taxta', 2.5, 2300);
r = await panel(); assert.equal(n(r.tannarx), 2000); assert.equal(n(r.daromad) - 2000, n(r.marja));
assert.deepEqual(r.toliqlik, { toliq: false, yetishmaydi: [], narxsiz_kirim_soni: 0, material_yozilmagan: 5750 });
ok('bitta xarajat 2 000 bor, olingan material 5 750 yozilmagan: «to‘liq emas», tannarx va marja raqami avvalgidek');
const pult = await rpc('t2_rahbar_pult_pnl_v1', { ...A, p_obyekt_id: S.o, p_manba: 'smeta' });
assert.equal(tiyin(pult.fakt.jami), tiyin(r.tannarx) + tiyin(r.toliqlik.material_yozilmagan)); ok('tannarx + yozilmagan material = rahbar pultidagi xarajat');
r = await panel({ p_davr_dan: '2026-10-01', p_davr_gacha: '2026-10-31' }); assert.equal(n(r.toliqlik.material_yozilmagan), 0); assert.equal(r.toliqlik.toliq, true);
ok('davr tanlansa faqat o‘sha davr kirimi sanaladi');
await kirim('Mix', 3, null); r = await panel(); assert.equal(r.toliqlik.narxsiz_kirim_soni, 1); assert.equal(n(r.toliqlik.material_yozilmagan), 5750); ok('narxsiz kirim nol emas, alohida sanaladi');
await sql(`insert into t2_xarajat(kompaniya_id, obyekt_id, kat, summa, sana, holat) values ($1, $2, 'МАТ', 5750, '2026-11-20', 'faol')`, [S.k, S.o]);
r = await panel(); assert.deepEqual([n(r.tannarx), r.toliqlik.toliq, n(r.toliqlik.material_yozilmagan)], [7750, true, 0]); ok('material xarajatga yozilsa ikki marta sanalmaydi, belgi o‘chadi');

// ── 2. Qotgan pul ──
let q = await qotgan(); const f2 = q.f3siz, paket = (await one(`select paket from _t2_summa_paket_v1(array[$1::bigint], 'aktlar', array[$2::bigint])`, [S.o, S.f2])).paket;
assert.equal(tiyin(f2.ustamali), tiyin(paket.ustamali)); assert.deepEqual(f2.oldindan, { soni: 0, ustamali: 0, qqs_bilan: 0, nomalum_soni: 0 }); ok('to‘lov yo‘q: oldindan 0');
const jami = n(paket.qqs_bilan), tolov = (summa, sh = S.sh) => one(`insert into t2_tolov(kompaniya_id, shartnoma_id, obyekt_id, sana, summa, tur, holat) values ($1, $2, $3, '2026-12-01', $4, 'tolov', 'faol') returning id`, [S.k, sh, S.o, summa]);
const yarim = Math.round(jami * 30) / 100; const t1 = (await tolov(yarim)).id;
const oldin = JSON.stringify({ ...f2, oldindan: 0 }); q = await qotgan();
assert.equal(JSON.stringify({ ...q.f3siz, oldindan: 0 }), oldin); assert.equal(q.f3siz.oldindan.soni, 1); assert.equal(tiyin(q.f3siz.oldindan.qqs_bilan), tiyin(yarim));
assert.equal(tiyin(q.f3siz.oldindan.ustamali), Math.round(tiyin(paket.ustamali) * yarim / jami)); ok('qisman to‘lov: QQS bilan va QQS siz, qolgan hamma kalit avvalgidek');
await tolov(jami); q = await qotgan();
assert.equal(tiyin(q.f3siz.oldindan.qqs_bilan), tiyin(jami)); assert.equal(tiyin(q.f3siz.oldindan.ustamali), tiyin(paket.ustamali)); ok('F-2 dan ortiq to‘lov: faqat F-2 summasigacha, ortig‘i avans bo‘lib qoladi');
await sql(`update t2_tolov set holat = 'bekor' where kompaniya_id = $1`, [S.k]);
const sub = (await one(`insert into t2_shartnoma(kompaniya_id, loyiha_id, raqam, taraf, asosiy, holat, jami_nds_bilan) values ($1, $2, 'SUB-9', 'Sub', false, 'faol', 1000) returning id`, [S.k, S.loyiha])).id;
await tolov(500, sub); q = await qotgan(); assert.equal(q.f3siz.oldindan.soni, 0); ok('subpudratchiga to‘lov buyurtmachi puli deb olinmaydi');
await sql(`update t2_tolov set holat = 'faol' where id = $1`, [t1]);

// ── 3. Ruxsat, rollback ──
for (const rol of ['prorab', 'pto']) { const v = await rpc('t2_rahbar_panel_v1', { p_kompaniya_id: S.k, p_actor_id: S.u[rol] }); assert.ok(v.rad, rol); } ok('prorab va PTO ga panel avvalgidek yopiq');
await db.exec(await fayl('.rollback')); assert.equal((await panel()).toliqlik, undefined); assert.equal((await qotgan()).f3siz.oldindan, undefined);
const eski = tash(r); assert.deepEqual(await panel(), eski); await db.exec(await fayl('.rollback')); await db.exec(await fayl('')); assert.equal(await tarif(), yangiTarif);
ok('rollback eski javobni qaytaradi; qayta qo‘llash bir xil');
console.log(`rahbar-halol-raqam: ${soni} OK`);
