// 20270220200000: PTO Forma 3 QORALAMASINI yaratadi, tasdiq (ESF), qayta hisoblash va pul unga yopiq. Sintetik, prodga ulanmaydi.
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/forma3-pto-qoralama-pglite.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { migratsiya, ptoDunyo } from './lib/pto-oylik.mjs';

const nom = '20270220200000_t2_forma3_pto_qoralama_v1';
const { db, S, one, rpc, op, pulSurat, f3 } = await ptoDunyo();
const yurgiz = async (q = '') => db.exec(await readFile(migratsiya(`${nom}${q}.sql`), 'utf8'));
let n = 0; const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };

// Oldin (rollback holati): PTO rad etiladi — boshi berk joy shu edi
await yurgiz('.rollback');
eq((await f3('pto')).code, 'FORMA3_DENIED', 'migratsiyasiz PTO rad');
await yurgiz(); await yurgiz('.acceptance');

const surat = await pulSurat(); const kalit = op();
eq((await f3('kuzatuvchi')).code, 'FORMA3_DENIED', 'kuzatuvchi rad');
eq((await f3('prorab')).code, 'FORMA3_DENIED', 'prorab rad: ruxsat faqat PTO ga');
const x = await f3('pto', { p_operation_id: kalit });
eq([x.ok, Number(x.bajarilgan_f2_summa)], [true, 12000], 'summa serverda, tasdiqlangan F-2 dan');
// (yozuvdagi jamini bazaning o'z triggeri yozadi — docs/QURUVCHI_YOLI_SINOV.md Q-S1; bu yerda tekshirilmaydi)
eq((await one('select holat, esf_holat, actor_id::int a from t2_forma3 where id = $1', [x.forma3_id])), { holat: 'qoralama', esf_holat: null, a: Number(S.u.pto) }, 'faqat qoralama');
eq((await f3('pto', { p_operation_id: kalit })).takror, true, 'takror bosish: o\'sha Forma 3');
eq((await f3('pto')).code, 'FORMA3_AKT_BAND', 'bitta F-2 ikki Forma 3 ga kirmaydi');
eq(await pulSurat(), surat, 'F-2 summasi, qatorlari va reestri o\'zgarmadi');

// PTO tasdiqlay va pulni o'zgartira olmaydi
const yozuv = async () => JSON.stringify(await one('select holat, esf_holat, bajarilgan_f2_summa::text s from t2_forma3 where id = $1', [x.forma3_id]));
const oldin = await yozuv();
eq((await rpc('t2_forma3_esf_holat_v1', { p_actor_id: S.u.pto, p_forma3_id: x.forma3_id, p_holat: 'yuborildi', p_tashqi_id: 'X-1' })).code, 'ESF_DENIED', 'ESF PTO ga yopiq');
eq((await rpc('t2_forma3_qayta_hisobla_v1', { p_forma3_id: x.forma3_id, p_kompaniya_id: S.k, p_actor_id: S.u.pto })).code, 'FORMA3_DENIED', 'qayta hisoblash PTO ga yopiq');
eq(await yozuv(), oldin, 'rad etilgan urinishlar iz qoldirmaydi');
// Buxgalter o'sha qoralamani davom ettiradi
eq((await rpc('t2_forma3_esf_holat_v1', { p_actor_id: S.u.bugalter, p_forma3_id: x.forma3_id, p_holat: 'tayyor', p_tashqi_id: null })).ok, true, 'buxgalter ESF yozadi');

await yurgiz('.rollback'); eq((await f3('pto', { p_operation_id: op() })).code, 'FORMA3_DENIED', 'rollback ishlaydi');
await yurgiz(); await yurgiz(); await yurgiz('.acceptance'); n++;
console.log(`Forma 3 PTO qoralama: ${n} tekshiruv o'tdi`);
