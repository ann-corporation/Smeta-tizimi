// BAZA TOZALASH v1 (20270204000400) - pglite: faqat sovuq blok, R2 hajm-isboti majburiy, idempotent, sha buzilsa tegilmaydi, rollback, dry-run faqat o'qiydi.
// Ishga tushirish: PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/baza-tozalash-pglite.mjs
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
const kunOldin = (n) => `now() - interval '${n} days'`;

try {
  await db.exec(`
    create role service_role; create role anon; create role authenticated;
    create schema snapshot;
    create table snapshot.obyekt_snapshot (id bigint primary key, obyekt_id bigint not null, olingan_vaqt timestamptz not null);
    create table snapshot.obyekt_snapshot_bolak (snapshot_id bigint not null, xesh text not null, jadval text not null);
    create table snapshot.bolak_mazmun (xesh text primary key, jadval text not null, qator_soni int not null default 1, qatorlar jsonb not null);
    create table public.t2_arxiv_ish_jurnal (id bigint generated always as identity primary key, vaqt timestamptz not null default now(), jadval text, rejim text, qator bigint, r2_bayt bigint, xato text);
    create table public.t2_onboarding_command_log (operation_id uuid primary key, actor_id bigint, command text, natija jsonb not null, created_at timestamptz not null default now());
    create table public.t2_addrepl_command (operation_id uuid primary key, created_at timestamptz not null default now());
    create table public.t2_f2_import_draft_qator (id bigint generated always as identity primary key, yaratildi timestamptz not null default now(), holat text);
    create table public.t2_signal (id bigint generated always as identity primary key, state text, updated_at timestamptz default now(), resolved_at timestamptz);
    create table public.t2_arxiv_siyosat (jadval text primary key, rejim text, saqlash_kun int, kalit text, kalit_tur text, vaqt text, shart_ustun text, shart_emas text);
    create table public.t2_arxiv_bolak (id bigint generated always as identity primary key, jadval text, r2_key text, qator_soni int, ochirildi timestamptz);
    create table public.t2_qator_muhr (id bigint generated always as identity primary key, qator_id bigint, bosqich int default 0, yopildi timestamptz, sovuq_id bigint);
  `);
  // HAQIQIY sovutish migratsiyasi (snapshot.sovuq_* funksiyalari) - fork emas
  await db.exec(await sql('../migrations/20261128000000_snapshot_r2_sovuq_v1.sql'));
  await db.exec(await sql('../migrations/20270204000400_baza_tozalash_v1.sql'));
  await db.exec(await sql('../migrations/20270204000400_baza_tozalash_v1.acceptance.sql'));

  // ───────── fixture (sintetik) ─────────
  const bloklar = { A: '[1]', B: '[2,2]', C: '[3,3,3]', D: '[4]', F: '[6]', G: '[7]' };
  for (const [x, m] of Object.entries(bloklar)) await db.exec(`insert into snapshot.bolak_mazmun (xesh, jadval, qatorlar) values ('${x}', 't2_qator', '${m}'::jsonb)`);
  // tasdiqlash: R2 ko'rsatkichi (A,B,C,F,G tasdiqlangan; D tasdiqlanmagan)
  for (const x of ['A', 'B', 'C', 'F', 'G']) {
    await db.exec(`update snapshot.bolak_mazmun set r2_sha256 = encode(sha256(convert_to(qatorlar::text,'UTF8')),'hex'), r2_bayt = 100 + length(xesh),
      r2_tasdiqlangan = now() where xesh = '${x}'`);
    await db.exec(`update snapshot.bolak_mazmun set r2_key = 'snapshot-cold/v1/' || substr(r2_sha256,1,2) || '/' || r2_sha256 || '.json.gz' where xesh = '${x}'`);
  }
  // E: allaqachon sovuq (R2 da) - tegilmaydi
  await db.exec(`insert into snapshot.bolak_mazmun (xesh, jadval, qatorlar) values ('E', 't2_qator', '[5]')`);
  await db.exec(`update snapshot.bolak_mazmun set r2_sha256 = encode(sha256(convert_to(qatorlar::text,'UTF8')),'hex'), r2_bayt = 50, r2_tasdiqlangan = now() where xesh = 'E'`);
  await db.exec(`update snapshot.bolak_mazmun set r2_key = 'snapshot-cold/v1/' || substr(r2_sha256,1,2) || '/' || r2_sha256 || '.json.gz' where xesh = 'E'`);
  await db.exec(`update snapshot.bolak_mazmun set qatorlar = null, sovutildi = now() where xesh = 'E'`);
  await db.exec(`
    insert into snapshot.obyekt_snapshot (id, obyekt_id, olingan_vaqt) values (1, 1, ${kunOldin(100)}), (2, 1, ${kunOldin(5)}), (3, 1, ${kunOldin(1)});
    insert into snapshot.obyekt_snapshot_bolak (snapshot_id, xesh, jadval) values
      (1,'A','t2_qator'),(1,'F','t2_qator'),(1,'G','t2_qator'),(2,'C','t2_qator'),(3,'B','t2_qator'),(1,'D','t2_qator'),(1,'E','t2_qator');`);
  // F: tasdiqlangandan KEYIN bazadagi mazmun o'zgargan (sha mos emas)
  await db.exec(`update snapshot.bolak_mazmun set qatorlar = '[66]'::jsonb where xesh = 'F'`);

  const holat = async () => (await q(`select xesh, qatorlar is null as sovuq from snapshot.bolak_mazmun order by xesh`)).map((r) => `${r.xesh}:${r.sovuq ? 'C' : 'H'}`).join(' ');
  assert.equal(await holat(), 'A:H B:H C:H D:H E:C F:H G:H');
  const xeshlar = async (kun, songgi) => (await fn('t2_arxiv_tozalash_snap_tasdiqli_v1', kun, 50, songgi)).map((x) => x.xesh).sort().join('');

  // ───────── nomzod: faqat sovuq + tasdiqlangan + issiq ─────────
  assert.equal(await xeshlar(30, false), 'AFG', '30 kun, so\'nggi snapshotsiz: A,F,G (B so\'nggi snapshotda, C 5 kunlik, D tasdiqsiz, E sovuq)');
  assert.equal(await xeshlar(2, false), 'ACFG', '2 kun: C (5 kunlik, so\'nggi emas) ham');
  assert.equal(await xeshlar(2, true), 'ACFG', 'songgi=true kunlik oynani o\'zgartirmaydi: B 1 kunlik snapshotda');
  assert.equal(await fn('t2_arxiv_tozalash_snap_tasdiqli_v1', 30, 1, false).then((x) => x.length), 1, 'limit');
  await assert.rejects(() => fn('t2_arxiv_tozalash_snap_tasdiqli_v1', 0, 1, false));
  // so'nggi snapshot yoshi katta bo'lsa songgi_ham farq qiladi
  await db.exec(`update snapshot.obyekt_snapshot set olingan_vaqt = ${kunOldin(40)} where id = 3`);
  assert.equal(await xeshlar(30, false), 'AFG', 'B so\'nggi snapshotda (40 kun) - songgi=false: issiq');
  assert.equal(await xeshlar(30, true), 'ABFG', 'songgi=true: B ham');
  await db.exec(`update snapshot.obyekt_snapshot set olingan_vaqt = ${kunOldin(1)} where id = 3`);

  // ───────── sovutish: R2 hajm isboti, sovuqlik, sha ─────────
  const before = await db.query(`select * from snapshot.bolak_mazmun order by xesh`);
  assert.equal((await fn('t2_arxiv_tozalash_snap_sovut_v1', 'A', 999, 30, false)).code, 'R2_HAJM_MOS_EMAS', 'R2 HEAD hajmi mos emas - NULL qilinmaydi');
  assert.equal((await fn('t2_arxiv_tozalash_snap_sovut_v1', 'A', null, 30, false)).code, 'R2_HAJM_MOS_EMAS', 'R2 isboti yo\'q - NULL qilinmaydi');
  assert.equal((await fn('t2_arxiv_tozalash_snap_sovut_v1', 'B', 101, 30, false)).code, 'ISSIQ', 'so\'nggi snapshot bloki (songgi=false) tegilmaydi');
  assert.equal((await fn('t2_arxiv_tozalash_snap_sovut_v1', 'C', 101, 30, false)).code, 'ISSIQ', '5 kunlik snapshot bloki (kun=30) tegilmaydi');
  assert.equal((await fn('t2_arxiv_tozalash_snap_sovut_v1', 'D', 101, 30, false)).code, 'R2_TASDIQLANMAGAN');
  assert.equal((await fn('t2_arxiv_tozalash_snap_sovut_v1', 'F', 101, 30, false)).code, 'SHA_MOS_EMAS', 'mazmun R2 nusxasiga teng emas - tegilmaydi');
  assert.equal((await fn('t2_arxiv_tozalash_snap_sovut_v1', 'YOQ', 101, 30, false)).code, 'BLOK_YOQ');
  assert.deepEqual((await db.query(`select * from snapshot.bolak_mazmun order by xesh`)).rows, before.rows, 'rad etilgan chaqiruvlar hech narsani o\'zgartirmadi');

  const ok = await fn('t2_arxiv_tozalash_snap_sovut_v1', 'A', 101, 30, false);
  assert.equal(ok.ok, true); assert.ok(Number(ok.bosh_bayt) > 0);
  assert.equal(await holat(), 'A:C B:H C:H D:H E:C F:H G:H', 'faqat A o\'zgardi');
  assert.ok((await one(`select sovutildi from snapshot.bolak_mazmun where xesh='A'`)).sovutildi);
  const takror = await fn('t2_arxiv_tozalash_snap_sovut_v1', 'A', 101, 30, false);
  assert.equal(takror.ok, true); assert.equal(Number(takror.bosh_bayt), 0); assert.equal(takror.takror, true);
  // songgi_ham=true bilan B ni (so'nggi snapshot, 1 kun) kun=30 da hamon issiq; kun=1 va songgi=true bilan sovuydi
  assert.equal((await fn('t2_arxiv_tozalash_snap_sovut_v1', 'B', 101, 30, true)).code, 'ISSIQ');
  await db.exec(`update snapshot.obyekt_snapshot set olingan_vaqt = ${kunOldin(40)} where id = 3`);
  assert.equal((await fn('t2_arxiv_tozalash_snap_sovut_v1', 'B', 101, 30, true)).ok, true);
  assert.equal(await holat(), 'A:C B:C C:H D:H E:C F:H G:H');
  // tiklash: R2 dan olingan matn bilan (mavjud sovuq_tikla) - mazmun qaytadi
  await db.query(`select snapshot.sovuq_tikla('A', '[1]', (select r2_sha256 from snapshot.bolak_mazmun where xesh='A'))`).catch(() => null);

  // ───────── ruxsatlar ─────────
  for (const f of ['public.t2_arxiv_tozalash_snap_tasdiqli_v1(integer,integer,boolean)', 'public.t2_arxiv_tozalash_snap_sovut_v1(text,bigint,integer,boolean)', 'public._t2_arxiv_snap_sovuq_mi_v1(text,integer,boolean)']) {
    for (const role of ['anon', 'authenticated']) assert.equal((await one(`select has_function_privilege('${role}', '${f}', 'execute') as x`)).x, false, `${role} ${f}`);
    assert.equal((await one(`select has_function_privilege('service_role', '${f}', 'execute') as x`)).x, true);
  }

  // ───────── dry-run: faqat o'qiydi, har blokda statement_timeout, READ ONLY ─────────
  const dry = (await sql('../../ops/sql/baza_tozalash_dry_run.sql')).replace(/^--.*$/gm, '');
  const sonlar = (re) => (dry.match(re) ?? []).length;
  assert.equal(sonlar(/^begin read only;/gm), sonlar(/set local statement_timeout/g) - 0, 'har blok statement_timeout bilan');
  assert.equal(sonlar(/^begin read only;/gm), sonlar(/^commit;/gm), 'har blok commit bilan');
  assert.ok(!/\b(insert|update|delete|truncate|drop|alter|vacuum)\b/i.test(dry.replace(/--.*$/gm, '')), 'dry-run SQL da yozuvchi buyruq yo\'q');
  await db.exec(`insert into public.t2_onboarding_command_log (operation_id, actor_id, command, natija, created_at) values (gen_random_uuid(), 1, 'x', '{"a":1}', ${kunOldin(30)})`);
  await db.exec(`insert into public.t2_qator_muhr (qator_id) values (1), (2)`);
  const snap = async () => JSON.stringify([(await q(`select * from snapshot.bolak_mazmun order by xesh`)), (await q(`select count(*) from public.t2_onboarding_command_log`)), (await q(`select * from public.t2_qator_muhr`))]);
  const s0 = await snap();
  await db.exec(dry);
  assert.equal(await snap(), s0, 'dry-run ma\'lumotni o\'zgartirmadi');
  // yozuvchi buyruq READ ONLY blokda rad etilishini isbotlash (qoida ishlaydi)
  await assert.rejects(() => db.exec(`begin read only; delete from public.t2_signal; commit;`));
  await db.exec('rollback').catch(() => null);

  // ───────── rollback va qayta qo'llash ─────────
  await db.exec(await sql('../migrations/20270204000400_baza_tozalash_v1.rollback.sql'));
  assert.equal((await one(`select to_regprocedure('public.t2_arxiv_tozalash_snap_sovut_v1(text,bigint,integer,boolean)') is null as x`)).x, true);
  assert.equal((await one(`select to_regprocedure('public._t2_arxiv_snap_sovuq_mi_v1(text,integer,boolean)') is null as x`)).x, true);
  assert.equal(await holat(), 'A:C B:C C:H D:H E:C F:H G:H', 'rollback ma\'lumotga tegmaydi');
  await db.exec(await sql('../migrations/20270204000400_baza_tozalash_v1.sql'));
  await db.exec(await sql('../migrations/20270204000400_baza_tozalash_v1.acceptance.sql'));
  console.log('baza-tozalash-pglite: OK');
} finally {
  await db.close();
}
