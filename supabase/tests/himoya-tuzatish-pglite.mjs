// 20270212013900 (t2_himoya_tuzatish_v1) - pglite. Faqat sun'iy sonlar; prodga ulanmaydi.
// ESKI (prod) tanalar: to'rt maqsad funksiya — migratsiyaning .rollback.sql faylidan (prod suratidan aynan ko'chirilgan);
// o'zgarmaydigan bog'liqlar (t2_akt_yarat, t2_fakt_yoz, t2_actor_kompaniya_azo_tekshir, t2_require_permission_v2,
// _t2_f2_qator_kesish_v1) — fixtures/himoya-prod-tana (prod surati). Ruxsat matritsasi (t2_permission_allowed_v2) soddalashtirilgan:
// a'zolik + kompaniya/aktor faol + aniq ruxsat qatori. Qolgan yordamchilar — neytral stub (bu testning mavzusi emas).
// TASDIQ_DIR berilsa (prod surati papkasi) — rollback tanalari surat bilan AYNAN tengligi ham tekshiriladi.
// Ishga tushirish: PGLITE_DIR=D:/Dev/_pglite/node_modules/@electric-sql/pglite node supabase/tests/himoya-tuzatish-pglite.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const moduleName = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(moduleName);
const db = new PGlite();
const rd = (u) => readFile(u, 'utf8').then((s) => s.replace(/\r/g, ''));
const MIG = await rd(new URL('../migrations/20270212013900_t2_himoya_tuzatish_v1.sql', import.meta.url));
const RB = await rd(new URL('../migrations/20270212013900_t2_himoya_tuzatish_v1.rollback.sql', import.meta.url));
const ACC = await rd(new URL('../migrations/20270212013900_t2_himoya_tuzatish_v1.acceptance.sql', import.meta.url));
const FIX = (n) => rd(new URL('./fixtures/himoya-prod-tana/' + n + '.sql', import.meta.url));
const q = async (s, p) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
let ichida = false; // qayta() tranzaksiyasi ichida: xato savepoint bilan ushlanadi (tranzaksiya abort bo'lmasin)
const xato = async (s, p) => {
  if (ichida) await db.exec('savepoint xs');
  try { await q(s, p); if (ichida) await db.exec('release savepoint xs'); return null; }
  catch (e) { if (ichida) await db.exec('rollback to savepoint xs'); return String(e.message); }
};
const xatoExec = async (s) => { try { await db.exec(s); return null; } catch (e) { return String(e.message); } };
const slice = (s, a, b) => { const i = s.indexOf(a); assert.ok(i >= 0, 'topilmadi: ' + a); const j = s.indexOf(b, i); assert.ok(j > i, 'oxiri topilmadi: ' + b); return s.slice(i, j + b.length); };
const tranzaksiyasiz = (s) => s.replace(/^begin;$/m, '').replace(/^commit;$/m, '');
const HASH = `md5(regexp_replace(substring(pg_get_functiondef(p.oid) from '\\$[a-z_]*\\$(.*)\\$[a-z_]*\\$'), '\\s+', '', 'g'))`;
const F = {
  t2_tolov_yoz: { sig: 'public.t2_tolov_yoz(bigint,numeric,text,date,bigint,text,uuid,bigint,text,text)', eski: '50bcb29dd025b66a16d24bc7352d23a5', yangi: '75cef3f6af14e9a4ab200a2a86540a0e' },
  t2_fakt_yoz_v2: { sig: 'public.t2_fakt_yoz_v2(bigint,date,jsonb,bigint,uuid,text,text,text)', eski: '295e5cf62ba08d542fc348229b29b4a8', yangi: '9dc889403a3f99db4aaf8eef2f6a3493' },
  t2_akt_yarat_v2: { sig: 'public.t2_akt_yarat_v2(bigint,date,jsonb,bigint,text,uuid,text)', eski: 'e26d459bb93a358b302596c161e4f5e7', yangi: 'c74359b92bf37a2d80b04148f4517a34' },
  t2_aosr_yoz_v2: { sig: 'public.t2_aosr_yoz_v2(bigint,bigint,jsonb,bigint,integer,uuid,text)', eski: '791c84ac90070a088e5a7b41c756bd86', yangi: 'c58be09c3fc257377f96f70c15e03ad5' },
};
const hash = async (n) => (await one(`select ${HASH} h from pg_proc p where p.oid = to_regprocedure('${F[n].sig}')`)).h;
const hammaHash = async () => Object.fromEntries(await Promise.all(Object.keys(F).map(async (n) => [n, await hash(n)])));
const acl = async () => q(`select p.proname, p.proacl::text acl, p.prosecdef, p.proconfig::text cfg, p.proowner from pg_proc p
  where p.oid in (${Object.values(F).map((f) => `to_regprocedure('${f.sig}')`).join(',')}) order by 1`);
let n = 0; const ok = (m) => { n++; console.log('ok -', m); };
let opn = 0; const op = () => `00000000-0000-4000-8000-${String(++opn).padStart(12, '0')}`;
const SEQ = ['t2_tolov_id_seq', 't2_akt_id_seq', 't2_akt_qator_id_seq', 't2_aosr_id_seq'];
/** Tranzaksiyada bajaradi, natijani oladi, ROLLBACK + sequence lar tiklanadi (oldin/keyin aynan solishtirish uchun). */
async function qayta(fn) {
  const s = {}; for (const x of SEQ) s[x] = await one(`select last_value, is_called from ${x}`);
  await db.exec('begin'); ichida = true;
  try { return await fn(); } finally {
    ichida = false;
    await db.exec('rollback');
    for (const x of SEQ) await q(`select setval('${x}', $1, $2)`, [s[x].last_value, s[x].is_called]);
  }
}
const j = async (s, p) => (await one(s, p)).r;

try {
  await db.exec(`
    create role service_role; create role anon; create role authenticated;
    create table t2_kompaniya (id bigint primary key, faol boolean not null default true);
    create table t2_foydalanuvchi (id bigint primary key, holat text not null default 'faol');
    create table t2_azolik (id bigint generated by default as identity primary key, kompaniya_id bigint not null, foydalanuvchi_id bigint not null, rol text not null, holat text not null default 'faol');
    create table t2_ruxsat (kompaniya_id bigint, foydalanuvchi_id bigint, permission text);
    create table t2_obyekt (id bigint primary key, kompaniya_id bigint not null);
    create table t2_shartnoma (id bigint primary key, kompaniya_id bigint not null);
    create table t2_tolov (id bigint generated by default as identity primary key, kompaniya_id bigint not null, shartnoma_id bigint not null, obyekt_id bigint,
      sana date not null default current_date, summa numeric not null constraint t2_tolov_summa_check check (summa <> 0),
      tur text not null default 'tolov' constraint t2_tolov_tur_check check (tur in ('avans','tolov','qaytarim')), izoh text, holat text not null default 'faol', operation_id uuid unique, kim text);
    create table t2_qator (id bigint primary key, obyekt_id bigint not null, tur text not null, narx numeric, nom text);
    create table t2_qator_holat (id bigint, obyekt_id bigint, nom text, fakt_hajm numeric, f2_hajm numeric, smeta_hajm numeric);
    create table t2_smeta_revision (id bigint primary key, obyekt_id bigint, seq int);
    create table t2_akt (id bigint generated by default as identity primary key, obyekt_id bigint, kompaniya_id bigint, tur text, raqam text, oy date, sana date, holat text,
      operation_id uuid unique, manba text, kim text, revision_id bigint, hujjat_jami numeric, izoh text);
    create table t2_akt_qator (id bigint generated by default as identity primary key, akt_id bigint, qator_id bigint, obyekt_id bigint, kompaniya_id bigint,
      hajm numeric, narx numeric, izoh text, baseline_narx numeric, baseline_summa numeric, actual_narx numeric, narx_manba text, narx_manba_id bigint, narx_izoh text,
      revision_id bigint, manba_akt_qator_id bigint, certified_amount numeric, certified_quantity numeric, certified_unit_price numeric, certified_source_hash text,
      raw_snapshot jsonb, provenance_status text, reference_basis_line_id bigint, basis_approved_price_snapshot numeric,
      summa numeric generated always as (coalesce(certified_amount, hajm * narx)) stored);
    create table t2_aosr (id bigint generated by default as identity primary key, kompaniya_id bigint, obyekt_id bigint, tur text, raqam text, sana date, ish_nomi text,
      ish_tavsifi text, boshlanish_sana date, tugash_sana date, bajarilgan text, blank_varianti text, loyiha_tashkiloti text, loyiha_hujjati text, materiallar text,
      chetlanishlar text, keyingi_ishlar text, komissiya jsonb, izoh text, holat text, operation_id uuid, manba text, kim text, versiya int not null default 1,
      yangilandi timestamptz, unique (obyekt_id, raqam));
    create table t2_tomon_taqdim (manba_jadval text, manba_id bigint, holat text);
    create function t2_platforma_superadmin(bigint) returns boolean language sql as 'select false';
    create function t2_permission_allowed_v2(p_kompaniya_id bigint, p_actor_id bigint, p_permission text) returns boolean language sql stable as $$
      select exists (select 1 from t2_kompaniya k join t2_azolik a on a.kompaniya_id = k.id and a.holat = 'faol'
        join t2_foydalanuvchi u on u.id = a.foydalanuvchi_id and u.holat = 'faol'
        join t2_ruxsat r on r.kompaniya_id = k.id and r.foydalanuvchi_id = u.id and r.permission = p_permission
       where k.id = p_kompaniya_id and k.faol and u.id = p_actor_id) $$;
    create function t2_manba_belgila(text) returns void language sql as 'select';
    create function _t2_tolov_ogoh_v1(bigint) returns jsonb language sql as 'select null::jsonb';
    create function t2_son(text) returns numeric language sql immutable as $$ select case when $1 ~ '^-?[0-9]+(\\.[0-9]+)?$' then $1::numeric end $$;
    create function t2_smeta_baseline_kafolat_v1(bigint, bigint) returns void language sql as 'select';
    create function _t2_f2_takror_xato(jsonb) returns boolean language sql as 'select false';
    create function _t2_f2_storno_manba_xato(jsonb, bigint, bigint) returns jsonb language sql as 'select null::jsonb';
    create function _t2_f2_storno_qator_xato(jsonb, bigint) returns jsonb language sql as 'select null::jsonb';
    create function _t2_f2_almashtirilgan_oddiy(jsonb) returns jsonb language sql as 'select null::jsonb';
    create function _t2_f2_storno_ruxsat(jsonb) returns text language sql as $$ select ''::text $$;
    create function t2_price_basis_resolve_v1(bigint, date) returns jsonb language sql as $$ select '{}'::jsonb $$;
    create function _t2_akt_podval_holat_v1(bigint) returns jsonb language sql as $$ select '{"bor": true}'::jsonb $$;
    create function _t2_fakt_minus_ergash_v1(bigint, jsonb) returns jsonb language sql as $$ select '[]'::jsonb $$;
    create function _t2_fakt_narxsiz_ogoh_v1(bigint) returns jsonb language sql as $$ select '{}'::jsonb $$;
  `);
  for (const f of ['t2_actor_kompaniya_azo_tekshir', 't2_require_permission_v2', '_t2_f2_qator_kesish_v1', 't2_akt_yarat', 't2_fakt_yoz']) await db.exec(await FIX(f));
  for (const nom of Object.keys(F)) await db.exec(slice(RB, `CREATE OR REPLACE FUNCTION public.${nom}(`, '$function$;'));
  // Grantlar (sun'iy, lekin har xil): v2 lar faqat service_role; t2_tolov_yoz - authenticated ham (prod ACL noma'lum - saqlanishi tekshiriladi).
  for (const nom of ['t2_fakt_yoz_v2', 't2_akt_yarat_v2', 't2_aosr_yoz_v2']) {
    await db.exec(`revoke all on function ${F[nom].sig} from public; grant execute on function ${F[nom].sig} to service_role;`);
  }
  await db.exec(`grant execute on function ${F.t2_tolov_yoz.sig} to authenticated;`);
  await db.exec(`comment on function ${F.t2_fakt_yoz_v2.sig} is 'Eski izoh (sun''iy).'`);
  const izoh = async () => (await one(`select obj_description(to_regprocedure('${F.t2_fakt_yoz_v2.sig}'), 'pg_proc') d`)).d;
  // Sun'iy ma'lumot: K10 (birinchi kompaniya), K20. Aktor 1 - K20 to'liq ruxsat; 2 - K20 a'zo (rahbar), ruxsatsiz; 3 - faqat K10 a'zosi.
  await db.exec(`
    insert into t2_kompaniya values (10, true), (20, true);
    insert into t2_foydalanuvchi values (1, 'faol'), (2, 'faol'), (3, 'faol');
    insert into t2_azolik (kompaniya_id, foydalanuvchi_id, rol) values (20, 1, 'pto'), (20, 2, 'rahbar'), (10, 3, 'pto');
    insert into t2_ruxsat values (20, 1, 'financial.write'), (20, 1, 'fakt.write'), (20, 1, 'f2.prepare'),
      (10, 3, 'financial.write'), (10, 3, 'fakt.write'), (10, 3, 'f2.prepare');
    insert into t2_obyekt values (100, 20);
    insert into t2_shartnoma values (50, 20);
    insert into t2_qator values (1001, 100, 'bl', 1000, 'A'), (1002, 100, 'bl', 2000, 'B'), (1003, 100, 'bl', 500, 'C'), (1004, 100, 'bl', 700, 'D');
    create function t2_sub_akt_qaror_v1(p_actor bigint, p_op uuid) returns jsonb language plpgsql as $f$
      begin return public.t2_fakt_yoz_v2(100, date '2026-11-10', '[{"qator_id": 1003, "hajm": 2}]'::jsonb, p_actor, p_op, null, null, 'sub_akt:1'); end $f$;
    create function t2_boshqa_orovchi_v1(p_actor bigint, p_op uuid) returns jsonb language plpgsql as $f$
      begin return public.t2_fakt_yoz_v2(100, date '2026-11-10', '[{"qator_id": 1003, "hajm": 2}]'::jsonb, p_actor, p_op, null, null, 'x'); end $f$;
  `);
  const H0 = await hammaHash();
  for (const nom of Object.keys(F)) assert.equal(H0[nom], F[nom].eski, nom + ' eski md5 (rollback tanasi = prod surati)');
  ok('rollback faylidagi to\'rt tana prod surati md5 iga teng (migratsiya guard konstantalari bilan bir xil)');
  if (process.env.TASDIQ_DIR) {
    for (const nom of Object.keys(F)) {
      const surat = (await readFile(resolve(process.env.TASDIQ_DIR, nom + '.sql'), 'utf8')).replace(/\r/g, '').replace(/\s+$/, '');
      assert.equal(slice(RB, `CREATE OR REPLACE FUNCTION public.${nom}(`, '$function$;'), surat + ';', nom + ' rollback tanasi suratdan farq qiladi');
    }
    ok('TASDIQ_DIR: rollback tanalari prod suratlari bilan belgima-belgi teng');
  }
  const ACL0 = await acl();

  // ---- Oddiy chaqiruvlar to'plami (oldin/keyin aynan bir xil javob kutiladi) ----
  const OP = { a: op(), b: op(), c: op(), d: op(), e: op(), f: op() };
  const oddiy = () => qayta(async () => {
    const r = [];
    r.push(await j(`select public.t2_tolov_yoz(50, 1500000, 'tolov', '2026-11-01', null, 'n', $1::uuid, 20, 'frontend', 'actor:1') r`, [OP.a]));
    r.push(await j(`select public.t2_tolov_yoz(50, -200000, 'qaytarim', '2026-11-02', null, null, $1::uuid, 20, 'frontend', 'actor:1') r`, [OP.b]));
    r.push(await j(`select public.t2_tolov_yoz(50, 700000, 'avans', '2026-11-03', null, null, $1::uuid, 20, 'frontend', 'a@b.uz') r`, [OP.c]));
    r.push(await j(`select public.t2_tolov_yoz(50, 1500000, 'tolov', '2026-11-01', null, 'n', $1::uuid, 20, 'frontend', 'actor:1') r`, [OP.a]));
    r.push(await j(`select public.t2_tolov_yoz(50, 0, 'tolov') r`));
    r.push(await j(`select public.t2_tolov_yoz(50, 5, 'boshqa') r`));
    r.push(await j(`select public.t2_tolov_yoz(999, 5, 'tolov') r`));
    r.push(await j(`select public.t2_fakt_yoz_v2(100, '2026-11-05', '[{"qator_id": 1001, "hajm": 3}]'::jsonb, 1, $1::uuid, 'iz', null, 'actor:1') r`, [OP.d]));
    r.push(await j(`select public.t2_fakt_yoz_v2(100, null, '[{"qator_id": 1001, "hajm": 3}]'::jsonb, 1, $1::uuid) r`, [op()]));
    const f2 = `select public.t2_akt_yarat_v2(100, '2026-11-01', '[{"qator_id": 1001, "certified_quantity": 3, "certified_unit_price": 1000, "certified_amount": 3000}]'::jsonb, 1, 'F2-1', $1::uuid) r`;
    r.push(await j(f2, [OP.e]));
    // takror kesishsiz yo'li (akt endi qoralama emas): avval ham, keyin ham bir xil. (Qoralama holatidagi takror — Q-F1, pastda.)
    await q(`update t2_akt set holat = 'tasdiqlangan' where operation_id = $1::uuid`, [OP.e]);
    r.push(await j(f2, [OP.e]));
    r.push(await j(`select public.t2_akt_yarat_v2(100, '2026-11-01', '[]'::jsonb, 1, null, $1::uuid) r`, [op()]));
    r.push(await j(`select public.t2_akt_yarat_v2(999, '2026-11-01', '[]'::jsonb, 1) r`));
    const yangiAosr = await j(`select public.t2_aosr_yoz_v2(20, 100, '{"tur": "aosr", "raqam": "A-1", "sana": "2026-11-03", "ish_nomi": "Ish"}'::jsonb, null, null, $1::uuid, 'kim') r`, [OP.f]);
    r.push(yangiAosr);
    r.push(await j(`select public.t2_aosr_yoz_v2(20, 100, '{"tur": "aosr"}'::jsonb, null, null, $1::uuid, 'kim') r`, [OP.f]));
    r.push(await j(`select public.t2_aosr_yoz_v2(20, 100, '{"izoh": "yangi"}'::jsonb, $1, 1, null, 'kim') r`, [yangiAosr.id]));
    r.push(await one(`select count(*)::int t, sum(summa)::text s, string_agg(kompaniya_id::text, ',' order by id) k from t2_tolov`));
    r.push(await one(`select count(*)::int a, (select count(*)::int from t2_akt_qator) aq, (select count(*)::int from t2_aosr) ao from t2_akt`));
    return r;
  });
  // Xato yo'llari: keyin 'code' qo'shiladi, qolgan kalitlar aynan avvalgidek.
  const aosrXato = () => qayta(async () => {
    const r = [];
    r.push(await j(`select public.t2_aosr_yoz_v2(10, 100, '{}'::jsonb) r`));
    r.push(await j(`select public.t2_aosr_yoz_v2(20, 100, '{"tur": "x"}'::jsonb) r`));
    r.push(await j(`select public.t2_aosr_yoz_v2(20, 100, '{"blank_varianti": "x"}'::jsonb) r`));
    r.push(await j(`select public.t2_aosr_yoz_v2(20, 100, '{"holat": "bekor"}'::jsonb) r`));
    r.push(await j(`select public.t2_aosr_yoz_v2(20, 100, '{"komissiya": {"a": 1}}'::jsonb) r`));
    r.push(await j(`select public.t2_aosr_yoz_v2(20, 100, '{}'::jsonb, 777, 1) r`));
    r.push(await j(`select public.t2_aosr_yoz_v2(20, 100, '{}'::jsonb) r`));
    r.push(await j(`select public.t2_aosr_yoz_v2(20, 100, '{"sana": "2026-13-45"}'::jsonb, null, null, $1::uuid) r`, [op()]));
    const a = await j(`select public.t2_aosr_yoz_v2(20, 100, '{"raqam": "R-1"}'::jsonb, null, null, $1::uuid) r`, [op()]);
    r.push(await j(`select public.t2_aosr_yoz_v2(20, 100, '{"raqam": "R-1"}'::jsonb, null, null, $1::uuid) r`, [op()]));
    r.push(await j(`select public.t2_aosr_yoz_v2(20, 100, '{}'::jsonb, $1, 9) r`, [a.id]));
    r.push(await j(`select public.t2_aosr_yoz_v2(20, 100, '{"holat": "tasdiqlangan"}'::jsonb) r`));
    return r;
  });
  const ODDIY0 = await oddiy();
  const AOSR0 = await aosrXato();
  assert.equal(ODDIY0[0].ok, true); assert.equal(ODDIY0[3].takror, true); assert.equal(ODDIY0[7].ok, true, JSON.stringify(ODDIY0[7]));
  assert.equal(ODDIY0[9].ok, true, JSON.stringify(ODDIY0[9])); assert.equal(ODDIY0[10].takror, true, JSON.stringify(ODDIY0[10])); assert.equal(ODDIY0[13].ok, true);
  assert.equal(ODDIY0[16].k, '20,20,20');
  ok('ESKI tanalar: oddiy chaqiruvlar to\'plami ishlaydi (suratga olindi)');

  // ---- ESKI tanadagi teshiklar (qizil isbot) ----
  const eskiTeshik = await qayta(async () => ({
    manfiy: await j(`select public.t2_tolov_yoz(50, -100, 'tolov', null, null, null, $1::uuid, 20, 'frontend', 'actor:1') r`, [op()]),
    birinchi: (await j(`select public.t2_tolov_yoz(50, 100, 'tolov', null, null, null, $1::uuid, null, 'frontend', 'a@b.uz') r`, [op()])),
    birinchiK: (await one(`select kompaniya_id::int k from t2_tolov order by id desc limit 1`)).k,
    begona: await j(`select public.t2_tolov_yoz(50, 100, 'tolov', null, null, null, $1::uuid, 10, 'frontend', 'actor:3') r`, [op()]),
    ruxsatsizFakt: await j(`select public.t2_fakt_yoz_v2(100, '2026-11-05', '[{"qator_id": 1002, "hajm": 1}]'::jsonb, 2, $1::uuid) r`, [op()]),
    ruxsatsizF2: await j(`select public.t2_akt_yarat_v2(100, '2026-10-01', '[{"qator_id": 1004, "certified_quantity": 1, "certified_unit_price": 700, "certified_amount": 700}]'::jsonb, 2, null, $1::uuid) r`, [op()]),
  }));
  assert.equal(eskiTeshik.manfiy.ok, true); assert.equal(eskiTeshik.birinchiK, 10); assert.equal(eskiTeshik.begona.ok, true);
  assert.equal(eskiTeshik.ruxsatsizFakt.ok, true); assert.equal(eskiTeshik.ruxsatsizF2.ok, true);
  ok('ESKI: manfiy to\'lov, «birinchi kompaniya», begona kompaniya, ruxsatsiz fakt va F-2 - hammasi O\'TARDI (qizil)');
  const X = op();
  const eskiF1 = await qayta(async () => {
    const yuk = `'[{"qator_id": 1002, "certified_quantity": 2, "certified_unit_price": 2000, "certified_amount": 4000}]'::jsonb`;
    const a = await j(`select public.t2_akt_yarat_v2(100, '2026-12-01', ${yuk}, 1, null, $1::uuid) r`, [X]);
    const b = await j(`select public.t2_akt_yarat_v2(100, '2026-12-01', ${yuk}, 1, null, $1::uuid) r`, [X]);
    return { a, b };
  });
  assert.equal(eskiF1.a.ok, true); assert.equal(eskiF1.b.code, 'F2_OY_QATOR_TAKROR');
  ok('ESKI (Q-F1): o\'sha operation_id qayta yuborilsa o\'z qoralamasi bilan kesishib F2_OY_QATOR_TAKROR (qizil)');

  // ---- Guard: jonli tana suratdan farq qilsa migratsiya to'xtaydi ----
  await db.exec('begin');
  // «prodda kimdir tanani o'zgartirgan» holati: bitta harf farq.
  await db.exec(slice(RB, 'CREATE OR REPLACE FUNCTION public.t2_aosr_yoz_v2(', '$function$;').replace("'tur noto''g''ri'", "'tur noto''g''ri!'"));
  const g = await xatoExec(tranzaksiyasiz(MIG));
  await db.exec('rollback');
  assert.match(g ?? '', /HIMOYA_TUZATISH: public\.t2_aosr_yoz_v2.*farq qiladi/);
  assert.equal(await hash('t2_aosr_yoz_v2'), F.t2_aosr_yoz_v2.eski);
  ok('guard: prodda tana o\'zgargan bo\'lsa migratsiya EXCEPTION bilan to\'xtaydi, hech narsa yozilmaydi');

  // ---- MIGRATSIYA ----
  await db.exec(MIG);
  const H1 = await hammaHash();
  for (const nom of Object.keys(F)) assert.equal(H1[nom], F[nom].yangi, nom + ' yangi md5');
  assert.deepEqual(await acl(), ACL0);
  assert.match(await izoh(), /^Eski izoh \(sun'iy\)\. \[himoya_tuzatish_20270212013900\] versiya: tarix/);
  ok('migratsiya qo\'llandi; ACL, ega, SECURITY, search_path aynan avvalgidek; izohga «versiya: tarix» ulangan (eski matn saqlangan)');
  await db.exec('begin');
  assert.match((await xatoExec(tranzaksiyasiz(MIG))) ?? '', /farq qiladi/);
  await db.exec('rollback');
  ok('migratsiyani qayta qo\'llash (endi tana yangi) - guard to\'xtatadi');
  await db.exec(ACC);
  ok('acceptance.sql yashil (ROLLBACK bilan)');

  // ---- Oddiy yo'l o'zgarmagan ----
  assert.deepEqual(await oddiy(), ODDIY0);
  ok('oddiy chaqiruvlar to\'plami: javoblar va yozilgan qatorlar migratsiyadan oldingisi bilan AYNAN bir xil');
  const AOSR1 = await aosrXato();
  const KOD = ['OBYEKT_BEGONA', 'TUR_NOTOGRI', 'BLANK_VARIANTI_NOTOGRI', 'HOLAT_NOTOGRI', 'KOMISSIYA_NOTOGRI', 'AKT_TOPILMADI', 'OPERATION_ID_REQUIRED', 'SANA_NOTOGRI', 'RAQAM_TAKROR', 'VERSIYA_ZIDDIYAT', 'TASDIQ_BOSHQA_TOMON'];
  for (let i = 0; i < AOSR0.length; i++) {
    assert.equal(AOSR1[i].ok, false);
    assert.equal(AOSR1[i].code, KOD[i], JSON.stringify(AOSR1[i]));
    const { code, ...qolgan } = AOSR1[i]; const { code: eskiKod, ...eskiQolgan } = AOSR0[i];
    assert.deepEqual(qolgan, eskiQolgan, 'AOSR ' + KOD[i] + ': code dan boshqa kalitlar o\'zgarmasin');
    if (eskiKod) assert.equal(eskiKod, code);
  }
  ok('Q-A1: t2_aosr_yoz_v2 har rad javobida barqaror code; error/sabab matni o\'zgarmagan');

  // ---- t2_tolov_yoz ----
  await qayta(async () => {
    assert.match(await xato(`select public.t2_tolov_yoz(50, 100, 'tolov', null, null, null, $1::uuid, 20, 'frontend', 'actor:3')`, [op()]) ?? '', /faol a'zosi emas/);
    assert.match(await xato(`select public.t2_tolov_yoz(50, 100, 'tolov', null, null, null, $1::uuid, 20, 'mcp', 'mcp:actor:3')`, [op()]) ?? '', /faol a'zosi emas/);
    assert.match(await xato(`select public.t2_tolov_yoz(50, 100, 'tolov', null, null, null, $1::uuid, 20, 'frontend', 'actor:2')`, [op()]) ?? '', /PERMISSION_DENIED/);
    const y = await j(`select public.t2_tolov_yoz(50, 100, 'tolov', null, null, null, $1::uuid, 20, 'mcp', 'mcp:actor:1') r`, [op()]);
    assert.deepEqual(Object.keys(y).sort(), ['ok', 'takror', 'tolov_id']); assert.equal(y.ok, true);
    assert.equal((await one(`select count(*)::int c from t2_tolov`)).c, 1);
  });
  ok('t2_tolov_yoz: begona aktor rad, a\'zo-ruxsatsiz (financial.write yo\'q) rad, ruxsatli a\'zo yozadi (javob shakli avvalgidek)');
  await qayta(async () => {
    for (const t of ['tolov', 'avans']) {
      const r = await j(`select public.t2_tolov_yoz(50, -100, $2, null, null, null, $1::uuid, 20, 'frontend', 'actor:1') r`, [op(), t]);
      assert.equal(r.ok, false); assert.equal(r.code, 'SUMMA_MANFIY'); assert.equal(r.sabab, 'summa');
    }
    const qr = await j(`select public.t2_tolov_yoz(50, -100, 'qaytarim', null, null, null, $1::uuid, 20, 'frontend', 'actor:1') r`, [op()]);
    assert.equal(qr.ok, true);
    assert.equal((await one(`select count(*)::int c, min(summa)::int m from t2_tolov`)).c, 1);
  });
  ok('t2_tolov_yoz: manfiy tolov/avans rad (SUMMA_MANFIY), manfiy qaytarim avvalgidek yoziladi');
  await qayta(async () => {
    const a = await j(`select public.t2_tolov_yoz(50, 100, 'tolov', null, null, null, $1::uuid, null, 'frontend', 'a@b.uz') r`, [op()]);
    assert.equal(a.ok, true);
    assert.equal((await one(`select kompaniya_id::int k from t2_tolov where id = $1`, [a.tolov_id])).k, 20);
    const b = await j(`select public.t2_tolov_yoz(50, 100, 'tolov', null, null, null, $1::uuid, 10, 'frontend', 'actor:3') r`, [op()]);
    assert.deepEqual(b, { ok: false, sabab: 'kompaniya', code: 'SHARTNOMA_BEGONA', xabar: 'Shartnoma bu kompaniyaga tegishli emas' });
    assert.equal((await one(`select count(*)::int c from t2_tolov`)).c, 1);
    // Ma'lum chegara (hujjatlangan): shlyuz yo'li p_kim = email - SQL aktorni aniqlay olmaydi, tekshiruv shlyuzda.
    const c = await j(`select public.t2_tolov_yoz(50, 100, 'tolov', null, null, null, $1::uuid, 20, 'frontend', 'x@y.uz') r`, [op()]);
    assert.equal(c.ok, true);
  });
  ok('t2_tolov_yoz: kompaniya NULL -> shartnoma kompaniyasi (birinchi kompaniya emas); begona kompaniya rad; email-yorliq yo\'li (shlyuz) avvalgidek');

  // ---- t2_fakt_yoz_v2 ----
  await qayta(async () => {
    const s = `select public.t2_fakt_yoz_v2(100, '2026-11-05', '[{"qator_id": 1002, "hajm": 1}]'::jsonb, $2, $1::uuid) r`;
    assert.match(await xato(s, [op(), 3]) ?? '', /faol a'zosi emas/);
    assert.match(await xato(s, [op(), 2]) ?? '', /PERMISSION_DENIED/);
    assert.equal((await j(s, [op(), 1])).ok, true);
    assert.equal((await j(`select public.t2_sub_akt_qaror_v1(2, $1::uuid) r`, [op()])).ok, true);
    assert.match(await xato(`select public.t2_boshqa_orovchi_v1(2, $1::uuid)`, [op()]) ?? '', /PERMISSION_DENIED/);
  });
  ok('t2_fakt_yoz_v2: begona rad, ruxsatsiz a\'zo rad, fakt.write li yozadi; t2_sub_akt_qaror_v1 (o\'z rol qoidasi) istisno, boshqa o\'rovchi tekshiriladi');

  // ---- t2_akt_yarat_v2 ----
  await qayta(async () => {
    const s = `select public.t2_akt_yarat_v2(100, '2026-10-01', '[{"qator_id": 1004, "certified_quantity": 1, "certified_unit_price": 700, "certified_amount": 700}]'::jsonb, $2, null, $1::uuid) r`;
    assert.match(await xato(s, [op(), 3]) ?? '', /faol a'zosi emas/);
    assert.match(await xato(s, [op(), 2]) ?? '', /PERMISSION_DENIED/);
    assert.equal((await j(s, [op(), 1])).ok, true);
  });
  ok('t2_akt_yarat_v2: begona rad, ruxsatsiz a\'zo (f2.prepare yo\'q) rad, ruxsatli yaratadi');
  await qayta(async () => {
    const yuk = `'[{"qator_id": 1002, "certified_quantity": 2, "certified_unit_price": 2000, "certified_amount": 4000}]'::jsonb`;
    const a = await j(`select public.t2_akt_yarat_v2(100, '2026-12-01', ${yuk}, 1, null, $1::uuid) r`, [X]);
    const b = await j(`select public.t2_akt_yarat_v2(100, '2026-12-01', ${yuk}, 1, null, $1::uuid) r`, [X]);
    assert.equal(a.ok, true);
    const ichki = await j(`select public.t2_akt_yarat(100, 'f2', '2026-12-01', '[]'::jsonb, null, $1::uuid) r`, [X]);
    assert.deepEqual(b, { ...ichki, contract: 'CERTIFIED_F2_V2' });
    assert.equal(b.takror, true); assert.equal(b.akt_id, a.akt_id);
    const c = await j(`select public.t2_akt_yarat_v2(100, '2026-12-01', ${yuk}, 1, null, $1::uuid) r`, [op()]);
    assert.equal(c.code, 'F2_OY_QATOR_TAKROR');
    assert.equal((await one(`select count(*)::int c from t2_akt where oy = '2026-12-01'`)).c, 1);
  });
  ok('Q-F1: o\'sha operation_id -> takror:true, o\'sha akt_id, ichki t2_akt_yarat takror shakli + contract; boshqa operation_id bilan kesish hamon rad');

  // ---- ROLLBACK ----
  await db.exec(RB);
  const H2 = await hammaHash();
  for (const nom of Object.keys(F)) assert.equal(H2[nom], F[nom].eski, nom + ' rollback md5');
  assert.deepEqual(await acl(), ACL0);
  assert.deepEqual(await oddiy(), ODDIY0);
  assert.deepEqual(await aosrXato(), AOSR0);
  assert.equal(await izoh(), "Eski izoh (sun'iy).");
  ok('rollback: izoh aynan tiklandi; to\'rt tana prod suratiga AYNAN qaytdi (md5), ACL o\'zgarmadi, eski javoblar qaytdi');
  await db.exec('begin');
  assert.match((await xatoExec(tranzaksiyasiz(RB))) ?? '', /HIMOYA_TUZATISH_ROLLBACK/);
  await db.exec('rollback');
  ok('rollback qayta qo\'llanmaydi (guard)');
  await db.exec(MIG);
  assert.deepEqual(await hammaHash(), Object.fromEntries(Object.keys(F).map((k) => [k, F[k].yangi])));
  ok('rollbackdan keyin migratsiya yana qo\'llanadi');

  console.log(`\n${n} ta tekshiruv yashil`);
} catch (e) {
  console.error('XATO:', e);
  process.exitCode = 1;
} finally {
  await db.close();
}
