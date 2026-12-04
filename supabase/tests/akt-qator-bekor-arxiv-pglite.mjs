// Q1 S0 (20270208000100) - pglite: bekor F-2 akt qatorlari R2 arxiviga. Faqat sintetik qatorlar, prodga ulanmaydi.
// Tekshiradi: faqat BEKOR F-2 (>= 21 kun, havolasiz, tuzatish zanjirida emas) nomzod; o'chirish va tiklashda hosila triggerlari
// ishlamaydi, lekin oxirida YOQILGAN qoladi; FK saqlanadi; tiklash faqat bekor F-2 ga; rollback asl matnlarni qaytaradi; qayta qo'llash.
// Ishga tushirish: PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/akt-qator-bekor-arxiv-pglite.mjs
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
const def = async (sig) => (await one(`select pg_get_functiondef('${sig}'::regprocedure) as d`)).d;
const NOM = '20270208000100_t2_akt_qator_bekor_arxiv_v1';

try {
  // ───────── fixture: arxiv platformasi (20261224300000 + 20270103000000 + 20270202000500) uchun minimal jadvallar ─────────
  await db.exec(`
    create role service_role; create role anon; create role authenticated;
    create schema snapshot;
    create table public.t2_ozgarish (id bigint generated always as identity primary key, vaqt timestamptz not null, qator_id bigint, jadval text not null, kim text, manba text);
    create table public.t2_qator_muhr (id bigint generated always as identity primary key, qator_id bigint not null, asos_vaqt timestamptz not null, yopildi timestamptz);
    create table public.t2_signal (id bigint generated always as identity primary key, state text not null, updated_at timestamptz not null, resolved_at timestamptz, title text);
    create table public.t2_onboarding_command_log (operation_id uuid primary key, created_at timestamptz not null, command text, natija jsonb);
    create table public.t2_addrepl_command (operation_id uuid primary key, created_at timestamptz not null);
    create table public.t2_audit_log (id bigint generated always as identity primary key, yaratilgan_vaqt timestamptz not null);
    create table public.t2_f2_import_draft_qator (id bigint generated always as identity primary key, yaratildi timestamptz not null, holat text);
    create table snapshot.obyekt_snapshot (id bigint primary key, obyekt_id bigint not null, olingan_vaqt timestamptz not null);
    create table snapshot.obyekt_snapshot_bolak (snapshot_id bigint not null, xesh text not null, jadval text not null);
    create table snapshot.bolak_mazmun (xesh text primary key, jadval text not null, qator_soni int not null default 1, qatorlar jsonb);
    create function snapshot.sovuq_nomzod(int, int, boolean) returns table (xesh text, jadval text, qator_soni int, bayt bigint) language sql as 'select null::text, null::text, null::int, null::bigint where false';
    create function snapshot.sovuq_oqi(text) returns table (jadval text, qator_soni int, matn text, bayt bigint) language sql as 'select null::text, null::int, null::text, null::bigint where false';

    -- akt jadvallari: prod ustunlarining kerakli qismi (holat/tur/lifecycle, FK lar prod bilan bir xil)
    create table public.t2_akt (id bigint primary key, obyekt_id bigint not null, tur text not null, holat text not null,
      yangilandi timestamptz not null default now(), lifecycle_cancelled_at timestamptz);
    create table public.t2_akt_qator (id bigint primary key, akt_id bigint not null references public.t2_akt(id) on delete cascade,
      qator_id bigint, obyekt_id bigint, hajm numeric, summa numeric, raw_snapshot jsonb, yangilandi timestamptz not null default now(),
      replaces_line_id bigint references public.t2_akt_qator(id), manba_akt_qator_id bigint references public.t2_akt_qator(id));
    create table public.t2_akt_correction_link (id bigint generated always as identity primary key, original_akt_id bigint references public.t2_akt(id), replacement_akt_id bigint references public.t2_akt(id));

    -- hosila triggerlar o'rnida "qo'riqchi": har ishlashi jurnalga yoziladi; versiya_guard o'rnida - tiklashni rad etuvchi trigger
    create table public.trg_jurnal (id bigint generated always as identity, amal text);
    create function public.trg_hosila() returns trigger language plpgsql as $$ begin insert into public.trg_jurnal(amal) values (tg_op); return null; end $$;
    create trigger hosila_del after delete on public.t2_akt_qator referencing old table as ot for each statement execute function public.trg_hosila();
    create trigger hosila_ins after insert on public.t2_akt_qator referencing new table as nt for each statement execute function public.trg_hosila();
    create function public.trg_guard() returns trigger language plpgsql as $$ begin raise exception 'QATOR_ALMASHTIRILGAN (guard)'; end $$;
    create trigger guard_ins before insert on public.t2_akt_qator for each row execute function public.trg_guard();
  `);
  await db.exec(await sql('../migrations/20261224300000_t2_arxiv_platforma_v1.sql'));
  await db.exec(await sql('../migrations/20270103000000_t2_arxiv_saqlash_7kun_v1.sql').then((s) => s.replace(/alter table snapshot\.bolak_mazmun set \([^;]*;/, '')));
  await db.exec(await sql('../migrations/20270202000500_r2_arxiv_v1.sql'));
  // prod holati: #848 (20270204000400) ochir/shart tanalarini o'zgartirgan - B shu ustiga quriladi, rollback shu holatga qaytaradi.
  await db.exec(await sql('../migrations/20270204000400_baza_tozalash_v1.sql'));
  const asl = {
    shart: await def('public._t2_arxiv_shart_v1(text)'),
    ochir: await def('public.t2_arxiv_ochir_v1(text,text,text[])'),
    tikla: await def('public.t2_arxiv_tikla_v1(text,text,jsonb)'),
  };

  // ───────── ma'lumot (guard trigger fixture paytida o'chiq) ─────────
  await db.exec(`
    alter table public.t2_akt_qator disable trigger guard_ins;
    insert into public.t2_akt (id, obyekt_id, tur, holat, yangilandi, lifecycle_cancelled_at) values
      (1, 10, 'f2',   'bekor',        now() - interval '40 days', now() - interval '30 days'),  -- eski bekor F-2: nomzod
      (2, 10, 'f2',   'bekor',        now() - interval '10 days', now() - interval '10 days'),  -- yangi bekor: 21 kun o'tmagan
      (3, 10, 'f2',   'tasdiqlangan', now() - interval '90 days', null),                        -- tasdiqlangan: HECH QACHON
      (4, 10, 'f2',   'qoralama',     now() - interval '90 days', null),                        -- qoralama: HECH QACHON
      (5, 10, 'fakt', 'bekor',        now() - interval '90 days', now() - interval '90 days'),  -- fakt bekor: HECH QACHON
      (6, 10, 'f2',   'bekor',        now() - interval '90 days', now() - interval '90 days'),  -- tuzatish zanjirida: issiq
      (7, 10, 'f2',   'bekor',        now() - interval '60 days', null),                        -- cancelled_at yo'q -> yangilandi: nomzod
      (8, 10, 'f2',   'tasdiqlangan', now() - interval '5 days',  null);
    insert into public.t2_akt_correction_link (original_akt_id, replacement_akt_id) values (6, 8);
    insert into public.t2_akt_qator (id, akt_id, qator_id, hajm, summa, raw_snapshot, yangilandi, replaces_line_id, manba_akt_qator_id) values
      (101, 1, 1, 1, 100, '{"fayl":"a.xlsx"}', now() - interval '40 days', null, null),  -- nomzod
      (102, 1, 2, 2, 200, '{"fayl":"a.xlsx"}', now() - interval '40 days', null, null),  -- tasdiqlangan 301 replaces_line_id bilan havola -> issiq
      (103, 1, 3, 3, 300, null,                now() - interval '40 days', null, 101), -- o'z aktidagi 101 ga havola; o'zi havolasiz -> nomzod
      (201, 2, 1, 1, 100, null, now() - interval '40 days', null, null),
      (301, 3, 2, 2, 200, null, now() - interval '90 days', 102, null),
      (401, 4, 1, 1, 100, null, now() - interval '90 days', null, null),
      (501, 5, 1, 1, 100, null, now() - interval '90 days', null, null),
      (601, 6, 1, 1, 100, null, now() - interval '90 days', null, null),
      (701, 7, 1, 1, 100, null, now() - interval '60 days', null, null);
    alter table public.t2_akt_qator enable trigger guard_ins;
    truncate public.trg_jurnal;
  `);

  // ───────── migratsiya + acceptance ─────────
  await db.exec(await sql(`../migrations/${NOM}.sql`));
  await db.exec(await sql(`../migrations/${NOM}.acceptance.sql`));

  const ids = async () => (await fn('t2_arxiv_batch_v1', 't2_akt_qator', 2000, null)).map((x) => x.k).sort((a, b) => Number(a) - Number(b));
  // 103 ham nomzod, lekin 101 ga havola qilyapti -> 101 issiq (boshqa qator havola qiladi). 103 o'chsa, 101 keyingi tunda nomzod bo'ladi.
  assert.deepEqual(await ids(), ['103', '701'], 'faqat eski, havolasiz bekor F-2 qatorlari');
  const reja = Object.fromEntries((await fn('t2_arxiv_reja_v1')).map((x) => [x.jadval, x]));
  assert.equal(Number(reja.t2_akt_qator.qator), 2, 'reja batch bilan bir xil');

  // ───────── o'chirish: hosila triggerlarsiz, FK saqlanadi, triggerlar qayta yoqiladi ─────────
  const key = 'arxiv/t2_akt_qator/2026/10/103-701-abcd1234.ndjson.gz';
  assert.equal((await fn('t2_arxiv_yoz_v1', 't2_akt_qator', '103..701', key, 2, 'c'.repeat(64), 100)).ok, true);
  const nusxa = (await fn('t2_arxiv_batch_v1', 't2_akt_qator', 2000, null)).map((x) => x.r);
  // batch va o'chirish orasida 701 ga yangi havola paydo bo'ldi -> 701 o'chirilmaydi (shart qayta tekshiriladi)
  await db.exec(`alter table public.t2_akt_qator disable trigger guard_ins;
    insert into public.t2_akt_qator (id, akt_id, qator_id, yangilandi, manba_akt_qator_id) values (801, 8, 1, now(), 701);
    alter table public.t2_akt_qator enable trigger guard_ins; truncate public.trg_jurnal;`);
  const och = await fn('t2_arxiv_ochir_v1', 't2_akt_qator', key, ['103', '701']);
  assert.equal(och.ok, true); assert.equal(Number(och.ochirildi), 1, 'faqat 103; 701 endi havola qilingan');
  assert.equal((await one('select count(*)::int n from public.trg_jurnal')).n, 0, 'hosila trigger ishlamadi');
  assert.equal((await one(`select count(*)::int n from pg_trigger where tgrelid = 'public.t2_akt_qator'::regclass and not tgisinternal and tgenabled = 'D'`)).n, 0, 'triggerlar qayta yoqildi');
  assert.deepEqual((await q('select id::text from public.t2_akt_qator where akt_id = 1 order by id')).map((x) => x.id), ['101', '102']);
  // tasdiqlangan qatorni ochir_v1 orqali o'chirib bo'lmaydi (shart qayta tekshiriladi)
  const key2 = 'arxiv/t2_akt_qator/2026/10/301-301-dcba4321.ndjson.gz';
  assert.equal((await fn('t2_arxiv_yoz_v1', 't2_akt_qator', '301..301', key2, 1, 'd'.repeat(64), 10)).ok, true);
  assert.equal(Number((await fn('t2_arxiv_ochir_v1', 't2_akt_qator', key2, ['301'])).ochirildi), 0, 'tasdiqlangan qator o\'chmaydi');
  // oddiy DELETE da hosila trigger hali ishlaydi (o'chirish faqat arxiv tranzaksiyasida)
  await db.exec(`alter table public.t2_akt_qator disable trigger guard_ins; delete from public.t2_akt_qator where id = 801; alter table public.t2_akt_qator enable trigger guard_ins;`);
  assert.equal((await one('select count(*)::int n from public.trg_jurnal')).n, 1, 'odatiy DELETE da trigger ishlaydi');
  await db.exec('truncate public.trg_jurnal');

  // ───────── tiklash: faqat bekor F-2; guard va hosila triggerlarsiz; mavjud qator ustiga yozilmaydi ─────────
  const r103 = nusxa.find((r) => r.id === 103);
  assert.equal((await fn('t2_arxiv_tikla_v1', 't2_akt_qator', key, JSON.stringify([{ ...r103, akt_id: 3 }]))).code, 'TIKLASH_FAQAT_BEKOR_F2');
  const tik = await fn('t2_arxiv_tikla_v1', 't2_akt_qator', key, JSON.stringify(nusxa));
  assert.equal(tik.ok, true); assert.equal(Number(tik.kiritildi), 1, '103 qaytdi, 701 jonli - o\'tkazildi');
  assert.deepEqual(await one('select hajm::text, summa::text, raw_snapshot is null as s, manba_akt_qator_id::text m from public.t2_akt_qator where id = 103'), { hajm: '3', summa: '300', s: true, m: '101' });
  assert.equal((await one('select count(*)::int n from public.trg_jurnal')).n, 0, 'tiklashda hosila trigger ishlamadi');
  assert.equal((await one(`select count(*)::int n from pg_trigger where tgrelid = 'public.t2_akt_qator'::regclass and not tgisinternal and tgenabled = 'D'`)).n, 0);
  // oddiy INSERT da guard hali ishlaydi
  await assert.rejects(() => db.exec(`insert into public.t2_akt_qator (id, akt_id) values (999, 2)`), /QATOR_ALMASHTIRILGAN/);

  // ───────── boshqa jadvallar: aynan avvalgi xatti-harakat ─────────
  assert.equal(await fn('_t2_arxiv_shart_v1', 't2_audit_log'), '');
  assert.match(await fn('_t2_arxiv_shart_v1', 't2_signal'), /resolved/);

  // ───────── #848 regressiyasi yo'q: onboarding xulosalash shoxi B dan keyin ham bor (prod 05.12 tekshiruvi) ─────────
  assert.match((await one(`select public._t2_arxiv_shart_v1('t2_onboarding_command_log') as x`)).x, /arxivlangan_at is null/, 'onboarding sharti saqlangan');
  assert.match(await def('public.t2_arxiv_ochir_v1(text,text,text[])'), /xulosalandi/, 'onboarding xulosalash saqlangan');
  assert.match(await def('public.t2_arxiv_ochir_v1(text,text,text[])'), /disable trigger user/, 'akt_qator triggersiz ochirish');

  // ───────── ruxsatlar ─────────
  for (const f of ['public._t2_arxiv_shart_v1(text)', 'public.t2_arxiv_ochir_v1(text,text,text[])', 'public.t2_arxiv_tikla_v1(text,text,jsonb)']) {
    for (const role of ['anon', 'authenticated']) assert.equal((await one(`select has_function_privilege('${role}', '${f}', 'execute') as x`)).x, false, `${role} ${f}`);
    assert.equal((await one(`select has_function_privilege('service_role', '${f}', 'execute') as x`)).x, true);
  }

  // ───────── rollback: asl matnlar, siyosat yo'q; qayta qo'llash ─────────
  await db.exec(await sql(`../migrations/${NOM}.rollback.sql`));
  assert.equal(await def('public._t2_arxiv_shart_v1(text)'), asl.shart, 'shart asl');
  assert.equal(await def('public.t2_arxiv_ochir_v1(text,text,text[])'), asl.ochir, 'ochir asl');
  assert.equal(await def('public.t2_arxiv_tikla_v1(text,text,jsonb)'), asl.tikla, 'tikla asl');
  assert.equal((await one(`select rejim from public.t2_arxiv_siyosat where jadval = 't2_akt_qator'`)).rejim, 'saqlanadi', 'manifest bor - arxivlash toxtaydi');
  await assert.rejects(() => fn('t2_arxiv_batch_v1', 't2_akt_qator', 10, null), /arxiv jadvali emas/);
  assert.deepEqual(await fn('t2_arxiv_batch_v1', 't2_signal', 10, null), [], 'boshqa jadval batch ishlaydi');
  await db.exec(await sql(`../migrations/${NOM}.sql`));
  await db.exec(await sql(`../migrations/${NOM}.acceptance.sql`));
  console.log('akt-qator-bekor-arxiv-pglite: OK');
} finally {
  await db.close();
}
