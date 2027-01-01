// TAKLIFNI OLDINDAN KO'RISH (20270304150000): hamma migratsiya ustida, haqiqiy taklif funksiyalari bilan. Prodga TEGMAYDI.
// Ishga tushirish: PGLITE_DIR=<...>/node_modules/@electric-sql/pglite node supabase/tests/taklif-korish-pglite.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { BOSHLANG_SQL, asosJadvallar, migratsiyalarniYurgiz } from './lib/quruvchi-bootstrap.mjs';

const { PGlite } = await import(process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite');
const db = new PGlite();
const mig = (t = '') => readFileSync(new URL(`../migrations/20270304150000_t2_kirish_taklif_korish_v1${t}.sql`, import.meta.url), 'utf8');
const one = async (s, p) => (await db.query(s, p)).rows[0];
const kor = async (tur, x, ip = 'ip1') => (await one(`select public.t2_kirish_taklif_korish_v1($1, $2, $3) r`, [tur, x, ip])).r;
let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };
const X = (c) => c.repeat(64);

await db.exec(BOSHLANG_SQL); await asosJadvallar(db, []); await migratsiyalarniYurgiz(db, { gacha: '20270304149999' });
await db.exec(mig()); await db.exec(mig());
await db.exec(`
insert into t2_foydalanuvchi(id, login, ism, holat) overriding system value values (1,'a','A','faol');
insert into t2_kompaniya(id, nom, toliq_nom, kod, faol) overriding system value values (900,'Sinov qurilish','K','K900',true),(901,'Yopiq','P','P901',false) on conflict do nothing;
insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values (1,900,'boss','faol');`);

const y = (await one(`select t2_ish_joyi_taklif_yarat_v1(1, 900, $1, 'prorab', 24, 1, 'ichki izoh', gen_random_uuid()) r`, [X('a')])).r; assert.equal(y.ok, true, JSON.stringify(y));
assert.deepEqual(await kor('havola', X('a')), { ok: true, kompaniya: 'Sinov qurilish', rol: 'prorab' });
assert.equal((await kor('telefon', X('a'))).code, 'TAKLIF_YAROQSIZ'); ok('havola: faqat kompaniya nomi va lavozim; xesh boshqa turda ishlamaydi');
await db.exec(`update t2_ish_joyi_taklif set foydalanildi = max_soni`); assert.equal((await kor('havola', X('a'))).code, 'TAKLIF_TOLDI');
await db.exec(`update t2_ish_joyi_taklif set foydalanildi = 0, muddat = now() - interval '1 minute'`); assert.equal((await kor('havola', X('a'))).code, 'TAKLIF_MUDDATI_OTGAN');
await db.exec(`update t2_ish_joyi_taklif set muddat = now() + interval '1 day', kompaniya_id = 901`); assert.equal((await kor('havola', X('a'))).code, 'TAKLIF_YAROQSIZ'); ok('to\'lgan, muddati o\'tgan va yopiq kompaniya havolasi ko\'rinmaydi');

await db.exec(`insert into t2_kirish_taklif(kompaniya_id, ism, telefon_e164, rol, kod_xesh, token_xesh, tugaydi, yaratdi_actor_id) values (900, 'Vali', '+998901234567', 'omborchi', '${X('b')}', '${X('c')}', now() + interval '1 day', 1)`);
const t = await kor('telefon', X('c')); assert.deepEqual(t, { ok: true, kompaniya: 'Sinov qurilish', rol: 'omborchi' });
await db.exec(`update t2_kirish_taklif set urinishlar = 5`); assert.equal((await kor('telefon', X('c'))).code, 'TAKLIF_YAROQSIZ');
await db.exec(`update t2_kirish_taklif set urinishlar = 0, holat = 'ishlatildi'`); assert.equal((await kor('telefon', X('c'))).code, 'TAKLIF_YAROQSIZ'); ok('telefon taklifi: ism va raqam qaytmaydi, ishlatilgan va bloklangani ko\'rinmaydi');

await db.exec(`insert into t2_tomon_aloqa(taklif_kompaniya_id, taklif_rol, qabul_rol, holat, havola_holat, kod_xesh, kod_muddati, taklif_actor_id, qabul_nom, qabul_inn) values (900, 'pudratchi', 'subpudratchi', 'taklif', 'ochiq', '${X('d')}', now() + interval '1 day', 1, 'Maxfiy', '123456789')`);
assert.deepEqual(await kor('kompaniya', X('d')), { ok: true, kompaniya: 'Sinov qurilish', rol: 'subpudratchi' });
await db.exec(`update t2_tomon_aloqa set havola_holat = 'bekor'`); assert.equal((await kor('kompaniya', X('d'))).code, 'TAKLIF_YAROQSIZ'); ok('kompaniya taklifi: kirmasdan ham kim chaqirgani ko\'rinadi, STIR qaytmaydi');

for (const [a, b] of [['havola', 'qisqa'], ['boshqa', X('a')], [null, X('a')], ['havola', null]]) assert.equal((await kor(a, b)).code, 'TAKLIF_YAROQSIZ');
let r; for (let i = 0; i < 61; i++) r = await kor('havola', X('e'), 'ip2'); assert.equal(r.code, 'LIMIT'); assert.equal((await kor('havola', X('e'), 'ip3')).code, 'TAKLIF_YAROQSIZ'); ok('bitta IP dan soatiga 60 ta urinish');
for (const rol of ['anon', 'authenticated']) assert.equal((await one(`select has_function_privilege($1, 'public.t2_kirish_taklif_korish_v1(text,text,text)', 'execute') h`, [rol])).h, false);
await db.exec(mig('.acceptance')); ok('acceptance SQL o\'tdi');
await db.exec(mig('.rollback')); assert.equal((await one(`select to_regprocedure('public.t2_kirish_taklif_korish_v1(text,text,text)') f`)).f, null); ok('rollback');
await db.close(); console.log(`taklif-korish: ${n} ta tekshiruv o'tdi`);
