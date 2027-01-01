// 20270303210995: uch yangi hujjat turi fayl ruxsati ro'yxatida. 20270303210600 bor va yo'q bazada; sintetik, prodga ulanmaydi.
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/fayl-tur-texnika-pglite.mjs
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const RT = process.env.PGLITE_DIR;
const { PGlite } = await import(RT ? pathToFileURL(resolve(RT, 'dist/index.js')).href : '@electric-sql/pglite');
const url = (f) => new URL(`../migrations/${f}.sql`, import.meta.url); const N = '20270303210995_t2_fayl_tur_texnika_v1'; const mig = (q = '') => readFileSync(url(N + q), 'utf8');
const db = new PGlite();
await db.exec(mig()); await db.exec(mig('.acceptance')); await db.exec(mig('.rollback')); // ro'yxat funksiyasi yo'q baza: jim o'tadi
// Haqiqiy ta'rif shu tarmoqda bo'lsa o'shandan, bo'lmasa bir xil shakldagi qisqa nusxadan.
const ASOS = '20270303210600_t2_disk_topshiriq_darvoza_v1';
const haqiqiy = existsSync(url(ASOS)) ? /create or replace function public\._t2_hm_ochiq_tur_v1[\s\S]*?\$\$;/.exec(readFileSync(url(ASOS), 'utf8'))[0] : null;
await db.exec(haqiqiy ?? `create or replace function public._t2_hm_ochiq_tur_v1(p_tur text) returns boolean language sql immutable set search_path = public, pg_temp as $$
  select p_tur ~ '^(aosr|jurnal|lab|xavf|akt_sinov|loyiha)(_|$)' or p_tur = any (string_to_array(
    'chizma chizma_reviziya texnik_topshiriq defekt_vedomost kadastr_royxat', ' ')) $$;`);
const ochiq = async (...t) => (await db.query('select x, public._t2_hm_ochiq_tur_v1(x) o from unnest($1::text[]) x', [t])).rows.map((r) => r.o);
const YANGI = ['texnologik_karta', 'texnika_defekt_vedomost', 'texnika_to_grafik']; const ESKI = ['chizma', 'defekt_vedomost', 'kadastr_royxat']; const YOPIQ = ['f2_hujjat', 'gsm', 'texnika_tamir', 'nomalum', ''];
assert.deepEqual(await ochiq(...YANGI), [false, false, false]);
for (let i = 0; i < 2; i++) { await db.exec(mig()); assert.deepEqual(await ochiq(...YANGI, ...ESKI), Array(6).fill(true)); assert.deepEqual(await ochiq(...YOPIQ), Array(5).fill(false), 'pulli va nomalum tur ochilmaydi'); }
await db.exec(mig('.acceptance')); await db.exec(mig('.rollback'));
assert.deepEqual(await ochiq(...YANGI, ...ESKI), [false, false, false, true, true, true]);
await db.close(); console.log(`fayl-tur-texnika-pglite: OK (${haqiqiy ? 'haqiqiy tarif' : 'qisqa nusxa'})`);
