// ROL-MOLIYA-KORINISH-20270212 - 20270212004905 (pto: financial/accounting yo'q; kuzatuvchi: narx.read yo'q) pglite qabul testi. Prodga TEGMAYDI.
// HAQIQIY migratsiya funksiyasi yuklanadi; katalog stub; qo'shimcha ruxsat mexanizmi (coalesce(berilgan, rol default)) 20261017100629 dagi t2_azolik_permissions_v2 shaklida.
// Ishga tushirish: PGLITE_DIR=<...>/node_modules/@electric-sql/pglite node supabase/tests/rol-moliya-korinish-pglite.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const rol = async (r) => (await db.query('select public.t2_role_permissions_v2($1) p', [r])).rows[0].p;
let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };

const KATALOG = ['company.read', 'project.read', 'project.write', 'object.read', 'object.write', 'document.read', 'document.write', 'financial.read', 'financial.write',
  'accounting.read', 'accounting.write', 'accounting.approve', 'f2.read', 'f2.import', 'f2.prepare', 'f2.approve', 'f2.cancel', 'f2.correct', 'smeta.read', 'smeta.write',
  'fakt.read', 'fakt.write', 'narx.read', 'narx.write', 'control.company.read', 'payroll.read', 'payroll.write', 'procurement.read', 'procurement.write', 'warehouse.read',
  'warehouse.receive', 'logistics.read', 'quality.read', 'design.read', 'hr.read', 'hr.tabel.write', 'machinery.read', 'sales.read', 'sales.payment'];
await db.exec(`
  create table public.t2_azolik_ruxsat_qoshimcha(azolik_id bigint, ruxsat text, berilgan boolean);
  create function public.t2_permission_catalog_v2() returns text[] language sql immutable as $$ select array[${KATALOG.map((k) => `'${k}'`).join(',')}] $$;
`);
const src = await readFile(new URL('../migrations/20270212004905_t2_rol_moliya_korinish_v1.sql', import.meta.url), 'utf8');
await db.exec(src.replace(/^revoke[\s\S]*$/m, '')); // service_role yo'q: faqat funksiya yuklanadi
ok('migratsiya funksiyasi yuklandi');

const pto = await rol('pto');
assert.equal(pto.some((x) => x.startsWith('financial.') || x.startsWith('accounting.')), false, 'pto: moliya qolgan');
for (const k of ['f2.approve', 'f2.import', 'smeta.write', 'narx.read', 'narx.write', 'object.write', 'document.write', 'procurement.write']) assert.ok(pto.includes(k), 'pto: ' + k);
ok('pto: financial.*/accounting.* yo\'q, ish huquqlari saqlangan');

const kuz = await rol('kuzatuvchi');
assert.equal(kuz.includes('narx.read'), false);
assert.deepEqual(kuz, ['company.read', 'document.read', 'f2.read', 'fakt.read', 'object.read', 'project.read', 'smeta.read']);
ok('kuzatuvchi: narx.read yo\'q, qolgani aynan avvalgidek');

assert.ok((await rol('rahbar')).includes('financial.read') && (await rol('rahbar')).includes('accounting.read') && !(await rol('rahbar')).includes('financial.write'));
const bug = await rol('bugalter');
for (const k of ['financial.read', 'financial.write', 'accounting.read', 'accounting.write', 'accounting.approve', 'narx.read']) assert.ok(bug.includes(k), 'bugalter: ' + k);
assert.deepEqual(await rol('boss'), KATALOG);
for (const r of ['buyurtmachi', 'pudratchi']) assert.ok((await rol(r)).includes('narx.read'), r + ' ga tegilmagan');
ok('rahbar financial.read, bugalter, boss, buyurtmachi/pudratchi o\'zgarmagan');

// Per-a'zo qo'shimcha (berilgan=true) default ustidan: olib tashlangan huquq a'zoga qaytariladi
await db.exec(`insert into public.t2_azolik_ruxsat_qoshimcha values (1, 'financial.read', true), (1, 'accounting.read', true)`);
const eff = (await db.query(`select coalesce(array_agg(c order by c), '{}') p from unnest(public.t2_permission_catalog_v2()) c
  left join public.t2_azolik_ruxsat_qoshimcha q on q.azolik_id = 1 and q.ruxsat = c where coalesce(q.berilgan, c = any (public.t2_role_permissions_v2('pto')))`)).rows[0].p;
assert.ok(eff.includes('financial.read') && eff.includes('accounting.read') && !eff.includes('financial.write'));
ok('qo\'shimcha ruxsat orqali pto a\'zosiga financial.read qaytarish mumkin');

console.log(`rol-moliya-korinish-pglite: ${n} tekshiruv OK`);
