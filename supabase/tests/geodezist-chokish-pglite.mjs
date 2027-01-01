// CHO'KISH KUZATUVI (20270304120100): markalar, o'lchov sikllari, farqlar, loyihadagi chegara va ogohlantirish, huquqlar, rollback.
// Hamma migratsiya yuklangan toza bazada, HAQIQIY rollar bilan. PGLITE_DIR - paket papkasi; GEO_SNAP - (ixtiyoriy) 20270304119999 gacha nusxa. Sintetik qatorlar.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import { BOSHLANG_SQL, asosJadvallar, migratsiyalarniYurgiz } from './lib/quruvchi-bootstrap.mjs';

const { PGlite } = await import(pathToFileURL(resolve(process.env.PGLITE_DIR || 'C:/Temp/hr-pglite/node_modules/@electric-sql/pglite', 'dist/index.js')).href);
const mig = (nom, t = '') => readFileSync(new URL(`../migrations/${nom}${t}.sql`, import.meta.url), 'utf8');
const HAJM = '20270304120000_t2_geodezist_hajm_v1', NOM = '20270304120100_t2_geodezist_chokish_v1';
let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };
let nusxa;
if (process.env.GEO_SNAP) nusxa = new Blob([readFileSync(process.env.GEO_SNAP)]);
else { const b = new PGlite(); await b.exec(BOSHLANG_SQL); await asosJadvallar(b, []); await migratsiyalarniYurgiz(b, { gacha: '20270304119999' }); nusxa = await b.dumpDataDir('none'); await b.close(); }
const db = new PGlite({ loadDataDir: nusxa }); await db.waitReady;
const q = async (s, p = []) => (await db.query(s, p)).rows; const one = async (s, p) => (await q(s, p))[0];
const J = (x) => (x && typeof x === 'object' ? JSON.stringify(x) : x);
const rpc = async (nom, args) => { const k = Object.keys(args); return (await one(`select public.${nom}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as r`, Object.values(args).map(J))).r; };
const RAD = /PERMISSION_DENIED|42501/;

await assert.rejects(db.exec(mig(NOM)), /avval 20270304120000/); await db.exec('rollback'); await db.exec(mig(HAJM)); await db.exec(mig(NOM)); await db.exec(mig(NOM));
for (const x of (await db.exec(mig(NOM, '.acceptance')))[0].rows) assert.equal(x.ok, true, x.tekshiruv);
ok('tartib talabi, ikki marta qo\'llash, qabul tekshiruvi');

const kompaniya = async (k) => (await one(`insert into t2_kompaniya(nom, toliq_nom, kod, faol) values ($1, $1, $1, true) returning id`, [k])).id;
const K = await kompaniya('GC1'), K2 = await kompaniya('GC2');
const odam = async (rol, nom = rol) => { const u = (await one(`insert into t2_foydalanuvchi(login, ism, holat) values ($1, $2, 'faol') returning id`, [`gc_${nom}`, `Sinov ${nom}`])).id;
  await q(`insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values ($1, $2, $3, 'faol')`, [u, K, rol]); return u; };
const U = {}; for (const x of ['geodezist', 'pto', 'usta', 'kuzatuvchi']) U[x] = await odam(x); U.geo2 = await odam('geodezist', 'geo2');
const L = (await one(`insert into t2_loyiha(kompaniya_id, nom) values ($1, 'Sinov') returning id`, [K])).id;
const obyekt = async (nom) => (await one(`insert into t2_obyekt(kompaniya_id, loyiha_id, nom, holat) values ($1, $2, $3, 'faol') returning id`, [K, L, nom])).id;
const O1 = await obyekt('A'), O2 = await obyekt('B');
for (const u of [U.geodezist, U.geo2]) await q(`insert into t2_obyekt_foydalanuvchi_ruxsat(obyekt_id, foydalanuvchi_id, ruxsat, holat) values ($1, $2, 'write', 'faol')`, [O1, u]);
const bugun = (await one(`select ((now() at time zone 'Asia/Tashkent')::date)::text d`)).d; const kun = (d) => new Date(Date.parse(bugun + 'T00:00:00Z') + d * 864e5).toISOString().slice(0, 10);
const yoz = (u, amal, m = {}, p = {}) => rpc('t2_aosr_ijro_chokish_yoz_v1', { p_actor_id: u, p_kompaniya_id: p.k ?? K, p_obyekt_id: p.o ?? O1, p_document_id: null, p_amal: amal, p_malumot: m, p_operation_id: p.op ?? randomUUID() });
const ol = (u, o = O1) => rpc('t2_aosr_ijro_geodezist_chokish_v1', { p_actor_id: u, p_kompaniya_id: K, p_obyekt_id: o });
const kod = async (x) => { const y = await x; return [y.ok, y.code]; };
const asos = { reper: 'Rp-1', asbob_nom: 'Nivelir', asbob_tekshiruv_sana: '2026-01-10', asbob_amal_gacha: '2099-01-10', bajardi_fio: 'Sinov Geodezist' };
const signal = () => q(`select title, state, severity from t2_signal where signal_type = 'chokish_chegara' order by id`);

// ── MARKALAR: chegara faqat manbasi bilan ──
assert.deepEqual(await kod(yoz(U.geodezist, 'markalar', { markalar: [{ nom: 'M1', chegara_mm: '80' }] })), [false, 'CHEGARA_MANBA']); assert.deepEqual(await kod(yoz(U.geodezist, 'markalar', { markalar: [] })), [false, 'MARKA_KERAK']);
const op = randomUUID(); const mk = { markalar: [{ nom: 'M1', joy: 'A/1', chegara_mm: '10', chegara_manba: 'KJ-3 varaq' }, { nom: 'M2', joy: 'A/5' }, { nom: 'M3' }] };
assert.deepEqual([(await yoz(U.geodezist, 'markalar', mk, { op })).soni, (await yoz(U.geodezist, 'markalar', mk, { op })).qayta, (await one('select count(*)::int n from t2_aosr_ijro_marka')).n], [3, true, 3]);
assert.deepEqual(await kod(yoz(U.geodezist, 'markalar', { markalar: [{ nom: 'M9' }, { nom: ' m1 ' }] })), [false, 'MARKA_BAND']); assert.equal((await one('select count(*)::int n from t2_aosr_ijro_marka')).n, 3, 'yarim yozuv qolmaydi');
const M = Object.fromEntries((await ol(U.geodezist)).markalar.map((x) => [x.nom, x.id]));
assert.deepEqual(await kod(yoz(U.geodezist, 'markalar', {}, { o: O2 })), [false, 'OBYEKT_DOIRA']); await assert.rejects(yoz(U.usta, 'markalar', mk), RAD); await assert.rejects(ol(U.kuzatuvchi), RAD); await assert.rejects(yoz(U.geodezist, 'markalar', mk, { k: K2 }), /42501|a'zo|azosi/);
ok('markalar: chegara manbasi, takror nom, doira');

// ── SIKLLAR ──
const olchov = (sana, h, x = {}) => ({ ...asos, sana, olchovlar: Object.entries(h).map(([k, v]) => ({ marka_id: M[k], h: v })), ...x });
const c1 = await yoz(U.geodezist, 'olchov', olchov(kun(-60), { M1: '100.0000', M2: '100,0100', M3: '' })); assert.deepEqual([c1.ok, c1.soni, c1.oshgan], [true, 2, 0]);
let e = await ol(U.geodezist); assert.deepEqual(e.markalar.map((x) => [x.nom, x.soni, x.chokish_mm, x.chegara_oshdi]), [['M1', 1, null, null], ['M2', 1, null, null], ['M3', 0, null, null]], 'bitta o\'lchovda cho\'kish noma\'lum, 0 emas');
assert.equal((await yoz(U.geodezist, 'olchov', olchov(kun(-30), { M1: '99.9955', M2: '100.0112', M3: '100' }, { yuklama: '3 qavat' }))).ok, true);
e = await ol(U.geodezist); assert.deepEqual(e.markalar.map((x) => [x.chokish_mm, x.oxirgi_farq_mm, x.chegara_oshdi]), [[4.5, 4.5, false], [-1.2, -1.2, null], [null, null, null]], 'cho\'kish musbat, ko\'tarilish manfiy; chegarasiz - noma\'lum');
for (const [m, k] of [[olchov(kun(-30), { M1: '1' }), 'SANA_BAND'], [olchov(kun(1), { M1: '1' }), 'SANA_NOTOGRI'], [olchov(bugun, { M1: '' }), 'OLCHOV_KERAK'], [olchov(bugun, { M1: 'abc' }), 'SON'], [olchov(bugun, { M1: '1' }, { reper: '' }), 'REPER_KERAK'],
  [olchov(bugun, { M1: '1' }, { asbob_amal_gacha: '2026-02-01' }), 'ASBOB_MUDDATI_OTGAN'], [{ ...asos, sana: bugun, olchovlar: [{ marka_id: 999999, h: '1' }] }, 'MARKA_BEGONA'], [{ ...asos, sana: bugun, olchovlar: [{ marka_id: M.M1, h: '1' }, { marka_id: M.M1, h: '2' }] }, 'MARKA_BEGONA']])
  assert.deepEqual(await kod(yoz(U.geodezist, 'olchov', m)), [false, k], k);
for (const r of ['laborant', 'yurist', 'smetachi']) { U[r] = await odam(r); for (const a of ['markalar', 'olchov']) await assert.rejects(yoz(U[r], a, {}), RAD, `${r} ${a}`); }
for (const r of ['geodezist', 'pto']) assert.equal((await ol(U[r])).yozadi, true, r);
ok('sikllar: birinchisidan va oldingisidan farq, noma\'lumlar, rad sabablari');

// ── CHEGARA va OGOHLANTIRISH ──
assert.equal((await signal()).length, 0); const c3 = await yoz(U.geodezist, 'olchov', olchov(kun(-2), { M1: '99.9880', M2: '100.0050' })); assert.equal(c3.oshgan, 1);
e = await ol(U.pto); assert.deepEqual(e.markalar.map((x) => [x.chokish_mm, x.oxirgi_farq_mm, x.eng_kop_mm, x.chegara_oshdi, x.oldingi_sana]), [[12, 7.5, 12, true, kun(-30)], [5, 6.2, 5, null, kun(-30)], [null, null, null, null, null]]);
assert.deepEqual(e.markalar[0].qatorlar.map((x) => [x.sana, x.mm]), [[kun(-60), 0], [kun(-30), 4.5], [kun(-2), 12]]);
assert.deepEqual(await signal(), [{ title: 'Cho\'kish loyihadagi chegaradan oshdi: marka M1, 12.0 mm (chegara 10 mm)'.replace('12.0', '12'), state: 'open', severity: 'critical' }]);
// Oradan eski sikl kiritilsa hisob sana bo'yicha qayta quriladi.
const c0 = await yoz(U.geo2, 'olchov', olchov(kun(-90), { M1: '100.0010' })); e = await ol(U.geodezist); assert.deepEqual([e.markalar[0].birinchi_sana, e.markalar[0].chokish_mm], [kun(-90), 13]);
assert.deepEqual(await kod(yoz(U.geodezist, 'bekor', { yozuv_id: c0.id, sabab: 'xato sana' })), [false, 'BEGONA_YOZUV']); assert.deepEqual(await kod(yoz(U.geodezist, 'bekor', { yozuv_id: c3.id })), [false, 'SABAB_KERAK']);
assert.equal((await yoz(U.pto, 'bekor', { yozuv_id: c0.id, sabab: 'Boshqa reperdan' })).ok, true); assert.equal((await yoz(U.geodezist, 'bekor', { yozuv_id: c3.id, sabab: 'Xato o‘qildi' })).oshgan, 0);
assert.equal((await signal())[0].state, 'resolved', 'sabab yo\'qolsa ogohlantirish yopiladi'); assert.equal((await ol(U.geodezist)).sikllar.at(-1).bekor_sabab, 'Xato o‘qildi'); assert.equal((await ol(U.pto)).sikllar.length, 2);
assert.equal((await yoz(U.geodezist, 'markalar', { markalar: [{ id: M.M1, nom: 'M1', chegara_mm: '4', chegara_manba: 'KJ-3, 2-o‘zgarish' }] })).oshgan, 1); assert.equal((await signal())[0].state, 'open', 'chegara o\'zgarsa qayta baholanadi');
ok('loyihadagi chegara: ogohlantirish ochiladi, yopiladi, qayta ochiladi');

// ── YO'QOLGAN MARKA ──
assert.deepEqual(await kod(yoz(U.geodezist, 'marka_holat', { marka_id: M.M2, holat: 'bekor', sabab: 'xato' })), [false, 'MARKA_OLCHANGAN']); assert.deepEqual(await kod(yoz(U.geodezist, 'marka_holat', { marka_id: M.M2, holat: 'yoqolgan', sana: kun(-40), sabab: 'urilgan' })), [false, 'SANA_NOTOGRI']);
assert.equal((await yoz(U.geodezist, 'marka_holat', { marka_id: M.M2, holat: 'yoqolgan', sana: kun(-10), sabab: 'Kran urib ketgan' })).ok, true); assert.deepEqual(await kod(yoz(U.geodezist, 'olchov', olchov(bugun, { M2: '100' }))), [false, 'MARKA_YOQOLGAN']);
assert.equal((await yoz(U.geodezist, 'markalar', { markalar: [{ nom: 'M2' }] })).ok, true, 'o\'rniga xuddi shu nomda yangi marka'); e = await ol(U.geodezist);
assert.deepEqual(e.markalar.filter((x) => x.nom === 'M2').map((x) => [x.holat, x.soni]), [['yoqolgan', 2], ['faol', 0]], 'eski tarix aralashmaydi');
const y = await yoz(U.geodezist, 'markalar', { markalar: [{ nom: 'X' }] }); assert.equal(y.ok, true); const X = (await ol(U.geodezist)).markalar.at(-1).id; assert.equal((await yoz(U.geodezist, 'marka_holat', { marka_id: X, holat: 'bekor', sabab: 'ortiqcha' })).ok, true); assert.ok(!(await ol(U.geodezist)).markalar.some((x) => x.id === X));
ok('yo\'qolgan va xato marka');

await db.exec(mig(NOM, '.rollback')); assert.equal((await one(`select count(*)::int n from pg_class where relname in ('t2_aosr_ijro_marka', 't2_aosr_ijro_chokish')`)).n, 0); await db.exec(mig(NOM)); await db.close(); ok('rollback va qayta qo\'llash');
console.log(`geodezist-chokish-pglite: ${n} blok OK`);
process.exit(0);
