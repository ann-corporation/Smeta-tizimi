// PROVODKADA QAYTARIM ISHORASI (20270220190000): 100 to'landi, 30 qaytarildi = 70, qaytarim manfiy yoki musbat saqlangan bo'lsa ham; To'lovlar bilan teng.
// Hamma migratsiya yuklangan toza bazada: avval AMALDAGI xato isbotlanadi, keyin migratsiya, acceptance, haqiqiy sinxron, OSV, takror qo'llash va rollback.
// PGLITE_DIR - paket papkasi; BQ_SNAP - (ixtiyoriy) tayyor baza nusxasi: bor bo'lsa o'qiladi, yo'q bo'lsa yoziladi.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { BOSHLANG_SQL, asosJadvallar, migratsiyalarniYurgiz } from './lib/quruvchi-bootstrap.mjs';

const { PGlite } = await import(pathToFileURL(resolve(process.env.PGLITE_DIR || 'C:/Temp/hr-pglite/node_modules/@electric-sql/pglite', 'dist/index.js')).href);
const NOM = '20270220190000_t2_bux_qaytarim_ishora_v1', SNAP = process.env.BQ_SNAP;
const mig = (t = '') => readFileSync(new URL(`../migrations/${NOM}${t}.sql`, import.meta.url), 'utf8');
let db;
if (SNAP && existsSync(SNAP)) db = new PGlite({ loadDataDir: new Blob([readFileSync(SNAP)]) });
else {
  db = new PGlite(); await db.exec(BOSHLANG_SQL); await asosJadvallar(db, []); await migratsiyalarniYurgiz(db, { gacha: '20270220189999' });
  if (SNAP) writeFileSync(SNAP, Buffer.from(await (await db.dumpDataDir('none')).arrayBuffer()));
}
await db.waitReady;
const q = async (s, p = []) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
const son = (x) => (x == null ? null : Number(x));

/* Har holat - alohida shartnoma: [nom, yozuvlar, to'g'ri natija] */
const HOLAT = [
  ['manfiy', [['tolov', 100], ['qaytarim', -30]], 70],
  ['musbat', [['tolov', 100], ['qaytarim', 30]], 70],
  ['faqat', [['qaytarim', -30]], -30],
  ['faqat-musbat', [['qaytarim', 30]], -30],
  ['kop', [['avans', 100], ['qaytarim', -30], ['qaytarim', 20]], 50],
  ['ortiq', [['tolov', 100], ['qaytarim', -130]], -30],
  ['oddiy', [['tolov', 100]], 100],
];
const U = (await one(`insert into t2_foydalanuvchi(login, ism, holat) values ('bq_boss', 'bq_boss', 'faol') returning id`)).id;
/** Kompaniya: asosiy = buyurtmachi shartnomasi (pul kiradi), aks holda kontragent shartnomasi (pul chiqadi). */
async function kompaniya(kod, { asosiy = true, shablon = null, holatlar = HOLAT } = {}) {
  const K = (await one(`insert into t2_kompaniya(nom, toliq_nom, kod, faol) values ($1::text, $1::text, $1::text, true) returning id`, [kod])).id;
  await q(`insert into t2_azolik(foydalanuvchi_id, kompaniya_id, rol, holat) values ($1, $2, 'boss', 'faol')`, [U, K]);
  const L = (await one(`insert into t2_loyiha(kompaniya_id, nom) values ($1, 'Sinov loyiha') returning id`, [K])).id;
  if (shablon) await q(`insert into t2_bux_sozlama(kompaniya_id, shablon) values ($1, $2)`, [K, shablon]);
  const b = (await one(`select t2_bux_boshlash_v1($1, $2, $3) r`, [U, K, randomUUID()])).r; assert.equal(b.ok, true, JSON.stringify(b));
  const SH = {}, T = [];
  for (const [nom, yozuv] of holatlar) {
    SH[nom] = (await one(`insert into t2_shartnoma(kompaniya_id, loyiha_id, raqam, taraf, asosiy, holat, jami_nds_bilan) values ($1, $2, $3, 'Tomon', $4, 'faol', 1000) returning id`, [K, L, `${kod}-${nom}`, asosiy])).id;
    for (const [tur, summa] of yozuv) T.push({ nom, tur, summa, id: (await one(`insert into t2_tolov(kompaniya_id, shartnoma_id, sana, summa, tur, holat) values ($1, $2, '2026-12-10', $3, $4, 'faol') returning id`, [K, SH[nom], summa, tur])).id });
  }
  return { K, SH, T, kirim: asosiy && shablon !== 'buyurtmachi' };
}
const sinxron = async ({ K }, dry = false) => { const r = (await one(`select t2_bux_avto_provodka_v1($1, $2, $3, $4) r`, [U, K, dry, randomUUID()])).r; assert.equal(r.ok, true, JSON.stringify(r)); return r; };
const kerak = async ({ K }) => (await one(`select _t2_bux_kerak_v3($1) r`, [K])).r.filter((e) => e.manba_tur === 'tolov');
const kerakMatn = async ({ K }) => (await one(`select _t2_bux_kerak_avto($1)::text || _t2_bux_kerak_v2($1)::text || _t2_bux_kerak_v3($1)::text r`, [K])).r;
const jurnal = async ({ K }) => q(`select id, sana, dt_kod, kt_kod, summa, shartnoma_id, manba_id from t2_bux_provodka where kompaniya_id = $1 and manba_tur = 'tolov' order by id`, [K]);
/** Jurnaldagi sof pul. Juftlik har qatorda bir xil bo'lishi shart: qaytarim qizil storno, hisoblar almashmaydi. */
const jurnalSof = async (k, nom) => {
  const m = (await jurnal(k)).filter((p) => p.shartnoma_id === k.SH[nom]);
  for (const p of m) assert.equal(`${p.dt_kod}/${p.kt_kod}`, k.kirim ? '5110/4010' : '6010/5110', `hisoblar: ${nom}`);
  return m.reduce((a, p) => a + Number(p.summa), 0);
};
/** To'lovlar tomoni (t2_bux_dashboard): 20270220160000 dagi qoida. */
const tolovlar = async (k, nom) => son((await one(`select tolangan from t2_bux_dashboard where shartnoma_id = $1`, [k.SH[nom]]))?.tolangan);
const defs = async () => q(`select p.oid::regprocedure::text n, pg_get_functiondef(p.oid) d, p.proacl::text a from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' order by 1`);
const tolovYozuv = () => q(`select id, summa, tur, holat from t2_tolov order by id`);

const eski = await kompaniya('BQ-ESKI'); // xato paytda sinxronlangan kompaniya
const yopiq = await kompaniya('BQ-YOPIQ', { holatlar: HOLAT.slice(0, 1) }); // xato provodka yopiq oyda qolgan
const YANGI = [await kompaniya('BQ-KIRIM'), await kompaniya('BQ-CHIQIM', { asosiy: false }), await kompaniya('BQ-XARIDOR', { shablon: 'buyurtmachi' })];
// Qaytarimsiz nazorat kompaniyasi: to'lov, avans, F-3 va xarajat - natija bayt-bayt o'zgarmasligi kerak
const nazorat = await kompaniya('BQ-NAZORAT', { holatlar: [['a', [['tolov', 100], ['avans', 33.33]], 133.33], ['b', [['tolov', 7.07]], 7.07]] });
await q(`insert into t2_forma3(kompaniya_id, loyiha_id, shartnoma_id, davr_boshi, davr_oxiri, sotuv_sana, sotuv_summa, holat)
         select kompaniya_id, loyiha_id, id, '2026-12-01', '2026-12-31', '2026-12-31', 1120, 'tayyor' from t2_shartnoma where id = $1`, [nazorat.SH.a]);
await q(`insert into t2_xarajat(kompaniya_id, shartnoma_id, sana, kat, summa, holat) values ($1, $2, '2026-12-11', 'МАШ', 55.5, 'faol')`, [nazorat.K, nazorat.SH.a]);

/* 1. AMALDAGI xato: manfiy saqlangan qaytarim +30 provodka (130), musbat saqlangani -30 (70) */
await sinxron(eski); await sinxron(yopiq);
assert.equal(await jurnalSof(eski, 'manfiy'), 130, 'amaldagi xato'); assert.equal(await tolovlar(eski, 'manfiy'), 70);
assert.equal(await jurnalSof(eski, 'musbat'), 70, 'musbat saqlangani avval ham to\'g\'ri');
await q(`insert into t2_bux_davr(kompaniya_id, oy, holat) values ($1, '2026-12-01', 'yopiq')`, [yopiq.K]);
const oldinDef = await defs(), oldinNazorat = await kerakMatn(nazorat), oldinJurnal = [await jurnal(eski), await jurnal(yopiq)], oldinTolov = await tolovYozuv();
assert.match(oldinNazorat, /forma3/); assert.match(oldinNazorat, /xarajat/);

/* 2. Migratsiya (ikki marta: takror qo'llash zararsiz): hech qaysi yozuv o'zgarmaydi */
await db.exec(mig()); const keyinDef = await defs();
await db.exec(mig()); assert.deepEqual(await defs(), keyinDef, 'takror qo\'llash');
await db.exec(mig('.acceptance'));
assert.deepEqual([await jurnal(eski), await jurnal(yopiq)], oldinJurnal, 'yozilgan provodka migratsiyada o\'zgarmaydi');
assert.deepEqual(await tolovYozuv(), oldinTolov, 'to\'lov yozuvlari o\'zgarmaydi');
assert.equal(await kerakMatn(nazorat), oldinNazorat, 'qaytarimsiz kompaniya: bayt-bayt o\'sha');
{ // faqat ikki funksiya va faqat ishora
  const farq = oldinDef.filter((x, i) => x.n !== keyinDef[i].n || x.d !== keyinDef[i].d || x.a !== keyinDef[i].a);
  assert.equal(oldinDef.length, keyinDef.length); assert.deepEqual(farq.map((x) => x.n).sort(), ['_t2_bux_kerak_avto(bigint)', '_t2_bux_kerak_v2(bigint)']);
  for (const x of farq) { const y = keyinDef.find((z) => z.n === x.n); assert.equal(y.a, x.a, 'ruxsat o\'sha'); assert.equal(y.d, x.d.replace('-t.summa', '-abs(t.summa)')); }
}

/* 3. Yangi kompaniyalar: kirim, chiqim va xaridor shabloni. Har to'lov - bitta provodka, qaytarim doim minus modul; jurnal = To'lovlar */
for (const k of YANGI) {
  const kk = await kerak(k); assert.equal(kk.length, k.T.length);
  for (const t of k.T) assert.equal(Number(kk.find((e) => e.manba_id === t.id).summa), t.tur === 'qaytarim' ? -Math.abs(t.summa) : t.summa, `${t.nom} ${t.tur} ${t.summa}`);
  await sinxron(k); assert.equal((await jurnal(k)).length, k.T.length);
  for (const [nom, , kutilgan] of HOLAT) {
    assert.equal(await jurnalSof(k, nom), kutilgan, `jurnal: ${nom}`);
    assert.equal(await tolovlar(k, nom), kutilgan, `To'lovlar: ${nom}`);
  }
  // Aylanma qaydnoma (OSV) ham shu jurnaldan: pul hisobi 5110 ning sof aylanmasi
  const jami = HOLAT.reduce((a, [, , x]) => a + x, 0);
  const osv = (await one(`select t2_bux_osv_v1($1, $2, '2026-12-01', '2026-12-31') r`, [k.K, U])).r;
  const pul = osv.qatorlar.find((x) => x.kod === '5110'); assert.ok(pul, JSON.stringify(osv).slice(0, 400));
  assert.equal(Number(pul.dt) - Number(pul.kt), k.kirim ? jami : -jami, 'OSV: 5110 aylanmasi');
  const dry = await sinxron(k, true); assert.deepEqual([dry.yangi, dry.storno], [0, 0], 'takror sinxron bo\'sh');
}

/* 4. Oldin noto'g'ri yozilgan provodka: odatdagi sinxron FARQNI yangi storno qatori bilan yozadi (eski qator joyida), yopiq oyga yozmaydi */
await sinxron(eski); const keyin = await jurnal(eski), n0 = oldinJurnal[0].length;
assert.deepEqual(keyin.slice(0, n0), oldinJurnal[0], 'eski provodkalar o\'chmagan');
assert.deepEqual(keyin.slice(n0).map((p) => Number(p.summa)).sort((a, b) => a - b), [-260, -60, -60, -60]);
for (const [nom, , kutilgan] of HOLAT) assert.equal(await jurnalSof(eski, nom), kutilgan, `tuzalgan: ${nom}`);
const y = await sinxron(yopiq); assert.equal(y.yopiq_davr_otkazildi, 1); assert.equal(await jurnalSof(yopiq, 'manfiy'), 130, 'yopiq oy: alohida qaror kerak');

/* 5. Rollback: hamma ta'rif aynan avvalgidek */
await db.exec(mig('.rollback')); assert.deepEqual(await defs(), oldinDef, 'rollback');
console.log(`OK provodkada qaytarim ishorasi: ${HOLAT.length} holat x ${YANGI.length} yo'l, jurnal = To'lovlar, qaytarimsiz bayt-bayt, takror va rollback`);
