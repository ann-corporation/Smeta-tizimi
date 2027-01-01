// 20270304160100 (t2_bildirishnoma_tez_yetkazish_v1) - pglite. Faqat sun'iy ma'lumot; tashqariga so'rov ketmaydi (net.http_post - soxta, yozib qo'yadi).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const runtime = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(runtime);
const db = new PGlite();
const M = (f) => readFile(new URL('../migrations/' + f, import.meta.url), 'utf8').then((s) => s.replace(/\r/g, ''));
const q = async (s) => (await db.query(s)).rows;
const bitta = async (s) => (await q(s))[0].r;
let n = 0; const ok = (m) => { n++; console.log('ok -', m); };
const F = '20270304160100_t2_bildirishnoma_tez_yetkazish_v1';
const turt = () => bitta('select public.t2_bildirishnoma_turt_v1() as r');
const sorovlar = () => q('select * from net.sorov order by id');
const ol = (c) => bitta(`select public.t2_bildirishnoma_chipta_ol_v1(${c === null ? 'null' : `'${c}'`}) as r`);

try {
  await db.exec(`
    do $r$ begin create role service_role; exception when duplicate_object then null; end $r$;
    do $r$ begin create role anon; exception when duplicate_object then null; end $r$;
    do $r$ begin create role authenticated; exception when duplicate_object then null; end $r$;
    create table t2_foydalanuvchi (id bigint generated always as identity primary key, login text, holat text not null default 'faol');
    create table t2_azolik (id bigint generated always as identity primary key, foydalanuvchi_id bigint, kompaniya_id bigint, rol text, holat text);
    create table t2_bildirishnoma (id bigint generated always as identity primary key, foydalanuvchi_id bigint not null, kompaniya_id bigint, outbox_id bigint not null, mavzu text not null,
      sarlavha_kalit text not null, parametrlar jsonb not null default '{}', oqildi timestamptz, yaratildi timestamptz not null default now(), unique (foydalanuvchi_id, outbox_id));
    create table t2_bildirishnoma_tg (
      bildirishnoma_id bigint primary key references t2_bildirishnoma(id) on delete cascade,
      holat text not null default 'navbat' check (holat in ('navbat','yuborilmoqda','yuborildi','xato','xato_yakuniy','otkazildi','nomalum')),
      urinish integer not null default 0 check (urinish between 0 and 10), oxirgi_xato text check (oxirgi_xato is null or length(oxirgi_xato) <= 200),
      yaratildi timestamptz not null default now(), yangilandi timestamptz not null default now());
    create schema cron;
    create table cron.job (jobid bigint generated always as identity primary key, jobname text unique, schedule text, command text, active boolean not null default true);
    create function cron.schedule(a text, b text, c text) returns bigint language sql as $$
      insert into cron.job (jobname, schedule, command) values (a, b, c) on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command returning jobid $$;
    create function cron.unschedule(a bigint) returns boolean language sql as $$ delete from cron.job where jobid = a returning true $$;
    insert into t2_foydalanuvchi (login) values ('a'); insert into t2_azolik (foydalanuvchi_id, kompaniya_id, rol, holat) values (1, 1, 'boss', 'faol');`);
  await db.exec(await M('20270203000500_t2_outbox_yetkazish_v1.sql'));
  await db.exec(await M('20270212010600_t2_bildirishnoma_sozlama_v1.sql'));

  await db.exec(await M(F + '.sql'));
  await db.exec(`insert into t2_bildirishnoma (foydalanuvchi_id, kompaniya_id, outbox_id, mavzu, sarlavha_kalit) values (1, 1, 999, 'hujjat.tasdiqlandi', 'x')`);
  assert.deepEqual(await turt(), { ok: false, code: 'PG_NET_YOQ', turtildi: false }); assert.equal(await bitta('select count(*)::int as r from t2_bildirishnoma_chipta'), 0);
  await db.exec(`delete from t2_bildirishnoma`); ok('pg_net bo‘lmagan bazada qo‘llanadi, turtki yiqilmaydi va chipta yaratmaydi');

  await db.exec(`create schema net; create table net.sorov (id bigint generated always as identity primary key, url text, body jsonb, headers jsonb, kutish integer);
    create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds integer default 5000) returns bigint
      language sql as $$ insert into net.sorov (url, body, headers, kutish) values ($1, $2, $4, $5) returning id $$;`);
  const sql = await M(F + '.sql');
  await db.exec(sql); await db.exec(sql);
  assert.equal(await bitta(`select count(*)::int as r from cron.job where jobname = 't2-bildirishnoma-turt' and active`), 1); ok('ikki marta qo‘llansa ham fon ishi bitta');
  assert.deepEqual(Object.values((await q((await M(F + '.acceptance.sql')).replace(/^--.*$/gm, '')))[0]), [true, true, true, true, true]); ok('acceptance: hammasi true');

  assert.deepEqual(await turt(), { ok: true, turtildi: false }); assert.equal((await sorovlar()).length, 0); ok('navbat bo‘sh: saytga so‘rov ketmaydi');
  let o = 0;
  const xabar = (mavzu, vaqt = 'now()', oqildi = 'null') => q(`insert into t2_bildirishnoma (foydalanuvchi_id, kompaniya_id, outbox_id, mavzu, sarlavha_kalit, yaratildi, oqildi) values (1, 1, ${++o}, '${mavzu}', 'x', ${vaqt}, ${oqildi})`);
  await xabar('boshqa.mavzu'); await xabar('hujjat.tasdiqlandi', `now() - interval '4 days'`); await xabar('hujjat.tasdiqlandi', 'now()', 'now()');
  assert.equal((await turt()).turtildi, false); ok('yetkazilmaydigan mavzu, 3 kundan eski va o‘qilgan xabar turtmaydi');

  await xabar('hujjat.tasdiqlandi');
  assert.equal((await turt()).turtildi, true);
  const [s] = await sorovlar(); const chipta = s.headers['X-Yetkaz-Chipta'];
  assert.equal(s.url, 'https://qurai.uz/api/bildirishnoma-yetkaz'); assert.match(chipta, /^[0-9a-f]{64}$/); assert.deepEqual(s.body, {}); ok('yangi xabar: bitta so‘rov, chipta bilan, tanasi bo‘sh');
  assert.equal(await bitta(`select count(*)::int as r from t2_bildirishnoma_chipta where xesh = '${chipta}'`), 0); ok('jadvalda chiptaning o‘zi yo‘q, faqat xeshi');

  for (const c of [null, 'x', 'ab'.repeat(32)]) assert.equal((await ol(c)).ok, false); ok('begona chipta o‘tmaydi');
  assert.equal((await ol(chipta)).ok, true); assert.equal((await ol(chipta)).ok, false); ok('chipta bir marta ishlaydi');

  const navbat = await bitta('select public.t2_bildirishnoma_tg_navbat_v1(50, 3) as r'); assert.equal(navbat.qatorlar.length, 1);
  assert.equal((await turt()).turtildi, false); ok('yuborilayotgan xabar qayta turtilmaydi');
  await db.exec(`update t2_bildirishnoma_tg set holat = 'xato', keyingi_urinish = now() + interval '10 minutes'`); assert.equal((await turt()).turtildi, false);
  await db.exec(`update t2_bildirishnoma_tg set keyingi_urinish = now() - interval '1 minute'`); assert.equal((await turt()).turtildi, true); ok('xato bo‘lgani faqat qayta urinish vaqti kelganda turtiladi');
  await db.exec(`update t2_bildirishnoma_tg set yaratildi = now() - interval '4 days'`); assert.equal((await turt()).turtildi, false); ok('3 kundan beri ketmagan qator saytni cheksiz turtmaydi');
  await db.exec(`update t2_bildirishnoma_tg set yaratildi = now()`);
  const c2 = (await sorovlar()).at(-1).headers['X-Yetkaz-Chipta'];
  await db.exec(`update t2_bildirishnoma_chipta set yaratildi = now() - interval '6 minutes'`); assert.equal((await ol(c2)).ok, false); ok('5 daqiqadan eski chipta o‘tmaydi');
  await db.exec(`update t2_bildirishnoma_tg set urinish = 3`); await db.exec(`update t2_bildirishnoma_chipta set yaratildi = now() - interval '2 days'`);
  assert.equal((await turt()).turtildi, false); assert.equal(await bitta('select count(*)::int as r from t2_bildirishnoma_chipta'), 0); ok('urinishlari tugagani turtmaydi, eski chiptalar tozalanadi');

  await db.exec(await M(F + '.rollback.sql'));
  assert.equal(await bitta(`select (to_regclass('public.t2_bildirishnoma_chipta') is null and to_regprocedure('public.t2_bildirishnoma_turt_v1()') is null and not exists (select 1 from cron.job))::boolean as r`), true); ok('rollback: iz qolmaydi');
  console.log(`\n${n} tekshiruv o'tdi`);
} finally { await db.close?.(); }
