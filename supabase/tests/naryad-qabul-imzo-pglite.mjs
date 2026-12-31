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
const ESKI = await matnlar();
await db.exec(mig()); await db.exec(mig()); await db.exec(mig('.acceptance')); await db.exec(mig('.rollback')); assert.deepEqual(await matnlar(), ESKI);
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
    async naryad(hajm = 4) { const r = await yoz('prorab', 'yarat', null, { obyekt_id: o, usta_nom: 'Brigada', qatorlar: [{ qator_id: qa, hajm, usta_narx: 1000 }] }); assert.equal(r.ok, true, JSON.stringify(r)); return r.id; },
    async satr(id) { return (await one('select id from t2_naryad_qator where naryad_id = $1', [id])).id; },
    async bajar(id, hajm = 4) { const r = await yoz('prorab', 'bajarildi', id, { qatorlar: [{ id: await F.satr(id), bajarilgan_hajm: hajm }] }); assert.equal(r.ok, true, JSON.stringify(r)); },
    async qabul(id, hajm = 4) { return yoz('prorab', 'qabul', id, { qatorlar: [{ id: await F.satr(id), qabul_hajm: hajm }] }); },
    imzo: (kim, id, orin) => rpc('t2_maydon_naryad_imzo_v1', { p_actor_id: U[kim], p_kompaniya_id: k, p_operation_id: uid(), p_naryad_id: id, p_rol: orin, p_izoh: null }),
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
  let r = await A.qabul(id, 3); assert.equal(r.code, 'IMZODAN_FARQLI_HAJM'); assert.deepEqual(await holat(id), ['bajarildi', null]);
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
  const l = await A.royxat('usta'); assert.deepEqual(l.kerak, ['master', 'brigadir']); const x = l.naryadlar.at(-1); assert.deepEqual(x.satrlar, [{ nom: 'Beton', birlik: 'm3', hajm: 4 }]); assert.ok(!/narx|summa/.test(JSON.stringify(l)), JSON.stringify(l)); ok('imzo ro‘yxatida ish va hajm bor, pul yo‘q');
}
{
  const id = await A.naryad(); await A.bajar(id); // iz yozilmagan eski imzo
  await q(`insert into t2_maydon_naryad_imzo(kompaniya_id, naryad_id, rol, naryad_holat, naryad_versiya, imzoladi_actor_id) select kompaniya_id, id, r, holat, versiya, a from t2_naryad, (values ('master', $2::bigint), ('brigadir', $3::bigint)) v(r, a) where id = $1`, [id, A.U.usta, A.U.brigadir]);
  await q('update t2_naryad set versiya = versiya + 1 where id = $1', [id]); assert.equal((await A.qabul(id)).code, 'IMZO_KERAK'); assert.equal((await A.imzo('usta', id, 'master')).allaqachon, undefined); await q('update t2_maydon_naryad_imzo set naryad_versiya = naryad_versiya + 1 where naryad_id = $1 and mazmun is null', [id]); assert.equal((await A.qabul(id)).ok, true); ok('izi yo‘q eski imzo: naryad o‘zgarmagan bo‘lsa yaraydi, o‘zgargan bo‘lsa qayta imzolanadi');
}
{
  const B = await firma(['usta']); await B.biriktir(B.U.prorab); await B.odam('brigadir', 'brigadir'); const id = await B.naryad(); await B.bajar(id); let r = await B.qabul(id);
  assert.deepEqual(r.biriktirilmagan, ['master', 'brigadir']); assert.match(r.error, /«Odamlar» oynasidan qo‘shing/); await B.biriktir(B.U.usta); await B.biriktir(B.U.brigadir); r = await B.qabul(id); assert.deepEqual([r.kutilmoqda, r.biriktirilmagan], [['master', 'brigadir'], []]); ok('obyektda usta yoki brigadir bo‘lmasa, avval biriktirish aytiladi');
  await q('delete from t2_azolik where foydalanuvchi_id = $1', [B.U.brigadir]);
  assert.deepEqual((await B.qabul(id)).kutilmoqda, ['master']); await B.imzo('usta', id, 'master'); assert.equal((await B.qabul(id)).ok, true); ok('brigadiri yo‘q firmada faqat usta imzolaydi');
}
{
  const C = await firma([]); const id = await C.naryad(); assert.equal((await C.qabul(id, 2)).ok, true); assert.deepEqual(await holat(id), ['qabul', 2]);
  const id2 = await C.naryad(); await C.bajar(id2); assert.equal((await C.imzo('prorab', id2, 'master')).ok, true); assert.equal((await C.qabul(id2, 1)).ok, true); assert.deepEqual((await C.royxat('prorab')).kerak, []); ok('ustasi va brigadiri yo‘q kichik firma: qabul avvalgidek, imzo ixtiyoriy');
}
console.log(`naryad-qabul-imzo: ${n} guruh OK`);
