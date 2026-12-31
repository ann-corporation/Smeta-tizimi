// NARYAD QABULIDAN OLDIN IKKI IMZO (20270303205400). Hamma migratsiya yuklangan toza bazada, HAQIQIY rollar bilan, ikki tomonlama (o'tishi shart / rad etilishi shart).
// PGLITE_DIR - paket papkasi; NQ_SNAP - (ixtiyoriy) 20270303205399 gacha tayyor baza nusxasi. Sintetik ma'lumot, hech qaysi bazaga ulanmaydi.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomUUID as uid } from 'node:crypto';
import { BOSHLANG_SQL, asosJadvallar, migratsiyalarniYurgiz } from './lib/quruvchi-bootstrap.mjs';

const runtime = process.env.PGLITE_DIR || 'C:/Temp/hr-pglite/node_modules/@electric-sql/pglite';
const { PGlite } = await import(pathToFileURL(resolve(runtime, 'dist/index.js')).href);
const mig = (t = '') => readFileSync(new URL(`../migrations/20270303205400_t2_naryad_qabul_imzo_v1${t}.sql`, import.meta.url), 'utf8');
let db;
if (process.env.NQ_SNAP) db = new PGlite({ loadDataDir: new Blob([readFileSync(process.env.NQ_SNAP)]) });
else { db = new PGlite(); await db.exec(BOSHLANG_SQL); await asosJadvallar(db, []); await migratsiyalarniYurgiz(db, { gacha: '20270303205399' }); }
await db.waitReady;
const q = async (s, p = []) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
const rpc = async (nom, args) => { const k = Object.keys(args); return (await one(`select public.${nom}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as r`, Object.values(args).map((x) => (x && typeof x === 'object' ? JSON.stringify(x) : x)))).r; };
let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };

const FUN = ['t2_naryad_yoz_v1(bigint,bigint,uuid,text,bigint,integer,jsonb)', 't2_maydon_naryad_imzo_v1(bigint,bigint,uuid,bigint,text,text)', 't2_maydon_ol_v1(bigint,bigint,text,jsonb)'];
const matnlar = async () => { const o = []; for (const f of FUN) o.push((await one(`select pg_get_functiondef('public.${f}'::regprocedure) d`)).d); return o; };
const ESKI = await matnlar(); const ACL = `select proacl::text a from pg_proc where proname = 't2_maydon_naryad_imzo_v1'`; const ESKI_ACL = await q(ACL);
await db.exec(mig()); await db.exec(mig()); await db.exec(mig('.acceptance')); await db.exec(mig('.rollback')); assert.deepEqual(await matnlar(), ESKI); assert.deepEqual(await q(ACL), ESKI_ACL); assert.equal((await q(`select 1 from information_schema.columns where table_name = 't2_naryad_qator' and column_name = 'narx_qulf'`)).length, 0);
await db.exec(mig()); ok('migratsiya ikki marta + acceptance; qaytarish matnni aynan tiklaydi');

let sq = 0;
/** Alohida firma: rollar ro'yxati bilan. */
const firma = async (rollar) => {
  const kod = 'NQ' + (++sq); const k = (await one(`insert into t2_kompaniya(nom, toliq_nom, kod, faol) values ($1, $1, $1, true) returning id`, [kod])).id; const U = {};
  const odam = async (nom, rol) => { const u = (await one(`insert into t2_foydalanuvchi(login, ism, holat) values ($1, $1, 'faol') returning id`, [`${kod}_${nom}`])).id;
    await q(`insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values ($1, $2, $3, 'faol')`, [u, k, rol]); return (U[nom] = u); };
  for (const r of ['boss', 'prorab', ...rollar]) await odam(r, r);
  const l = (await one(`insert into t2_loyiha(kompaniya_id, nom) values ($1, 'Sinov') returning id`, [k])).id;
  const o = (await one(`insert into t2_obyekt(kompaniya_id, loyiha_id, nom, holat) values ($1, $2, 'A blok', 'faol') returning id`, [k, l])).id;
  const biriktir = (u) => q(`insert into t2_obyekt_foydalanuvchi_ruxsat(obyekt_id, foydalanuvchi_id, ruxsat, holat) values ($1, $2, 'write', 'faol')`, [o, u]);
  const qa = (await one(`insert into t2_qator(obyekt_id, kompaniya_id, tur, kod, nom, birlik, hajm, tartib) values ($1, $2, 'bl', 'E1', 'Beton', 'm3', 10, 1) returning id`, [o, k])).id;
  const yoz = async (kim, amal, naryad, yuk = {}) => rpc('t2_naryad_yoz_v1', { p_kompaniya_id: k, p_actor_id: U[kim], p_operation_id: uid(), p_amal: amal, p_naryad_id: naryad,
    p_kutilgan_versiya: naryad == null ? null : (await one('select versiya from t2_naryad where id = $1', [naryad])).versiya, p_yuk: yuk });
  const F = { k, U, o, odam, biriktir, yoz,
    qa,
    async naryad(hajm = 4, qosh = {}, qatorlar = [{ qator_id: qa, hajm, usta_narx: 1000 }]) { const r = await yoz('prorab', 'yarat', null, { obyekt_id: o, usta_nom: 'Brigada', ...qosh, qatorlar }); assert.equal(r.ok, true, JSON.stringify(r)); return r.id; },
    async satr(id) { return (await one('select id from t2_naryad_qator where naryad_id = $1', [id])).id; },
    async bajar(id, hajm = 4) { const r = await yoz('prorab', 'bajarildi', id, { qatorlar: [{ id: await F.satr(id), bajarilgan_hajm: hajm }] }); assert.equal(r.ok, true, JSON.stringify(r)); },
    async qabul(id, hajm = 4) { return yoz('prorab', 'qabul', id, { qatorlar: [{ id: await F.satr(id), qabul_hajm: hajm }] }); },
    /** `v` berilmasa odam hozirgi holatni ko'rgan deb olinadi (ro'yxatdagi versiya). */
    imzo: async (kim, id, orin, v) => rpc('t2_maydon_naryad_imzo_v1', { p_actor_id: U[kim], p_kompaniya_id: k, p_operation_id: uid(), p_naryad_id: id, p_rol: orin, p_izoh: null, p_versiya: v === undefined ? (await one('select versiya from t2_naryad where id = $1', [id])).versiya : v }),
    royxat: (kim) => rpc('t2_maydon_ol_v1', { p_actor_id: U[kim], p_kompaniya_id: k, p_bolim: 'naryad_imzo', p_filtr: { obyekt_id: o } }) };
  return F;
};
const holat = async (id) => { const r = await one('select n.holat, s.qabul_hajm::float h from t2_naryad n join t2_naryad_qator s on s.naryad_id = n.id where n.id = $1', [id]); return [r.holat, r.h]; };

const A = await firma(['usta', 'brigadir', 'ishchi']); for (const r of ['usta', 'brigadir']) await A.biriktir(A.U[r]);
{
  const id = await A.naryad(); let r = await A.qabul(id);
  assert.deepEqual([r.ok, r.code, r.kutilmoqda], [false, 'IMZO_KERAK', ['master', 'brigadir']]); assert.match(r.error, /Avval bajarilgan hajmni/); assert.deepEqual(await holat(id), ['berildi', null]);
  await A.bajar(id); r = await A.qabul(id); assert.deepEqual([r.code, r.kutilmoqda, r.biriktirilmagan], ['IMZO_KERAK', ['master', 'brigadir'], []]); assert.equal(r.error, 'Qabuldan oldin usta va brigadir imzolashi kerak.');
  assert.equal((await A.imzo('usta', id, 'master')).ok, true); r = await A.qabul(id); assert.deepEqual([r.code, r.kutilmoqda], ['IMZO_KERAK', ['brigadir']]); assert.equal(r.error, 'Qabuldan oldin brigadir imzolashi kerak.');
  assert.deepEqual(await holat(id), ['bajarildi', null]); ok('imzosiz va bitta imzo bilan qabul o‘tmaydi, hech narsa yozilmaydi, kim qolgani aytiladi');
  assert.equal((await A.imzo('brigadir', id, 'brigadir')).ok, true); r = await A.qabul(id); assert.equal(r.ok, true, JSON.stringify(r)); assert.deepEqual(await holat(id), ['qabul', 4]); ok('ikki imzo bilan qabul o‘tadi');
  r = await A.imzo('usta', id, 'master'); assert.deepEqual([r.ok, r.allaqachon], [true, true]);
}
{
  const id = await A.naryad(); await A.bajar(id); await A.imzo('usta', id, 'master'); await A.imzo('brigadir', id, 'brigadir');
  let r = await A.yoz('prorab', 'qabul', id, { qatorlar: [{ id: (await A.satr(id)) + 0.4, qabul_hajm: 3 }] }); assert.equal(r.code, 'IMZODAN_FARQLI_HAJM'); r = await A.qabul(id, 3); assert.equal(r.code, 'IMZODAN_FARQLI_HAJM'); assert.deepEqual(await holat(id), ['bajarildi', null]);
  await A.bajar(id, 3); r = await A.qabul(id, 3); assert.deepEqual([r.code, r.kutilmoqda], ['IMZO_KERAK', ['master', 'brigadir']]);
  const l = await A.royxat('usta'); assert.deepEqual(l.qatorlar.filter((x) => x.naryad_id === id).map((x) => [x.ozgargan, x.yaroqli]), [[true, false], [true, false]]);
  await A.imzo('usta', id, 'master'); await A.imzo('brigadir', id, 'brigadir'); assert.equal((await A.qabul(id, 3)).ok, true); assert.deepEqual(await holat(id), ['qabul', 3]); ok('hajm imzodan keyin o‘zgarsa imzo hisobga o‘tmaydi, qayta imzolangach o‘tadi');
}
{
  const id = await A.naryad(); await A.bajar(id); await A.imzo('usta', id, 'master'); await A.imzo('brigadir', id, 'brigadir');
  assert.equal((await A.yoz('prorab', 'narx', id, { qatorlar: [{ id: await A.satr(id), usta_narx: 900 }] })).ok, true); const r = await A.qabul(id); assert.deepEqual([r.code, r.kutilmoqda], ['IMZO_KERAK', ['master', 'brigadir']]); ok('narx imzodan keyin o‘zgarsa ham imzo hisobga o‘tmaydi');
}
{
  const id = await A.naryad(); await A.bajar(id);
  for (const [kim, orin] of [['prorab', 'master'], ['prorab', 'brigadir'], ['boss', 'master'], ['usta', 'brigadir'], ['brigadir', 'master']]) assert.equal((await A.imzo(kim, id, orin)).code, 'IMZO_ORNI_BOSHQA', `${kim} ${orin}`);
  await assert.rejects(A.imzo('ishchi', id, 'master'));
  // Qoida kelguncha prorab usta o'rniga qo'ygan imzo: qabulga yaramaydi, usta uni o'ziniki bilan almashtiradi
  await q(`insert into t2_maydon_naryad_imzo(kompaniya_id, naryad_id, rol, naryad_holat, naryad_versiya, imzoladi_actor_id, mazmun) select kompaniya_id, id, 'master', holat, versiya, $2, _t2_naryad_mazmun_v1(id) from t2_naryad where id = $1`, [id, A.U.prorab]);
  await A.imzo('brigadir', id, 'brigadir'); assert.deepEqual((await A.qabul(id)).kutilmoqda, ['master']); const r = await A.imzo('usta', id, 'master'); assert.deepEqual([r.ok, r.allaqachon], [true, undefined]); assert.equal((await A.qabul(id)).ok, true); ok('usta va brigadir o‘rniga boshqa odam imzolay olmaydi, eski begona imzo almashtiriladi');
}
{
  const l = await A.royxat('usta'); assert.deepEqual(l.kerak, ['master', 'brigadir']); const x = l.naryadlar.at(-1); assert.deepEqual(x.satrlar, [{ nom: 'Beton', birlik: 'm3', hajm: 4, kat: 'ЧЕЛ' }]); assert.ok(!/narx|summa/.test(JSON.stringify(l)), JSON.stringify(l)); ok('imzo ro‘yxatida ish va hajm bor, pul yo‘q');
}
{
  const id = await A.naryad(); await A.bajar(id); // iz yozilmagan eski imzo
  await q(`insert into t2_maydon_naryad_imzo(kompaniya_id, naryad_id, rol, naryad_holat, naryad_versiya, imzoladi_actor_id) select kompaniya_id, id, r, holat, versiya, a from t2_naryad, (values ('master', $2::bigint), ('brigadir', $3::bigint)) v(r, a) where id = $1`, [id, A.U.usta, A.U.brigadir]);
  await q('update t2_naryad set versiya = versiya + 1 where id = $1', [id]); assert.equal((await A.qabul(id)).code, 'IMZO_KERAK'); assert.equal((await A.imzo('usta', id, 'master')).allaqachon, undefined); await q('update t2_maydon_naryad_imzo set naryad_versiya = naryad_versiya + 1 where naryad_id = $1 and mazmun is null', [id]); assert.equal((await A.qabul(id)).ok, true); ok('izi yo‘q eski imzo: naryad o‘zgarmagan bo‘lsa yaraydi, o‘zgargan bo‘lsa qayta imzolanadi');
}
{
  const B = await firma(['usta']); await B.odam('brigadir', 'brigadir'); const id = await B.naryad(4, { usta_foydalanuvchi_id: B.U.brigadir }); await B.bajar(id); let r = await B.qabul(id);
  const kor = async () => { const x = (await B.royxat('boss')).naryadlar.find((y) => y.id === id); return [x.biriktirilmagan, x.brigadir_ism.endsWith('_brigadir')]; }; assert.deepEqual(await kor(), [['master', 'brigadir'], true]);
  assert.deepEqual(r.biriktirilmagan, ['master', 'brigadir']); assert.match(r.error, /rahbaringizga ayting/); await B.biriktir(B.U.prorab); assert.match((await B.qabul(id)).error, /«Odamlar» oynasidan qo‘shing/); await B.biriktir(B.U.usta); await B.biriktir(B.U.brigadir); r = await B.qabul(id); assert.deepEqual([r.kutilmoqda, r.biriktirilmagan], [['master', 'brigadir'], []]); ok('obyektda usta yoki brigadir bo‘lmasa, avval biriktirish aytiladi: biriktira oladigan prorabga oyna, bo‘lmasa rahbar');
  await q('delete from t2_azolik where foydalanuvchi_id = $1', [B.U.brigadir]);
  assert.deepEqual((await B.qabul(id)).kutilmoqda, ['master']); await B.imzo('usta', id, 'master'); assert.equal((await B.qabul(id)).ok, true); ok('brigadiri yo‘q firmada faqat usta imzolaydi');
}
{
  const C = await firma([]); const id = await C.naryad(); assert.equal((await C.qabul(id, 2)).ok, true); assert.deepEqual(await holat(id), ['qabul', 2]);
  const id2 = await C.naryad(); await C.bajar(id2); assert.equal((await C.imzo('prorab', id2, 'master')).ok, true); assert.equal((await C.qabul(id2, 1)).ok, true); assert.deepEqual((await C.royxat('prorab')).kerak, []); ok('ustasi va brigadiri yo‘q kichik firma: qabul avvalgidek, imzo ixtiyoriy');
}
{ // 4-ko'rik, 1-band: eski naryad 30 ta yangirog'i ortida qolib ketmaydi
  const D = await firma(['usta', 'brigadir']); for (const r of ['usta', 'brigadir']) await D.biriktir(D.U[r]); const eski = await D.naryad(); await D.bajar(eski);
  for (let i = 0; i < 33; i++) { const id = await D.naryad(); await q(`update t2_naryad set holat = $2 where id = $1`, [id, i % 2 ? 'qabul' : 'hisoblandi']); }
  const kut = []; for (let i = 0; i < 32; i++) { const id = await D.naryad(); await D.bajar(id); kut.push(id); }
  const l = await D.royxat('usta'); const h = l.naryadlar.filter((x) => x.holat === 'bajarildi').map((x) => x.id); assert.equal(h.length, 33); assert.ok(h.includes(eski)); assert.equal(l.naryadlar.length, 63); assert.deepEqual(l.naryadlar.slice(0, 33).map((x) => x.holat), Array(33).fill('bajarildi'));
  await D.imzo('usta', eski, 'master'); await D.imzo('brigadir', eski, 'brigadir'); assert.equal((await D.qabul(eski)).ok, true); ok('imzo kutayotgan naryadlarning hammasi ro‘yxatda va birinchi, eskisi ham qabul qilinadi');
}
{ // 2-band: imzolangan narx qabuldan keyin o'zgarmaydi, narxi yo'q satrga narx qo'yiladi
  const id = await A.naryad(4, {}, [{ qator_id: A.qa, hajm: 4, usta_narx: 100000 }, { qator_id: A.qa, hajm: 4, kat: 'МАШ' }]); const s = (await q('select id from t2_naryad_qator where naryad_id = $1 order by tartib', [id])).map((x) => x.id);
  const narx = async () => (await q('select usta_narx::float n from t2_naryad_qator where naryad_id = $1 order by tartib', [id])).map((x) => x.n);
  let r = await A.yoz('prorab', 'bajarildi', id, { qatorlar: s.map((i) => ({ id: i, bajarilgan_hajm: 4 })) }); assert.equal(r.ok, true); await A.imzo('usta', id, 'master'); await A.imzo('brigadir', id, 'brigadir');
  assert.equal((await A.yoz('prorab', 'qabul', id, { qatorlar: s.map((i) => ({ id: i, qabul_hajm: 4 })) })).ok, true);
  for (const x of [{ usta_narx: 999000 }, { usta_narx: 0 }, { usta_narx_birlik: 100000, koef: 1 }]) { r = await A.yoz('prorab', 'narx', id, { qatorlar: [{ id: s[1], usta_narx: 5 }, { id: s[0], ...x }] }); assert.deepEqual([r.ok, r.code], [false, 'NARX_QULFLANGAN'], JSON.stringify(x)); }
  assert.equal((await A.yoz('boss', 'narx', id, { qatorlar: [{ id: s[0], usta_narx: 1 }] })).code, 'NARX_QULFLANGAN'); assert.deepEqual(await narx(), [100000, null]);
  r = await A.yoz('prorab', 'narx', id, { qatorlar: [{ id: s[0], usta_narx: 100000 }, { id: s[1], usta_narx: 7000 }] }); assert.equal(r.ok, true, JSON.stringify(r)); assert.deepEqual(await narx(), [100000, 7000]);
  assert.equal((await A.yoz('prorab', 'narx', id, { qatorlar: [{ id: s[0], usta_narx: 1 }] })).code, 'NARX_QULFLANGAN');
  r = await A.yoz('prorab', 'narx', id, { qatorlar: [{ id: s[0] + 0.4, usta_narx: 1 }] }); assert.deepEqual([r.ok, r.code], [false, 'NARX_QULFLANGAN']); assert.deepEqual(await narx(), [100000, 7000]); // kasr id qulfni aylanib o'tmaydi
  // Keyin qo'yilgan birinchi narx ham qulflanadi; imzolar esa almashtirilmaydi (boshqa usta ham, o'zi ham)
  const izlar = () => q('select id, rol, imzoladi_actor_id, imzolandi from t2_maydon_naryad_imzo where naryad_id = $1 order by id', [id]); const oldin = await izlar();
  assert.equal((await A.yoz('prorab', 'narx', id, { qatorlar: [{ id: s[1], usta_narx: 999000 }] })).code, 'NARX_QULFLANGAN'); assert.deepEqual(await narx(), [100000, 7000]);
  await A.odam('usta2', 'usta'); await A.biriktir(A.U.usta2); for (const kim of ['usta2', 'usta']) { r = await A.imzo(kim, id, 'master'); assert.deepEqual([r.ok, r.allaqachon], [true, true]); } assert.deepEqual(await izlar(), oldin); ok('imzolangan narx qabuldan keyin hech kimda o‘zgarmaydi (birortasi ham yozilmaydi), narxi yo‘q satrga narx qo‘yiladi');
  const C = await firma([]); const id2 = await C.naryad(); await C.qabul(id2); assert.equal((await C.yoz('prorab', 'narx', id2, { qatorlar: [{ id: await C.satr(id2), usta_narx: 900 }] })).ok, true); ok('imzosiz kichik firmada narx avvalgidek');
}
{ // 4- va 5-bandlar: ko'rilgan holatga imzo; har satr hajmi ko'rinadi
  const id = await A.naryad(4, {}, [{ qator_id: A.qa, hajm: 4 }, { qator_id: A.qa, hajm: 400, kat: 'МАШ' }]); const s = (await q('select id from t2_naryad_qator where naryad_id = $1 order by tartib', [id])).map((x) => x.id);
  const bajar = (h) => A.yoz('prorab', 'bajarildi', id, { qatorlar: [{ id: s[0], bajarilgan_hajm: h }, { id: s[1], bajarilgan_hajm: 400 }] }); await bajar(4);
  const x = (await A.royxat('usta')).naryadlar.find((y) => y.id === id); assert.deepEqual(x.satrlar.map((y) => [y.hajm, y.kat]), [[4, 'ЧЕЛ'], [400, 'МАШ']]); await bajar(50);
  let r = await A.imzo('usta', id, 'master', x.versiya); assert.deepEqual([r.ok, r.code], [false, 'STALE_VERSION']); assert.equal((await A.imzo('usta', id, 'master', null)).code, 'STALE_VERSION'); assert.equal((await q('select 1 from t2_maydon_naryad_imzo where naryad_id = $1', [id])).length, 0);
  const y = (await A.royxat('usta')).naryadlar.find((z) => z.id === id); assert.equal(y.satrlar[0].hajm, 50); assert.equal((await A.imzo('usta', id, 'master', y.versiya)).ok, true); ok('orada hajm o‘zgargan bo‘lsa ko‘rilmagan songa imzo qo‘yilmaydi; bir ishning mashina satri ham ko‘rinadi');
}
{ // 6-, 7-, 8-bandlar
  const E = await firma(['usta', 'brigadir']); await E.odam('b2', 'brigadir'); for (const r of ['usta', 'brigadir', 'b2']) await E.biriktir(E.U[r]);
  const id = await E.naryad(4, { usta_foydalanuvchi_id: E.U.brigadir }); await E.bajar(id); assert.equal((await E.imzo('b2', id, 'brigadir')).code, 'IMZO_EGASI_BOSHQA');
  const k = async (kim) => (await E.royxat(kim)).naryadlar.find((x) => x.id === id).boshqa_brigadirniki; assert.deepEqual([await k('b2'), await k('brigadir')], [true, false]);
  await E.imzo('usta', id, 'master'); assert.match((await E.qabul(id)).error, /Qabuldan oldin brigadir NQ\d+_brigadir imzolashi kerak/); assert.equal((await E.imzo('brigadir', id, 'brigadir')).ok, true); assert.equal((await E.qabul(id)).ok, true); ok('naryad brigadirga yozilgan bo‘lsa faqat o‘sha brigadir imzolaydi, xabarda ismi turadi');
  const id2 = await E.naryad(4, { usta_foydalanuvchi_id: E.U.brigadir }); await E.bajar(id2); await E.imzo('usta', id2, 'master'); await q(`update t2_foydalanuvchi set holat = 'bekor' where id = $1`, [E.U.brigadir]);
  assert.equal((await E.imzo('b2', id2, 'brigadir')).ok, true); assert.equal((await E.qabul(id2)).ok, true); { // imzodan keyin naryad boshqa brigadirga o'tsa oldingisining imzosi yaroqsiz
    const id5 = await E.naryad(4, { usta_foydalanuvchi_id: E.U.b2 }); await E.bajar(id5); await E.imzo('usta', id5, 'master'); assert.equal((await E.imzo('b2', id5, 'brigadir')).ok, true); await q(`update t2_foydalanuvchi set holat = 'faol' where id = $1`, [E.U.brigadir]);
    await q('update t2_naryad set usta_foydalanuvchi_id = $2 where id = $1', [id5, E.U.brigadir]); assert.deepEqual((await E.qabul(id5)).kutilmoqda, ['brigadir']); assert.equal((await one(`select _t2_naryad_imzo_yaroqli_v1($1, 'brigadir') y`, [id5])).y, false);
    await q('update t2_naryad set usta_foydalanuvchi_id = $2 where id = $1', [id5, E.U.b2]); assert.equal((await E.qabul(id5)).ok, true); await q(`update t2_foydalanuvchi set holat = 'bekor' where id = $1`, [E.U.brigadir]); }
  ok('egasi bloklangan bo‘lsa boshqa brigadir imzolaydi');
  const id3 = await E.naryad(); await E.bajar(id3); await E.imzo('usta', id3, 'master'); await q(`update t2_foydalanuvchi set holat = 'bekor' where id = $1`, [E.U.b2]);
  assert.deepEqual((await E.royxat('usta')).kerak, ['master']); assert.equal((await E.qabul(id3)).ok, true); ok('yagona brigadir bloklangan bo‘lsa uning imzosi kutilmaydi');
  await q(`update t2_foydalanuvchi set holat = 'faol' where id = $1`, [E.U.brigadir]); await E.odam('u2', 'usta'); await E.biriktir(E.U.u2); const id4 = await E.naryad(); await E.bajar(id4); await E.imzo('usta', id4, 'master');
  await q(`update t2_azolik set rol = 'brigadir' where foydalanuvchi_id = $1`, [E.U.usta]); assert.equal((await E.imzo('usta', id4, 'brigadir')).ok, true); assert.deepEqual((await E.qabul(id4)).kutilmoqda, ['master']); assert.equal((await E.imzo('u2', id4, 'master')).ok, true); assert.equal((await E.qabul(id4)).ok, true); ok('ustadan brigadirga ko‘tarilgan odam brigadir bo‘lib imzolaydi, usta imzosini boshqa usta qo‘yadi');
}
console.log(`naryad-qabul-imzo: ${n} guruh OK`);
