// QAYTARIM ISHORASI (20270220160000): 100 to'landi, 30 qaytarildi = 70, qaytarim manfiy yoki musbat saqlangan bo'lsa ham.
// Hamma migratsiya yuklangan toza bazada: avval AMALDAGI xato isbotlanadi, keyin migratsiya, acceptance, xulq, takror qo'llash va rollback.
// PGLITE_DIR - paket papkasi; QI_SNAP - (ixtiyoriy) tayyor baza nusxasi: bor bo'lsa o'qiladi, yo'q bo'lsa yoziladi.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { BOSHLANG_SQL, asosJadvallar, migratsiyalarniYurgiz } from './lib/quruvchi-bootstrap.mjs';

const { PGlite } = await import(pathToFileURL(resolve(process.env.PGLITE_DIR || 'C:/Temp/hr-pglite/node_modules/@electric-sql/pglite', 'dist/index.js')).href);
const NOM = '20270220160000_t2_qaytarim_ishora_v1', SNAP = process.env.QI_SNAP;
const mig = (t = '') => readFileSync(new URL(`../migrations/${NOM}${t}.sql`, import.meta.url), 'utf8');
let db;
if (SNAP && existsSync(SNAP)) db = new PGlite({ loadDataDir: new Blob([readFileSync(SNAP)]) });
else {
  db = new PGlite(); await db.exec(BOSHLANG_SQL); await asosJadvallar(db, []); await migratsiyalarniYurgiz(db, { gacha: '20270220159999' });
  if (SNAP) writeFileSync(SNAP, Buffer.from(await (await db.dumpDataDir('none')).arrayBuffer()));
}
await db.waitReady;
const q = async (s, p = []) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
const son = (x) => (x == null ? null : Number(x));

const K = (await one(`insert into t2_kompaniya(nom, toliq_nom, kod, faol) values ('Sinov QI', 'Sinov QI', 'QI1', true) returning id`)).id;
const U = (await one(`insert into t2_foydalanuvchi(login, ism, holat) values ('qi_boss', 'qi_boss', 'faol') returning id`)).id;
await q(`insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values ($1, $2, 'boss', 'faol')`, [U, K]);
const L = (await one(`insert into t2_loyiha(kompaniya_id, nom) values ($1, 'Sinov loyiha') returning id`, [K])).id;
/* Har holat - alohida shartnoma: [nom, yozuvlar, to'g'ri natija] */
const HOLAT = [
  ['manfiy', [['tolov', 100], ['qaytarim', -30]], 70],
  ['musbat', [['tolov', 100], ['qaytarim', 30]], 70],
  ['faqat', [['qaytarim', -30]], -30],
  ['kop', [['avans', 100], ['qaytarim', -30], ['qaytarim', 20]], 50],
  ['ortiq', [['tolov', 100], ['qaytarim', -130]], -30],
  ['oddiy', [['tolov', 100]], 100],
];
const SH = {};
for (const [nom, yozuv] of HOLAT) {
  SH[nom] = (await one(`insert into t2_shartnoma(kompaniya_id, loyiha_id, raqam, taraf, asosiy, holat, jami_nds_bilan) values ($1, $2, $3, 'Buyurtmachi', true, 'faol', 1000) returning id`, [K, L, `QI-${nom}`])).id;
  for (const [tur, summa] of yozuv) await q(`insert into t2_tolov(kompaniya_id, shartnoma_id, sana, summa, tur, holat) values ($1, $2, '2026-12-10', $3, $4, 'faol')`, [K, SH[nom], summa, tur]);
}
const korinish = async (nom) => { const r = await one(`select tolangan, debitor, avans from t2_bux_dashboard where shartnoma_id = $1`, [SH[nom]]); return [son(r.tolangan), son(r.avans)]; };
const svod = async (nom) => { const r = (await one(`select t2_qarz_svod_v1($1, $2) r`, [K, U])).r; assert.equal(r.ok, true); return son(r.qatorlar.find((x) => x.shartnoma_id === SH[nom])?.tolangan); };
const ai = async () => { const r = (await one(`select to_jsonb(t2_agent_fakt_v1($1, $2, array['moliya'], null)) r`, [U, K])).r; return son(JSON.stringify(r).match(/"tolov_jami_som":\s*(-?\d+)/)?.[1]); };
const yozuvlar = async () => JSON.stringify(await q(`select id, summa, tur, holat from t2_tolov order by id`));
const defs = async () => JSON.stringify(await q(`select p.oid::regprocedure::text n, pg_get_functiondef(p.oid) d from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' union all select 'v', pg_get_viewdef('public.t2_bux_dashboard'::regclass) order by 1, 2`));
const bux = async () => JSON.stringify(await q(`select proname, prosrc from pg_proc where proname in ('_t2_bux_kerak_avto', '_t2_bux_kerak_v2') order by 1`));

const oldinDef = await defs(), oldinYozuv = await yozuvlar(), oldinBux = await bux(), oldinAi = await ai();
assert.deepEqual(await korinish('manfiy'), [130, 130], 'amaldagi xato: 130');
assert.equal(await svod('manfiy'), 130);

for (let i = 0; i < 2; i++) { // takror qo'llash zararsiz
  await db.exec(mig()); await db.exec(mig('.acceptance'));
  for (const [nom, , kutilgan] of HOLAT) {
    assert.deepEqual(await korinish(nom), [kutilgan, Math.max(0, kutilgan)], `ko'rinish: ${nom}`);
    assert.equal(await svod(nom), kutilgan, `qarz svodi: ${nom}`);
  }
}
const jami = HOLAT.reduce((a, [, , x]) => a + x, 0);
assert.equal(await ai(), jami, `AI faktlari (oldin ${oldinAi})`);
assert.equal(await yozuvlar(), oldinYozuv, 'to\'lov yozuvlari o\'zgarmagan');
assert.equal(await bux(), oldinBux, 'provodka funksiyalari o\'zgarmagan');
await db.exec(mig('.rollback'));
assert.equal(await defs(), oldinDef, 'rollback: hamma ta\'rif aynan avvalgidek');
console.log(`OK qaytarim ishorasi: ${HOLAT.length} holat, AI jami ${oldinAi} -> ${jami}, takror va rollback`);
