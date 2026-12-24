// PRORAB TASDIG'I (20270220232000): faqat aniq biriktirilgan obyektida va o'ziniki bo'lmagan talabnomani. Boshqa hech narsa ochilmaydi.
// Ishga tushirish: PGLITE_DIR=<paket papkasi> node supabase/tests/prorab-talabnoma-pglite.mjs
import { K, O1, O2, U, RAD, assert, db, def, mig, odam, q, randomUUID, rpc, sorov, tasdiq } from './lib/ombor-taminot-baza.mjs';

const C = '20270220232000_t2_prorab_talabnoma_tasdiq_v1';
const F = ['public.t2_zayavka_tasdiq_v1(bigint,bigint,bigint,text,text,uuid)', 'public.t2_zayavka_navbatim_v1(bigint,bigint)', 'public.t2_kutilmoqda_v1(bigint,bigint,integer,integer,bigint)'];
const eski = []; for (const f of F) eski.push(await def(f));
const biriktir = (o, u) => q(`insert into t2_obyekt_foydalanuvchi_ruxsat(obyekt_id, foydalanuvchi_id, ruxsat, holat) values ($1, $2, 'write', 'faol')`, [o, u]);
await biriktir(O1, U.usta);
const usta = async (nomi) => (await rpc('t2_usta_zayavka_v1', { p_actor_id: U.usta, p_kompaniya_id: K, p_obyekt_id: O1, p_item_text: nomi, p_requested_qty: 3, p_unit: 'tn', p_required_date: null, p_note: null, p_operation_id: randomUUID() })).id;
const navbatim = (u) => rpc('t2_zayavka_navbatim_v1', { p_actor_id: u, p_kompaniya_id: K });
const kut = async (u) => (await rpc('t2_kutilmoqda_v1', { p_kompaniya_id: K, p_actor_id: u, p_limit: 50, p_offset: 0, p_obyekt_id: null })).qatorlar.filter((x) => x.navbat?.ish === 'material_tasdiq').map((x) => x.manba_id).sort();

const z1 = await usta('Sement'), z2 = await sorov('Kabel', 5, 'm', O2, U.boss), z3 = await sorov('Qum', 5, 'm3', O1, U.prorab);
await assert.rejects(tasdiq(z1, U.prorab), RAD, 'oldin: prorab tasdiqlay olmaydi');
await db.exec(mig(C)); await db.exec(mig(C, '.acceptance'));
const y = await def(F[1]); await db.exec(mig(C)); assert.equal(await def(F[1]), y);

// Biriktirilmagan prorab: hech narsa ochilmaydi.
await assert.rejects(tasdiq(z1, U.prorab), RAD); let n = await navbatim(U.prorab); assert.deepEqual([n.imkon.tasdiq, n.tasdiqlash], [false, []]);
await biriktir(O1, U.prorab);
n = await navbatim(U.prorab); assert.deepEqual([n.imkon.tasdiq, n.tasdiqlash.map((x) => x.id), n.jami.tasdiqlash], [true, [z1], 1]);
assert.deepEqual(await kut(U.prorab), [z1]);
await assert.rejects(tasdiq(z2, U.prorab), RAD, 'boshqa obyekt'); await assert.rejects(tasdiq(z3, U.prorab), RAD, 'o\'z so\'rovi');
// PTO (procurement.write bor, dala qabuli yo'q) va usta - yo'q.
const pto = await odam('pto'); await biriktir(O1, pto); await assert.rejects(tasdiq(z1, pto), RAD); await assert.rejects(tasdiq(z1, U.usta), RAD);
assert.equal((await tasdiq(z1, U.prorab)).holat, 'approved');
n = await navbatim(U.prorab); assert.deepEqual(n.tasdiqlash, []); assert.deepEqual(await kut(U.prorab), []);
// Ta'minotchi uchun o'zgarmagan: hamma kutayotganini ko'radi.
assert.deepEqual((await navbatim(U.taminotchi)).tasdiqlash.map((x) => x.id).sort(), [z2, z3].sort()); assert.equal((await tasdiq(z3)).ok, true);

await db.exec(mig(C, '.rollback'));
for (let i = 0; i < F.length; i++) assert.equal(await def(F[i]), eski[i], F[i]);
await db.close(); console.log('prorab-talabnoma-pglite: OK');
