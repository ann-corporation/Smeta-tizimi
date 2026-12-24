// 20270220180000: PTO imzolangan akt raqami, sanasi va skanini yozadi; qog'oz jami (pul) unga yopiq. Sintetik, prodga ulanmaydi.
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/akt-rekvizit-pto-pglite.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { migratsiya, ptoDunyo } from './lib/pto-oylik.mjs';

const nom = '20270220180000_t2_akt_rekvizit_pto_v1';
const { db, S, one, op, pulSurat, rekvizit } = await ptoDunyo();
const yurgiz = async (q = '') => db.exec(await readFile(migratsiya(`${nom}${q}.sql`), 'utf8'));
let n = 0; const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };
const radmi = (r, m) => { assert.match(String(r.rad), /PERMISSION_DENIED/, `${m}: ${JSON.stringify(r)}`); n++; };
const Z = { raqam: '41', raqam_manba: 'imzolangan qogoz', imzo_sana: '2026-12-01', sana_manba: 'imzolangan qogoz' };
const bugun = (await one(`select (now() at time zone 'Asia/Tashkent')::date::text d`)).d;
if (bugun < Z.imzo_sana) Z.imzo_sana = bugun;

await yurgiz('.rollback');
radmi(await rekvizit('pto', Z), 'migratsiyasiz PTO rad');
await yurgiz(); await yurgiz('.acceptance');

const surat = await pulSurat();
// Pul maydoni bitta bo'lsa ham (null bilan ham) rad; boshqa rollarga ochilmagan
for (const x of [{ ...Z, qogoz_itogo: 5, qogoz_itogo_daraja: 'ustamali', qogoz_itogo_manba: 'qogoz' }, { qogoz_vsego: null }, { qogoz_vsego_manba: 'x' }]) radmi(await rekvizit('pto', x), 'qog\'oz jami PTO ga yopiq');
radmi(await rekvizit('prorab', Z), 'prorab (f2.prepare bor) rad: yo\'l faqat PTO roliga');
radmi(await rekvizit('kuzatuvchi', Z), 'kuzatuvchi rad');
eq((await one('select count(*)::int c from t2_akt_rekvizit')).c, 0, 'rad etilganda yozuv yo\'q');

// Eski qoidalar PTO uchun ham amal qiladi
eq((await rekvizit('pto', { raqam: '41' })).code, 'MANBA_YOQ', 'manbasiz qiymat yo\'q');
eq((await rekvizit('pto', { imzo_sana: '2099-01-01', sana_manba: 'qogoz' })).code, 'SANA_KELAJAK', 'kelajak sana yo\'q');
const kalit = op(); const r = await rekvizit('pto', Z, 0, { p_operation_id: kalit });
eq([r.ok, r.versiya], [true, 1], 'PTO raqam va sanani yozdi');
eq((await rekvizit('pto', Z, 0, { p_operation_id: kalit })).versiya, 1, 'takror bosish yangi yozuv qilmaydi');
eq((await rekvizit('pto', { raqam: '42', raqam_manba: 'qogoz' }, 1)).code, 'SABAB_YOQ', 'almashtirishga sabab kerak');
eq((await one(`select kim from t2_audit_log where modul = 'akt_rekvizit' order by id desc limit 1`)).kim, `actor:${S.u.pto}`, 'auditda PTO');

// Buxgalter avvalgidek qog'oz jamini yozadi
eq((await rekvizit('bugalter', { qogoz_itogo: 12000, qogoz_itogo_daraja: 'ustamasiz', qogoz_itogo_manba: 'qogoz' }, 1)).ok, true, 'buxgalterda hammasi ochiq');
eq(await pulSurat(), surat, 'akt summasi, qatorlari va reestri o\'zgarmadi');

await yurgiz('.rollback'); radmi(await rekvizit('pto', { skan_ref: 'x', skan_manba: 'y' }, 2), 'rollback ishlaydi');
await yurgiz(); await yurgiz(); await yurgiz('.acceptance'); n++;
console.log(`Akt rekviziti PTO: ${n} tekshiruv o'tdi`);
