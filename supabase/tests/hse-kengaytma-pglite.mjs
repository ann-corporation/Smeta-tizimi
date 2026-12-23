// Isolated synthetic Postgres for 20270212014300_t2_hse_kengaytma_v1 (on top of 20270212011100_t2_hse_v1). Never reads env credentials or connects to a server.
// PGLITE_DIR=<path to @electric-sql/pglite> node supabase/tests/hse-kengaytma-pglite.mjs
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const { PGlite } = await import(process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite');
const db = new PGlite();
const file = (ver, suffix) => readFile(new URL(`../migrations/${ver}${suffix}.sql`, import.meta.url), 'utf8');
const V1 = '20270212011100_t2_hse_v1', V2 = '20270212014300_t2_hse_kengaytma_v1';
try {
  // Stand-ins for the EXISTING objects (same column names the functions read). actor 1000: document.read + document.write; 2000: document.read; others: not a member.
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create table public.t2_kompaniya(id bigint generated always as identity primary key, nom text, kod text not null unique);
    create table public.t2_obyekt(id bigint generated always as identity primary key, nom text, kompaniya_id bigint, holat text default 'faol');
    create table public.t2_kadr_mustaqil(id bigint generated always as identity primary key, ism_sharif text, lavozim text, kompaniya_id bigint, holat text);
    create table public.t2_kadr_bog(id bigint generated always as identity primary key, kadr_id bigint, obyekt_id bigint, holat text, dan date, gacha date);
    create table public.t2_hr_tabel(kadr_id bigint, oy date, kompaniya_id bigint, kunlar jsonb not null default '{}', primary key (kadr_id, oy));
    create table public.t2_audit_stub(id serial primary key, kompaniya_id bigint, amal text, modul text, obyekt_id bigint, matn text, kim text);
    create function public.t2_audit_yoz(a bigint, b text, c text, d bigint, e text, f text, g text) returns void language sql as $$
      insert into public.t2_audit_stub(kompaniya_id, amal, modul, obyekt_id, matn, kim) values (a, b, c, d, e, f) $$;
    create table public.t2_outbox(id bigint generated always as identity primary key, kompaniya_id bigint, mavzu text, entity_jadval text, entity_id bigint,
      obyekt_id bigint, aloqa_id bigint, qabul_kompaniya_idlar bigint[], foydalanuvchi_idlar bigint[], payload jsonb, actor_id bigint, operation_id uuid,
      unique (kompaniya_id, mavzu, operation_id));
    create function public.t2_outbox_yoz(p_kompaniya_id bigint, p_mavzu text, p_entity_jadval text, p_entity_id bigint, p_payload jsonb, p_actor_id bigint, p_operation_id uuid,
      p_obyekt_id bigint default null, p_aloqa_id bigint default null, p_qabul_kompaniya_idlar bigint[] default '{}', p_foydalanuvchi_idlar bigint[] default '{}')
      returns bigint language sql as $$
      insert into public.t2_outbox(kompaniya_id, mavzu, entity_jadval, entity_id, obyekt_id, aloqa_id, qabul_kompaniya_idlar, foydalanuvchi_idlar, payload, actor_id, operation_id)
      values (p_kompaniya_id, p_mavzu, p_entity_jadval, p_entity_id, p_obyekt_id, p_aloqa_id, p_qabul_kompaniya_idlar, p_foydalanuvchi_idlar, p_payload, p_actor_id, p_operation_id)
      on conflict (kompaniya_id, mavzu, operation_id) do nothing returning id $$;
    create table public.t2_outbox_mavzu_ruxsat(mavzu_naqsh text primary key, ruxsatlar text[], izoh text);
    create function public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id bigint, p_actor_id bigint) returns text language plpgsql as $$
      begin if p_actor_id in (1000, 2000) then return 'pto'; end if; raise exception 'NOT_MEMBER' using errcode = '42501'; end $$;
    create function public.t2_permission_allowed_v2(p_kompaniya_id bigint, p_actor_id bigint, p text) returns boolean language sql as $$
      select (p_actor_id = 1000 and p in ('document.read','document.write')) or (p_actor_id = 2000 and p = 'document.read') $$;
    grant select on public.t2_kompaniya, public.t2_obyekt, public.t2_kadr_mustaqil, public.t2_kadr_bog, public.t2_hr_tabel to service_role;`);
  await db.exec(await file(V1, ''));
  await db.exec(await file(V2, '')); await db.exec(await file(V2, '')); // idempotent re-apply
  await db.exec(await file(V2, '.acceptance'));
  assert.equal((await db.query(`select count(*)::int n from t2_outbox_mavzu_ruxsat where mavzu_naqsh = 'hse.%'`)).rows[0].n, 1);
  assert.ok((await db.query(`select count(*)::int n from t2_audit_stub where modul = 'hse'`)).rows[0].n >= 10, 'audit rows written');

  // public roles cannot call any of the new functions or read the tables
  const fns = (await db.query(`select p.oid::regprocedure::text sig from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like '%hse%'
                                  and p.proname not in ('t2_hr_hse_royxat_v1','t2_hr_hse_instruktaj_yoz_v1','t2_hr_hse_instruktaj_bekor_v1','_t2_hr_hse_ruxsat_v1')`)).rows.map(r => r.sig);
  assert.equal(fns.length, 29, 'all new functions found: ' + fns.length);
  for (const sig of fns) {
    const acl = (await db.query(`select proacl::text a, prosecdef, proconfig::text cfg from pg_proc where oid = '${sig}'::regprocedure`)).rows[0];
    assert.ok(!/(^|[{,])=X|anon=X|authenticated=X/.test(acl.a ?? ''), 'no public execute: ' + sig + ' ' + acl.a);
    assert.match(acl.a ?? '', /service_role=X/, 'service_role execute: ' + sig);
    assert.match(acl.cfg ?? '', /search_path=public, pg_temp/, 'fixed search_path: ' + sig);
  }
  const writers = fns.filter(s => /^t2_hse_|^_t2_hse_(amal|kadr|obyekt|odamlar|brigada)/.test(s.replace('public.', '')));
  for (const sig of writers) assert.equal((await db.query(`select prosecdef from pg_proc where oid = '${sig}'::regprocedure`)).rows[0].prosecdef, true, 'security definer: ' + sig);
  for (const role of ['anon', 'authenticated']) for (const c of [
    `select public.t2_hse_kengaytma_v1(1,1000,null,'hammasi')`, `select public.t2_hse_eslatma_v1(null)`,
    `select public.t2_hse_naryad_amal_v1(1000,1,gen_random_uuid(),1,'yop')`, `select * from public.t2_hse_naryad`, `select * from public.t2_hse_guvohnoma`]) {
    await db.exec('begin; set local role ' + role); await assert.rejects(db.query(c), /permission denied/); await db.exec('rollback');
  }
  // service_role reads tables, cannot write them directly (rows come only through the functions)
  for (const c of [`delete from public.t2_hse_siz`, `update public.t2_hse_naryad set holat = 'ochiq'`, `insert into public.t2_hse_amal(kompaniya_id) values (1)`]) {
    await db.exec('begin; set local role service_role'); await assert.rejects(db.query(c), /permission denied/); await db.exec('rollback');
  }

  // timesheet × registry: today's «K» mark is returned in `keldi` (key '1'..'31' or zero-padded)
  const k = (await db.query(`select id from t2_kompaniya where nom = 'HSE2-K'`)).rows[0].id;
  const o1 = (await db.query(`select id from t2_obyekt where nom = 'Obyekt A'`)).rows[0].id;
  const [a, bb] = (await db.query(`select id from t2_kadr_mustaqil where ism_sharif in ('Aliyev A.','Botirov B.') order by ism_sharif`)).rows.map(r => r.id);
  await db.exec(`insert into t2_hr_tabel(kadr_id, oy, kompaniya_id, kunlar)
    select ${a}, date_trunc('month', public._t2_hse_bugun_v1())::date, ${k}, jsonb_build_object(extract(day from public._t2_hse_bugun_v1())::int::text, 'K')
    union all select ${bb}, date_trunc('month', public._t2_hse_bugun_v1())::date, ${k}, jsonb_build_object(lpad(extract(day from public._t2_hse_bugun_v1())::int::text, 2, '0'), 'N')`);
  const r = (await db.query(`select public.t2_hse_kengaytma_v1(${k}, 2000, ${o1}, 'hammasi') r`)).rows[0].r;
  assert.deepEqual(r.keldi, [Number(a)]); assert.equal(r.tabel_bor, true);
  assert.ok(Array.isArray(r.instruktaj) && r.instruktaj.some(x => x.kadr_id === Number(a) && x.tur === 'birlamchi'));

  // permission matrix on writes: read-only member is refused on every writer, stranger refused on read
  for (const c of [
    `select public.t2_hse_siz_yoz_v1(2000,${k},gen_random_uuid(),${a},current_date,'[{"kod":"kaska","soni":1}]',true)`,
    `select public.t2_hse_guvohnoma_yoz_v1(2000,${k},gen_random_uuid(),${a},'tibbiy',null,null,current_date + 10,null,null)`,
    `select public.t2_hse_chora_yoz_v1(2000,${k},gen_random_uuid(),null,'{}')`, `select public.t2_hse_bekor_v1(2000,${k},gen_random_uuid(),'siz',1,'abcd')`,
    `select public.t2_hse_sozlama_yoz_v1(2000,${k},gen_random_uuid(),3)`, `select public.t2_hse_hodisa_yoz_v1(2000,${k},gen_random_uuid(),null,null,'{}')`]) {
    await assert.rejects(db.query(c), /PERMISSION_DENIED/, c);
  }
  await assert.rejects(db.query(`select public.t2_hse_kengaytma_v1(${k}, 3000, null, 'hammasi')`), /NOT_MEMBER/);

  // rollback guard: refuses while records exist; allowed once none remain, and re-applies cleanly
  await db.exec('begin'); await assert.rejects(db.exec(await file(V2, '.rollback')), /HSE_KENGAYTMA_ROLLBACK_NONEMPTY/); await db.exec('rollback');
  await db.exec('truncate public.t2_hse_chora, public.t2_hse_hodisa, public.t2_hse_naryad_azo, public.t2_hse_naryad, public.t2_hse_siz, public.t2_hse_guvohnoma, public.t2_hse_amal, public.t2_hse_sozlama, public.t2_outbox');
  await db.exec(await file(V2, '.rollback'));
  assert.equal((await db.query("select to_regclass('public.t2_hse_naryad') t, to_regprocedure('public.t2_hse_kengaytma_v1(bigint,bigint,bigint,text)') f")).rows[0].t, null);
  assert.equal((await db.query(`select count(*)::int n from t2_outbox_mavzu_ruxsat where mavzu_naqsh = 'hse.%'`)).rows[0].n, 0);
  assert.ok((await db.query("select to_regclass('public.t2_hr_hse_instruktaj') t")).rows[0].t, 'v1 table untouched by v2 rollback');
  await db.exec(await file(V2, '')); await db.exec(await file(V2, '.acceptance'));
  console.log('PASS hse-kengaytma: acceptance (permits, crew check, PPE dates, certificates, reminders 30/14/0, N-1 incident + measures), public deny, no direct writes, security definer, permission matrix, timesheet, rollback guard/reapply');
} catch (e) {
  console.error('FAIL hse-kengaytma:', e?.message ?? e, e?.where ?? ''); process.exitCode = 1;
} finally { await db.close(); }
