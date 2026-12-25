// 20270227110000_t2_qabul_qarz_v1: qarz asosi - buyurtmachi qabul qilgan F-2. Sintetik ma'lumot; prodga tegmaydi.
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/qabul-qarz-pglite.mjs
// HAQIQIY: migratsiya .sql/.rollback/.acceptance, panel va kesh o'rami ta'riflari migratsiya fayllaridan. STUB: jadvallar va ruxsat chegarasi.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { songiTarif } from './lib/migratsiya-yuklash.mjs';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const Q = async (s, p = []) => (await db.query(s, p)).rows;
const mig = async (f) => (await readFile(new URL(`../migrations/${f}`, import.meta.url), 'utf8')).replace(/\r\n/g, '\n');
const NOM = '20270227110000_t2_qabul_qarz_v1';
let tekshiruv = 0;
const eq = (a, b, m) => { assert.deepEqual(a, b, m); tekshiruv++; };

await db.exec(`
  create role service_role; create role anon; create role authenticated;
  create table public.t2_tomon_taqdim(id bigint generated always as identity primary key, taqdim_etuvchi_kompaniya_id bigint, resurs text,
    manba_jadval text, manba_id bigint, holat text, versiya int not null default 1, yangilandi timestamptz not null default now());`);
await db.exec('set check_function_bodies = off');
for (const [n, a] of [['t2_rahbar_panel_v1', 5], ['t2_kesh_rahbar_panel_v1', 5]]) await db.exec(songiTarif(n, a).sql);
const tanalar = async () => Q(`select proname n, pg_get_functiondef(oid) d from pg_proc where proname in ('t2_rahbar_panel_v1', 't2_kesh_rahbar_panel_v1') order by 1`);
const eski = await tanalar();
eq(eski.length, 2, 'ikki nishon funksiya yuklandi');

await db.exec(await mig(`${NOM}.sql`));
await db.exec('set check_function_bodies = on');
await db.exec(await mig(`${NOM}.acceptance.sql`)); tekshiruv++;
// Patchlangan tanalar plpgsql sintaksisidan o'tadi (check_function_bodies yoqilgan).
for (const x of await tanalar()) await db.exec(x.d);
tekshiruv++;

// ───────── yordamchi: akt ulushlari sintetik ─────────
const akt = (id, obyekt_id, qqs_bilan, sana = '2026-01-31', holat = 'tasdiqlangan') => ({ id, obyekt_id, qqs_bilan, sana, oy: '2026-01-01', holat });
const xulosa = async (aktlar, f2, jami, tolov) => (await Q(`select public._t2_qabul_xulosa_v1(1, '{1,2}', $1::jsonb, $2::jsonb, $3, $4) r`,
  [JSON.stringify(aktlar), JSON.stringify(f2), jami, tolov]))[0].r;
const F2 = { 1: { qqs_bilan: 300.03 }, 2: { qqs_bilan: 200 } };
const AKT = [akt(10, 1, 100.01), akt(11, 1, 200.01), akt(20, 2, 200), akt(30, 2, 999, '2026-01-31', 'qoralama')];

let r = await xulosa(AKT, F2, 500.03, 150);
eq([r.jami.qabul, r.jami.qabul_qilinmagan, r.jami.akt_soni, r.jami.qabul_soni], [0, 500.02, 3, 0], 'taqdimsiz - hech narsa qabul qilinmagan; qoralama kirmaydi');
eq(r.jami.yosh, { k0_30: 0, k30_60: 0, k60: 0 }, 'yosh faqat qabul qilinganlardan');

await db.exec(`insert into public.t2_tomon_taqdim(taqdim_etuvchi_kompaniya_id, resurs, manba_jadval, manba_id, holat) values
  (1,'f2','t2_akt',10,'qabul'), (1,'f2','t2_akt',11,'yuborilgan'), (1,'f2','t2_akt',20,'rad'),
  (2,'f2','t2_akt',20,'qabul'), (1,'hujjat','t2_akt',20,'qabul'), (1,'f2','t2_document_registry',20,'qabul')`);
r = await xulosa(AKT, F2, 500.03, 150);
eq([r.jami.tasdiqlangan, r.jami.qabul, r.jami.qabul_qilinmagan, r.jami.yuborilgan], [500.03, 100.02, 400.01, 200.01], 'begona kompaniya/resurs/jadval va rad - qabul emas');
eq(r.obyektlar.map((o) => [o.obyekt_id, o.qabul, o.qabul_qilinmagan, o.qabul_soni]), [[1, 100.02, 200.01, 1], [2, 0, 200, 0]], 'obyekt kesimi');
eq(r.jami.qabul + r.jami.qabul_qilinmagan, r.jami.tasdiqlangan, 'qabul + qabul qilinmagan = tasdiqlangan');

await db.exec(`update public.t2_tomon_taqdim set holat = 'qabul' where taqdim_etuvchi_kompaniya_id = 1 and resurs = 'f2' and manba_jadval = 't2_akt'`);
r = await xulosa(AKT, F2, 500.03, 150);
eq([r.jami.qabul, r.jami.qabul_qilinmagan], [500.03, 0], 'hammasi qabul - tasdiqlangan jami bilan tiyinigacha bir xil');
eq(r.jami.yosh.k60, 350.02, 'FIFO: to\'lov eng eskisini yopadi');
eq((await xulosa(AKT, F2, 500.03, null)).jami.yosh, null, 'to\'lov kiritilmagan - yosh noma\'lum');

// Noma'lum summa: 0 emas.
await db.exec(`update public.t2_tomon_taqdim set holat = 'rad' where manba_id = 11 and taqdim_etuvchi_kompaniya_id = 1`);
r = await xulosa([akt(10, 1, 100), akt(11, 1, null)], { 1: { qqs_bilan: null } }, null, 0);
eq([r.jami.qabul, r.jami.qabul_qilinmagan], [null, null], 'noma\'lum akt - null');
eq((await xulosa([], {}, null, null)).jami.qabul, 0, 'akt yo\'q - qabul qilingan 0 (ma\'lum)');

// ───────── kesh belgisi ─────────
const belgi = async () => (await Q('select public._t2_qabul_belgi_v1(1) b'))[0].b;
const b0 = await belgi();
await db.exec(`update public.t2_tomon_taqdim set holat = 'qabul', versiya = versiya + 1 where manba_id = 11 and taqdim_etuvchi_kompaniya_id = 1`);
assert.notEqual(await belgi(), b0, 'taqdim o\'zgarsa belgi o\'zgaradi'); tekshiruv++;

// ───────── qayta qo'llash, rollback, drift ─────────
await db.exec('set check_function_bodies = off');
const yangi = await tanalar();
await db.exec(await mig(`${NOM}.sql`)); eq(await tanalar(), yangi, 'qayta qo\'llash o\'zgartirmaydi');
await db.exec(await mig(`${NOM}.rollback.sql`)); eq(await tanalar(), eski, 'rollback tanalarni aynan tiklaydi');
await db.exec(eski.find((x) => x.n === 't2_rahbar_panel_v1').d.replace("'shartnomalar', v_shartnoma);", "'shartnomalar', v_shartnoma );"));
await assert.rejects(async () => db.exec(await mig(`${NOM}.sql`)), /drift/); tekshiruv++;
console.log(`qabul-qarz-pglite: ${tekshiruv} tekshiruv OK`);
