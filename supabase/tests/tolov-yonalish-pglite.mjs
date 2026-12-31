// TO'LOV YO'NALISHI (20270303100100): subpudratchiga TO'LAGAN pul buyurtmachidan KELGAN pul bo'lib hisoblanmaydi.
// Hamma migratsiya yuklangan toza bazada: avval AMALDAGI xato isbotlanadi, keyin migratsiya, acceptance, xulq, takror qo'llash va rollback.
// PGLITE_DIR - paket papkasi; TY_SNAP - (ixtiyoriy) tayyor baza nusxasi: bor bo'lsa o'qiladi, yo'q bo'lsa yoziladi.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { BOSHLANG_SQL, asosJadvallar, migratsiyalarniYurgiz } from './lib/quruvchi-bootstrap.mjs';

const { PGlite } = await import(pathToFileURL(resolve(process.env.PGLITE_DIR || 'C:/Temp/hr-pglite/node_modules/@electric-sql/pglite', 'dist/index.js')).href);
const NOM = '20270303100100_t2_tolov_yonalish_v1', SNAP = process.env.TY_SNAP;
const mig = (t = '') => readFileSync(new URL(`../migrations/${NOM}${t}.sql`, import.meta.url), 'utf8');
let db;
if (SNAP && existsSync(SNAP)) db = new PGlite({ loadDataDir: new Blob([readFileSync(SNAP)]) });
else {
  db = new PGlite(); await db.exec(BOSHLANG_SQL); await asosJadvallar(db, []); await migratsiyalarniYurgiz(db, { gacha: '20270303100099' });
  if (SNAP) writeFileSync(SNAP, Buffer.from(await (await db.dumpDataDir('none')).arrayBuffer()));
}
await db.waitReady;
const q = async (s, p = []) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
const son = (x) => (x == null ? null : Number(x));

/* Hisobot sahifasi ko'rinishlari repo migratsiyalarida yo'q (asos sxemadan): jonli bazadagi tuzilishi, 2026-12-31, faqat ta'rif. */
const ISHORA = (t, b) => `sum(case when ${t}.summa ${b} 0::numeric then ${b === '<' ? '-' : ''}${t}.summa else 0::numeric end)`;
await db.exec(`
  drop view if exists public.v_boss_init; drop view if exists public.v_boss_data;
  create view public.v_boss_data as
    select o.kompaniya_id, o.nom as kategoriya, ${ISHORA('tl', '>')} as kirim, ${ISHORA('tl', '<')} as chiqim
      from t2_obyekt o join t2_tolov tl on tl.obyekt_id = o.id and tl.holat = 'faol' group by o.kompaniya_id, o.nom
    union all select kompaniya_id, 'Xarajat: ' || coalesce(toifa, 'boshqa'), 0, sum(summa) from t2_xarajat where holat = 'faol' group by kompaniya_id, toifa;
  create view public.v_boss_init as
    select k.id as kompaniya_id, coalesce(t.daromad, 0::numeric) as daromad, coalesce(t.chiqim_tolov, 0::numeric) + coalesce(x.jami_xarajat, 0::numeric) as xarajat,
           coalesce(t.daromad, 0::numeric) - (coalesce(t.chiqim_tolov, 0::numeric) + coalesce(x.jami_xarajat, 0::numeric)) as foyda,
           coalesce(t.daromad, 0::numeric) - (coalesce(t.chiqim_tolov, 0::numeric) + coalesce(x.jami_xarajat, 0::numeric)) as kassa
      from t2_kompaniya k
      left join (select t2_tolov.kompaniya_id, ${ISHORA('t2_tolov', '>')} as daromad, ${ISHORA('t2_tolov', '<')} as chiqim_tolov
                   from t2_tolov where t2_tolov.holat = 'faol' group by t2_tolov.kompaniya_id) t on t.kompaniya_id = k.id
      left join (select kompaniya_id, sum(summa) as jami_xarajat from t2_xarajat where holat = 'faol' group by kompaniya_id) x on x.kompaniya_id = k.id;
  revoke all on public.v_boss_init, public.v_boss_data from public, anon, authenticated;`);

const K = (await one(`insert into t2_kompaniya(nom, toliq_nom, kod, faol) values ('Sinov TY', 'Sinov TY', 'TY1', true) returning id`)).id;
const U = (await one(`insert into t2_foydalanuvchi(login, ism, holat) values ('ty_boss', 'ty_boss', 'faol') returning id`)).id;
await q(`insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values ($1, $2, 'boss', 'faol')`, [U, K]);
const L = (await one(`insert into t2_loyiha(kompaniya_id, nom) values ($1, 'Sinov loyiha') returning id`, [K])).id;
const O = (await one(`insert into t2_obyekt(kompaniya_id, loyiha_id, nom) values ($1, $2, 'Sinov obyekt') returning id`, [K, L])).id;
const sh = async (raqam, asosiy) => (await one(`insert into t2_shartnoma(kompaniya_id, loyiha_id, raqam, taraf, asosiy, holat, jami_nds_bilan) values ($1, $2, $3, 'Taraf', $4, 'faol', 1000) returning id`, [K, L, raqam, asosiy])).id;
const BUYURTMACHI = await sh('TY-1', true), SUB = await sh('TY-SUB', false);
const BUGUN = (await one(`select current_date::text d`)).d; // «shu oy» yig'indilari ham sinalsin, yil almashganda eskirmasin
const tolov = async (shartnoma, summa, tur = 'tolov', holat = 'faol') => (await one(
  `insert into t2_tolov(kompaniya_id, shartnoma_id, obyekt_id, sana, summa, tur, holat) values ($1, $2, $3, $4, $5, $6, $7) returning id`, [K, shartnoma, O, BUGUN, summa, tur, holat])).id;

const raqamlar = async () => {
  const panel = (await one(`select t2_rahbar_panel_v1($1, $2, $3, $3) r`, [K, U, BUGUN])).r;
  const moliya = (await one(`select t2_moliya_tahlil_v1($1, $2) r`, [K, U])).r;
  const ai = (await one(`select to_jsonb(t2_agent_fakt_v1($1, $2, array['moliya'], null)) r`, [U, K])).r;
  const grafik = (await one(`select public._t2_grafik_json_v1($1) r`, [O])).r;
  const hisobot = await one(`select daromad, xarajat, kassa from v_boss_init where kompaniya_id = $1`, [K]);
  const obyekt = await one(`select kirim, chiqim from v_boss_data where kompaniya_id = $1 and kategoriya = 'Sinov obyekt'`, [K]);
  return { panel, moliya, ai, grafik: grafik.tolov_oylik,
    daromad: son(hisobot.daromad), xarajat: son(hisobot.xarajat), kassa: son(hisobot.kassa), kirim: son(obyekt?.kirim), chiqim: son(obyekt?.chiqim) };
};
const defs = async () => JSON.stringify(await q(`select p.oid::regprocedure::text n, pg_get_functiondef(p.oid) d from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
  union all select 'v:' || c.relname, pg_get_viewdef(c.oid) from pg_class c where c.relname in ('v_boss_init', 'v_boss_data') order by 1`));
/* Ikki natija orasidagi farqli yo'llar: { 'panel.umumiy.tolandi.jami': [oldin, keyin] } */
const farq = (a, b, yol = '', out = {}) => {
  if (a && b && typeof a === 'object' && typeof b === 'object') for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) farq(a[k], b[k], yol ? `${yol}.${k}` : k, out);
  else if (a !== b && !yol.endsWith('generated_at')) out[yol] = [a, b];
  return out;
};
await tolov(BUYURTMACHI, 100); await tolov(BUYURTMACHI, -10, 'qaytarim');
const defs0 = await defs(), toza = await raqamlar();
await db.exec(mig()); await db.exec(mig('.acceptance'));
assert.deepEqual(farq(toza, await raqamlar()), {}, 'subga to\'lov yo\'q bazada HAMMA raqam aynan avvalgidek');
await db.exec(mig('.rollback'));
assert.equal(await defs(), defs0, 'rollback: hamma ta\'rif aynan avvalgidek');

await tolov(SUB, 15); await tolov(SUB, -4, 'qaytarim'); await tolov(SUB, 50, 'tolov', 'bekor');
const xato = await raqamlar();
const oldin = farq(toza, xato);
assert.deepEqual(oldin['panel.kartalar.debitor.qiymat'], [-90, -101], 'amaldagi xato: buyurtmachi qarzi subga to\'lov (15 - 4) ga kam');
assert.deepEqual([oldin['panel.kartalar.tolandi.jami'], oldin.kirim, oldin['grafik.0.summa']], [[90, 101], [100, 115], [90, 101]]);
assert.ok(Object.keys(oldin).filter((y) => y.startsWith('ai.')).length >= 2, 'AI faktlari: jami va shu oy');
assert.ok(Object.keys(oldin).length >= 20, 'xato 20 dan ortiq raqamga tarqalgan');

for (let i = 0; i < 2; i++) { // takror qo'llash zararsiz
  await db.exec(mig()); await db.exec(mig('.acceptance'));
  /* Panel, moliya, AI, grafik: subga to'lovni UMUMAN sezmaydi. Hisobotda u chiqim (15), subdan qaytgani kirim (4), kassa = 100 - 10 - 15 + 4. */
  assert.deepEqual(farq(toza, await raqamlar()), { daromad: [100, 104], xarajat: [10, 25], kassa: [90, 79], kirim: [100, 104], chiqim: [10, 25] });
}
const svod = (await one(`select t2_qarz_svod_v1($1, $2) r`, [K, U])).r.qatorlar;
assert.equal(son(svod.find((x) => x.shartnoma_id === SUB)?.tolangan), 11, 'subpudrat shartnomasining o\'z hisobi joyida');
assert.equal(son(svod.find((x) => x.shartnoma_id === BUYURTMACHI)?.tolangan), 90);

/* Langar o'zgargan (drift) bazada migratsiya jimgina o'tib ketmaydi, to'xtaydi */
await db.exec(mig('.rollback'));
assert.deepEqual(farq(xato, await raqamlar()), {}, 'rollback: natijalar ham avvalgidek');
assert.equal(await defs(), defs0, 'rollback: ta\'riflar aynan avvalgidek');
const g = (await one(`select pg_get_functiondef('public._t2_grafik_json_v1(bigint)'::regprocedure) d`)).d;
await db.exec(g.replace("t.holat = 'faol'", "t.holat in ('faol')"));
await assert.rejects(db.exec(mig()), /TOLOV_YONALISH: _t2_grafik_json_v1 langari 0 marta/);
console.log(`OK to'lov yo'nalishi: xato ${Object.keys(oldin).length} raqamda edi, endi panel/moliya/AI/grafikda 0; hisobotda chiqim; takror, rollback, drift`);
