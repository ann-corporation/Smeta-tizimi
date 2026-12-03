// BAZA TOZALASH - t2_onboarding_command_log: qator O'CHIRILMAYDI, og'ir natija xulosaga almashadi; takroriy operation_id HECH QACHON qayta bajarilmaydi.
// Ishga tushirish: PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/baza-tozalash-onboarding-pglite.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const moduleName = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(moduleName);
const db = new PGlite();
const sql = (f) => readFile(new URL(f, import.meta.url), 'utf8');
const q = async (s, p) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
const fn = async (name, ...args) => (await one(`select public.${name}(${args.map((_, i) => '$' + (i + 1)).join(',')}) as r`, args)).r;

try {
  await db.exec(`
    create role service_role; create role anon; create role authenticated;
    create schema snapshot;
    create table public.t2_ozgarish (id bigint generated always as identity primary key, vaqt timestamptz not null, qator_id bigint, jadval text not null);
    create table public.t2_qator_muhr (id bigint generated always as identity primary key, qator_id bigint not null, asos_vaqt timestamptz not null, yopildi timestamptz);
    create table public.t2_signal (id bigint generated always as identity primary key, state text not null, updated_at timestamptz not null, resolved_at timestamptz);
    create table public.t2_onboarding_command_log (operation_id uuid primary key, actor_id bigint not null, command text not null, natija jsonb not null, created_at timestamptz not null default now());
    create table public.t2_addrepl_command (operation_id uuid primary key, created_at timestamptz not null);
    create table public.t2_audit_log (id bigint generated always as identity primary key, yaratilgan_vaqt timestamptz not null);
    create table public.t2_f2_import_draft_qator (id bigint generated always as identity primary key, yaratildi timestamptz not null, holat text);
    create table snapshot.obyekt_snapshot (id bigint primary key, obyekt_id bigint not null, olingan_vaqt timestamptz not null);
    create table snapshot.obyekt_snapshot_bolak (snapshot_id bigint not null, xesh text not null, jadval text not null);
    create table snapshot.bolak_mazmun (xesh text primary key, jadval text not null, qator_soni int not null default 1, qatorlar jsonb);
    create function snapshot.sovuq_nomzod(int, int, boolean) returns table (xesh text, jadval text, qator_soni int, bayt bigint) language sql as 'select null::text, null::text, null::int, null::bigint where false';
    create function snapshot.sovuq_oqi(text) returns table (jadval text, qator_soni int, matn text, bayt bigint) language sql as 'select null::text, null::int, null::text, null::bigint where false';
    -- buyruq ijrosi hisoblagichi + haqiqiy RPC naqshi (takroriy operation_id: saqlangan natija || takror)
    create table public.t_ijro (op uuid, n int);
    create function public.t_buyruq(p_op uuid) returns jsonb language plpgsql as $f$
    declare v_prev jsonb; v_res jsonb;
    begin
      select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_op;
      if found then return v_prev || jsonb_build_object('takror', true); end if;
      insert into public.t_ijro values (p_op, 1);
      v_res := jsonb_build_object('ok', true, 'obyekt_id', 5, 'kompaniya_id', 9, 'qatorlar', (select jsonb_agg(jsonb_build_object('id', g, 'nom', repeat('x', 200))) from generate_series(1, 300) g));
      insert into public.t2_onboarding_command_log (operation_id, actor_id, command, natija) values (p_op, 1, 'bux_hisob_saqla_v1', v_res);
      return v_res;
    end $f$;
  `);
  await db.exec(await sql('../migrations/20261224300000_t2_arxiv_platforma_v1.sql'));
  await db.exec(await sql('../migrations/20270103000000_t2_arxiv_saqlash_7kun_v1.sql').then((s) => s.replace(/alter table snapshot\.bolak_mazmun set \([^;]*;/, '')));
  await db.exec(await sql('../migrations/20270202000500_r2_arxiv_v1.sql'));
  await db.exec(await sql('../migrations/20261128000000_snapshot_r2_sovuq_v1.sql'));
  const defOchir = async () => (await one(`select pg_get_functiondef('public.t2_arxiv_ochir_v1(text,text,text[])'::regprocedure) as d`)).d;
  const defShart = async () => (await one(`select pg_get_functiondef('public._t2_arxiv_shart_v1(text)'::regprocedure) as d`)).d;
  const r2Ochir = await defOchir(); const r2Shart = await defShart();
  await db.exec(await sql('../migrations/20270204000400_baza_tozalash_v1.sql'));
  await db.exec(await sql('../migrations/20270204000400_baza_tozalash_v1.acceptance.sql'));

  const op1 = '11111111-1111-1111-1111-111111111111'; const op2 = '22222222-2222-2222-2222-222222222222';
  const ijro = async (op) => Number((await one(`select count(*)::int n from public.t_ijro where op = $1`, [op])).n);

  // 1) buyruq bajarildi (1 marta), takroriy chaqiruv - saqlangan natija, qayta bajarilmaydi
  const r1 = await fn('t_buyruq', op1); assert.equal(r1.qatorlar.length, 300);
  await fn('t_buyruq', op2);
  assert.equal((await fn('t_buyruq', op1)).takror, true); assert.equal(await ijro(op1), 1);
  const ogirBayt = Number((await one(`select octet_length(natija::text) b from public.t2_onboarding_command_log where operation_id = $1`, [op1])).b);
  assert.ok(ogirBayt > 5000);

  // 2) 7 kundan keyin (op1 8 kunlik, op2 yangi): batch faqat op1 ni beradi
  await db.exec(`update public.t2_onboarding_command_log set created_at = now() - interval '8 days' where operation_id = '${op1}'`);
  const batch = await fn('t2_arxiv_batch_v1', 't2_onboarding_command_log', 100, null);
  assert.deepEqual(batch.map((x) => x.k), [op1]);

  // 3) manifestsiz xulosalash YO'Q; manifest bilan: qator o'chmaydi, natija xulosaga almashadi
  const key = 'arxiv/t2_onboarding_command_log/2026/11/11111111-11111111-abcd1234.ndjson.gz';
  assert.equal((await fn('t2_arxiv_ochir_v1', 't2_onboarding_command_log', key, [op1])).code, 'MANIFEST_YOQ');
  assert.equal((await q(`select count(*)::int n from public.t2_onboarding_command_log where natija ? 'arxivlangan'`))[0].n, 0, 'manifestsiz hech narsa o\'zgarmadi');
  assert.equal((await fn('t2_arxiv_yoz_v1', 't2_onboarding_command_log', `${op1}..${op1}`, key, 1, 'a'.repeat(64), 100)).ok, true);
  assert.equal((await fn('t2_arxiv_ochir_v1', 't2_onboarding_command_log', key, [op1, op2])).code, 'SON_MOS_EMAS');
  const och = await fn('t2_arxiv_ochir_v1', 't2_onboarding_command_log', key, [op1]);
  assert.equal(och.ok, true); assert.equal(Number(och.xulosalandi), 1); assert.equal(Number(och.ochirildi), 0, 'DELETE YO\'Q');
  assert.equal((await one(`select count(*)::int n from public.t2_onboarding_command_log`)).n, 2, 'qatorlar saqlandi');
  const row = await one(`select * from public.t2_onboarding_command_log where operation_id = $1`, [op1]);
  assert.deepEqual(row.xulosa, { ok: true, obyekt_id: 5, kompaniya_id: 9 }, 'xulosa saqlandi (skalyarlar), og\'ir qatorlar yo\'q');
  assert.equal(row.natija.arxivlangan, true); assert.equal(row.natija.qatorlar, undefined);
  assert.ok(row.arxivlangan_at); assert.equal(Number(row.actor_id), 1); assert.equal(row.command, 'bux_hisob_saqla_v1'); assert.ok(row.created_at);
  assert.ok(Number((await one(`select octet_length(natija::text) b from public.t2_onboarding_command_log where operation_id = $1`, [op1])).b) < 500);
  // yangi qator (op2) tegilmadi
  assert.equal((await one(`select natija->>'arxivlangan' a from public.t2_onboarding_command_log where operation_id = $1`, [op2])).a, null);

  // 4) SHU operation_id qayta keldi: xulosa qaytadi (bo'sh emas), buyruq QAYTA BAJARILMAYDI
  const t = await fn('t_buyruq', op1);
  assert.equal(t.takror, true); assert.equal(t.arxivlangan, true); assert.equal(t.obyekt_id, 5); assert.equal(t.ok, true);
  assert.equal(await ijro(op1), 1, 'qayta bajarish 0 marta');

  // 5) idempotent: takroriy ochir 0, batch bo'sh, qayta xulosalash yo'q
  const och2 = await fn('t2_arxiv_ochir_v1', 't2_onboarding_command_log', key, [op1]);
  assert.equal(Number(och2.xulosalandi), 0);
  assert.deepEqual(await fn('t2_arxiv_batch_v1', 't2_onboarding_command_log', 100, null), [], 'xulosalangan qator qayta nomzod emas');
  assert.deepEqual((await one(`select xulosa from public.t2_onboarding_command_log where operation_id = $1`, [op1])).xulosa, { ok: true, obyekt_id: 5, kompaniya_id: 9 });
  // yangi qator muddati o'tmagan: idlar ichida bo'lsa ham tegilmaydi (qayta tekshiruv)
  const key2 = 'arxiv/t2_onboarding_command_log/2026/11/22222222-22222222-abcd1234.ndjson.gz';
  await fn('t2_arxiv_yoz_v1', 't2_onboarding_command_log', `${op2}..${op2}`, key2, 1, 'b'.repeat(64), 100);
  assert.equal(Number((await fn('t2_arxiv_ochir_v1', 't2_onboarding_command_log', key2, [op2])).xulosalandi), 0);
  assert.equal(await ijro(op2), 1);

  // 6) boshqa jadvallar uchun ochir_v1 hamon o'chiradi (regressiya)
  await db.exec(`insert into public.t2_audit_log (yaratilgan_vaqt) values (now() - interval '30 days')`);
  const ab = await fn('t2_arxiv_batch_v1', 't2_audit_log', 10, null);
  const keyA = 'arxiv/t2_audit_log/2026/11/1-1-abcd1234.ndjson.gz';
  await fn('t2_arxiv_yoz_v1', 't2_audit_log', '1..1', keyA, 1, 'c'.repeat(64), 10);
  assert.equal(Number((await fn('t2_arxiv_ochir_v1', 't2_audit_log', keyA, ab.map((x) => x.k))).ochirildi), 1);

  // 7) R2 dan tiklash: to'liq natija qaytadi, qayta arxivlanmaydi, takroriy chaqiruv hamon qayta bajarilmaydi
  const tik = await fn('t2_arxiv_tozalash_onboarding_tikla_v1', key, JSON.stringify([{ operation_id: op1, natija: r1 }]));
  assert.equal(Number(tik.tiklandi), 1);
  assert.equal((await fn('t_buyruq', op1)).qatorlar.length, 300); assert.equal(await ijro(op1), 1);
  assert.deepEqual(await fn('t2_arxiv_batch_v1', 't2_onboarding_command_log', 100, null), []);
  assert.equal((await fn('t2_arxiv_tozalash_onboarding_tikla_v1', 'arxiv/yoq', '[]')).code, 'MANIFEST_YOQ');

  // 8) xulosa chegarasi: katta skalyar/obyektlar tashlanadi, kod/id lar qoladi
  const x = await fn('_t2_onboarding_xulosa_v1', JSON.stringify({ ok: false, code: 'XATO', obyekt_id: 7, nom: 'n', katta: 'z'.repeat(300), arr: [1], ichki: { id: 3 } }));
  assert.deepEqual(x, { ok: false, code: 'XATO', obyekt_id: 7 });
  assert.deepEqual(await fn('_t2_onboarding_xulosa_v1', JSON.stringify([1, 2])), {});

  // 9) ruxsatlar
  for (const f of ['public.t2_arxiv_tozalash_onboarding_tikla_v1(text,jsonb)', 'public._t2_onboarding_xulosa_v1(jsonb)']) {
    for (const role of ['anon', 'authenticated']) assert.equal((await one(`select has_function_privilege('${role}', '${f}', 'execute') as x`)).x, false);
    assert.equal((await one(`select has_function_privilege('service_role', '${f}', 'execute') as x`)).x, true);
  }

  // 10) rollback: asl ochir/shart qaytadi, ustunlar va ma'lumot saqlanadi; qayta qo'llash ishlaydi
  await db.exec(await sql('../migrations/20270204000400_baza_tozalash_v1.rollback.sql'));
  assert.equal(await defOchir(), r2Ochir, 'ochir_v1 asl (r2-arxiv) matniga qaytdi');
  assert.equal(await defShart(), r2Shart, 'shart asl matniga qaytdi');
  assert.equal((await one(`select to_regprocedure('public._t2_onboarding_xulosa_v1(jsonb)') is null as x`)).x, true);
  assert.equal((await one(`select count(*)::int n from public.t2_onboarding_command_log`)).n, 2, 'rollback qatorlarga tegmaydi');
  assert.ok((await one(`select xulosa from public.t2_onboarding_command_log where operation_id = $1`, [op1])).xulosa);
  await db.exec(await sql('../migrations/20270204000400_baza_tozalash_v1.sql'));
  await db.exec(await sql('../migrations/20270204000400_baza_tozalash_v1.acceptance.sql'));
  console.log('baza-tozalash-onboarding-pglite: OK');
} finally {
  await db.close();
}
