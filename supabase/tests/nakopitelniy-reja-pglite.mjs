// 20270225100000_t2_nakopitelniy_reja_v1: faqat reja (tezlik). Sintetik ma'lumot, haqiqiy baza yo'q.
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/nakopitelniy-reja-pglite.mjs
// Zanjir haqiqiy migratsiya fayllaridan (lib/pto-zanjir.mjs + 20270212014000 B bo'limi); eski tana = t2_nakopitelniy_v2_eski_ref.
// ISBOT: (1) eski = yangi jsonb matni (bir nechta obyekt va parametr); (2) eskirgan statistikada masshtab: vaqt va reja; (3) GUC tiklanadi,
// rollback oldingi tanani tiklaydi, qayta qo'llash xavfsiz, drift bo'lsa EXCEPTION.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { songiTarif, iboralar, bolak } from './lib/migratsiya-yuklash.mjs';
import { STUB_SQL, jadvallarYuklash, funksiyalarYuklash, zanjirYuklash } from './lib/pto-sxema.mjs';
import { ZANJIR } from './lib/pto-zanjir.mjs';

const runtime = process.env.PGLITE_DIR;
const yol = (p, zaxira) => (runtime ? pathToFileURL(resolve(runtime, p)).href : zaxira);
const { PGlite } = await import(yol('dist/index.js', '@electric-sql/pglite'));
const { auto_explain } = await import(yol('dist/contrib/auto_explain.js', '@electric-sql/pglite/contrib/auto_explain'));
const db = new PGlite({ extensions: { auto_explain } });
const Q = async (s, p = [], o) => (await db.query(s, p, o)).rows;
const MIG = '20270225100000_t2_nakopitelniy_reja_v1';
const fayl = async (n) => (await readFile(new URL('../migrations/' + n, import.meta.url), 'utf8')).replace(/\r\n/g, '\n');
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

// ---------- sxema ----------
await db.exec('set check_function_bodies = off');
await db.exec(STUB_SQL);
await jadvallarYuklash(db, ['t2_nakrutka_koef', 't2_nakrutka_podval', 't2_svod_yaxlit', 't2_akt_podval', 't2_forma3_akt', 't2_f2_reestr_jami', 't2_akt_correction_link']);
await funksiyalarYuklash(db, [
  ['t2_nakrutka_default_v1', null], ['_t2_r2_v1', null], ['_t2_nakrutka_kaskad_v1', null], ['t2_nakrutka_hisobla_v1', null], ['_t2_kaskad_yakun_v1', null],
  ['_t2_summa_paket_hisob_v1', 2], ['_t2_summa_paket_jam_v1', 1], ['_t2_obyekt_nk_v1', 1], ['t2_nakrutka_podval_smeta_nk_v1', null],
  ['t2_qator_asl_v1', null], ['_t2_smeta_qatlam_qator_v1', null], ['_t2_f2_qoralama_qator_v1', null], ['_t2_summa_agg_v1', 8], ['_t2_summa_agg_v1', 7], ['_t2_summa_agg_v1', 5], ['_t2_summa_paket_tashqari_v1', null], ['_t2_summa_paket_v1', 6], ['_t2_summa_paket_v1', 5],
  ['_t2_f2_narxda_v1', null], ['t2_almashtirilgan_oz_hajm', 1], ['t2_zamena_reja_hajm', 1], ['t2_zamena_reja_qoplash_v1', 1],
]);
await zanjirYuklash(db, ZANJIR);
for (const s of iboralar('20261203000000_t2_zamena_storno_netto_v1.sql').filter((s) => /view\s+public\.t2_zamena_qoplash/i.test(s))) await db.exec(s);
await db.exec(bolak('20270212014000_t2_nomalum_nol_emas_v1.sql', { tarkib: 'nomalum_nol_emas_v1', dan: '-- ---------- B. t2_nakopitelniy_v2' }));
await db.exec('set check_function_bodies = on; set enable_seqscan = on;');
// prod indekslari va grantlari
await db.exec(`
  create index on public.t2_qator(replaces_line_id) where replaces_line_id is not null;
  create index on public.t2_qator(ota_id);
  create index on public.t2_qator(obyekt_id, id);
  revoke all on function public.t2_nakopitelniy_v2(bigint,bigint,date,integer,boolean,integer) from public, anon, authenticated;
  grant execute on function public.t2_nakopitelniy_v2(bigint,bigint,date,integer,boolean,integer) to service_role;`);

const SIG = 'public.t2_nakopitelniy_v2(bigint,bigint,date,integer,boolean,integer)';
const def = async () => (await Q(`select pg_get_functiondef('${SIG}'::regprocedure) d`))[0].d.replace(/\r\n/g, '\n');
const ESKI = await def();
ok(ESKI.includes('tez_v1') && ESKI.includes('nomalum_nol_emas_v1') && ESKI.includes('t2_zamena_reja_hajm(q.id) end as v) zr on true'), 'zanjir oxiri = jonli ta\'rif');
await db.exec(ESKI.replace('FUNCTION public.t2_nakopitelniy_v2(', 'FUNCTION public.t2_nakopitelniy_v2_eski_ref('));
const migr = async (ext = '') => db.exec(await fayl(MIG + ext + '.sql'));
await migr();
const YANGI = await def();
ok(YANGI.includes('nakop_reja_v1') && YANGI.includes('STABLE SECURITY DEFINER'), 'yangi tana qo\'llandi');

// ---------- fixturalar ----------
await db.exec(`
  insert into t2_kompaniya(id, nom) values (1, 'K');
  insert into t2_obyekt(id, kompaniya_id, nom) values (1,1,'Oddiy'), (2,1,'Zamena minus storno'), (3,1,'Oylar null narx'), (4,1,'Bosh');

  insert into t2_qator(id,obyekt_id,kompaniya_id,ota_id,tartib,tur,nom,birlik,hajm,narx,summa,norma) values
    (101,1,1,null,1,'rz','Razdel',null,null,null,null,null),
    (102,1,1,101,2,'bl','Beton','m3',100,50,5000,null),
    (103,1,1,102,3,'rs','Sement','t',200,4,800,2),
    (104,1,1,102,3,'mat','Qum','m3',10,30,300,null),
    (105,1,1,101,5,'ob','Nasos','dona',1,1000,1000,null),
    (106,1,1,101,6,'bl','Bo''sh',null,null,null,null,null);

  -- 2: zamena (bir xil birlik, boshqa birlik, almashtirish_hajm bilan), qo'shimcha, almashtirilgan asl
  insert into t2_qator(id,obyekt_id,kompaniya_id,ota_id,tartib,tur,nom,birlik,hajm,narx,summa,norma,change_type,replaces_line_id,almashtirish_hajm,versiya_holat,zamena,qoshimcha) values
    (201,2,1,null,1,'rz','RZ',null,null,null,null,null,null,null,null,'faol',false,false),
    (202,2,1,201,2,'bl','Eski ish','m3',20,10,200,null,null,null,null,'faol',false,false),
    (203,2,1,202,3,'rs','Eski resurs','t',40,2,80,2,null,null,null,'faol',false,false),
    (204,2,1,201,4,'bl','Yangi ish','m3',8,12,96,null,'REPLACEMENT',202,null,'faol',true,false),
    (205,2,1,204,5,'rs','Yangi resurs','t',16,3,48,2,null,null,null,'faol',false,false),
    (206,2,1,204,6,'mat','Yangi mat','m',null,null,null,null,null,null,null,'faol',false,false),
    (207,2,1,201,7,'bl','Qisman eski','m2',30,5,150,null,null,null,null,'faol',false,false),
    (208,2,1,201,8,'bl','Qisman yangi','dona',6,7,42,null,'REPLACEMENT',207,4,'faol',true,false),
    (209,2,1,208,9,'rs','Qisman bola','t',12,1,12,2,null,null,null,'faol',false,false),
    (210,2,1,201,10,'bl','Qo''shimcha','m3',5,100,500,null,null,null,null,'faol',false,true),
    (211,2,1,201,11,'bl','Narxsiz eski','m3',10,0,500,null,null,null,null,'faol',false,false),
    (212,2,1,201,12,'bl','Narxsiz zamena','m3',3,null,null,null,'REPLACEMENT',211,null,'faol',true,false),
    (213,2,1,201,13,'bl','Versiya almashgan','m3',9,9,81,null,null,null,null,'almashtirilgan',false,false);

  -- 3: bir necha oy, null/0 narx, pul bilan (so'm, narx=1), mashinist, baseline yo'q / bor
  insert into t2_qator(id,obyekt_id,kompaniya_id,ota_id,tartib,tur,nom,birlik,hajm,narx,summa,norma) values
    (301,3,1,null,1,'rz','RZ',null,null,null,null,null),
    (302,3,1,301,2,'bl','Narxli','m3',100,50,5000,null),
    (303,3,1,302,3,'rs','Norma','t',200,4,800,2),
    (304,3,1,302,4,'rs','Narxsiz resurs','t',100,null,null,1),
    (305,3,1,301,5,'bl','Narxsiz ish','m3',10,null,null,null),
    (306,3,1,301,6,'bl','Nol narx','m3',10,0,0,null),
    (307,3,1,301,7,'mat','Pul','сум',1000,1,1000,null),
    (308,3,1,301,8,'rs','ЗАТРАТЫ ТРУДА МАШИНИСТА','ЧЕЛ-ч',1,1,1,null);

  insert into t2_akt(id,obyekt_id,kompaniya_id,tur,raqam,oy,holat,lifecycle_status) values
    (10,1,1,'f2','1','2026-01-01','tasdiqlangan','approved'),(11,1,1,'f2','2','2026-02-01','tasdiqlangan','approved'),(12,1,1,'fakt','F','2026-02-01','qoralama',null),
    (20,2,1,'f2','1','2026-01-01','tasdiqlangan','approved'),(21,2,1,'f2','2','2026-02-01','tasdiqlangan','approved'),(22,2,1,'f2','3','2026-02-01','qoralama','draft'),
    (23,2,1,'f2','x','2026-02-01','bekor','cancelled'),(24,2,1,'fakt','F','2026-02-01','qoralama',null),
    (30,3,1,'f2','1','2026-01-01','tasdiqlangan','approved'),(31,3,1,'f2','2','2026-02-01','tasdiqlangan','approved'),(32,3,1,'f2','3','2026-03-01','tasdiqlangan','approved'),
    (33,3,1,'f2','4','2026-04-01','qoralama','draft'),(34,3,1,'fakt','F','2026-04-01','qoralama',null);
  insert into t2_akt_qator(akt_id,qator_id,obyekt_id,kompaniya_id,hajm,narx,summa,certified_quantity,certified_amount,baseline_summa,actual_narx,raw_snapshot) values
    (10,102,1,1,10,50,500,null,null,500,55,null),(11,102,1,1,5,50,250,null,null,250,null,null),(11,103,1,1,7.333,4.01,29.41,null,null,29.33,4.2,null),(12,102,1,1,20,null,null,null,null,null,null,null),(12,104,1,1,3,30,90,null,null,null,null,null),
    (20,202,2,1,6,10,60,null,null,60,null,null),(20,203,2,1,12,2,24,null,null,24,null,null),(20,204,2,1,3,12,36,null,null,36,null,null),(20,207,2,1,4,5,20,null,null,20,null,null),
    (21,202,2,1,-2,10,-20,null,null,-20,null,null),(21,204,2,1,2,12,24,2,23.99,24,null,null),(21,205,2,1,4,3,12,null,null,null,null,null),(21,208,2,1,2,7,14,null,null,14,null,null),
    (21,210,2,1,1,100,100,null,null,100,null,null),(21,212,2,1,1,null,null,null,null,null,null,null),
    (21,207,2,1,-1,5,-5,null,null,-5,null,'{"source":"storno"}'),(22,204,2,1,9,12,108,null,null,null,null,null),(23,202,2,1,999,10,9990,null,null,null,null,null),
    (24,204,2,1,7,12,84,null,null,null,null,null),(24,205,2,1,5,3,15,null,null,null,null,null),(24,208,2,1,1,7,7,null,null,null,null,null),
    (30,302,3,1,30,50,1500,25,1250.00,1500,null,null),(31,302,3,1,5,50,250,null,null,250,null,null),(32,302,3,1,-5,50,-250,null,null,-250,null,null),
    (30,303,3,1,11,4,44,null,null,44,4.5,null),(31,304,3,1,10,null,null,null,null,null,null,null),(31,305,3,1,2,null,null,null,null,null,null,null),
    (32,306,3,1,3,0,0,null,null,0,null,null),(31,307,3,1,100,1,100,null,null,100,null,null),(30,308,3,1,1,1,null,null,null,null,null,null),
    (33,305,3,1,4,null,null,null,null,null,null,null),(34,302,3,1,40,50,2000,null,null,null,null,null),(34,305,3,1,4,null,null,null,null,null,null,null);
`);

const chaqir = async (fn, args) => (await Q(`select (public.${fn}($1,7,$2::date,$3,$4,$5) - 'generated_at')::text j`, args))[0].j;
const PARAMLAR = [[null, 500, true, 0], [null, 5000, false, 0], ['2026-01-01', 500, true, 0], ['2026-02-01', 2, true, 1], [null, 1, true, 0], [null, 3, false, 2]];
const natija = {};
for (const o of [1, 2, 3, 4]) {
  for (const p of PARAMLAR) {
    const eski = await chaqir('t2_nakopitelniy_v2_eski_ref', [o, ...p]);
    const yangi = await chaqir('t2_nakopitelniy_v2', [o, ...p]);
    eq(yangi, eski, `obyekt ${o} parametr ${p}`);
    natija[o] ??= JSON.parse(yangi);
  }
}
// tenglik bo'sh ma'lumotda o'tib ketmasin
ok(natija[1].qatorlar.length >= 3 && Number(natija[1].jami.jami_tasdiqlangan_summa) > 0 && Number(natija[1].jami.fakt_summa) > 0, 'oddiy qamrov');
const q2 = natija[2].qatorlar;
ok(q2.some((x) => Number(x.almashtirilgan_hajm) !== 0), 'zamena: almashtirilgan hajm bor');
ok(q2.some((x) => x.zamena && Number(x.smeta_hajm) !== Number(x.asl_smeta_hajm)), 'zamena: samarali reja hajmi asldan farqli (zr yo\'li ishladi)');
ok(q2.some((x) => x.qoshimcha) && q2.some((x) => Number(x.joriy_qoralama_summa) > 0), 'qo\'shimcha va qoralama');
ok(natija[3].qatorlar.some((x) => x.pul_bilan) && natija[3].jami.f2_summa_nomalum > 0 && natija[3].davrlar.length === 4, 'pul bilan, noma\'lum summa, oylar');

// ---------- ruxsat / topilmadi ----------
eq((await Q('select public.t2_nakopitelniy_v2(999, 7) j'))[0].j, { ok: false, code: 'OBYEKT_NOT_FOUND' }, 'obyekt yo\'q');
eq(await Q(`select has_function_privilege('anon','${SIG}','execute') a, has_function_privilege('authenticated','${SIG}','execute') b, has_function_privilege('service_role','${SIG}','execute') s`), [{ a: false, b: false, s: true }], 'grantlar');

// ---------- GUC tiklanadi (off bo'lgan holat ham saqlanadi) ----------
for (const [nl, jit] of [['on', 'on'], ['off', 'off']]) {
  await db.exec(`begin; set local enable_nestloop = ${nl}; set local jit = ${jit};`);
  await chaqir('t2_nakopitelniy_v2', [2, null, 500, true, 0]);
  await chaqir('t2_nakopitelniy_v2', [2, null, 500, true, 1]);
  eq(await Q(`select current_setting('enable_nestloop') n, current_setting('jit') j`), [{ n: nl, j: jit }], `GUC tiklandi ${nl}/${jit}`);
  await db.exec('rollback');
}

// ---------- holat so'rovi nestloop off ostida qator-boshi funksiyalarni chaqirmaydi ----------
await db.exec('begin; set local enable_nestloop = off;');
const holatReja = (await Q(`explain (verbose, costs off) select array_agg(h.qator_id), array_agg(h.fakt_hajm), array_agg(h.fakt_summa),
  coalesce(sum(h.fakt_summa) filter (where not exists (select 1 from t2_qator c where c.ota_id = h.qator_id)), 0) from _t2_qator_holat_v2(array[2]::bigint[]) h`)).map((r) => r['QUERY PLAN']).join('\n');
await db.exec('rollback');
ok(!/t2_almashtirilgan_hajm|t2_zamena_reja_hajm/.test(holatReja), 'holat so\'rovida qator-boshi jadval funksiyasi yo\'q');

// ---------- masshtab: ESKIRGAN statistika (analyze faqat boshqa obyektni ko'radi, keyin qatorlar keladi) ----------
await db.exec(`
  insert into t2_obyekt(id,kompaniya_id,nom) values (8,1,'Boshqa'), (9,1,'Solishtirish'), (10,1,'Katta');
  insert into t2_qator(id,obyekt_id,kompaniya_id,tartib,tur,nom,hajm,narx,summa) select 100000 + g, 8, 1, g, 'bl', 'x' || g, 1, 1, 1 from generate_series(1, 20000) g;
  analyze;
`);
async function toldir(o, baza, n, zm) {
  await db.exec(`
    insert into t2_qator(id,obyekt_id,kompaniya_id,ota_id,tartib,tur,nom,birlik,hajm,narx,summa,norma)
      select ${baza} + g, ${o}, 1, case when (g - 1) % 5 = 0 then null else ${baza} + ((g - 1) / 5) * 5 + 1 end, g,
             case when (g - 1) % 5 = 0 then 'bl' when g % 3 = 0 then 'mat' else 'rs' end, 'Q' || (g % 900), 'm3', g % 17 + 1, g % 9 + 1, (g % 17 + 1) * (g % 9 + 1),
             case when (g - 1) % 5 <> 0 and g % 4 = 0 then 0.5 end
        from generate_series(1, ${n}) g;
    insert into t2_qator(id,obyekt_id,kompaniya_id,tartib,tur,nom,birlik,hajm,narx,summa,change_type,replaces_line_id,zamena)
      select ${baza} + 5000 + g, ${o}, 1, ${n} + g, 'bl', 'Z' || g, 'm3', 5, 7, 35, 'REPLACEMENT', ${baza} + g * 5 + 1, true from generate_series(1, ${zm}) g;
    insert into t2_akt(id,obyekt_id,kompaniya_id,tur,raqam,oy,holat,lifecycle_status)
      select ${o} * 100 + g, ${o}, 1, 'f2', g::text, make_date(2026, g, 1), 'tasdiqlangan', 'approved' from generate_series(1, 6) g;
    insert into t2_akt(id,obyekt_id,kompaniya_id,tur,raqam,oy,holat) values (${o} * 100 + 7, ${o}, 1, 'fakt', 'F', '2026-06-01', 'qoralama');
    insert into t2_akt_qator(akt_id,qator_id,obyekt_id,kompaniya_id,hajm,narx,summa,baseline_summa)
      select ${o} * 100 + a, q.id, ${o}, 1, 0.1, q.narx, case when q.id % 31 = 0 then null else 0.1 * q.narx end, 0.1 * q.narx
        from t2_qator q, generate_series(1, 7) a where q.obyekt_id = ${o};
  `);
  const est = (await Q(`explain (format json) select * from t2_qator where obyekt_id = ${o} and versiya_holat = 'faol'`))[0]['QUERY PLAN'][0].Plan['Plan Rows'];
  ok(est < n / 20, `eskirgan baho kutilgan (${n} qator), chiqdi ${est}`);
}
const vaqt = async (fn, o) => { const t = performance.now(); const j = await chaqir(fn, [o, null, 5000, true, 0]); return [performance.now() - t, j]; };

await toldir(9, 10000, 300, 10);
const [tYangi, jYangi] = await vaqt('t2_nakopitelniy_v2', 9);
const [tEski, jEski] = await vaqt('t2_nakopitelniy_v2_eski_ref', 9);
console.log(`300 qator x 6 akt, eskirgan statistika: eski ${tEski.toFixed(0)} ms, yangi ${tYangi.toFixed(0)} ms (x${(tEski / tYangi).toFixed(1)})`);
eq(jYangi, jEski, 'masshtab tengligi');
ok(tYangi * 4 < tEski, `yangi ancha tez bo'lishi kerak: ${tYangi} vs ${tEski}`);

await toldir(10, 20000, 1500, 40);
const t0 = performance.now();
await chaqir('t2_nakopitelniy_v2', [10, null, 5000, true, 0]);
const tKatta = performance.now() - t0;
await db.exec(`load 'auto_explain'; set auto_explain.log_min_duration = 0; set auto_explain.log_analyze = on; set auto_explain.log_nested_statements = on;
  set auto_explain.log_format = json; set auto_explain.log_level = notice; set client_min_messages = notice;`);
const xabar = [];
const katta = (await Q(`select (public.t2_nakopitelniy_v2(10,7,null,5000,true,0))::text j`, [], { onNotice: (n) => xabar.push(n.message) }))[0].j;
await db.exec('set auto_explain.log_min_duration = -1');
console.log(`1500 qator x 6 akt, eskirgan statistika: yangi ${tKatta.toFixed(0)} ms`);
ok(JSON.parse(katta).qatorlar.length >= 1500, '1500 qator natijada');
const rejalar = xabar.filter((m) => m.includes('"Query Text"')).map((m) => JSON.parse(m.slice(m.indexOf('{'))));
ok(rejalar.length > 3, 'ichki rejalar olindi');
const yomon = [];
const yur = (n, matn) => {
  if (n['Node Type'] === 'Nested Loop' && (n['Rows Removed by Join Filter'] ?? 0) * (n['Actual Loops'] ?? 1) > 1500) yomon.push([n['Join Filter'], matn.slice(0, 80)]);
  (n.Plans ?? []).forEach((c) => yur(c, matn));
};
rejalar.forEach((r) => yur(r.Plan, r['Query Text']));
eq(yomon, [], 'to\'liq to\'plam ustida join-filter nested loop yo\'q');
ok(tKatta < tEski, `1500 qator (yangi) 300 qatordagi eskidan tez: ${tKatta} vs ${tEski}`);

// ---------- rollback / qayta qo'llash / drift ----------
await migr('.rollback');
eq(await def(), ESKI, 'rollback oldingi tanani tiklaydi');
await migr('.rollback');
eq(await def(), ESKI, 'rollback qayta xavfsiz');
await migr();
await migr();
eq(await def(), YANGI, 'qayta qo\'llash bir xil');
await migr('.rollback');
await db.exec('begin');
await db.exec(ESKI.replace('v_keyingi := v_olindi > v_lim;', 'v_keyingi := (v_olindi > v_lim);'));
await assert.rejects(migr(), /NAKOP_REJA: drift/); checks++;
await db.exec('rollback');
await db.close();
console.log(`nakopitelniy-reja-pglite OK, checks=${checks}`);
