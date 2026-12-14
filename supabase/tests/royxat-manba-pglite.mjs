// 20270212004940_t2_royxat_manba_v1 - pglite: ro'yxat manbasi (first-touch) + superadmin hisobot RPC. Sintetik, prodga ulanmaydi.
// Tekshiradi: yozish (to'g'ri maydonlar, uzunlik cheklovi, referrer querysiz, noto'g'ri kanal -> boshqa), first-touch qayta yozilmaydi,
// eski hisobga yozilmaydi, login bo'yicha topish; o'qish: faqat superadmin, kun x kanal x kampaniya, manbasiz ro'yxat = nomalum (backfill yo'q),
// so'nggi ro'yxatlar (obyekt, token sarfi, oxirgi faollik); grantlar/RLS; acceptance; rollback; qayta qo'llash.
// Ishga tushirish: PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/royxat-manba-pglite.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const moduleName = process.env.PGLITE_DIR ? pathToFileURL(resolve(process.env.PGLITE_DIR, 'dist/index.js')).href : '@electric-sql/pglite';
const { PGlite } = await import(moduleName);
const db = new PGlite();
const sql = (f) => readFile(new URL(f, import.meta.url), 'utf8');
const q = async (s, p) => (await db.query(s, p)).rows;
const r = async (s, p) => (await q(s, p))[0].r;
const NOM = '20270212004940_t2_royxat_manba_v1';
let ok = 0; const t = (c, n) => { assert.ok(c, n); ok++; console.log('OK  ', n); };
const slice = (src, head) => { const a = src.indexOf(head); assert.ok(a >= 0, head); return src.slice(a, src.indexOf('end $$;', a) + 7); };

try {
  await db.exec(`create role service_role; create role anon; create role authenticated;
    create table public.t2_foydalanuvchi (id bigint primary key, login text not null, ism text, yaratildi timestamptz not null default now());
    create table public.t2_azolik (id bigint generated always as identity primary key, foydalanuvchi_id bigint, kompaniya_id bigint, rol text, holat text);
    create table public.t2_obyekt (id bigint generated always as identity primary key, kompaniya_id bigint, yaratildi timestamptz not null default now(), yangilandi timestamptz not null default now());
    create table public.t2_token_harakat (id bigint generated always as identity primary key, kompaniya_id bigint, foydalanuvchi_id bigint, miqdor numeric, tur text, yaratildi timestamptz not null default now());
    create table public.t2_ozi_royxat_log (id bigint generated always as identity primary key, ip_belgi text, foydalanuvchi_id bigint, kompaniya_id bigint, operation_id uuid, yaratildi timestamptz not null default now());
    create function public.t2_platforma_superadmin(bigint) returns boolean language sql as 'select $1 = 1';
    insert into public.t2_foydalanuvchi (id, login, ism, yaratildi) values
      (1, 'boss', 'Egasi', now() - interval '400 days'), (2, 'g@x.uz', 'Google', now() - interval '20 hours'), (3, 'f@x.uz', 'Fb', now() - interval '10 hours'),
      (4, 'old@x.uz', 'Eski', now() - interval '200 days'), (5, 'tg@x.uz', 'Tg', now() - interval '3 hours'), (6, 'taklif@x.uz', 'Taklif', now() - interval '1 hour'), (7, 'manbasiz@x.uz', 'Manbasiz', now() - interval '30 minutes');
    insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id, rol, holat) values (1, 10, 'superadmin', 'faol'), (2, 21, 'boss', 'faol'), (3, 31, 'boss', 'faol');
    insert into public.t2_ozi_royxat_log (ip_belgi, foydalanuvchi_id, operation_id, yaratildi) values
      ('a', 2, gen_random_uuid(), now() - interval '2 days'), ('b', 3, gen_random_uuid(), now() - interval '1 day'),
      ('c', 4, gen_random_uuid(), now() - interval '200 days'), ('d', 5, gen_random_uuid(), now() - interval '3 hours'), ('e', 7, gen_random_uuid(), now() - interval '30 minutes');`);
  const panel = await sql('../migrations/20261105300000_t2_boshqaruv_panel_v1.sql');
  await db.exec(slice(panel, 'create or replace function public._t2_boshqaruv_tekshir('));
  const mig = await sql(`../migrations/${NOM}.sql`);
  await db.exec(mig);
  const yoz = (uid, login, m) => r('select public.t2_royxat_manba_yoz_v1($1,$2,$3::jsonb) as r', [uid, login, JSON.stringify(m)]);
  const hisobot = (actor, kun = 30, lim = 50) => r('select public.t2_boshqaruv_manba_v1($1,$2,$3) as r', [actor, kun, lim]);

  // ---- yozish ----
  const long = 'x'.repeat(300);
  const y2 = await yoz(2, null, { kanal: 'google_ads', utm_source: 'google', utm_medium: 'cpc', utm_campaign: 'bahor', utm_content: long, klik_turi: 'gclid', klik_id: long,
    referrer: 'https://www.google.com/search?q=maxfiy@email.uz#x', landing: '/ilova?utm_source=google&email=a@b.uz', birinchi_tashrif: '2026-12-01T10:00:00.000Z', til: 'uz', platforma: 'veb', ref_kod: 'abc' });
  t(y2.ok === true && y2.yozildi === true && y2.kanal === 'google_ads', 'yozish: google_ads');
  const row2 = (await q('select * from public.t2_royxat_manba where foydalanuvchi_id = 2'))[0];
  t(row2.utm_content.length === 100 && row2.klik_id.length === 100, 'uzunlik 100 ga kesiladi');
  t(row2.referrer === 'https://www.google.com/search' && !row2.referrer.includes('@') && !row2.referrer.includes('?'), 'referrer querysiz (PII yo\'q)');
  t(row2.landing === '/ilova', 'landing querysiz');
  t(row2.klik_turi === 'gclid' && row2.utm_campaign === 'bahor' && row2.platforma === 'veb' && row2.ref_kod === 'abc', 'maydonlar saqlandi');
  const qayta = await yoz(2, null, { kanal: 'facebook', utm_campaign: 'boshqa_kampaniya' });
  t(qayta.ok === true && qayta.yozildi === false, 'first-touch: ikkinchi yozish hech narsa yozmaydi');
  t((await q('select kanal, utm_campaign from public.t2_royxat_manba where foydalanuvchi_id = 2'))[0].kanal === 'google_ads', 'first-touch: qiymat o\'zgarmadi');
  const yl = await yoz(null, 'F@X.uz', { kanal: 'facebook', utm_source: 'facebook', utm_campaign: 'bahor', klik_turi: 'fbclid', klik_id: 'abc', platforma: 'veb' });
  t(yl.ok === true && yl.yozildi === true, 'login bo\'yicha topiladi (katta-kichik harf farqsiz)');
  t((await yoz(4, null, { kanal: 'google_ads' })).code === 'ESKI_HISOB', 'eski hisobga manba yopishtirilmaydi');
  t((await yoz(999, null, { kanal: 'direct' })).code === 'FOYDALANUVCHI_TOPILMADI', 'noma\'lum foydalanuvchi -> rad');
  t((await yoz(5, null, { kanal: 'hack<script>', klik_turi: 'x', platforma: 'bot', birinchi_tashrif: 'yomon' })).kanal === 'boshqa', 'noto\'g\'ri kanal -> boshqa');
  const r5 = (await q('select * from public.t2_royxat_manba where foydalanuvchi_id = 5'))[0];
  t(r5.klik_turi === null && r5.platforma === null && r5.birinchi_tashrif === null, 'yaroqsiz klik_turi/platforma/sana -> null');
  t((await yoz(6, null, 'satr')).kanal === 'nomalum', 'obyekt bo\'lmagan payload -> nomalum');
  await assert.rejects(() => db.exec(`update public.t2_royxat_manba set kanal = 'x' where foydalanuvchi_id = 2`), /check/i); t(true, 'jadval CHECK: yaroqsiz kanal');

  // ---- o'qish ----
  await db.exec(`insert into public.t2_obyekt (kompaniya_id, yaratildi, yangilandi) values (21, now() - interval '1 day', now() - interval '5 hours'), (21, now() - interval '30 days', now()), (31, now() - interval '3 hours', now() - interval '2 hours');
    insert into public.t2_token_harakat (kompaniya_id, foydalanuvchi_id, miqdor, tur, yaratildi) values (21, 2, -30, 'sarf', now() - interval '6 hours'), (21, 2, 10, 'qaytarish', now() - interval '5 hours'), (21, 2, 200, 'oylik', now() - interval '2 days');`);
  await assert.rejects(() => hisobot(2), /SUPERADMIN_KERAK/); t(true, 'superadmin emas -> rad');
  await assert.rejects(() => hisobot(null), /SUPERADMIN_KERAK/); t(true, 'actor yo\'q -> rad');
  const h = await hisobot(1);
  t(h.jami === 5 && h.kun === 30, 'jami 5 (eski 200 kunlik ro\'yxat 30 kunga kirmaydi)');
  const kn = Object.fromEntries(h.kanal.map((x) => [x.kanal, x.soni]));
  t(kn.google_ads === 1 && kn.facebook === 1 && kn.boshqa === 1 && kn.nomalum === 2, 'kanal bo\'yicha: manbasiz ro\'yxat = nomalum (backfill yo\'q)');
  t(h.jadval.every((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.kun)) && h.jadval.reduce((a, x) => a + x.soni, 0) === 5, 'kun x kanal x kampaniya qatorlari');
  t(h.jadval.filter((x) => x.utm_campaign === 'bahor').length === 2, 'kampaniya bo\'yicha 2 ta (google_ads, facebook)');
  const o2 = h.oxirgi.find((x) => x.foydalanuvchi_id === 2);
  t(o2.obyekt_soni === 1 && Number(o2.token_sarf) === 20 && o2.oxirgi_faollik !== null, 'foydalanuvchi: obyekt (ro\'yxatdan keyin) 1, token sarfi 20 (qaytarish ayirildi), oxirgi faollik bor');
  const o5 = h.oxirgi.find((x) => x.foydalanuvchi_id === 5);
  t(o5.obyekt_soni === 0 && Number(o5.token_sarf) === 0 && o5.oxirgi_faollik === null, 'faolsiz foydalanuvchi: 0 obyekt, 0 sarf, oxirgi faollik yo\'q (noma\'lum)');
  t(h.oxirgi[0].foydalanuvchi_id === 6 && h.oxirgi[0].kanal === 'nomalum' && h.oxirgi.map((x) => Date.parse(x.vaqt)).every((v, i, a) => i === 0 || a[i - 1] >= v), 'so\'nggi ro\'yxat vaqt bo\'yicha kamayish tartibida');
  t((await hisobot(1, 30, 2)).oxirgi.length === 2, 'limit ishlaydi');
  t((await hisobot(1, 1000, 500)).kun === 365, 'kun 365 ga cheklanadi');
  t((await hisobot(1, 1)).jami >= 1, 'kun=1');

  // ---- grantlar, RLS, acceptance, rollback ----
  const g = (await q(`select has_function_privilege('authenticated','public.t2_boshqaruv_manba_v1(bigint,integer,integer)','execute') a,
    has_function_privilege('anon','public.t2_royxat_manba_yoz_v1(bigint,text,jsonb)','execute') b,
    has_function_privilege('service_role','public.t2_boshqaruv_manba_v1(bigint,integer,integer)','execute') c,
    has_function_privilege('service_role','public.t2_royxat_manba_yoz_v1(bigint,text,jsonb)','execute') d,
    (select relrowsecurity from pg_class where oid = 'public.t2_royxat_manba'::regclass) e`))[0];
  t(!g.a && !g.b && g.c && g.d && g.e, 'grantlar: faqat service_role; RLS yoqilgan');
  for (const blok of (await sql(`../migrations/${NOM}.acceptance.sql`)).split(/;\s*\n/).map((s) => s.trim()).filter((s) => /select/i.test(s))) {
    const row = (await q(blok.replace(/^(--[^\n]*\n)+/, '')))[0]; t(row.ok === true, `acceptance ${row.t}`);
  }
  await db.exec(await sql(`../migrations/${NOM}.rollback.sql`));
  t((await q(`select to_regprocedure('public.t2_boshqaruv_manba_v1(bigint,integer,integer)') a, to_regclass('public.t2_royxat_manba') b`))[0].a === null, 'rollback: funksiyalar o\'chdi');
  t((await q(`select to_regclass('public.t2_royxat_manba') b`))[0].b === null && (await q('select count(*)::int n from public.t2_ozi_royxat_log'))[0].n === 5, 'rollback: jadval o\'chdi, ro\'yxat logi saqlandi');
  await db.exec(mig);
  t((await hisobot(1)).jami === 4 && (await q('select count(*)::int n from public.t2_royxat_manba'))[0].n === 0, 'qayta qo\'llash ishlaydi (manba bo\'sh, hammasi nomalum)');
  await db.exec(mig);
  t(true, 'idempotent: ikkinchi qo\'llash xatosiz');
  console.log(`\n${ok} OK, 0 FAIL`);
} catch (e) { console.error('FAIL', e.message); process.exitCode = 1; } finally { await db.close(); }
