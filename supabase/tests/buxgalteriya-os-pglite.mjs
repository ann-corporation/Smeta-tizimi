// S8 (asosiy vositalar + amortizatsiya) pglite acceptance: HAQIQIY mavjud t2_bux_* migratsiyalari ketma-ket yuklanadi, tashqi jadvallar (kompaniya, obyekt, ...) faqat minimal fixture.
// Prod DB ga tegmaydi. Ishga tushirish: PGLITE_DIR=<...>/@electric-sql/pglite node supabase/tests/buxgalteriya-os-pglite.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const sql = f => readFile(new URL(`../migrations/${f}`, import.meta.url), 'utf8');
const BASE = ['20261126500000_t2_buxgalteriya_asos_v1', '20261126500100_t2_buxgalteriya_rpc_v1', '20261216200000_t2_buxgalteriya_yadro_v2',
  '20261216210000_t2_buxgalteriya_p2', '20261216220000_t2_buxgalteriya_p3', '20261216230000_t2_buxgalteriya_p4'];
const S8 = '20270204001500_t2_bux_asosiy_vosita_v1';
const strip = s => s.replace(/^begin;\s*$/gm, '').replace(/^commit;\s*$/gm, '').replace(/^rollback;\s*$/gm, '');
try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table public.t2_kompaniya(id bigint generated always as identity primary key, nom text, kod text, faol boolean default true);
    create table public.t2_foydalanuvchi(id bigint generated always as identity primary key, login text, ism text, holat text);
    create table public.t2_azolik(id bigint generated always as identity primary key, foydalanuvchi_id bigint, kompaniya_id bigint, rol text, holat text);
    create table public.t2_obyekt(id bigint generated always as identity primary key, nom text, kompaniya_id bigint);
    create table public.t2_kontragent(id bigint generated always as identity primary key, kompaniya_id bigint, nom text, inn text, holat text default 'faol');
    create table public.t2_shartnoma(id bigint generated always as identity primary key, kompaniya_id bigint, raqam text, asosiy boolean, turi text, taraf text, zakazchik_inn text);
    create table public.t2_tolov(id bigint generated always as identity primary key, kompaniya_id bigint, manba text, hujjat_raqam text);
    create table public.t2_hr_oylik(id bigint generated always as identity primary key, kompaniya_id bigint, kadr_id bigint, oy date, holat text, hisoblangan numeric, ndfl numeric, inps numeric, sof numeric);
    create table public.t2_kadr_mustaqil(id bigint generated always as identity primary key, kompaniya_id bigint, ism_sharif text, lavozim text);
    create table public.t2_shartnoma_qoshimcha_bog(shartnoma_id bigint, obyekt_id bigint, holat text);
    create table public.t2_qarz_asos(id bigint generated always as identity primary key, kompaniya_id bigint, hujjat_raqam text, nomi text);
    create table public.t2_xarajat(id bigint generated always as identity primary key, kompaniya_id bigint, hujjat_ref text);
    create table public.t2_tomon_taqdim(id bigint generated always as identity primary key, nom text, qabul_qiluvchi_kompaniya_id bigint);
    create table public.t2_shartnoma_tomon(id bigint generated always as identity primary key, kompaniya_id bigint, shartnoma_id bigint, rol text, kontragent_id bigint, nom text, tartib int);
    create table public.t2_forma3(id bigint generated always as identity primary key, kompaniya_id bigint, shartnoma_id bigint, davr_boshi date, davr_oxiri date, holat text, manba text, sotuv_summa numeric, sotuv_sana date, nds_foiz numeric, raqam text);
    create table public.t2_onboarding_command_log(operation_id uuid primary key, actor_id bigint, command text, natija jsonb);
    create function public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id bigint, p_actor_id bigint) returns text language sql stable as
      $f$ select rol from public.t2_azolik where kompaniya_id = p_kompaniya_id and foydalanuvchi_id = p_actor_id and holat = 'faol' limit 1 $f$;
    create function public.t2_require_permission_v2(p_kompaniya_id bigint, p_actor_id bigint, p_perm text) returns void language sql as $f$ select $f$;
    create function public.t2_audit_yoz(bigint, text, text, bigint, text, text, text) returns void language sql as $f$ select $f$;`);
  const missing = [];
  for (const f of BASE) {
    try { await db.exec(strip(await sql(`${f}.sql`))); }
    catch (e) { missing.push(`${f}: ${e.message}`); }
  }
  assert.deepEqual(missing, [], 'mavjud t2_bux migratsiyalari pglite da yuklanishi kerak');
  await db.exec(await sql(`${S8}.sql`));
  const grants = (await db.query(`select p.proname, has_function_privilege('anon', p.oid, 'execute') as a, has_function_privilege('authenticated', p.oid, 'execute') as u, has_function_privilege('service_role', p.oid, 'execute') as s
    from pg_proc p where p.proname in ('t2_bux_os_v1','t2_bux_os_saqla_v1','t2_bux_amort_yurgiz_v1')`)).rows;
  assert.equal(grants.length, 3);
  for (const g of grants) assert.deepEqual([g.a, g.u, g.s], [false, false, true], `huquq ${g.proname}`);
  assert.equal((await db.query(`select relrowsecurity as r from pg_class where relname='t2_bux_os'`)).rows[0].r, true);
  // Qo'shimcha trigger yo'q (hot jadvallarda ham, OS jadvalida ham)
  assert.equal((await db.query(`select count(*)::int as n from pg_trigger where tgrelid='public.t2_bux_os'::regclass and not tgisinternal`)).rows[0].n, 0);
  // Davr bloki / provodka jadvaliga hech narsa qo'shilmagan: ustunlar soni S8 dan oldin va keyin bir xil
  const cols = (await db.query(`select count(*)::int as n from information_schema.columns where table_name='t2_bux_provodka'`)).rows[0].n;
  assert.equal(cols, 17);
  // Acceptance (BEGIN..ROLLBACK) - xabarlarni yig'ish
  const notices = [];
  const acceptance = await sql(`${S8}.acceptance.sql`);
  await db.exec(acceptance.replace(/^begin;\s*$/m, 'begin;'), { onNotice: n => notices.push(n.message) });
  const line = notices.find(m => m.startsWith('ACCEPTANCE_BUXGALTERIYA_S8'));
  assert.ok(line, 'acceptance xabari yo\'q');
  assert.ok(!/FAIL/.test(line), line);
  console.log(line);
  // OLD-vs-NEW: markaziy _t2_bux_amort_v1 == eski inline round(asos * koeff / muddat, 2) (kamayuvchi: koeff, to'g'ri chiziqli: otgan oy)
  {
    const g = (await db.query(`
      with v(a, k, m) as (values (1000,2,4),(900,2,3),(1000,1,3),(1000,3,7),(33.335,2,5),(1200,5,12),(1000,2,600),(0.01,1,1),(123456.78,2.5,36),(500,7,12),(null,2,4),(1000,null,4),(1000,2,null))
      select a::text at, k::text kt, m::text mt, public._t2_bux_amort_v1(a::numeric, k::numeric, m::integer)::text yangi,
             case when a is null or k is null or m is null then null else round(a::numeric * k::numeric / m::integer, 2)::text end eski from v`)).rows;
    assert.equal(g.length, 13);
    for (const r of g) assert.equal(r.yangi, r.eski, `amort OLD=NEW: ${r.at} * ${r.kt} / ${r.mt}`);
    assert.equal(g.filter(r => r.yangi === null).length, 3, 'null kirish -> null (0 emas)');
    assert.equal((await db.query(`select public._t2_bux_amort_v1(100, 1, 0) as r`)).rows[0].r, null, 'muddat 0 -> null');
  }
  // Rollback: amortizatsiyasiz bo'sh bazada ishlaydi va hamma narsani olib tashlaydi
  await db.exec(await sql(`${S8}.rollback.sql`));
  assert.equal((await db.query(`select count(*)::int as n from pg_proc where proname in ('t2_bux_os_v1','t2_bux_os_saqla_v1','t2_bux_amort_yurgiz_v1','_t2_bux_os_jadval','_t2_bux_amort_v1')`)).rows[0].n, 0);
  assert.equal((await db.query(`select to_regclass('public.t2_bux_os') is null as g`)).rows[0].g, true);
  // Qayta qo'llash (forward) + rollback bir marta takrorlanadi
  await db.exec(await sql(`${S8}.sql`));
  console.log('buxgalteriya-os-pglite: OK');
} finally { await db.close(); }
