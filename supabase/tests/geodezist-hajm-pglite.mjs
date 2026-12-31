// SYOMKADAN HAJM (20270304120000): hisob formulalari, smeta birligi, faktga taklif va tasdiq zanjiri, huquqlar, rollback. Hamma migratsiya yuklangan toza
// bazada, HAQIQIY rollar va HAQIQIY fakt yozuvchisi bilan. PGLITE_DIR - paket papkasi; GEO_SNAP - (ixtiyoriy) tayyor baza nusxasi. Sintetik qatorlar.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import { BOSHLANG_SQL, asosJadvallar, migratsiyalarniYurgiz } from './lib/quruvchi-bootstrap.mjs';

const { PGlite } = await import(pathToFileURL(resolve(process.env.PGLITE_DIR || 'C:/Temp/hr-pglite/node_modules/@electric-sql/pglite', 'dist/index.js')).href);
const mig = (t = '') => readFileSync(new URL(`../migrations/20270304120000_t2_geodezist_hajm_v1${t}.sql`, import.meta.url), 'utf8');
let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };
let nusxa;
if (process.env.GEO_SNAP) nusxa = new Blob([readFileSync(process.env.GEO_SNAP)]);
else { const b = new PGlite(); await b.exec(BOSHLANG_SQL); await asosJadvallar(b, []); await migratsiyalarniYurgiz(b, { gacha: '20270304119999' }); nusxa = await b.dumpDataDir('none'); await b.close(); }
const db = new PGlite({ loadDataDir: nusxa }); await db.waitReady;
const q = async (s, p = []) => (await db.query(s, p)).rows; const one = async (s, p) => (await q(s, p))[0];
const J = (x) => (x && typeof x === 'object' ? JSON.stringify(x) : x);
const rpc = async (nom, args) => { const k = Object.keys(args); return (await one(`select public.${nom}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as r`, Object.values(args).map(J))).r; };
const RAD = /PERMISSION_DENIED|42501/;

await assert.rejects(rpc('t2_aosr_ijro_geodezist_hajm_v1', { p_actor_id: 1, p_kompaniya_id: 1, p_obyekt_id: 1 }), /does not exist/);
const qdef = async () => (await one(`select pg_get_functiondef('public.t2_usta_fakt_qaror_v1(bigint,bigint,bigint[],text,text,uuid)'::regprocedure) d`)).d; const qEski = await qdef();
await db.exec(mig()); await db.exec(mig());
for (const x of (await db.exec(mig('.acceptance')))[0].rows) assert.equal(x.ok, true, x.tekshiruv);
ok('migratsiya ikki marta, qabul tekshiruvi');

// ── HISOB: qo'lda tekshiriladigan shakllar ──
const hisob = async (u, p) => (await one('select public._t2_aosr_ijro_hajm_hisob_v1($1, $2) r', [u, JSON.stringify(p)])).r;
const setka = (a, b, qatorlar) => ({ a, b, ustun: qatorlar[0].length, qator: qatorlar.length, tugunlar: qatorlar.flat().map((h) => (h === 'x' ? { tashqi: true } : { z1: '100', z2: String(100 + h) })) });
const uch = async (h, a = 6, b = 10) => { const r = await hisob('setka', setka(a, b, [[h[0], h[1]], [h[2], 'x']])); return [r.kesish, r.tokish, r.maydon, r.katak, r.uchburchak]; };
let r = await hisob('setka', setka(10, 20, [[-1, -1, -1], [-1, -1, -1]])); assert.deepEqual([r.kesish, r.tokish, r.maydon, r.katak], [400, 0, 400, 2], 'tekis kotlovan: 20x20x1');
r = await hisob('setka', setka(10, 10, [[-1, 1], [-1, 1]])); assert.deepEqual([r.kesish, r.tokish], [25, 25], 'nol chizig\'i o\'rtadan: 5x10x0,5 ikki tomonda');
r = await hisob('setka', setka(10, 10, [[2, 2], [2, 2]])); assert.equal(r.tokish, 200);
r = await hisob('setka', setka(10, 10, [[0, 0], [0, 0]])); assert.deepEqual([r.kesish, r.tokish, r.maydon], [0, 0, 100], 'o\'zgarmagan yer - haqiqiy 0');
assert.deepEqual(await uch([3, 3, 3]), [0, 90, 30, 0, 1], 'uchburchak prizma: 30 m2 x 3 m');
assert.deepEqual(await uch([3, -3, -3]), [Number((30 / 3 * 27 / 36 + 30).toFixed(3)), 7.5, 30, 0, 1], 'nol chizig\'i kesgan uchburchak: ayirma -30');
assert.deepEqual(await uch([-3, 3, 3]), [7.5, 37.5, 30, 0, 1]); assert.deepEqual(await uch([3, -3, 0]), [15, 15, 30, 0, 1]);
r = await hisob('setka', setka(10, 10, [[1, 1, 'x'], [1, 1, 'x'], ['x', 'x', 'x']])); assert.deepEqual([r.tokish, r.katak, r.uchburchak, r.maydon], [100, 1, 0, 100], 'uchastkadan tashqari kataklar kirmaydi');
const kes = (pk, nuqtalar) => ({ pk, nuqtalar: nuqtalar.map(([o, z1, z2]) => ({ o, z1, z2 })) });
r = await hisob('kesim', { kesimlar: [kes('0', [['-2', '10', '8'], ['2', '10', '8']]), kes('50', [['-2', '10', '8'], ['2', '10', '8']])] });
assert.deepEqual([r.kesish, r.tokish, r.uzunlik, r.kesim], [400, 0, 50, 2], 'transheya 4x2x50');
r = await hisob('kesim', { kesimlar: [kes('0', [['0', '10', '11'], ['4', '10', '9']]), { pk: '10', f_kesish: '3', f_tokish: '0' }] });
assert.deepEqual([r.kesish, r.tokish, r.kesimlar[0].f_kesish, r.kesimlar[0].f_tokish], [20, 5, 1, 1], 'kesimda nol nuqtasi va tayyor yuza');
r = await hisob('qatlam', { uzunlik: '100', eni: '7,5', loyiha_mm: '200', nuqtalar: [{ z1: '10', z2: '10.19' }, { h_mm: '210' }] });
assert.deepEqual([r.tokish, r.maydon, r.ortacha_mm, r.min_mm, r.max_mm, r.loyiha_mm, r.kesish], [150, 750, 200, 190, 210, 200, null]);
r = await hisob('dastur', { dastur: 'Boshqa dastur', kesish: '1234,5' }); assert.deepEqual([r.kesish, r.tokish, r.maydon], [1234.5, null, null], 'yozilmagan tomon noma\'lum, 0 emas');
for (const [u, p, kod] of [['setka', { ...setka(10, 10, [[1, 1], [1, 1]]), tugunlar: [{ z1: '1', z2: '2' }, { z1: '1' }, { z1: '1', z2: '2' }, { z1: '1', z2: '2' }] }, 'OTMETKA'], ['setka', { ...setka(10, 10, [[1, 1], [1, 1]]), ustun: 3 }, 'SHAKL'],
  ['setka', setka(0, 10, [[1, 1], [1, 1]]), 'SHAKL'], ['setka', setka(10, 10, [['x', 'x'], ['x', 1]]), 'SHAKL'], ['kesim', { kesimlar: [kes('5', [['0', '1', '1'], ['1', '1', '1']]), kes('5', [['0', '1', '1'], ['1', '1', '1']])] }, 'SHAKL'],
  ['kesim', { kesimlar: [{ pk: '0', f_kesish: '1' }, { pk: '1', f_kesish: '1', f_tokish: '0' }] }, 'OTMETKA'], ['qatlam', { maydon: '10', nuqtalar: [{ z1: '2', z2: '1' }] }, 'QALINLIK'], ['qatlam', { maydon: '10', nuqtalar: [{ h_mm: 'abc' }] }, 'SON'],
  ['dastur', { dastur: 'Boshqa' }, 'SHAKL'], ['boshqa', {}, 'USUL']]) await assert.rejects(hisob(u, p), (e) => e.message === kod, `${u}: ${kod}`);
ok('hisob: kvadratlar, uchburchak, kesim, qatlam, dastur; noma\'lum otmetka rad');

// ── EKRAN = SERVER ── Bitta namuna faylini ikki tomon ham tekshiradi: bu yerda server, geodezist-hajm.test.ts da ekran hisobi. GEO_NAMUNA=yoz - namunani qayta yaratish.
const namunaFayl = new URL('../../frontend/src/lib/quruvchi/geodezist-hajm.namuna.json', import.meta.url);
if (process.env.GEO_NAMUNA === 'yoz') {
  let urug = 7; const tas = (a, b, k = 3) => { urug = (urug * 48271) % 2147483647; return Number((a + (urug / 2147483647) * (b - a)).toFixed(k)); }; const kor = [];
  for (let i = 0; i < 24; i++) { const ustun = 2 + (i % 4), qator = 2 + (i % 3); const tugunlar = Array.from({ length: ustun * qator }, (_, m) => (m > 1 && tas(0, 1) < 0.18 ? { tashqi: true } : { z1: String(tas(98, 102)), z2: String(i % 5 === 0 ? tas(95, 98) : tas(98, 102)) })); kor.push(['setka', { a: String(tas(5, 25, 1)), b: String(tas(5, 25, 1)), ustun, qator, tugunlar }]); }
  for (let i = 0; i < 12; i++) { let pk = 0; kor.push(['kesim', { kesimlar: Array.from({ length: 2 + (i % 4) }, () => { pk += tas(5, 60, 2); let o = -5; return i % 4 === 3 ? { pk: String(pk.toFixed(2)), f_kesish: String(tas(0, 9)), f_tokish: String(tas(0, 9)) } : { pk: String(pk.toFixed(2)), nuqtalar: Array.from({ length: 2 + (i % 5) }, () => { o += tas(0.5, 3, 2); return { o: String(o.toFixed(2)), z1: String(tas(98, 101)), z2: String(tas(98, 101)) }; }) }; }) }]); }
  for (let i = 0; i < 12; i++) kor.push(['qatlam', { ...(i % 2 ? { maydon: String(tas(50, 5000, 2)) } : { uzunlik: String(tas(10, 900, 2)), eni: String(tas(3, 15, 2)) }), nuqtalar: Array.from({ length: 1 + (i % 6) }, (_, j) => (j % 2 ? { h_mm: String(tas(120, 260, 1)) } : { z1: '100', z2: String((100 + tas(0.12, 0.26)).toFixed(3)) })) }]);
  const chiq = []; for (const [usul, kiritma] of kor) { let j; try { j = await hisob(usul, kiritma); } catch (e) { j = { xato: e.message }; } chiq.push({ usul, kiritma, server: { kesish: j.kesish ?? null, tokish: j.tokish ?? null, maydon: j.maydon ?? null, ortacha_mm: j.ortacha_mm ?? null, xato: j.xato ?? null } }); }
  writeFileSync(namunaFayl, `[\n${chiq.map((x) => JSON.stringify(x)).join(',\n')}\n]\n`);
}
const namuna = JSON.parse(readFileSync(namunaFayl, 'utf8')); assert.ok(namuna.length >= 40);
for (const [i, x] of namuna.entries()) { let j; try { j = await hisob(x.usul, x.kiritma); } catch (e) { j = { xato: e.message }; } assert.deepEqual({ kesish: j.kesish ?? null, tokish: j.tokish ?? null, maydon: j.maydon ?? null, ortacha_mm: j.ortacha_mm ?? null, xato: j.xato ?? null }, x.server, `namuna ${i}`); }
ok(`ekran bilan bitta namuna: ${namuna.length} ta hisob`);

const birlik = async (b) => (await one('select public._t2_aosr_ijro_birlik_v1($1) r', [b])).r;
for (const [b, a, k] of [['м3', 'm3', 1], ['1000М3 ГРУНТА', 'm3', 1000], ['100 М3', 'm3', 100], ['1 000 м³', 'm3', 1000], ['M3', 'm3', 1], ['М2', 'm2', 1], ['1000 м² покрытия', 'm2', 1000], ['Т', 't', 1], ['100 т', 't', 100], ['тонна', 't', 1]]) assert.deepEqual(await birlik(b), { asos: a, koef: k }, b);
for (const b of ['шт', 'М', '100 М', 'Т·КМ', 'ТКМ', 'МЕС', '3 М3', 'КГ', '', null, 'маш-ч', 'Т-КМ', 'М30']) assert.equal(await birlik(b), null, String(b));
ok('smeta birligi: ko\'paytma va begona birliklar');

// ── ODAMLAR ──
await db.exec(`do $$ begin if to_regclass('public.t2_aosr_coverage') is null then create table public.sinov_qamrov(qator_id bigint, obyekt_id bigint, nom text, kod text, birlik text, kat text, fakt_hajm numeric, yashirin boolean, akt_bor boolean);
  create view public.t2_aosr_coverage as select * from public.sinov_qamrov; end if; end $$`);
const kompaniya = async (k) => (await one(`insert into t2_kompaniya(nom, toliq_nom, kod, faol) values ($1, $1, $1, true) returning id`, [k])).id;
const K = await kompaniya('GH1'), K2 = await kompaniya('GH2');
const odam = async (rol, k = K, nom = rol) => { const u = (await one(`insert into t2_foydalanuvchi(login, ism, holat) values ($1, $2, 'faol') returning id`, [`gh_${nom}_${k}`, `Sinov ${nom}`])).id;
  await q(`insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values ($1, $2, $3, 'faol')`, [u, k, rol]); return u; };
const U = {}; for (const x of ['geodezist', 'pto', 'prorab', 'usta', 'kuzatuvchi', 'boss']) U[x] = await odam(x); U.geo2 = await odam('geodezist', K, 'geo2');
const L = (await one(`insert into t2_loyiha(kompaniya_id, nom) values ($1, 'Sinov') returning id`, [K])).id;
const obyekt = async (nom, k = K, l = L) => (await one(`insert into t2_obyekt(kompaniya_id, loyiha_id, nom, holat) values ($1, $2, $3, 'faol') returning id`, [k, l, nom])).id;
const O1 = await obyekt('A'), O2 = await obyekt('B');
for (const u of [U.geodezist, U.geo2, U.prorab, U.usta]) await q(`insert into t2_obyekt_foydalanuvchi_ruxsat(obyekt_id, foydalanuvchi_id, ruxsat, holat) values ($1, $2, 'write', 'faol')`, [O1, u]);
const RZ = (await one(`insert into t2_qator(obyekt_id, kompaniya_id, tur, nom) values ($1, $2, 'rz', 'Yer ishlari') returning id`, [O1, K])).id;
const V = (await one(`insert into t2_smeta_versiya(kompaniya_id, obyekt_id, nom, tur, actor_id, operation_id) values ($1, $2, 'Yangi', 'korrektirovka', $3, gen_random_uuid()) returning id`, [K, O1, U.pto])).id;
const qator = async (nom, birlik, o = O1, x = {}) => (await one(`insert into t2_qator(obyekt_id, kompaniya_id, tur, kod, nom, birlik, hajm, narx, ota_id, versiya_holat, almashtirgan_versiya_id) values ($1, $2, $3, 'E1', $4, $5, 2, 777123, $6, $7, $8) returning id`,
  [o, K, x.tur ?? 'bl', nom, birlik, o === O1 ? RZ : null, x.v ?? 'faol', x.v ? V : null])).id;
const Q = { qaz: await qator('Razrabotka grunta', '1000М3'), qol: await qator('Qo‘lda qazish', '100 М3'), yol: await qator('Asos', '1000 М2'), tn: await qator('Tashish', 'Т'), dona: await qator('Eshik', 'шт'), eski: await qator('Eski', 'М3', O1, { v: 'almashtirilgan' }), mat: await qator('Qum', 'М3', O1, { tur: 'mat' }), begona: await qator('B', 'М3', O2) };
const bugun = (await one(`select ((now() at time zone 'Asia/Tashkent')::date)::text d`)).d;
const kun = (d) => new Date(Date.parse(bugun + 'T00:00:00Z') + d * 864e5).toISOString().slice(0, 10);
const asbob = { asbob_nom: 'Nivelir', asbob_raqam: '7', asbob_tekshiruv_sana: '2026-01-10', asbob_amal_gacha: '2099-01-10', bajardi_fio: 'Sinov Geodezist' };
const kub = (h, a = '10') => setka(a, '10', [[h, h], [h, h]]);   // a x 10 m
let raqam = 0;
const yoz = (u, p = {}, m = {}) => rpc('t2_aosr_ijro_hajm_yoz_v1', { p_actor_id: u, p_kompaniya_id: p.k ?? K, p_obyekt_id: p.o ?? O1, p_document_id: p.d ?? null, p_malumot: { raqam: `S-${++raqam}`, joy: 'Kotlovan', usul: 'setka', sana: kun(-1), kiritma: kub(-1, '50'), ...asbob, ...m }, p_operation_id: p.op ?? randomUUID() });
const holat = (u, id, amal, m = {}, op = randomUUID()) => rpc('t2_aosr_ijro_hajm_holat_v1', { p_actor_id: u, p_kompaniya_id: K, p_hajm_id: id, p_amal: amal, p_malumot: m, p_operation_id: op });
const ol = (u, o = O1, id = null) => rpc('t2_aosr_ijro_geodezist_hajm_v1', { p_actor_id: u, p_kompaniya_id: K, p_obyekt_id: o, p_yozuv_id: id });
const qaror = (u, ids, x = 'tasdiqlangan', izoh = null) => rpc('t2_usta_fakt_qaror_v1', { p_actor_id: u, p_kompaniya_id: K, p_qoralama_ids: `{${ids.join(',')}}`, p_qaror: x, p_izoh: izoh, p_operation_id: randomUUID() });
const navbat = () => q(`select id, qator_id, hajm::float8 hajm, izoh, holat, sana::text sana, yozgan_actor_id::int kim from t2_usta_fakt_qoralama order by id`);
const fakt = async (id) => Number((await one('select fakt_hajm from t2_qator_holat where id = $1', [id])).fakt_hajm);
const kod = async (x) => { const y = await x; return [y.ok, y.code]; };

// ── YOZISH ──
const op1 = randomUUID(); const h1 = await yoz(U.geodezist, { op: op1 }, { raqam: 'H-1' });
assert.deepEqual([h1.ok, h1.hisob.kesish], [true, 500]); const h1t = await yoz(U.geodezist, { op: op1 }, { raqam: 'H-1' }); assert.deepEqual([h1t.id, h1t.qayta], [h1.id, true]);
assert.deepEqual(await kod(yoz(U.geodezist, {}, { raqam: 'H-1' })), [false, 'RAQAM_BAND']);
for (const [m, k] of [[{ sana: kun(1) }, 'SANA_NOTOGRI'], [{ oldingi_sana: kun(-1) }, 'SANA_NOTOGRI'], [{ asbob_amal_gacha: '2026-02-01' }, 'ASBOB_MUDDATI_OTGAN'], [{ asbob_amal_gacha: '' }, 'QIYOSLASH_KERAK'], [{ joy: '' }, 'JOY_KERAK'],
  [{ usul: 'dastur', kiritma: { dastur: 'Boshqa', kesish: '1' } }, 'FAYL_KERAK'], [{ usul: 'x' }, 'USUL'], [{ sirt_1: 'x' }, 'FORMAT'], [{ sana: 'kecha' }, 'FORMAT']]) assert.deepEqual(await kod(yoz(U.geodezist, {}, m)), [false, k], k);
const yarim = await yoz(U.geodezist, {}, { kiritma: { ...kub(-1), tugunlar: [{ z1: '1', z2: '1' }, { z1: '1', z2: '1' }, { z1: '1', z2: '' }, { z1: '1', z2: '1' }] } });
assert.deepEqual([yarim.ok, yarim.code, yarim.joy], [false, 'HISOB_OTMETKA', '3'], 'qaysi nuqta to\'liq emasligi aytiladi');
assert.deepEqual(await kod(yoz(U.geodezist, { o: O2 })), [false, 'OBYEKT_DOIRA']); await assert.rejects(yoz(U.usta), RAD); await assert.rejects(yoz(U.kuzatuvchi), RAD); await assert.rejects(yoz(U.geodezist, { k: K2 }), /42501|a'zo|azosi/);
ok('yozish: hisob serverda, takror yuborish, rad sabablari, begona obyekt va rol');
{ // document.write ning o'zi yozishga yetmaydi; o'qiydi. AOSR sohasidagilar yozadi.
  for (const r of ['laborant', 'yurist', 'ekspert', 'loyihachi', 'smetachi', 'mehnat_muhofaza']) {
    U[r] = await odam(r); await assert.rejects(yoz(U[r]), RAD, r); for (const a of ['bogla', 'taklif', 'bekor']) await assert.rejects(holat(U[r], h1.id, a, { sabab: 'Sinov sababi' }), RAD, `${r} ${a}`);
    assert.equal((await q('select count(*)::int c from t2_aosr_ijro_hajm where actor_id = $1', [U[r]]))[0].c, 0);
    const o = await ol(U[r]).catch((e) => ({ xato: e.message })); if (!o.xato) assert.equal(o.yozadi, false, r);
  }
  for (const r of ['geodezist', 'pto', 'prorab', 'boss']) assert.equal((await ol(U[r])).yozadi, true, r);
}
ok('hajmni laborant, yurist, ekspert, loyihachi, smetachi, mehnat muhofazasi yozmaydi');

// ── O'QISH ──
const e = await ol(U.geodezist); assert.deepEqual(e.ishlar.map((x) => Number(x.qator_id)), [Q.qaz, Q.qol, Q.yol, Q.tn].map(Number), 'faqat faol ishlar, hajm birligi bilan');
assert.deepEqual([e.ishlar[0].asos, e.ishlar[0].koef, e.ishlar[0].bolim, Number(e.ishlar[0].smeta_hajm)], ['m3', 1000, 'Yer ishlari', 2]); assert.ok(!JSON.stringify(e).includes('777123'));
assert.deepEqual(e.yozuvlar.map((x) => [x.id, x.kesish, x.meniki, x.kiritma]), [[h1.id, 500, true, undefined]]); assert.equal((await ol(U.geodezist, O1, h1.id)).kiritma.tugunlar.length, 4);
assert.deepEqual(await kod(ol(U.geodezist, O2)), [false, 'OBYEKT_DOIRA']); await assert.rejects(ol(U.usta), RAD); assert.equal((await ol(U.pto)).ok, true);
ok('o\'qish: ishlar narxsiz, kiritma faqat so\'ralganda');

// ── TAKLIF: fakt o'z-o'zidan yozilmaydi ──
const t1 = await holat(U.geodezist, h1.id, 'taklif', { qator_id: Q.qaz, olchov: 'kesish' });
assert.deepEqual([t1.ok, t1.olchov_hajm, t1.fakt_hajm, t1.taklif_hajm], [true, 0.5, 0, 0.5], '500 m3 = 0,5 x 1000 m3');
assert.equal(await fakt(Q.qaz), 0, 'tasdiqsiz fakt yo\'q'); let nv = await navbat(); assert.deepEqual([nv.length, nv[0].hajm, nv[0].holat, nv[0].sana, nv[0].kim], [1, 0.5, 'qoralama', kun(-1), U.geodezist]); assert.match(nv[0].izoh, /Syomka № H-1, Kotlovan: qazilgan 500 m3/);
assert.deepEqual(await kod(holat(U.geodezist, h1.id, 'taklif', { qator_id: Q.qaz, olchov: 'kesish' })), [false, 'TAKLIF_BOR']);
await assert.rejects(qaror(U.geodezist, [nv[0].id]), RAD, 'geodezist o\'zi tasdiqlay olmaydi');
assert.equal((await qaror(U.prorab, [nv[0].id])).ok, true); assert.equal(await fakt(Q.qaz), 0.5, 'prorab tasdiqlagach fakt');
assert.equal((await ol(U.geodezist)).yozuvlar[0].boglar[0].holat, 'tasdiqlangan'); assert.deepEqual(await kod(holat(U.geodezist, h1.id, 'bekor', { sabab: 'xato' })), [false, 'FAKTGA_OTGAN']);
assert.equal((await one(`select public._t2_aosr_ijro_fakt_oraliq_v1($1, null, $2::date)::float8 f`, [Q.qaz, bugun])).f, await fakt(Q.qaz), 'oraliq fakt yagona fakt bilan teng');
ok('taklif: navbatga tushadi, faqat fakt huquqi bor odam tasdiqlaydi');

// ── IKKI MARTA HISOBLANMAYDI ──
const jami = await yoz(U.geodezist, {}, { sana: bugun, kiritma: kub(-2, '40') });  // boshidan beri 800 m3, 500 tasi faktda
const t2 = await holat(U.geodezist, jami.id, 'taklif', { qator_id: Q.qaz, olchov: 'kesish' }); assert.deepEqual([t2.olchov_hajm, t2.fakt_hajm, t2.taklif_hajm], [0.8, 0.5, 0.3]);
nv = await navbat(); assert.match(nv.at(-1).izoh, /jami 0.8, shu davrda faktda 0.5 bor edi/);
const h3 = await yoz(U.geodezist, {}, { sana: bugun, kiritma: kub(-1, '90') }); assert.deepEqual(await kod(holat(U.geodezist, h3.id, 'taklif', { qator_id: Q.qaz, olchov: 'kesish' })), [false, 'KUTAYOTGAN_BOR']);
assert.equal((await qaror(U.prorab, [nv.at(-1).id], 'rad', 'Qayta o‘lchang')).ok, true); assert.equal((await ol(U.geodezist)).yozuvlar.find((x) => x.id === jami.id).boglar[0].qaror_izoh, 'Qayta o‘lchang', 'rad sababi geodezistga ko\'rinadi');
const davr = await yoz(U.geodezist, {}, { sana: bugun, oldingi_sana: kun(-1), kiritma: kub(-1, '30') }); const t3 = await holat(U.geodezist, davr.id, 'taklif', { qator_id: Q.qaz, olchov: 'kesish' });
assert.deepEqual([t3.fakt_hajm, t3.taklif_hajm], [0, 0.3], 'oldingi syomkadan keyingi davr: eski fakt ayirilmaydi'); await qaror(U.prorab, [(await navbat()).at(-1).id]); assert.equal(await fakt(Q.qaz), 0.8);
// Taklif kutib turganda prorab o'zi yozib qo'ysa yoki usta hajmini birga tasdiqlasa - to'xtaydi.
const ustaT = (h) => rpc('t2_usta_fakt_qoralama_v1', { p_actor_id: U.usta, p_kompaniya_id: K, p_obyekt_id: O1, p_sana: bugun, p_qatorlar: [{ qator_id: Number(Q.qol), hajm: h }], p_izoh: null, p_foto_hujjat_id: null, p_operation_id: randomUUID() });
const qh = await yoz(U.geodezist, {}, { sana: bugun, kiritma: kub(-1, '20') }); assert.equal((await holat(U.geodezist, qh.id, 'taklif', { qator_id: Q.qol, olchov: 'kesish' })).taklif_hajm, 2); const sid = (await navbat()).at(-1).id;
assert.equal((await ustaT(0.5)).ok, true); const uid = (await navbat()).at(-1).id; assert.deepEqual(await kod(qaror(U.prorab, [sid, uid])), [false, 'SYOMKA_ESKIRGAN']); assert.equal(await fakt(Q.qol), 0);
assert.equal((await qaror(U.prorab, [uid])).ok, true); assert.deepEqual(await kod(qaror(U.prorab, [sid])), [false, 'SYOMKA_ESKIRGAN'], 'fakt o\'zgargan'); assert.equal((await qaror(U.prorab, [sid], 'rad', 'Usta yozgan')).ok, true);
assert.equal((await holat(U.geodezist, qh.id, 'taklif', { qator_id: Q.qol, olchov: 'kesish' })).taklif_hajm, 1.5); await qaror(U.prorab, [(await navbat()).at(-1).id]); assert.equal(await fakt(Q.qol), 2);
const kam = await yoz(U.geodezist, {}, { sana: bugun, kiritma: kub(-1, '70') }); const t4 = await holat(U.geodezist, kam.id, 'taklif', { qator_id: Q.qaz, olchov: 'kesish' });
assert.deepEqual([t4.ok, t4.code, t4.taklif_hajm, t4.olchov_hajm, t4.fakt_hajm], [true, 'FAKT_KOP', undefined, 0.7, 0.8], 'faktda ko\'p: taklif yo\'q, farq ko\'rinadi'); const son = (await navbat()).length;
assert.equal((await ol(U.geodezist)).yozuvlar.find((x) => x.id === kam.id).boglar[0].taklif_hajm, null);
ok('shu davrdagi fakt ayiriladi, kutayotgani bo\'lsa to\'xtaydi, ortiq fakt manfiy taklif bermaydi');

// ── BIRLIK, QISM, REJA, BOG'LASH ──
const xil = await yoz(U.geodezist, {}, { usul: 'qatlam', sana: bugun, kiritma: { maydon: '2500', nuqtalar: [{ h_mm: '200' }] } });
for (const [m, k] of [[{ qator_id: Q.yol, olchov: 'tokish' }, 'BIRLIK_MOS_EMAS'], [{ qator_id: Q.dona, olchov: 'tokish' }, 'BIRLIK_MOS_EMAS'], [{ qator_id: Q.qol, olchov: 'kesish' }, 'OLCHOV_YOQ'], [{ qator_id: Q.qol, olchov: 'tokish', qism: '501' }, 'QISM_KOP'],
  [{ qator_id: Q.tn, olchov: 'tokish' }, 'ZICHLIK_KERAK'], [{ qator_id: Q.tn, olchov: 'tokish', zichlik: '1.9' }, 'ZICHLIK_KERAK'], [{ qator_id: Q.eski, olchov: 'tokish' }, 'QATOR_BEGONA'], [{ qator_id: Q.begona, olchov: 'tokish' }, 'QATOR_BEGONA'], [{ qator_id: Q.mat, olchov: 'tokish' }, 'QATOR_BEGONA']])
  assert.deepEqual(await kod(holat(U.geodezist, xil.id, 'taklif', m)), [false, k], k);
assert.equal((await navbat()).length, son, 'rad etilgan urinish navbatga yozmaydi');
assert.equal((await holat(U.geodezist, xil.id, 'taklif', { qator_id: Q.yol, olchov: 'maydon' })).taklif_hajm, 2.5); assert.equal((await holat(U.geodezist, xil.id, 'taklif', { qator_id: Q.tn, olchov: 'tokish', zichlik: '1,9', zichlik_manba: 'Lab protokoli 12' })).taklif_hajm, 950);
assert.equal((await holat(U.geodezist, xil.id, 'taklif', { qator_id: Q.qol, olchov: 'tokish', qism: '320' })).taklif_hajm, 1.2);
const reja = await yoz(U.geodezist, {}, { sana: bugun, sirt_2: 'loyiha' }); assert.deepEqual(await kod(holat(U.geodezist, reja.id, 'taklif', { qator_id: Q.qaz, olchov: 'kesish' })), [false, 'LOYIHA_SIRTI']);
const son2 = (await navbat()).length; assert.deepEqual([(await holat(U.geodezist, reja.id, 'bogla', { qator_id: Q.qaz, olchov: 'kesish' })).olchov_hajm, (await navbat()).length], [0.5, son2], 'bog\'lash faqat solishtiradi');
ok('birlik, qism, zichlik manbasi, loyiha sirti');

// ── BEKOR va begona ──
assert.deepEqual(await kod(holat(U.geo2, xil.id, 'bekor', { sabab: 'boshqa' })), [false, 'BEGONA_YOZUV']); assert.deepEqual(await kod(holat(U.geodezist, xil.id, 'bekor', {})), [false, 'SABAB_KERAK']);
const opB = randomUUID(); assert.equal((await holat(U.geodezist, xil.id, 'bekor', { sabab: 'Noto‘g‘ri reper' }, opB)).ok, true); assert.equal((await holat(U.geodezist, xil.id, 'bekor', { sabab: 'Noto‘g‘ri reper' }, opB)).qayta, true);
assert.deepEqual((await navbat()).slice(-3).map((x) => x.holat), ['rad', 'rad', 'rad'], 'kutayotgan takliflar ham olinadi'); assert.deepEqual(await kod(holat(U.geodezist, xil.id, 'taklif', { qator_id: Q.yol, olchov: 'maydon' })), [false, 'TOPILMADI']);
assert.equal((await ol(U.pto)).yozuvlar.some((x) => x.id === xil.id), false); assert.equal((await ol(U.geodezist)).yozuvlar.find((x) => x.id === xil.id).bekor_sabab, 'Noto‘g‘ri reper');
await assert.rejects(holat(U.usta, h1.id, 'taklif', { qator_id: Q.qaz, olchov: 'kesish' }), RAD); assert.equal((await holat(U.pto, reja.id, 'bekor', { sabab: 'PTO bekor' })).ok, true);
ok('bekor: kutayotgan taklif ham olinadi, geodezist faqat o\'zinikini');

const f0 = await fakt(Q.qaz); await db.exec(mig('.rollback')); assert.equal(await qdef(), qEski, 'qaror tanasi belgima-belgi avvalgisi'); assert.equal(await fakt(Q.qaz), f0, 'faktga o\'tgani qoladi'); assert.equal((await one(`select count(*)::int n from pg_class where relname like 't2_aosr_ijro_hajm%'`)).n, 0);
await db.exec(mig()); await db.close(); ok('rollback va qayta qo\'llash');
console.log(`geodezist-hajm-pglite: ${n} blok OK`);
process.exit(0);
