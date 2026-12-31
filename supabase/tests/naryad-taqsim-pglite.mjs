// BRIGADA ULUSHI (20270303205100): naryad pulining a'zolarga taqsimoti serverda. Hamma migratsiya yuklangan toza bazada, HAQIQIY rollar bilan, ikki tomonlama.
// PGLITE_DIR - paket papkasi; TQ_SNAP - (ixtiyoriy) 20270303205099 gacha tayyor baza nusxasi. Sintetik ma'lumot, hech qaysi bazaga ulanmaydi.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomUUID as uid } from 'node:crypto';
import { BOSHLANG_SQL, asosJadvallar, migratsiyalarniYurgiz } from './lib/quruvchi-bootstrap.mjs';

const runtime = process.env.PGLITE_DIR || 'C:/Temp/hr-pglite/node_modules/@electric-sql/pglite';
const { PGlite } = await import(pathToFileURL(resolve(runtime, 'dist/index.js')).href);
const mig = (t = '') => readFileSync(new URL(`../migrations/20270303205100_t2_naryad_taqsim_v1${t}.sql`, import.meta.url), 'utf8');
let db;
if (process.env.TQ_SNAP) db = new PGlite({ loadDataDir: new Blob([readFileSync(process.env.TQ_SNAP)]), extensions: { pg_trgm: (await import(pathToFileURL(resolve(runtime, 'dist/contrib/pg_trgm.js')).href)).pg_trgm } });
else { db = new PGlite(); await db.exec(BOSHLANG_SQL); await asosJadvallar(db, []); await migratsiyalarniYurgiz(db, { gacha: '20270303205099' }); }
await db.waitReady;
const q = async (s, p = []) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
const rpc = async (nom, args) => { const k = Object.keys(args); return (await one(`select public.${nom}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as r`, Object.values(args).map((x) => (x && typeof x === 'object' ? JSON.stringify(x) : x)))).r; };
const kod = (p) => p.then((r) => (r.ok ? 'ok' : r.code), (e) => (/PERMISSION_DENIED|42501|AUTHORIZATION|a'zo|AZO/i.test(String(e.message) + e.code) ? 'RUXSAT' : 'XATO ' + e.message));
let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };

const men = async () => (await one(`select pg_get_functiondef('public.t2_hr_men_v1(bigint,bigint,text)'::regprocedure) d`)).d; const ESKI = await men();
for (let i = 0; i < 2; i++) await db.exec(mig()); await db.exec(mig('.acceptance')); ok('migratsiya ikki marta + acceptance');

const kom = async (k) => (await one(`insert into t2_kompaniya(nom, toliq_nom, kod, faol) values ($1, $1, $1, true) returning id`, [k])).id;
const K = await kom('TQ1'), K2 = await kom('TQ2');
const odam = async (nom, rol, k = K) => { const u = (await one(`insert into t2_foydalanuvchi(login, ism, holat) values ($1, $1, 'faol') returning id`, ['tq_' + nom])).id;
  await q(`insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values ($1, $2, $3, 'faol')`, [u, k, rol]); return u; };
const U = {}; for (const r of ['boss', 'prorab', 'kadr', 'bugalter', 'brigadir', 'usta', 'ishchi', 'pto', 'kuzatuvchi']) U[r] = await odam(r, r);
const PB = await odam('prorab_b', 'prorab'), BEGONA = await odam('begona', 'boss', K2);
const L = (await one(`insert into t2_loyiha(kompaniya_id, nom) values ($1, 'Sinov') returning id`, [K])).id;
const obyekt = async (nom) => (await one(`insert into t2_obyekt(kompaniya_id, loyiha_id, nom, holat) values ($1, $2, $3, 'faol') returning id`, [K, L, nom])).id;
const A = await obyekt('A blok'), B = await obyekt('B blok');
await q(`insert into t2_obyekt_foydalanuvchi_ruxsat(obyekt_id, foydalanuvchi_id, ruxsat, holat) values ($1, $2, 'write', 'faol')`, [B, PB]);
const kadr = async (ism, u = null, k = K) => (await one(`insert into t2_kadr_mustaqil(kompaniya_id, ism_sharif, lavozim, holat, foydalanuvchi_id) values ($1, $2, 'ishchi', 'faol', $3) returning id`, [k, ism, u])).id;
const X1 = await kadr('Birinchi', U.ishchi), X2 = await kadr('Ikkinchi', U.usta), XB = await kadr('Brigadir', U.brigadir), BK = await kadr('Begona', null, K2);
const QA = (await one(`insert into t2_qator(obyekt_id, kompaniya_id, tur, kod, nom, birlik, hajm, tartib) values ($1, $2, 'bl', 'E1', 'Beton', 'm3', 10, 1) returning id`, [A, K])).id;
const nar = await rpc('t2_naryad_yoz_v1', { p_kompaniya_id: K, p_actor_id: U.prorab, p_operation_id: uid(), p_amal: 'yarat', p_naryad_id: null, p_kutilgan_versiya: null,
  p_yuk: { obyekt_id: A, usta_nom: 'Usta', davr_dan: '2026-12-01', davr_gacha: '2026-12-20', qatorlar: [{ qator_id: QA, hajm: 1, usta_narx: 1000 }] } }); assert.equal(nar.ok, true, JSON.stringify(nar));
const N = nar.id, Q = (a, b, c = 0) => [{ kadr_id: X1, ktu: 1.2, soat: 8, summa: a }, { kadr_id: X2, ktu: 0.8, soat: null, summa: b }, { kadr_id: XB, ktu: 0, soat: null, summa: c }];
const yoz = (u, x = {}, k = K) => rpc('t2_maydon_naryad_taqsim_v1', { p_actor_id: u, p_kompaniya_id: k, p_operation_id: uid(), p_naryad_id: N, p_kutilgan_versiya: 0, p_usul: 'ktu', p_asos: 'narx', p_jami: 1000, p_qatorlar: Q(600, 400), ...x });
const ol = (u, oy = null, k = K) => rpc('t2_hr_taqsim_ol_v1', { p_kompaniya_id: k, p_actor_id: u, p_oy: oy });

// ── Kim yozadi
for (const r of ['bugalter', 'brigadir', 'usta', 'ishchi', 'pto', 'kuzatuvchi']) assert.equal(await kod(yoz(U[r])), 'RUXSAT', r);
assert.equal(await kod(yoz(BEGONA)), 'RUXSAT'); assert.equal(await kod(yoz(BEGONA, {}, K2)), 'TOPILMADI'); assert.equal(await kod(yoz(PB)), 'OBYEKT_DOIRA');
const op = uid(), r1 = await yoz(U.prorab, { p_operation_id: op }); assert.deepEqual(r1, { ok: true, naryad_id: N, versiya: 1, oy: '2026-12' });
assert.deepEqual(await yoz(U.prorab, { p_operation_id: op }), { ...r1, takror: true }); assert.equal((await one('select versiya v from t2_maydon_naryad_taqsim where naryad_id = $1', [N])).v, 1);
ok('yozadi: prorab o\'z obyektida; begona obyekt, begona kompaniya, buxgalter, brigadir, usta, ishchi - rad; takror so\'rov ikkinchi marta yozmaydi');

// ── Son
for (const [x, k] of [[{ p_qatorlar: Q(600, 399.99) }, 'TAQSIM_YIGINDI'], [{ p_qatorlar: Q(1100, -100) }, 'TAQSIM_NOTOGRI'], [{ p_qatorlar: Q(600.005, 399.995) }, 'TAQSIM_NOTOGRI'], [{ p_jami: 9000000, p_qatorlar: Q(9000000, 0) }, 'NARYAD_PULI_BOSHQA'], [{ p_jami: 999.5, p_qatorlar: Q(600, 399.5) }, 'NARYAD_PULI_BOSHQA'], [{ p_asos: 'smeta' }, 'NARYAD_PULI_NOMALUM'], [{ p_jami: null }, 'TAQSIM_NOTOGRI'], [{ p_usul: 'boshqa' }, 'TAQSIM_NOTOGRI'],
  [{ p_qatorlar: [] }, 'TAQSIM_NOTOGRI'], [{ p_qatorlar: [{ kadr_id: X1, ktu: 1, summa: 500 }, { kadr_id: X1, ktu: 1, summa: 500 }] }, 'TAQSIM_NOTOGRI'], [{ p_qatorlar: [{ kadr_id: X1, ktu: 11, summa: 1000 }] }, 'TAQSIM_NOTOGRI'],
  [{ p_qatorlar: [{ kadr_id: X1, ktu: '1', summa: 1000 }] }, 'TAQSIM_NOTOGRI'], [{ p_qatorlar: [{ kadr_id: BK, ktu: 1, summa: 1000 }] }, 'KADR_TOPILMADI'], [{ p_naryad_id: 999999 }, 'TOPILMADI']]) assert.equal(await kod(yoz(U.prorab, { p_kutilgan_versiya: 1, ...x })), k, JSON.stringify(x));
assert.equal(await kod(yoz(U.kadr)), 'VERSION_CONFLICT'); assert.equal((await yoz(U.kadr, { p_kutilgan_versiya: 1, p_usul: 'teng', p_qatorlar: Q(500, 500) })).versiya, 2);
ok('yig\'indi naryad summasiga tiyinigacha teng bo\'lmasa, manfiy, takror yoki begona odam bo\'lsa - rad; ikki kishi bir vaqtda tuzatsa ikkinchisiga aytiladi');

// ── Summa naryaddan, odam obyektdan
{ const jurnal = async () => (await one('select versiya v from t2_maydon_naryad_taqsim where naryad_id = $1', [N])).v, puli = async (asos = 'narx') => { const r = await one('select jami::float8 j, satr from public._t2_naryad_puli_v1($1, $2)', [N, asos]); return [r.j, r.satr]; };
  assert.equal((await yoz(U.prorab, { p_operation_id: op, p_naryad_id: 999999 })).code, 'OPERATION_ID_ZIDDIYAT');
  assert.deepEqual([await puli(), await puli('smeta')], [[1000, 1], [null, 1]]);
  await q(`update t2_naryad_qator set usta_narx_birlik = 3000, koef = 4, smeta_mehnat_birlik = 700 where naryad_id = $1`, [N]); assert.deepEqual([await puli(), await puli('smeta')], [[750, 1], [700, 1]]);
  await q(`update t2_naryad set holat = 'bajarildi' where id = $1`, [N]); await q(`update t2_naryad_qator set bajarilgan_hajm = 0.5 where naryad_id = $1`, [N]); assert.equal((await puli())[0], 375); await q(`update t2_naryad_qator set qabul_hajm = 0.4 where naryad_id = $1`, [N]); assert.equal((await puli())[0], 300);
  assert.equal(await kod(yoz(U.prorab, { p_kutilgan_versiya: 2 })), 'NARYAD_PULI_BOSHQA');
  await q(`update t2_naryad_qator set usta_narx_birlik = null, koef = null, smeta_mehnat_birlik = null, bajarilgan_hajm = null, qabul_hajm = null where naryad_id = $1`, [N]); await q(`update t2_naryad set holat = 'berildi' where id = $1`, [N]);
  const bog = (k, o) => q(`insert into t2_kadr_bog(kadr_id, obyekt_id, holat) values ($1, $2, 'faol')`, [k, o]); const XX = await kadr('Boshqa obyekt'); await bog(XX, B);
  const y = { p_kutilgan_versiya: 2, p_qatorlar: [{ kadr_id: X1, ktu: 1, summa: 400 }, { kadr_id: XX, ktu: 1, summa: 600 }] };
  const rad = await yoz(U.boss, y); assert.deepEqual([rad.code, rad.odamlar], ['KADR_BEGONA_OBYEKT', ['Boshqa obyekt']]); assert.equal(await jurnal(), 2);
  assert.equal(await kod(yoz(U.boss, { ...y, p_kutilgan_versiya: 99, p_qatorlar: [{ kadr_id: X1, ktu: 1, summa: 1000 }, { kadr_id: XX, ktu: 0, summa: 0 }] })), 'VERSION_CONFLICT', '0 ulushli brigadir boshqa obyektda ham bo\'lishi mumkin');
  await q(`insert into t2_maydon_davomat(kompaniya_id, obyekt_id, kadr_id, sana, soat, kim) values ($1, $2, $3, '2026-12-05', 8, $4)`, [K, A, XX, U.prorab]); assert.equal(await kod(yoz(U.boss, { ...y, p_kutilgan_versiya: 99 })), 'VERSION_CONFLICT', 'shu obyektda ishlagan'); }
ok('summa bazada naryad satrlaridan topiladi (reja, bajarilgan, qabul; usta birligi; noma\'lum narx - rad): 1000 so\'mlik naryadga 9 000 000 yozilmaydi; boshqa obyekt odami ismi bilan rad');

// ── Kim nimani ko'radi
for (const r of ['boss', 'bugalter', 'kadr', 'prorab']) { const x = await ol(U[r]); assert.equal(x.hammasi, true, r); assert.deepEqual([x.taqsimlar[0].jami, x.taqsimlar[0].usul, x.taqsimlar[0].qatorlar.length], [1000, 'teng', 3], r); }
const oz = await ol(U.ishchi); assert.deepEqual(oz, { ok: true, hammasi: false, taqsimlar: [{ naryad_id: N, raqam: nar.raqam ?? oz.taqsimlar[0].raqam, oy: '2026-12', qabul: false, eskirgan: false, qatorlar: [{ kadr_id: X1, summa: 500 }] }] });
{ const x = (u, oy) => rpc('t2_hr_men_v1', { p_kompaniya_id: K, p_actor_id: u, p_oy: oy }), uch = async (h) => { await q('update t2_naryad set holat = $2 where id = $1', [N, h]); const r = await x(U.ishchi, '2026-12'); return [r.naryad_ulush, r.naryad_ulush_kutilmoqda, r.naryad_ulush_eskirgan, (await ol(U.bugalter)).taqsimlar[0]?.qabul]; };
  // Qabul qilinmagan naryad ulushi daromad emas: alohida «kutilmoqda» bo'lib turadi
  assert.deepEqual([await uch('berildi'), await uch('bajarildi'), await uch('bekor'), await uch('hisoblandi'), await uch('qabul')], [[null, 500, false, false], [null, 500, false, false], [null, null, false, undefined], [500, null, false, true], [500, null, false, true]]);
  assert.equal((await x(U.ishchi, '2026-12')).naryad_ulush, 500); assert.equal((await x(U.brigadir, '2026-12')).naryad_ulush, 0); assert.equal((await x(U.ishchi, '2026-11')).naryad_ulush, null); }
assert.deepEqual((await ol(U.brigadir)).taqsimlar[0].qatorlar, [{ kadr_id: XB, summa: 0 }]); assert.deepEqual((await ol(U.kuzatuvchi)).taqsimlar, []); assert.deepEqual((await ol(PB)).taqsimlar, []);
assert.deepEqual((await ol(U.boss, '2026-11')).taqsimlar, []); assert.equal((await ol(U.boss, '2026-13')).code, 'OY_NOTOGRI'); assert.equal(await kod(ol(BEGONA)), 'RUXSAT'); assert.deepEqual((await ol(BEGONA, null, K2)).taqsimlar, []);
ok('buxgalter va rahbar hammasini, ishchi, usta va brigadir faqat o\'z ulushini ko\'radi (umumiy summa, KTU va boshqalar yo\'q); boshqa obyekt prorabi va begona kompaniya ko\'rmaydi');

// ── Naryad keyin o'zgargan: ulush eskirgan, daromadga kirmaydi
{ const x = async (u) => { const r = await rpc('t2_hr_men_v1', { p_kompaniya_id: K, p_actor_id: u, p_oy: '2026-12' }); return [r.naryad_ulush, r.naryad_ulush_eskirgan]; }, belgi = async (u) => (await ol(u)).taqsimlar[0].eskirgan;
  assert.deepEqual([await x(U.ishchi), await belgi(U.ishchi), await belgi(U.bugalter)], [[500, false], false, false]);
  await q(`update t2_naryad_qator set hajm = 0.2 where naryad_id = $1`, [N]); assert.deepEqual([await x(U.ishchi), await x(U.brigadir), await belgi(U.ishchi), await belgi(U.bugalter)], [[null, true], [null, true], true, true]);
  await q(`update t2_naryad_qator set hajm = 1, usta_narx = null where naryad_id = $1`, [N]); assert.deepEqual([await x(U.ishchi), await belgi(U.boss)], [[null, true], true], 'narx noma\'lum bo\'lib qolsa ham eskirgan');
  await q(`update t2_naryad_qator set usta_narx = 200 where naryad_id = $1`, [N]); assert.equal((await yoz(U.kadr, { p_kutilgan_versiya: 2, p_jami: 200, p_qatorlar: Q(120, 80) })).versiya, 3); assert.deepEqual([await x(U.ishchi), await belgi(U.boss)], [[120, false], false], 'qayta saqlangach yana daromadda');
  await q(`update t2_naryad_qator set usta_narx = 1000 where naryad_id = $1`, [N]); assert.equal((await yoz(U.kadr, { p_kutilgan_versiya: 3, p_usul: 'teng', p_qatorlar: Q(500, 500) })).versiya, 4); await q('update t2_maydon_naryad_taqsim set versiya = 2 where naryad_id = $1', [N]); await q(`update t2_naryad set holat = 'berildi' where id = $1`, [N]); }
ok('naryad hajmi yoki narxi keyin o\'zgarsa ulush eskirgan deb belgilanadi va ishchining daromadiga kirmaydi; qayta saqlansa yana kiradi');

// ── O'ziga ulushni o'zi yozmaydi
{ const XP = await kadr('Prorab kadri', U.prorab), XBoss = await kadr('Boss kadri', U.boss); const y = (k, s = 1000) => ({ p_kutilgan_versiya: 2, p_qatorlar: [{ kadr_id: X1, ktu: 1, summa: 1000 - s }, { kadr_id: k, ktu: 1, summa: s }] });
  assert.equal(await kod(yoz(U.prorab, y(XP))), 'OZIGA_ULUSH'); assert.equal(await kod(yoz(U.prorab, y(XP, 0.01))), 'OZIGA_ULUSH'); assert.equal(await kod(yoz(U.boss, y(XBoss))), 'OZIGA_ULUSH', 'rahbar ham');
  assert.equal(await kod(yoz(U.prorab, { ...y(XP, 0), p_kutilgan_versiya: 99 })), 'VERSION_CONFLICT', 'nol ulush bilan turishi mumkin'); assert.equal((await yoz(U.kadr, y(XP, 400))).versiya, 3); await q('update t2_maydon_naryad_taqsim set versiya = 2 where naryad_id = $1', [N]);
  // Boshqa vakolatli odam yo'q (yakka kompaniya): o'zi yozadi. Obyektni ko'rmaydigan yoki bloklangan prorab hisobga olinmaydi.
  await q(`update t2_azolik set holat = 'bekor' where kompaniya_id = $1 and foydalanuvchi_id = any($2)`, [K, [U.prorab, U.kadr]]); assert.equal((await yoz(U.boss, y(XBoss))).versiya, 3);
  await q(`update t2_azolik set holat = 'faol' where kompaniya_id = $1`, [K]); await q('update t2_maydon_naryad_taqsim set versiya = 2 where naryad_id = $1', [N]); assert.equal(await kod(yoz(U.boss, y(XBoss))), 'OZIGA_ULUSH'); assert.equal(await kod(yoz(U.kadr, { p_kutilgan_versiya: 2, p_usul: 'teng', p_qatorlar: Q(500, 500) })), 'ok'); await q('update t2_maydon_naryad_taqsim set versiya = 2 where naryad_id = $1', [N]); }
ok('o\'z ulushini o\'zi yozmaydi (prorab ham, rahbar ham), boshqa vakolatli yozadi; yakka kompaniyada ish to\'xtamaydi');

// ── Tasdiqlangan oy muzlagan, bekor naryad
await q(`insert into t2_hr_oylik(kompaniya_id, kadr_id, oy, holat, tafsilot) values ($1, $2, '2026-12-01', 'tasdiqlangan', '{}')`, [K, X2]).catch(async () => {
  const ust = (await q(`select column_name c, data_type t from information_schema.columns where table_name = 't2_hr_oylik' and is_nullable = 'NO' and column_default is null and column_name not in ('id', 'kompaniya_id', 'kadr_id', 'oy', 'holat')`));
  await q(`insert into t2_hr_oylik(kompaniya_id, kadr_id, oy, holat${ust.map((x) => ', ' + x.c).join('')}) values ($1, $2, '2026-12-01', 'tasdiqlangan'${ust.map((x) => /json/.test(x.t) ? `, '{}'` : /numeric|int/.test(x.t) ? ', 0' : /time|date/.test(x.t) ? ', now()' : `, 'sinov'`).join('')})`, [K, X2]);
});
assert.equal(await kod(yoz(U.boss, { p_kutilgan_versiya: 2, p_qatorlar: [{ kadr_id: X1, ktu: 1, summa: 1000 }] })), 'OY_TASDIQLANGAN'); await q('delete from t2_hr_oylik where kadr_id = $1', [X2]);
await q(`update t2_naryad set holat = 'bekor' where id = $1`, [N]); assert.equal(await kod(yoz(U.boss, { p_kutilgan_versiya: 2 })), 'NARYAD_BEKOR'); assert.deepEqual((await ol(U.bugalter)).taqsimlar, []);
ok('oyligi tasdiqlangan odamning ulushi o\'zgarmaydi (uni ro\'yxatdan olib tashlash bilan ham); bekor naryad ulushi varaqaga kirmaydi');

// ── Rollback ma'lumotni saqlaydi
await db.exec(mig('.rollback')); assert.equal(await men(), ESKI); assert.equal((await one('select count(*)::int n from t2_maydon_naryad_taqsim')).n, 1); await db.exec(mig()); await db.exec(mig('.acceptance'));
await q('delete from t2_maydon_naryad_taqsim'); await db.exec(mig('.rollback')); assert.equal((await one(`select to_regclass('public.t2_maydon_naryad_taqsim') r`)).r, null); await db.exec(mig());
ok('rollback: yozuv bo\'lsa jadval qoladi, bo\'sh bo\'lsa o\'chadi; qayta qo\'llanadi');
await db.close();
console.log(`naryad-taqsim: ${n} guruh OK`);
