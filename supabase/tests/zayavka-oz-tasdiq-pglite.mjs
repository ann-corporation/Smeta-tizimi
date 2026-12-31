// O'Z SO'ROVI: so'rovchi o'z so'rovini tasdiqlamaydi; boshqa tasdiqlovchi bo'lmasa — belgi bilan tasdiqlaydi (pglite, FAQAT sintetik ma'lumot).
// HAQIQIY: 20270212009300, 20270303133000 to'liq; t2_procurement_request_transition / _create, t2_erp_amal, t2_role_permissions_v2 migratsiyalardan.
// FIKSTURA: zayavka-xarid-fikstura.mjs; a'zolik — t2_azolik, uning ruxsatlari shu yerdagi rol jadvalidan.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { songiTarif } from './lib/migratsiya-yuklash.mjs';
import { xaridFikstura, tanasi } from './zayavka-xarid-fikstura.mjs';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const MIG = '../migrations/20270303133000_t2_zayavka_oz_tasdiq_v1';
const q1 = async (s, p = []) => (await db.query(s, p)).rows[0];
const r = async (s, p = []) => (await q1(`select ${s} r`, p)).r;
let opn = 0;
const op = () => `00000000-0000-4000-8000-${String(++opn).padStart(12, '0')}`;

// 10 prorab, 11 ta'minotchi, 12 rahbar, 13 tender (ishdan ketgan), 21 — bir kishilik firma, 99 — platforma egasi (2-firmaga rahbar bo'lib yozilgan, o'z rahbari bor).
const T = ['procurement.approve', 'procurement.write', 'procurement.read'];
const RUX = { 10: [1, ['procurement.write', 'procurement.read']], 11: [1, T], 12: [1, T], 13: [1, T], 21: [2, T], 99: [2, T] };

try {
  await xaridFikstura(db, RUX);
  await db.exec(`alter table public.t2_foydalanuvchi add column ism text, add column email text, add column login text, add column holat text not null default 'faol';
    create table public.t2_azolik (id bigint primary key, kompaniya_id bigint, foydalanuvchi_id bigint, rol text, holat text not null default 'faol');
    create function public.t2_azolik_permissions_v2(p_azolik_id bigint) returns text[] language sql stable as $f$ select coalesce(array_agg(x.perm), '{}') from public.t2_azolik a join public.rux x on x.k = a.kompaniya_id and x.actor = a.foydalanuvchi_id where a.id = p_azolik_id and a.holat = 'faol' $f$;`);
  for (const [n, a] of [['t2_procurement_request_create', 11], ['t2_erp_amal', 4], ['t2_platforma_superadmin', 1]]) await db.exec(songiTarif(n, a).sql);
  const defs = async () => (await db.query(`select p.oid::regprocedure::text n, md5(p.prosrc) h from pg_proc p where pronamespace='public'::regnamespace order by 1`)).rows;
  const oldin = await defs();
  await db.exec(await tanasi(MIG + '.sql')); await db.exec(await tanasi(MIG + '.acceptance.sql')); const bir = await defs(); await db.exec(await tanasi(MIG + '.sql')); assert.deepEqual(await defs(), bir, 'qayta qo\'llash xavfsiz');
  await db.exec(`insert into public.t2_kompaniya values (1,'Quruvchi'),(2,'Yakka'); insert into public.t2_obyekt (id, kompaniya_id, nom) values (100,1,'Maktab'),(200,2,'Uy');
    update public.t2_foydalanuvchi set ism = case id when 10 then 'Prorab P.' when 11 then 'Taminotchi T.' when 12 then 'Rahbar R.' when 13 then 'Tender K.' when 21 then 'Yakka Y.' else 'Platforma' end, email = 'u' || id || '@test.uz';
    insert into public.t2_azolik values (1,1,10,'prorab','faol'),(2,1,11,'taminotchi','faol'),(3,1,12,'boss','faol'),(4,1,13,'tender','bekor'),(5,2,21,'boss','faol'),(6,2,99,'boss','faol'),(7,3,99,'superadmin','faol');`);

  const sorov = async (a, k = 1, ob = 100) => { const s = await r(`public.t2_zayavka_sorov_v1($1,$2,$3,'Sement',5,'t',null,'Izoh',$4)`, [a, k, ob, op()]); assert.equal(s.ok, true, JSON.stringify(s)); return Number(s.id); };
  const tasdiq = (a, z, q = 'tasdiq', k = 1, izoh = null, o = op()) => r(`public.t2_zayavka_tasdiq_v1($1,$2,$3,$4,$5,$6)`, [a, k, z, q, izoh, o]);
  const zay = z => q1(`select status, approved_by, note, version from public.t2_erp_taminot where id=$1`, [z]);

  // 1. O'z so'rovi: rad, kim tasdiqlay olishi aytiladi, hech narsa yozilmaydi. Boshqa odam tasdiqlaydi.
  const z1 = await sorov(11); const n0 = (await q1('select count(*)::int n from public.audit')).n; let j = await tasdiq(11, z1);
  assert.deepEqual([j.ok, j.code, j.tasdiqlovchilar], [false, 'OZ_SOROVI', ['Rahbar R.']], 'ketgan a\'zo ham, ruxsatsiz prorab ham sanalmaydi');
  assert.deepEqual(await zay(z1), { status: 'submitted', approved_by: null, note: 'Izoh', version: 1 }); assert.equal((await q1('select count(*)::int n from public.audit')).n, n0);
  j = await r(`public.t2_zayavka_navbatim_v1(11,1)`); assert.deepEqual(j.tasdiqlash.find(t => Number(t.id) === z1).oz_sorovi, ['Rahbar R.']); j = await r(`public.t2_zayavka_navbatim_v1(12,1)`); assert.equal(j.tasdiqlash.find(t => Number(t.id) === z1).oz_sorovi, null);
  assert.equal((await tasdiq(12, z1)).ok, true); assert.deepEqual([(await zay(z1)).status, (await zay(z1)).approved_by, (await zay(z1)).note], ['approved', 'actor:12', 'Izoh']);
  // Rahbar ham o'zinikini o'zi emas; boshqa odamnikini — avvalgidek. O'zinikini qaytarib olish erkin.
  assert.equal((await tasdiq(12, await sorov(12))).code, 'OZ_SOROVI'); assert.equal((await tasdiq(11, await sorov(10))).ok, true); assert.equal((await tasdiq(11, await sorov(11), 'rad', 1, 'Kerak emas')).ok, true);

  // 2. Eski umumiy yo'l (login pochtasi bilan yozadi) ham shu to'siqdan o'tadi.
  const erp = (kim, o, p) => r(`public.t2_erp_amal(1,$1,$2::jsonb,$3)`, [o, JSON.stringify({ operation_id: op(), ...p }), kim]);
  const z2 = Number((await erp('u12@test.uz', 'zayavka_yarat', { obyekt_id: 100, item_text: 'Qum', requested_qty: 3, unit: 'm3' })).id); assert.equal((await erp('u12@test.uz', 'zayavka_holat', { id: z2, status: 'submitted', kutilgan_versiya: 1 })).ok, true);
  for (const kim of ['u12@test.uz', 'U12@Test.uz', 'actor:12']) { await db.exec('savepoint x'); await assert.rejects(erp(kim, 'zayavka_holat', { id: z2, status: 'approved', kutilgan_versiya: 2 }), /OZ_SOROVI/); await db.exec('rollback to savepoint x'); }
  assert.equal((await tasdiq(12, z2)).code, 'OZ_SOROVI', 'pochta va raqam bitta odam'); assert.equal((await erp('u11@test.uz', 'zayavka_holat', { id: z2, status: 'approved', kutilgan_versiya: 2 })).ok, true);

  // 3. Boshqa tasdiqlovchi yo'q: o'zi tasdiqlaydi, izohda va jurnalda belgi. Platforma xodimi «boshqa tasdiqlovchi» emas.
  const z3 = await sorov(21, 2, 200); j = await r(`public.t2_zayavka_navbatim_v1(21,2)`); assert.deepEqual(j.tasdiqlash[0].oz_sorovi, []); const o3 = op(); j = await tasdiq(21, z3, 'tasdiq', 2, null, o3); assert.equal(j.ok, true, JSON.stringify(j));
  assert.deepEqual([(await zay(z3)).status, (await zay(z3)).note], ['approved', 'Izoh\nO\'zi tasdiqladi: kompaniyada boshqa tasdiqlovchi yo\'q']); assert.equal((await tasdiq(21, z3, 'tasdiq', 2, null, o3)).ok, true, 'takror');
  assert.equal((await q1(`select count(*)::int n from public.audit where amal='zayavka_ozi_tasdiqladi' and k=2`)).n, 1); assert.equal((await q1(`select count(*)::int n from public.audit where amal='zayavka_ozi_tasdiqladi' and k=1`)).n, 0);
  // Ikkinchi tasdiqlovchi ishdan ketsa yoki hisobi yopilsa — istisno ishlaydi; qaytsa — yana rad.
  const z4 = await sorov(11); await db.exec(`update public.t2_foydalanuvchi set holat='bloklangan' where id=12`); assert.equal((await r(`public._t2_zayavka_oz_tasdiq_v1(1,'actor:11','actor:11')`)).boshqalar.length, 0);
  await db.exec(`update public.t2_foydalanuvchi set holat='faol' where id=12`); assert.equal((await tasdiq(11, z4)).code, 'OZ_SOROVI');

  // 3b. Platforma egasi: firmaning o'z rahbari bo'lsa sanalmaydi (yuqorida z3), yagona rahbar bo'lsa — haqiqiy tasdiqlovchi.
  await db.exec(`update public.t2_azolik set rol='taminotchi' where id=5`); assert.equal((await r(`public._t2_zayavka_oz_tasdiq_v1(2,'actor:21','actor:21')`)).boshqalar.length, 1); await db.exec(`update public.t2_azolik set rol='boss' where id=5`);
  // 3c. Yordamchi belgisi (mcp:actor:N) ham o'sha odam: ikki tomonga ham.
  const rad = async (kim, p, re) => { await db.exec('savepoint x'); await assert.rejects(erp(kim, 'zayavka_holat', p), re); await db.exec('rollback to savepoint x'); };
  const z5 = await sorov(11); await rad('mcp:actor:11', { id: z5, status: 'approved', kutilgan_versiya: 1 }, /OZ_SOROVI/); assert.equal((await erp('mcp:actor:12', 'zayavka_holat', { id: z5, status: 'approved', kutilgan_versiya: 1 })).ok, true);
  const yarat = async (kim, p = {}) => { const id = Number((await erp(kim, 'zayavka_yarat', { obyekt_id: 100, item_text: 'Qum', requested_qty: 3, unit: 'm3', ...p })).id); await erp(kim, 'zayavka_holat', { id, status: 'submitted', kutilgan_versiya: 1 }); return id; };
  const kimniki = async z => (await q1(`select requested_by k from public.t2_erp_taminot where id=$1`, [z])).k;
  const z6 = await yarat('mcp:actor:12'); assert.equal(await kimniki(z6), 'actor:12'); assert.equal((await tasdiq(12, z6)).code, 'OZ_SOROVI');
  // 3d. So'rovchini boshqa odam yoki tasodifiy matn qilib yuborib bo'lmaydi; pochta o'zgarsa ham odam taniladi.
  for (const soxta of ['actor:10', 'kimdir']) { const z = await yarat('u12@test.uz', { requested_by: soxta }); assert.equal(await kimniki(z), 'actor:12'); assert.equal((await tasdiq(12, z)).code, 'OZ_SOROVI'); }
  const z7 = await yarat('u12@test.uz'); await db.exec(`update public.t2_foydalanuvchi set email='yangi@test.uz' where id=12`); await rad('yangi@test.uz', { id: z7, status: 'approved', kutilgan_versiya: 2 }, /OZ_SOROVI/);
  // 3e. Kim yuborgani yoki kim tasdiqlayotgani noma'lum — tasdiqlanmaydi, rad etish mumkin.
  await db.query(`update public.t2_erp_taminot set requested_by='u12@test.uz' where id=$1`, [z7]); j = await tasdiq(11, z7); assert.deepEqual([j.ok, j.code], [false, 'ZAYAVKA_KIM_NOMALUM']); assert.equal((await zay(z7)).status, 'submitted');
  assert.equal((await r(`public.t2_zayavka_navbatim_v1(11,1)`)).tasdiqlash.find(t => Number(t.id) === z7).oz_sorovi, null); await rad('noma-lum@test.uz', { id: z4, status: 'approved', kutilgan_versiya: 1 }, /ZAYAVKA_KIM_NOMALUM/);
  assert.equal((await tasdiq(11, z7, 'rad', 1, 'Qayta yuboring')).ok, true);

  // 4. Orqaga: funksiyalar aynan avvalgidek, belgi qoladi.
  await db.exec(await tanasi(MIG + '.rollback.sql')); assert.deepEqual(await defs(), oldin); assert.equal((await tasdiq(11, z4)).ok, true); assert.match((await zay(z3)).note, /O'zi tasdiqladi/);
  await db.exec('rollback');
  console.log('zayavka-oz-tasdiq-pglite: OK');
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await db.close();
}
