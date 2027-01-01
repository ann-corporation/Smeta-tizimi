// Idora migratsiyalari (20270303210000–210800) BIR ZANJIR: hammasi qo'llangan bazada qabul fayllari o'tadi; teskari tartibda qaytarish har biri qulamaydi;
// qayta qo'llaganda funksiyalar aynan o'sha holatga keladi (bir funksiyani ikki migratsiya yamaganda biri ikkinchisini yo'qotmaydi). Sintetik ma'lumot.
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/idora-zanjir-pglite.mjs
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { ptoDunyo, migratsiya } from './lib/pto-oylik.mjs';

const { db, sql } = await ptoDunyo();
const ZANJIR = readdirSync(new URL('../migrations/', import.meta.url)).filter((f) => /^202703032[1]0\d{3}_.*(?<!rollback|acceptance)\.sql$/.test(f)).map((f) => f.slice(0, -4)).sort();
assert.ok(ZANJIR.length >= 9, 'zanjir topildi: ' + ZANJIR.length);
const oqi = (n, s) => readFileSync(migratsiya(n + s), 'utf8');
const holat = async () => Object.fromEntries((await sql(`select oid::regprocedure::text f, md5(pg_get_functiondef(oid) || coalesce(proacl::text, '')) d from pg_proc where pronamespace = 'public'::regnamespace and prokind = 'f' order by 1`)).map((x) => [x.f, x.d]));
const farq = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => a[k] !== b[k]).sort();
const TOLIQ = await holat();
for (const n of ZANJIR) await db.exec(oqi(n, '.acceptance.sql'));
assert.deepEqual(farq(TOLIQ, await holat()), [], 'qabul fayllari iz qoldirmaydi');
const oraliq = [];
for (const n of [...ZANJIR].reverse()) { oraliq.push(await holat()); await db.exec(oqi(n, '.rollback.sql')); }
const ASL = await holat();
assert.deepEqual(Object.keys(ASL).filter((k) => /kassir|texnik_qaror_navbat|idora/.test(k)), [], 'yangi funksiyalar qolmadi');
assert.ok(farq(ASL, TOLIQ).length > 40);
for (const n of ZANJIR) { await db.exec(oqi(n, '.sql')); assert.deepEqual(farq(oraliq.pop(), await holat()), [], 'qayta qo\'llash aynan: ' + n); await db.exec(oqi(n, '.acceptance.sql')); }
for (const n of ZANJIR) await db.exec(oqi(n, '.sql'));
assert.deepEqual(farq(TOLIQ, await holat()), [], 'takror qo\'llash hech narsani o\'zgartirmaydi (tartib buzilsa ham)');
console.log(`OK idora-zanjir: ${ZANJIR.length} migratsiya, ${farq(ASL, TOLIQ).length} funksiya farqi`);
