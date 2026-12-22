// 20270215110000_t2_bitta_raqam_v1 (docs/BITTA_RAQAM.md): bitta savol - bitta raqam. Sintetik ma'lumot; prodga tegmaydi.
//   PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/bitta-raqam-pglite.mjs
// HAQIQIY: migratsiya .sql/.rollback/.acceptance, hamma funksiya va view migratsiya fayllaridan (lib/migratsiya-yuklash.mjs, lib/pto-zanjir.mjs).
// STUB: asosiy jadvallar va a'zolik/ruxsat chegarasi (lib/pto-sxema.mjs), t2_birlik_key (migratsiyalarda ta'rifi yo'q; minus-juft-pglite dagidek).
// Har holat ikki marta: OLDIN (xato ko'rinadi) va KEYIN (bitta raqam). Rollback tanalarni aynan tiklaydi.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { songiTarif } from './lib/migratsiya-yuklash.mjs';
import { STUB_SQL, jadvallarYuklash, funksiyalarYuklash, zanjirYuklash } from './lib/pto-sxema.mjs';
import { ZANJIR } from './lib/pto-zanjir.mjs';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const Q = async (s, p = []) => (await db.query(s, p)).rows;
const mig = async (f) => (await readFile(new URL(`../migrations/${f}`, import.meta.url), 'utf8')).replace(/\r\n/g, '\n');
const NOM = '20270215110000_t2_bitta_raqam_v1';
let tekshiruv = 0;
const eq = (a, b, m) => { assert.deepEqual(a, b, m); tekshiruv++; };

// ───────────── haqiqiy ta'riflar ─────────────
await db.exec('set check_function_bodies = off');
await db.exec(STUB_SQL);
await jadvallarYuklash(db, ['t2_nakrutka_koef', 't2_nakrutka_podval', 't2_svod_yaxlit', 't2_akt_podval', 't2_forma3_akt', 't2_f2_reestr_jami', 't2_akt_correction_link']);
await funksiyalarYuklash(db, [
  ['t2_nakrutka_default_v1', null], ['_t2_r2_v1', null], ['_t2_nakrutka_kaskad_v1', null], ['t2_nakrutka_hisobla_v1', null], ['_t2_kaskad_yakun_v1', null],
  ['_t2_summa_paket_hisob_v1', 2], ['_t2_summa_paket_jam_v1', 1], ['_t2_obyekt_nk_v1', 1], ['t2_nakrutka_podval_smeta_nk_v1', null],
  ['t2_qator_asl_v1', null], ['_t2_smeta_qatlam_qator_v1', null], ['_t2_f2_qoralama_qator_v1', null], ['_t2_summa_agg_v1', 8], ['_t2_summa_agg_v1', 7], ['_t2_summa_agg_v1', 5], ['_t2_summa_paket_tashqari_v1', null], ['_t2_summa_paket_v1', 6], ['_t2_summa_paket_v1', 5],
  ['_t2_f2_narxda_v1', null], ['t2_almashtirilgan_oz_hajm', 1], ['t2_zamena_reja_hajm', 1],
]);
await zanjirYuklash(db, ZANJIR);
await db.exec(`
  alter table public.t2_obyekt add column if not exists namuna boolean not null default false;
  create table if not exists public.t2_obyekt_kesh_iflos (obyekt_id bigint primary key, versiya integer default 1, vaqt timestamptz default now());
  create table if not exists public.t2_obyekt_natija_kesh (obyekt_id bigint, kalit text, natija jsonb, hisoblandi timestamptz default now(), primary key (obyekt_id, kalit));
  create table if not exists public.t2_qator_bajarilmadi (qator_id bigint, obyekt_id bigint, holat text);
  create or replace function public.t2_birlik_key(b text) returns text language sql immutable as $$ select lower(btrim(coalesce(b, ''))) $$;`);
for (const f of ['20270108000000_t2_minus_juft_v1.sql', '20270108000100_t2_fakt_minus_ergashish_v1.sql', '20270108000200_t2_minus_faktsiz_backfill_v1.sql']) await db.exec(await mig(f));
for (const [n, a] of [['t2_object_financials_v1', 3], ['_t2_kesh_natija_oqi_v1', null], ['_t2_hisob_kod_v1', 0], ['t2_rahbar_panel_v1', 5], ['t2_kesh_rahbar_panel_v1', 5], ['t2_pul_tahlil_v1', null], ['t2_moliya_tahlil_v1', null]]) {
  await db.exec(songiTarif(n, a).sql);
}
const FN = ['t2_object_financials_v1', '_t2_hisob_kod_v1', 't2_rahbar_panel_v1', 't2_kesh_rahbar_panel_v1', 't2_pul_tahlil_v1', 't2_moliya_tahlil_v1', '_t2_fakt_minus_hisob_v1'];
await db.exec(`do $g$ declare r record; begin for r in select p.oid::regprocedure f from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in (${FN.map((x) => `'${x}'`).join(',')}) loop
  execute format('revoke all on function %s from public, anon, authenticated', r.f); execute format('grant execute on function %s to service_role', r.f); end loop; end $g$;`);
await db.exec('set check_function_bodies = on');
const tanalar = async () => Q(`select p.proname n, pg_get_functiondef(p.oid) d from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = any($1) order by 1`, [FN]);
const eskiTana = await tanalar();
eq(eskiTana.length, 7, '7 nishon funksiya yuklandi');

// ───────────── sintetik ma'lumot ─────────────
// Obyekt 1: A3. 11 ish (12 — norma bilan hosila); 13 material F-2 da boshqa narxda (12, smetada 10) yopilgan; 14 material narxsiz (noma'lum).
// Obyekt 2: B. 21 asos; 22 MINUS (-5); 23 = 22 ning to'liq zamenasi (-4.9: hajmi ozgina farqli) o'z materiali bilan.
// Obyekt 3: namuna (sinov) obyekt.
await db.exec(`
  insert into public.t2_kompaniya(id, nom) values (1, 'K1');
  insert into public.t2_obyekt(id, kompaniya_id, nom, namuna) values (1,1,'O-1',false),(2,1,'O-2',false),(3,1,'Namuna',true);
  insert into public.t2_qator(id, obyekt_id, kompaniya_id, ota_id, tartib, tur, kat, kod, nom, birlik, birlik_key, hajm, narx, summa, norma, change_type, zamena, replaces_line_id) values
    (10,1,1,null,1,'rz',null,null,'R',null,null,null,null,null,null,null,false,null),
    (11,1,1,10,2,'bl',null,'E1-1-1-1','ISH','m2','m2',100,null,null,null,null,false,null),
    (12,1,1,11,3,'rs','ЧЕЛ','1','MEHNAT','ch','ch',200,5,1000,2,null,false,null),
    (13,1,1,11,4,'mat','МАТ','2','MATERIAL','t','t',10,10,100,null,null,false,null),
    (14,1,1,11,5,'mat','МАТ','3','NARXSIZ','t','t',10,null,null,null,null,false,null),
    (20,2,1,null,1,'rz',null,null,'R',null,null,null,null,null,null,null,false,null),
    (21,2,1,20,2,'bl',null,'E15-2-19-8','SHTUKATURKA','m2','m2',5,null,null,null,null,false,null),
    (22,2,1,20,3,'bl',null,'E15-2-19-12','ISKLYUCHAETSYA','m2','m2',-5,null,-50,null,null,false,null),
    (24,2,1,22,4,'mat','МАТ','4','MAT M','t','t',-5,10,-50,null,null,false,null),
    (23,2,1,20,5,'bl',null,'E99-9-9-9','ZAMENA','m2','m2',-4.9,null,-49,null,'REPLACEMENT',true,22),
    (26,2,1,23,6,'mat','МАТ','4','MAT Z','t','t',-4.9,10,-49,null,'REPLACEMENT',true,null);
  insert into public.t2_akt(id, obyekt_id, kompaniya_id, tur, raqam, oy, holat) values
    (100,1,1,'fakt','F1','2026-01-01','tasdiqlangan'),(101,1,1,'f2','A1','2026-01-01','tasdiqlangan'),
    (200,2,1,'fakt','F1','2026-01-01','tasdiqlangan'),(201,2,1,'fakt','F2','2026-01-01','tasdiqlangan');
  insert into public.t2_akt_qator(akt_id, qator_id, obyekt_id, kompaniya_id, hajm, narx, summa) values
    (100,11,1,1,50,null,null),(100,13,1,1,5,10,50),(100,14,1,1,1,null,null),(101,13,1,1,5,12,60),
    (200,21,2,1,5,null,null),(201,23,2,1,-4.9,null,null),(201,26,2,1,-4.9,10,-49);`);

const fin = async (ob) => (await Q('select public.t2_object_financials_v1(1, 1, array[$1::bigint]) r', [ob]))[0].r.objects[0];
const yadroFakt = async (ob) => Number((await Q(`select p.paket->>'ustamasiz' v from public._t2_summa_paket_v1(array[$1::bigint], 'fakt') p`, [ob]))[0].v);
const korik = async () => Q('select qator_id::int q, farq::float8 f from public.t2_fakt_minus_korik_v1(2) order by 1');
/** Kompaniya obyektlari tanlovi: o'rnatilgan funksiya tanasidagi AYNAN shu ifoda bajariladi. */
const tanlov = async (nom) => {
  const d = (await Q(`select prosrc s from pg_proc where proname = $1 and pronamespace = 'public'::regnamespace`, [nom]))[0].s;
  const m = d.match(/from public\.t2_obyekt where kompaniya_id = p_kompaniya_id[^;]*;/g);
  assert.equal(m?.length, 1, `${nom}: tanlov ifodasi 1 ta bo'lishi kerak`);
  return (await Q(`select coalesce(array_agg(id::int order by id), '{}') ids ${m[0].replace('p_kompaniya_id', '1')}`))[0].ids;
};
const JAMLAR = ['t2_rahbar_panel_v1', 't2_kesh_rahbar_panel_v1', 't2_pul_tahlil_v1', 't2_moliya_tahlil_v1'];

// ───────────── OLDIN: xatolar ko'rinadi ─────────────
const f0 = await fin(1);
eq(await yadroFakt(1), 560, 'yadro: 50 x 2 x 5 + 5 x 12 (F-2 narxida)');
eq(Number(f0.fakt.known), 550, 'OLDIN A3: financials F-2 narxi qoidasini bilmaydi -> yadrodan farq');
eq(await korik(), [{ q: 22, f: -5 }, { q: 24, f: -5 }], 'OLDIN B: zamenasi fakt olgan MINUS asliga ikkinchi marta fakt taklif qilinadi');
for (const n of JAMLAR) eq(await tanlov(n), [1, 2, 3], `OLDIN C2: ${n} namuna obyektni ham sanaydi`);
await db.exec(`insert into public.t2_obyekt_natija_kesh(obyekt_id, kalit, natija) values (1, 'object_financials', '{"obyekt_id":1,"fakt":{"known":550}}'), (1, 'akt_reestr', '{}')`);

// ───────────── KEYIN ─────────────
await db.exec(await mig(`${NOM}.sql`));
await db.exec(await mig(`${NOM}.acceptance.sql`)); tekshiruv++;
const f1 = await fin(1);
eq(Number(f1.fakt.known), await yadroFakt(1), 'A3: financials fakti = yadro fakti (eski kesh ishlatilmadi)');
const { fakt: a0, ...q0 } = f0; const { fakt: a1, ...q1 } = f1;
eq(q1, q0, 'A3: smeta / f2 / ostatka / sanoqlar o\'zgarmadi');
eq([a1.unknown, a1.present], [a0.unknown, a0.present], 'A3: noma\'lum sanog\'i o\'zgarmadi');
eq((await Q('select kalit from public.t2_obyekt_natija_kesh')).map((x) => x.kalit), ['akt_reestr'], 'faqat object_financials keshi tozalandi');
// Faqat narxsiz fakt bo'lsa: NOMA'LUM (null), 0 emas.
await db.exec('begin; delete from public.t2_akt_qator where akt_id = 100 and qator_id in (11, 13)');
eq((await fin(1)).fakt, { known: null, unknown: 1, present: true }, 'A3: narxsiz fakt - null, 0 emas');
await db.exec('rollback');

eq(await korik(), [], 'B: to\'liq zamenasi fakt olgan MINUS asliga fakt qo\'shilmaydi');
const holat = async (sql) => { await db.exec('begin'); await db.exec(sql); const r = await korik(); await db.exec('rollback'); return r; };
eq(await holat(`update public.t2_akt set holat = 'bekor' where id = 201`), [{ q: 22, f: -5 }, { q: 24, f: -5 }], 'B: zamenada fakt yo\'q - avvalgidek (minus yo\'qolib qolmaydi)');
eq(await holat('update public.t2_qator set almashtirish_hajm = 2 where id = 23'), [{ q: 22, f: -5 }, { q: 24, f: -5 }], 'B: qisman zamena - avvalgidek');
eq(await holat(`update public.t2_qator set versiya_holat = 'almashtirilgan' where id = 23`), [{ q: 22, f: -5 }, { q: 24, f: -5 }], 'B: nofaol zamena - avvalgidek');
// Zamena o'zi ham MINUS juft bo'lib shu hisobda fakt oladi -> faqat zamena oladi.
eq(await holat(`update public.t2_akt set holat = 'bekor' where id = 201; update public.t2_qator set kod = 'E15-2-19-12' where id = 23; update public.t2_qator set hajm = -5 where id in (23, 26)`),
  [{ q: 23, f: -5 }, { q: 26, f: -5 }], 'B: ikkalasi juft bo\'lsa - faqat zamena');
// Ilgari ikki marta yozilgan bo'lsa: asos stornosi asl MINUS ni ham orqaga qaytaradi (kamaytirish ochiq).
await db.exec('begin; insert into public.t2_akt_qator(akt_id, qator_id, obyekt_id, kompaniya_id, hajm) values (200, 22, 2, 1, -5), (200, 24, 2, 1, -5)');
eq(await Q(`select qator_id::int q, farq::float8 f from public._t2_fakt_minus_hisob_v1(2, '{"21": -5}'::jsonb, true) order by 1`), [{ q: 22, f: 5 }, { q: 24, f: 5 }], 'B: storno yo\'li ochiq');
await db.exec('rollback');

for (const n of JAMLAR) eq(await tanlov(n), [1, 2], `C2: ${n} namuna obyektsiz`);
eq((await Q(`select position('''_t2_fakt_olchov_v1''' in prosrc) > 0 b from pg_proc where proname = '_t2_hisob_kod_v1'`))[0].b, true, 'kesh kod xeshi fakt qoidasini kuzatadi');

// ───────────── qayta qo'llash, rollback, drift ─────────────
const yangiTana = await tanalar();
await db.exec(await mig(`${NOM}.sql`)); eq(await tanalar(), yangiTana, 'qayta qo\'llash o\'zgartirmaydi');
await db.exec(await mig(`${NOM}.rollback.sql`)); eq(await tanalar(), eskiTana, 'rollback tanalarni aynan tiklaydi');
eq(Number((await fin(1)).fakt.known), 550, 'rollback: eski xulq');
await db.exec(eskiTana.find((x) => x.n === 't2_object_financials_v1').d.replace('from effective e\n', 'from effective e \n'));
await assert.rejects(async () => db.exec(await mig(`${NOM}.sql`)), /drift/); tekshiruv++;
console.log(`bitta-raqam-pglite: ${tekshiruv} tekshiruv OK`);
