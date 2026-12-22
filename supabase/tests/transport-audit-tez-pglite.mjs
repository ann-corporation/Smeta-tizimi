// 20270214015000: transport auditi natijasi eski shakl bilan BAYTMA-BAYT teng (sintetik) va tezroq; rollback ham tekshiriladi.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const dir = process.env.PGLITE_DIR;
if (!dir) { console.log('PGLITE_DIR yo\'q - o\'tkazib yuborildi'); process.exit(0); }
const { PGlite } = await import(pathToFileURL(join(dir, 'dist/index.js')).href);
const mig = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations');
const oqi = (f) => readFileSync(join(mig, f), 'utf8').replace(/\r/g, '');
const funk = (file, nom) => {
  const s = oqi(file);
  const m = s.match(new RegExp(`create or replace function public\\.${nom}\\([\\s\\S]*?\\n(as \\$(\\w*)\\$)[\\s\\S]*?\\$\\2\\$;`, 'i'));
  assert.ok(m, nom);
  return m[0];
};
const db = new PGlite();
await db.exec(`
  create table t2_qator(id bigint primary key, obyekt_id bigint, versiya_holat text default 'faol', tur text, kat text, kod text, nom text,
    summa numeric, transport_usul text, transport_ish_qator_id bigint, transport_manba_qator_id bigint, transport_zichlik numeric, transport_km numeric);
  create index on t2_qator(obyekt_id);
  create table t2_obyekt(id bigint primary key, kompaniya_id bigint);
  create table t2_nakrutka_podval(id bigint, obyekt_id bigint, kompaniya_id bigint, faol boolean, qatorlar jsonb);
`);
const t = '20270204000600_t2_transport_toliq_v1.sql';
for (const n of ['_t2_transport_tashish_v1', '_t2_transport_nom_soz_v1', '_t2_transport_nom_mos_v1']) await db.exec(funk(t, n));
await db.exec(funk('20270212000700_t2_f2_shartnoma_limit_sklad_v1.sql', '_t2_qator_transport_xato_v1'));
// Sintetik: 3000 material, 60 tashish qatori, bir necha t-km va xato holatlari.
await db.exec(`
  insert into t2_obyekt values (1, 1);
  insert into t2_qator(id, obyekt_id, tur, kat, nom, transport_usul)
    select g, 1, 'mat', 'МАТ', (array['Щебень фракция','Песок речной','Арматура стальная','Кирпич красный','Бетон тяжелый'])[1 + g % 5] || ' ' || g,
           case when g % 97 = 0 then 'tkm' end from generate_series(1, 3000) g;
  insert into t2_qator(id, obyekt_id, tur, kat, kod, nom)
    select 10000 + g, 1, 'bl', 'МАШ', 'С310', 'Перевозка ' || (array['щебня','песка','грунта'])[1 + g % 3] || ' самосвалом' from generate_series(1, 60) g;
  insert into t2_qator(id, obyekt_id, tur, kat, kod, nom, transport_manba_qator_id)
    values (20001, 1, 'rs', 'МАШ', 'Т·КМ', 'т-км', 97), (20002, 1, 'rs', 'МАШ', 'Т·КМ', 'т-км', 97), (20003, 1, 'rs', 'МАТ', 'Т·КМ', 'т-км', 5);
`);
const ol = async () => {
  const b = performance.now();
  const r = await db.query('select public._t2_qator_transport_xato_v1(1)::text as r');
  return { r: r.rows[0].r, ms: Math.round(performance.now() - b) };
};
const eski = await ol();
assert.ok(JSON.parse(eski.r).ogohlantirishlar.length > 100, 'sinov ma\'lumotida ogohlantirish bo\'lishi kerak');
await db.exec(oqi('20270214015000_t2_transport_audit_tez_v1.sql'));
await db.exec(oqi('20270214015000_t2_transport_audit_tez_v1.acceptance.sql'));
const yangi = await ol();
assert.equal(yangi.r, eski.r);
await db.exec(oqi('20270214015000_t2_transport_audit_tez_v1.sql')); // qayta qo'llash xavfsiz
await db.exec(oqi('20270214015000_t2_transport_audit_tez_v1.rollback.sql'));
assert.equal((await ol()).r, eski.r);
console.log(`OK: natija teng; eski ${eski.ms} ms, yangi ${yangi.ms} ms`);
