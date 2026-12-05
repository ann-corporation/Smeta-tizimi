// NULL-AUDIT-2: t2_rahbar_pult_v1 pul_tasiri — OLD (20261214400000) vs NEW (20270204000100) ekvivalentlik testi. Sintetik ma'lumot.
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/rahbar-pult-null-pglite.mjs
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const runtime = process.env.PGLITE_DIR;
const { PGlite } = await import(runtime ? pathToFileURL(resolve(runtime, 'dist/index.js')).href : '@electric-sql/pglite');
const db = new PGlite();
const oldSql = await readFile(new URL('../migrations/20261214400000_t2_direktor_pult_kesh_v1.sql', import.meta.url), 'utf8');
const newSql = await readFile(new URL('../migrations/20270204000100_t2_rahbar_pult_pul_null_v1.sql', import.meta.url), 'utf8');
const fnOf = (s) => {
  const a = s.indexOf('create or replace function public.t2_rahbar_pult_v1');
  const e = s.indexOf('end $fn$;', a);
  assert.ok(a >= 0 && e > a, 'funksiya topilmadi');
  return s.slice(a, e + 'end $fn$;'.length);
};
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

await db.exec(`
  create table t2_akt(id bigint, kompaniya_id bigint, tur text, holat text, lifecycle_status text, forma3_id bigint);
  create table t2_forma3(id bigint, kompaniya_id bigint, holat text);
  create table t2_tomon_murojaat(id bigint, ijrochi_kompaniya_id bigint, turi text, holat text, muddat date);
  create table t2_topshiriq(id bigint, kompaniya_id bigint, holat text, muddat date);
  create table t2_obyekt(id bigint, kompaniya_id bigint);
  create table t2_obyekt_kesh(obyekt_id bigint, hisoblandi timestamptz);
  create table t2_obyekt_kesh_iflos(obyekt_id bigint);
  create table _panel(j jsonb);
  create function t2_actor_kompaniya_azo_tekshir(k bigint, a bigint) returns text language sql as $$select 'admin'::text$$;
  create function t2_require_permission_v2(k bigint, a bigint, p text) returns void language sql as $$select$$;
  create function t2_rahbar_panel_v1(k bigint, a bigint, d1 date, d2 date, o bigint) returns jsonb language sql as $$select j from _panel$$;
`);
await db.exec(fnOf(newSql));
await db.exec(fnOf(oldSql).replace('t2_rahbar_pult_v1', 't2_rahbar_pult_old'));

const setPanel = (p) => db.query('delete from _panel').then(() => db.query('insert into _panel values ($1::jsonb)', [JSON.stringify(p)]));
const call = async (fn) => (await db.query(`select ${fn}(1, 1) as r`)).rows[0].r;
const strip = (r) => {
  const c = structuredClone(r);
  delete c.xavfli_pul_nomalum; delete c.generated_at; delete c.kesh;
  c.xavfli = c.xavfli.map((o) => { delete o.pul_tasiri_nomalum; return o; });
  return c;
};
const ob = (id, qarz, kritik = 0) => ({ obyekt_id: id, nom: `O${id}`, qarz, f2: { qqs_bilan: 1000 }, signal: { kritik, soni: 1 } });
const dq = (id, summa) => ({ kod: 'f2_faktdan_oshgan', obyekt_id: String(id), summa_tasir: summa });

// A) hammasi ma'lum (manfiy qarz, 0, 7 ta nomzod -> top-5 kesish, teng pul -> ball/nom bo'yicha): OLD == NEW.
await setPanel({ ok: true, kartalar: {}, qamrov: {}, diqqat: [dq(1, 500), dq(2, 0), dq(3, 100), { kod: 'boshqa', obyekt_id: '4', summa_tasir: 9 }, dq(5, 100), dq(6, 7), dq(7, 1)],
  obyektlar: [ob(1, 300), ob(2, -50), ob(3, 0), ob(4, 10, 1), ob(5, 400), ob(6, 0), ob(7, 5), ob(8, 99)] });
const eskiA = await call('t2_rahbar_pult_old'), yangiA = await call('t2_rahbar_pult_v1');
eq(strip(yangiA), strip(eskiA), 'A: hammasi ma\'lum — natija bir xil');
eq(yangiA.xavfli_pul_nomalum, 0, 'A: noma\'lum 0'); ok(yangiA.xavfli.length === 5, 'A: top-5');
ok(yangiA.xavfli.every((o) => o.pul_tasiri_nomalum === false && typeof o.pul_tasiri === 'number'), 'A: pul_tasiri son');

// B) qarz noma'lum (null): ESKI 0 qiladi, YANGI null + bayroq + oxirida.
await setPanel({ ok: true, kartalar: {}, qamrov: {}, diqqat: [dq(1, 500), dq(2, 50), dq(3, 10)], obyektlar: [ob(1, null), ob(2, 20), ob(3, 5)] });
const eskiB = await call('t2_rahbar_pult_old'), yangiB = await call('t2_rahbar_pult_v1');
eq(eskiB.xavfli.find((o) => o.obyekt_id === 1).pul_tasiri, 500, 'B: ESKI noma\'lum qarzni 0 deb jamlaydi');
const o1 = yangiB.xavfli.find((o) => o.obyekt_id === 1);
eq(o1.pul_tasiri, null, 'B: YANGI null'); eq(o1.pul_tasiri_nomalum, true, 'B: bayroq');
eq(yangiB.xavfli_pul_nomalum, 1, 'B: soni 1'); eq(yangiB.xavfli.at(-1).obyekt_id, 1, 'B: noma\'lum oxirida');
eq(yangiB.xavfli.slice(0, 2).map((o) => o.pul_tasiri), [70, 15], 'B: ma\'lumlar o\'zgarmagan');

// C) f2_faktdan_oshgan summa_tasir null -> noma'lum.
await setPanel({ ok: true, kartalar: {}, qamrov: {}, diqqat: [dq(1, null), dq(2, 50)], obyektlar: [ob(1, 10), ob(2, 20)] });
const yangiC = await call('t2_rahbar_pult_v1');
eq(yangiC.xavfli.find((o) => o.obyekt_id === 1).pul_tasiri, null, 'C: summa_tasir null -> null');
eq(yangiC.xavfli_pul_nomalum, 1, 'C: soni 1');

// D) diqqat yo'q obyekt (kritik>0): pul 0 qarz bilan — ma'lum 0 (legit), noma'lum emas.
await setPanel({ ok: true, kartalar: {}, qamrov: {}, diqqat: [], obyektlar: [ob(1, 0, 1)] });
const yangiD = await call('t2_rahbar_pult_v1');
eq(yangiD.xavfli[0].pul_tasiri, 0, 'D: ma\'lum 0'); eq(yangiD.xavfli_pul_nomalum, 0, 'D: noma\'lum 0');
console.log(`rahbar-pult-null-pglite: ${checks} tekshiruv OK`);
