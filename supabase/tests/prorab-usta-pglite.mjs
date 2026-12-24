// PRORAB USTA BIRIKTIRADI (20270220233000): faqat o'z obyektiga, faqat kompaniyada bor dala odamini.
// Ishga tushirish: PGLITE_DIR=<paket papkasi> node supabase/tests/prorab-usta-pglite.mjs
import { K, O1, O2, U, RAD, assert, begona, db, def, mig, odam, one, q, randomUUID, rpc } from './lib/ombor-taminot-baza.mjs';

const D = '20270220233000_t2_prorab_usta_biriktir_v1';
await db.exec(mig(D)); await db.exec(mig(D, '.acceptance')); await db.exec(mig(D));
const ol = (u, o = O1) => rpc('t2_obyekt_ustalar_v1', { p_kompaniya_id: K, p_actor_id: u, p_obyekt_id: o });
const qoy = (u, kim, bor = true, o = O1) => rpc('t2_obyekt_usta_biriktir_v1', { p_actor_id: u, p_kompaniya_id: K, p_obyekt_id: o, p_foydalanuvchi_id: kim, p_bor: bor, p_operation_id: randomUUID() });
const doira = async (u, o) => (await one('select public._t2_obyekt_doira_ok($1, $2, $3) x', [u, K, o])).x;

await assert.rejects(ol(U.prorab), RAD, 'obyektga biriktirilmagan prorab');
await q(`insert into t2_obyekt_foydalanuvchi_ruxsat(obyekt_id, foydalanuvchi_id, ruxsat, holat) values ($1, $2, 'write', 'faol')`, [O1, U.prorab]);
const pto = await odam('pto'); await q(`insert into t2_obyekt_foydalanuvchi_ruxsat(obyekt_id, foydalanuvchi_id, ruxsat, holat) values ($1, $2, 'write', 'faol')`, [O1, pto]);
const r = await ol(U.prorab); assert.deepEqual(r.odamlar.map((x) => [x.id, x.rol, x.bor]), [[U.usta, 'usta', false]]); assert.deepEqual(Object.keys(r.odamlar[0]).sort(), ['bor', 'id', 'ism', 'rol']);
assert.equal(await doira(U.usta, O1), false);
assert.deepEqual(await qoy(U.prorab, U.usta), { ok: true, bor: true, takror: false }); assert.equal(await doira(U.usta, O1), true); assert.equal((await qoy(U.prorab, U.usta)).takror, true);
await assert.rejects(qoy(U.prorab, U.usta, true, O2), RAD, 'boshqa obyekt');
assert.equal((await qoy(U.prorab, U.omborchi)).code, 'DALA_ODAMI_EMAS'); assert.equal((await qoy(U.prorab, begona)).code, 'DALA_ODAMI_EMAS');
for (const u of [U.usta, U.taminotchi, pto, begona]) await assert.rejects(qoy(u, U.usta), RAD);
assert.equal((await qoy(U.prorab, U.usta, false)).bor, false); assert.equal(await doira(U.usta, O1), false);
assert.equal((await qoy(U.boss, U.usta, true, O2)).ok, true, 'rahbar har obyektga');
await db.exec(mig(D, '.rollback')); await assert.rejects(def('public.t2_obyekt_ustalar_v1(bigint,bigint,bigint)'));
await db.close(); console.log('prorab-usta-pglite: OK');
