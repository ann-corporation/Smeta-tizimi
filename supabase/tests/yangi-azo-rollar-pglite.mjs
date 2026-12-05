// YANGI A'ZO ROLLARI (20270208000700) — kontrakt testi (sintetik PostgreSQL, pglite; prodga tegmaydi).
//   1. OLDINGI holat: t2_permission_catalog_v2 / t2_role_permissions_v2 / _t2_kirish_taklif_rol_yaroqli_v1 / _t2_rol_daraja_v1 /
//      t2_ish_joyi_taklif_yarat_v1 — HAQIQIY migratsiya fayllaridagi eng oxirgi ta'rif (20270208000700 GACHA) yuklanadi va
//      har mavjud rolning chiqishi SURATGA olinadi (nusxa emas: qiymat oldingi funksiya tanasining o'zidan).
//   2. Migratsiya qo'llanadi (haqiqiy fayl) → 7 yangi rol AYNAN egasi bergan to'plamni oladi; har mavjud rol chiqishi suratga teng;
//      noma'lum rol — bo'sh; taklif cheklovi/RPC/telefon-taklif/daraja yangi rollarni taniydi; dala huquqi kengaymaydi.
//   3. Qabul SQL (acceptance) ishlaydi (oltin md5 bilan).
//   4. Rollback: yangi rolli a'zo bo'lsa — ROLLBACK_BLOCKED; bo'lmasa — funksiya tanalari, cheklov va chiqishlar AYNAN oldingisiga qaytadi.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { MIG_DIR, songiTarif, faylIboralari } from './lib/migratsiya-yuklash.mjs';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const Q = async (sql, p) => (await db.query(sql, p)).rows;
const MIG = '20270208000700_t2_yangi_azo_rollar_v1';
const fayl = (sfx) => readFileSync(MIG_DIR + MIG + sfx, 'utf8');

const MAVJUD = ['boss', 'admin', 'superadmin', 'rahbar', 'bugalter', 'pto', 'prorab', 'buyurtmachi', 'pudratchi', 'kuzatuvchi',
  'omborchi', 'mexanik', 'kadr', 'taminotchi', 'usta', 'brigadir', 'haydovchi', 'inspektor', 'loyihachi', 'sotuvchi'];
const NOMALUM = ['nomalum_rol', '', 'BOSS', 'yurist ', 'owner'];
const YANGI = {
  yurist: ['company.read', 'project.read', 'object.read', 'document.read', 'document.write'],
  laborant: ['company.read', 'object.read', 'document.read', 'document.write', 'quality.read', 'quality.inspect'],
  dispetcher: ['company.read', 'object.read', 'document.read', 'logistics.read', 'logistics.dispatch', 'machinery.read', 'machinery.log'],
  sifat: ['company.read', 'object.read', 'document.read', 'fakt.read', 'quality.read', 'quality.inspect', 'quality.decide'],
  mehnat_muhofaza: ['company.read', 'object.read', 'document.read', 'document.write', 'quality.read', 'quality.inspect'],
  tender: ['company.read', 'project.read', 'document.read', 'procurement.read', 'procurement.write', 'procurement.approve', 'narx.read', 'smeta.read'],
  ekspert: ['company.read', 'project.read', 'object.read', 'document.read', 'document.write', 'smeta.read', 'narx.read'],
};
const YANGI_ROLLAR = Object.keys(YANGI);
const sort = (a) => [...(a ?? [])].sort();

// ───────── 1. minimal sxema (faqat rol ro'yxati tegadigan jadvallar) + OLDINGI haqiqiy ta'riflar ─────────
await db.exec(`
  create table public.t2_azolik (id bigint generated always as identity primary key, foydalanuvchi_id bigint, kompaniya_id bigint,
    rol text not null, holat text not null default 'faol' check (holat in ('faol','bekor')));
  create table public.t2_ish_joyi_taklif (id bigint generated always as identity primary key, kompaniya_id bigint, kod_xesh text,
    rol text not null, muddat timestamptz, max_soni int, izoh text, yaratdi_actor_id bigint);
  create table public.t2_kirish_taklif (id bigint generated always as identity primary key, rol text not null);
  create table public.t2_onboarding_command_log (operation_id uuid primary key, actor_id bigint, command text, natija jsonb);
  create function public.t2_actor_kompaniya_azo_tekshir(bigint, bigint) returns void language sql as 'select';
  create function public.t2_require_permission_v2(bigint, bigint, text) returns void language sql as 'select';
  create function public.t2_audit_yoz(bigint, text, text, bigint, text, text, text) returns void language sql as 'select';
`);
const GACHA = { gacha: MIG };
const OLDINGI = {
  katalog: songiTarif('t2_permission_catalog_v2', 0, GACHA),
  rp: songiTarif('t2_role_permissions_v2', 1, GACHA),
  yaroqli: songiTarif('_t2_kirish_taklif_rol_yaroqli_v1', 2, GACHA),
  daraja: songiTarif('_t2_rol_daraja_v1', 1, GACHA),
  taklifYarat: songiTarif('t2_ish_joyi_taklif_yarat_v1', 8, GACHA),
};
for (const t of Object.values(OLDINGI)) await db.exec(t.sql);
// t2_ish_joyi_taklif_yarat_v1 ning «sotuvchi» yamog'i 20261124000000 da DO blok (pg_get_functiondef + replace) — HAQIQIY blok qayta o'ynaladi.
const sotuvYamoq = faylIboralari('20261124000000_t2_uy_sotuv_v1.sql', (x) => /^do\s/i.test(x) && x.includes('t2_ish_joyi_taklif_yarat_v1'));
assert.equal(sotuvYamoq.length, 1, "20261124000000 taklif yamog'i topilmadi");
await db.exec(sotuvYamoq[0]);
// Cheklov — oldingi oxirgi holat (20261124000000 dagi DO blok bilan bir xil ro'yxat).
await db.exec(`alter table public.t2_ish_joyi_taklif add constraint t2_ish_joyi_taklif_rol_check check (rol = any (array[
  'rahbar','bugalter','pto','prorab','buyurtmachi','pudratchi','kuzatuvchi','omborchi','mexanik','kadr','taminotchi','usta','brigadir',
  'haydovchi','inspektor','loyihachi','sotuvchi']::text[]))`);
assert.equal(OLDINGI.rp.fayl, '20261124000000_t2_uy_sotuv_v1.sql', 'oldingi t2_role_permissions_v2 manbasi kutilmagan');

const holat = async () => {
  const rp = {};
  for (const r of [...MAVJUD, ...NOMALUM, ...YANGI_ROLLAR]) rp[r] = sort((await Q('select public.t2_role_permissions_v2($1) as p', [r]))[0].p);
  rp['<null>'] = sort((await Q('select public.t2_role_permissions_v2(null) as p'))[0].p);
  const yaroqli = {}, daraja = {};
  for (const r of [...MAVJUD, ...NOMALUM, ...YANGI_ROLLAR]) {
    yaroqli[r] = (await Q(`select public._t2_kirish_taklif_rol_yaroqli_v1($1,'boshqaruv') b, public._t2_kirish_taklif_rol_yaroqli_v1($1,'dala') d`, [r]))[0];
    daraja[r] = (await Q('select public._t2_rol_daraja_v1($1) d', [r]))[0].d;
  }
  const tana = {};
  for (const f of ['t2_role_permissions_v2', '_t2_kirish_taklif_rol_yaroqli_v1', '_t2_rol_daraja_v1', 't2_ish_joyi_taklif_yarat_v1', 't2_permission_catalog_v2'])
    tana[f] = (await Q(`select pg_get_functiondef(p.oid) d from pg_proc p where p.proname = $1 and p.pronamespace = 'public'::regnamespace`, [f]))[0].d;
  const cheklov = (await Q(`select pg_get_constraintdef(oid) d from pg_constraint where conname = 't2_ish_joyi_taklif_rol_check'`))[0].d;
  return { rp, yaroqli, daraja, tana, cheklov };
};
const OLD = await holat();
assert.ok(OLD.tana.t2_ish_joyi_taklif_yarat_v1.includes("'loyihachi', 'sotuvchi')"), "oldingi taklif RPC da sotuvchi yo'q");
// Suratning o'zi mantiqiy: oldin yangi rollar umuman yo'q (bo'sh), noma'lum rol bo'sh.
for (const r of [...YANGI_ROLLAR, ...NOMALUM, '<null>']) assert.deepEqual(OLD.rp[r], [], `oldin ${r} bo'sh bo'lishi kerak`);
for (const r of MAVJUD) assert.ok(OLD.rp[r].length > 0, `oldin ${r} bo'sh`);

// ───────── 2. migratsiya ─────────
await db.exec(fayl('.sql'));
const NEW = await holat();
for (const r of MAVJUD) assert.deepEqual(NEW.rp[r], OLD.rp[r], `MAVJUD rol o'zgardi: ${r}`);
for (const r of [...NOMALUM, '<null>']) assert.deepEqual(NEW.rp[r], [], `noma'lum rol bo'sh emas: ${r}`);
const katalog = (await Q('select public.t2_permission_catalog_v2() k'))[0].k;
assert.equal(NEW.tana.t2_permission_catalog_v2, OLD.tana.t2_permission_catalog_v2, 'katalog o\'zgarmasligi kerak');
for (const [r, kutilgan] of Object.entries(YANGI)) {
  assert.deepEqual(NEW.rp[r], sort(kutilgan), `yangi rol to'plami: ${r}`);
  for (const k of kutilgan) assert.ok(katalog.includes(k), `${r}: ${k} katalogda yo'q`);
  // document.read → f2/smeta kengaytmasi QO'LLANMAGAN
  for (const yoq of ['f2.read', 'f2.approve', 'smeta.write', 'narx.write', 'fakt.write', 'financial.read', 'company.member.manage'])
    if (!kutilgan.includes(yoq)) assert.ok(!NEW.rp[r].includes(yoq), `${r}: ortiqcha ${yoq}`);
  assert.equal(NEW.yaroqli[r].b, true, `telefon-taklif boshqaruv: ${r}`);
  assert.equal(NEW.yaroqli[r].d, false, `dala huquqi kengaydi: ${r}`);
  assert.ok([30, 40].includes(NEW.daraja[r]), `daraja: ${r}`);
}
for (const r of [...MAVJUD, ...NOMALUM]) {
  assert.deepEqual(NEW.yaroqli[r], OLD.yaroqli[r], `telefon-taklif mavjud rol o'zgardi: ${r}`);
  assert.equal(NEW.daraja[r], OLD.daraja[r], `daraja mavjud rol o'zgardi: ${r}`);
}
// Havola-taklif: cheklov va RPC yangi rollarni qabul qiladi, boss/noma'lum — rad.
const taklif = async (rol) => (await Q(`select public.t2_ish_joyi_taklif_yarat_v1(1, 1, repeat('a', 64), $1, 24, 5, null, gen_random_uuid()) r`, [rol]))[0].r;
for (const r of YANGI_ROLLAR) assert.equal((await taklif(r)).ok, true, `havola-taklif: ${r}`);
for (const r of ['boss', 'admin', 'nomalum_rol']) assert.equal((await taklif(r)).code, 'ROL_NOTOGRI', `havola-taklif rad: ${r}`);
assert.equal((await taklif('sotuvchi')).ok, true, 'sotuvchi havola-taklifi buzildi');
await assert.rejects(db.query(`insert into public.t2_ish_joyi_taklif (rol) values ('boss')`), /t2_ish_joyi_taklif_rol_check/);
// Idempotent: qayta qo'llash ro'yxatni ikki marta qo'shmaydi.
await db.exec(fayl('.sql'));
assert.equal((await holat()).tana.t2_ish_joyi_taklif_yarat_v1, NEW.tana.t2_ish_joyi_taklif_yarat_v1, 'qayta qo\'llash idempotent emas');

// ───────── 3. qabul SQL ─────────
await db.exec(fayl('.acceptance.sql'));

// ───────── 4. rollback ─────────
await db.exec(`insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id, rol, holat) values (7, 1, 'yurist', 'bekor')`);
await assert.rejects(db.exec(fayl('.rollback.sql')), /ROLLBACK_BLOCKED/, 'yangi rolli a\'zo bo\'lsa rollback to\'xtashi kerak');
await db.exec('rollback').catch(() => {});
await db.exec(`delete from public.t2_azolik`);
await assert.rejects(db.exec(fayl('.rollback.sql')), /ROLLBACK_BLOCKED.*havola-taklif/, 'yangi rolli havola-taklif bo\'lsa rollback to\'xtashi kerak');
await db.exec('rollback').catch(() => {});
await db.exec(`delete from public.t2_ish_joyi_taklif where rol <> 'sotuvchi'`);
await db.exec(fayl('.rollback.sql'));
const RB = await holat();
for (const f of Object.keys(OLD.tana)) assert.equal(RB.tana[f], OLD.tana[f], `rollback tanasi aynan oldingisi emas: ${f}`);
assert.equal(RB.cheklov, OLD.cheklov, 'rollback cheklovi aynan oldingisi emas');
assert.deepEqual(RB.rp, OLD.rp, 'rollback chiqishlari oldingisi emas');
assert.deepEqual(RB.yaroqli, OLD.yaroqli);
assert.deepEqual(RB.daraja, OLD.daraja);

console.log(`OK yangi-azo-rollar: ${YANGI_ROLLAR.length} yangi rol aniq; ${MAVJUD.length} mavjud rol o'zgarmagan; noma'lum bo'sh; acceptance + rollback (blok + aynan tiklash).`);
