// Q1 (20270208001000) - pglite: superadmin pult, barcha kompaniyalar disk sarfi. Sintetik, prodga ulanmaydi.
// Tekshiradi: faqat superadmin; jami to'g'ri; used desc tartib; faylsiz kompaniya = 0; ishlatilgan _t2_hm_kvota_v1 bilan bir xil;
// limit _t2_hm_limit_v1 dan; ortiqcha; sahifalash; grantlar; acceptance; rollback.
// Ishga tushirish: PGLITE_DIR=<.../node_modules/@electric-sql/pglite> node supabase/tests/boshqaruv-disk-sarf-pglite.mjs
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
const NOM = '20270208001000_t2_boshqaruv_disk_sarf_v1';
const MB = 1048576;
let ok = 0; const t = (c, n) => { assert.ok(c, n); ok++; console.log('OK  ', n); };
const slice = (src, head) => { const a = src.indexOf(head); assert.ok(a >= 0, head); return src.slice(a, src.indexOf('end $$;', a) + 7); };

try {
  await db.exec(`create role service_role; create role anon; create role authenticated;
    create table public.t2_kompaniya (id bigint primary key, nom text);
    create table public.t2_azolik (id bigint generated always as identity primary key, foydalanuvchi_id bigint, kompaniya_id bigint, rol text, holat text);
    create table public.t2_hm_fayl (id bigint generated always as identity primary key, kompaniya_id bigint, egasi_foydalanuvchi_id bigint, savatda timestamptz);
    create table public.t2_hm_versiya (id bigint generated always as identity primary key, fayl_id bigint, bayt bigint not null);
    create table public.t2_hm_sozlama (kompaniya_id bigint primary key, ortiqcha boolean);
    create table public.t2_hm_reja (kompaniya_id bigint, tarif_kod text, holat text, tugaydi date);
    create table public.t2_tarif (kod text, disk_bayt bigint);
    create table public.t2_token_sozlama (id int primary key, disk_bepul_shaxsiy_bayt bigint, disk_bepul_kompaniya_bayt bigint, disk_ortiqcha_max_bayt bigint);
    insert into public.t2_token_sozlama values (1, ${100 * MB}, ${300 * MB}, 0);
    create function public.t2_token_balans(bigint) returns numeric language sql as 'select 0::numeric';
    create function public.t2_platforma_superadmin(bigint) returns boolean language sql as 'select $1 = 1';
    insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id, rol, holat) values (1, 10, 'superadmin', 'faol'), (2, 20, 'admin', 'faol'), (3, 20, 'pto', 'faol'), (4, 20, 'pto', 'nofaol'), (5, 30, 'admin', 'faol');
    insert into public.t2_kompaniya values (10, 'Platforma'), (20, 'Katta'), (30, 'Kichik'), (40, 'Bosh');
    -- 20: 500 MB (limit 300 -> ortiqcha 200); 30: 50 MB; 10: 10 MB; 40: faylsiz; savatdagi ham hisobga kiradi; shaxsiy fayl kirmaydi
    insert into public.t2_hm_fayl (kompaniya_id, egasi_foydalanuvchi_id, savatda) values (20, null, null), (20, null, now()), (30, null, null), (10, null, null), (null, 2, null);
    insert into public.t2_hm_versiya (fayl_id, bayt) values (1, ${300 * MB}), (2, ${200 * MB}), (3, ${50 * MB}), (4, ${10 * MB}), (5, ${999 * MB});`);
  const panel = await sql('../migrations/20261105300000_t2_boshqaruv_panel_v1.sql');
  await db.exec(slice(panel, 'create or replace function public._t2_boshqaruv_tekshir('));
  const hm = await sql('../migrations/20270111000100_t2_hujjat_maydoni_v1.sql');
  await db.exec(slice(hm, 'create or replace function public._t2_hm_limit_v1('));
  await db.exec(slice(hm, 'create or replace function public._t2_hm_kvota_v1('));
  const mig = await sql(`../migrations/${NOM}.sql`);
  await db.exec(mig);
  const sarf = (actor, l = 100, o = 0) => r('select public.t2_boshqaruv_disk_sarf_v1($1,$2,$3) as r', [actor, l, o]);

  await assert.rejects(sarf(2), /SUPERADMIN_KERAK/); t(true, 'superadmin emas -> rad');
  await assert.rejects(sarf(null), /SUPERADMIN_KERAK/); t(true, 'actor yo\'q -> rad');
  const x = await sarf(1);
  t(x.jami.kompaniya_soni === 4, 'jami: 4 kompaniya');
  t(Number(x.jami.bayt) === 560 * MB, 'jami bayt = 560 MB (savatdagi kirgan, shaxsiy kirmagan)');
  t(Number(x.jami.ortiqcha_bayt) === 200 * MB, 'jami ortiqcha = 200 MB');
  t(x.qatorlar.map((z) => z.kompaniya_id).join() === '20,30,10,40', 'used desc tartib');
  const k20 = x.qatorlar[0];
  t(Number(k20.bayt) === 500 * MB && Number(k20.limit_bayt) === 300 * MB && Number(k20.ortiqcha_bayt) === 200 * MB, 'katta kompaniya: used/limit/ortiqcha');
  t(k20.foydalanuvchi === 2 && k20.nom === 'Katta', 'faol foydalanuvchi soni (nofaol hisobga kirmaydi)');
  const bosh = x.qatorlar.find((z) => z.kompaniya_id === 40);
  t(Number(bosh.bayt) === 0 && Number(bosh.ortiqcha_bayt) === 0 && bosh.bayt !== null, 'faylsiz kompaniya = 0 bayt (haqiqiy nol)');
  for (const z of x.qatorlar) {
    const kv = await r('select public._t2_hm_kvota_v1($1, null) as r', [z.kompaniya_id]);
    t(Number(kv.ishlatilgan) === Number(z.bayt) && Number(kv.limit) === Number(z.limit_bayt), `kompaniya ${z.kompaniya_id}: _t2_hm_kvota_v1 bilan bir xil`);
  }
  await db.exec(`insert into public.t2_tarif values ('pro', ${2000 * MB}); insert into public.t2_hm_reja values (20, 'pro', 'faol', current_date + 5);`);
  const y = await sarf(1);
  t(Number(y.qatorlar[0].limit_bayt) === 2000 * MB && Number(y.qatorlar[0].ortiqcha_bayt) === 0, 'limit _t2_hm_limit_v1 dan (faol reja)');
  const p = await sarf(1, 2, 1);
  t(p.qatorlar.length === 2 && p.qatorlar[0].kompaniya_id === 30 && Number(p.jami.bayt) === 560 * MB, 'sahifalash: jami o\'zgarmaydi');
  const g = (await q(`select has_function_privilege('authenticated','public.t2_boshqaruv_disk_sarf_v1(bigint,integer,integer)','execute') a,
    has_function_privilege('anon','public.t2_boshqaruv_disk_sarf_v1(bigint,integer,integer)','execute') b,
    has_function_privilege('service_role','public.t2_boshqaruv_disk_sarf_v1(bigint,integer,integer)','execute') c`))[0];
  t(!g.a && !g.b && g.c, 'grantlar: faqat service_role');
  for (const blok of (await sql(`../migrations/${NOM}.acceptance.sql`)).split(/;\s*\n/).map((s) => s.trim()).filter((s) => /select/i.test(s))) {
    const row = (await q(blok.replace(/^(--[^\n]*\n)+/, '')))[0]; t(row.ok === true, `acceptance ${row.t}`);
  }
  await db.exec(await sql(`../migrations/${NOM}.rollback.sql`));
  t((await q(`select to_regprocedure('public.t2_boshqaruv_disk_sarf_v1(bigint,integer,integer)') r`))[0].r === null, 'rollback: funksiya o\'chdi');
  await db.exec(mig);
  t((await sarf(1)).jami.kompaniya_soni === 4, 'qayta qo\'llash ishlaydi');
  console.log(`\n${ok} OK, 0 FAIL`);
} catch (e) { console.error('FAIL', e.message); process.exitCode = 1; } finally { await db.close(); }
