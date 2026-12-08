// 20270212002000_t2_ai_natija_hajm_v1 uchun lokal sintetik test (real ma'lumot yo'q, prodga ulanmaydi).
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/ai-natija-hajm-pglite.mjs
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const runtime = process.env.PGLITE_DIR;
const { PGlite } = await import(runtime ? pathToFileURL(resolve(runtime, 'dist/index.js')).href : '@electric-sql/pglite');
const db = new PGlite();
const val = async (sql) => Object.values((await db.query(sql)).rows[0])[0];
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
await db.exec(`create table t2_ai_natija (
  id bigint generated always as identity primary key, sarlavha text not null default 'sarlavha',
  bandlar jsonb not null default '[]'::jsonb check (jsonb_typeof(bandlar) = 'array' and length(bandlar::text) <= 12000));`);
await db.exec(await readFile(new URL('../migrations/20270212002000_t2_ai_natija_hajm_v1.sql', import.meta.url), 'utf8'));

// 1) band: royxat (massiv) kesiladi, kichik royxat o'zgarmaydi
ok((await val(`select length(public._t2_ai_band_v1('t',1,'m', (select jsonb_agg('element-' || g) from generate_series(1,500) g))::text)`)) < 1500, 'massiv royxat cheklanadi');
ok((await val(`select public._t2_ai_band_v1('t',1,'m','[1,2]'::jsonb) = '{"tur":"t","daraja":1,"matn":"m","royxat":[1,2]}'::jsonb`)) === true, 'kichik royxat o\'zgarmaydi');
// 2) obyekt: ichki namuna 3 taga
const nam = await val(`select jsonb_array_length(public._t2_ai_band_v1('t',1,'m', jsonb_build_object('kod','x','namuna',(select jsonb_agg(repeat('n',100) || g) from generate_series(1,20) g))) -> 'royxat' -> 'namuna')`);
ok(Number(nam) === 3, 'namuna 3 taga qisqardi');
ok((await val(`select public._t2_ai_band_v1('t',1,'m', jsonb_build_object('a', repeat('x', 5000))) -> 'royxat' ->> 'qisqartirildi'`)) === 'true', 'baribir katta -> qisqartirildi');
// 3) 30 ta katta band to'g'ridan-to'g'ri (band funksiyasisiz) -> trigger CHECK dan o'tkazadi
await db.exec(`insert into t2_ai_natija(bandlar) select jsonb_agg(jsonb_build_object('tur','k','daraja',1,'matn',repeat('m',300),'royxat',jsonb_build_array(repeat('z',400)))) from generate_series(1,50)`);
const len = Number(await val(`select length(bandlar::text) from t2_ai_natija order by id desc limit 1`));
ok(len <= 12000, `50 band <= 12000 (${len})`);
ok((await val(`select bandlar -> -1 ->> 'tur' from t2_ai_natija order by id desc limit 1`)) === 'qisqartirildi', 'oxirgi band = qisqartirildi');
await db.exec(`insert into t2_ai_natija(bandlar) select jsonb_agg(jsonb_build_object('tur','k','daraja',1,'matn',repeat('m',300),'royxat',jsonb_build_array(repeat('z',400)))) from generate_series(1,30)`);
ok(Number(await val(`select length(bandlar::text) from t2_ai_natija order by id desc limit 1`)) <= 12000, '30 band <= 12000');
// 4) kichik bandlar o'zgarmaydi
await db.exec(`insert into t2_ai_natija(bandlar) values ('[{"tur":"a","daraja":0,"matn":"x","royxat":[1,2,3]}]')`);
ok((await val(`select bandlar = '[{"tur":"a","daraja":0,"matn":"x","royxat":[1,2,3]}]'::jsonb from t2_ai_natija order by id desc limit 1`)) === true, 'kichik bandlar o\'zgarmadi');
// 5) UPDATE ham himoyalangan; CHECK yumshatilmagan (massiv bo'lmasa xato)
await db.exec(`update t2_ai_natija set bandlar = (select jsonb_agg(jsonb_build_object('tur','k','matn',repeat('m',300),'royxat','[]'::jsonb)) from generate_series(1,60)) where id = 1`);
ok(Number(await val(`select length(bandlar::text) from t2_ai_natija where id = 1`)) <= 12000, 'UPDATE ham <= 12000');
await assert.rejects(db.exec(`insert into t2_ai_natija(bandlar) values ('{}')`)); checks++;
console.log(`OK: ${checks} tekshiruv`);
